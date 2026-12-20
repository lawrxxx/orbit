#![no_std]
//! Orbit: rotating savings groups ("orbits") on Soroban.
//!
//! One contract hosts many circles (keyed by `u32` id) and one shared,
//! address-keyed reputation table. Every circle's funds are tracked in its own
//! `held` counter so circles can never spend each other's money.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

#[cfg(test)]
mod test;
#[cfg(test)]
mod audit;

pub const MIN_MEMBERS: u32 = 3;
pub const MAX_MEMBERS: u32 = 10;
pub const MIN_ROUND_SECS: u64 = 60; // 1 minute (keeps demos & tests practical)
pub const MAX_ROUND_SECS: u64 = 60 * 60 * 24 * 90; // 90 days
pub const MAX_NAME_LEN: u32 = 48;
pub const MAX_TERM_LEN: u32 = 24;
/// Smallest contribution: 1 USDC (7 dp). Stops dust orbits used to farm reputation cheaply.
pub const MIN_AMOUNT: i128 = 10_000_000;

const DAY_LEDGERS: u32 = 17_280;
// Rent is paid by whoever submits (the sponsor for passkey users), so entries
// are only topped up when close to expiry. Instance/code TTL is maintained by
// the operator (`stellar contract extend`), see README.
const TTL_THRESHOLD: u32 = DAY_LEDGERS * 2;
const TTL_EXTEND: u32 = DAY_LEDGERS * 14;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    CircleNotFound = 1,
    NotMember = 2,
    AlreadyMember = 3,
    CircleFull = 4,
    NotForming = 5,
    NotActive = 6,
    NotCreator = 7,
    TooFewMembers = 8,
    WrongRound = 9,
    DeadlinePassed = 10,
    AlreadyContributed = 11,
    NotFunded = 12,
    InvalidAmount = 13,
    InvalidMemberCount = 14,
    InvalidDuration = 15,
    InvalidText = 16,
    NotClosable = 17,
    Overflow = 18,
    InvalidDeposit = 19,
    NothingOwed = 20,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    /// Accepting members. Collateral is locked on join.
    Forming = 0,
    /// Rounds are running.
    Active = 1,
    /// Every member has received the pot once. Collateral can be refunded.
    Completed = 2,
    /// A deadline passed and collateral could not cover every missed
    /// contribution. Payout is blocked; the circle can only be dissolved.
    Defaulted = 3,
    /// Collateral and any stranded funds have been returned. Terminal.
    Closed = 4,
    /// Creator cancelled before start; collateral returned. Terminal.
    Cancelled = 5,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub id: u32,
    pub creator: Address,
    pub name: String,
    /// Cultural term chosen by the creator, e.g. "ajo", "tanda", "chit fund".
    pub term: String,
    pub token: Address,
    /// Contribution per member per round, in token base units (USDC: 7 dp).
    pub amount: i128,
    pub max_members: u32,
    /// Deposit each member locks on join, as a number of contributions
    /// (1..=max_members-1). Covers that many missed rounds. At max_members-1 an
    /// early recipient who stops paying is fully covered, so nobody is short.
    pub deposit_rounds: u32,
    pub round_secs: u64,
    pub status: Status,
    pub members: Vec<Address>,
    /// 0-based index of the round in progress (== number of payouts done).
    pub current_round: u32,
    pub round_deadline: u64,
    /// Tokens this contract holds on behalf of this circle (collateral + pot).
    pub held: i128,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    pub address: Address,
    /// Payout position (0-based, join order).
    pub position: u32,
    /// Deposit still locked. Starts at amount * deposit_rounds; each missed
    /// round consumes exactly `amount`.
    pub collateral: i128,
    pub strikes: u32,
    pub rounds_on_time: u32,
    pub received_payout: bool,
    pub refunded: bool,
    /// Money this member is entitled to but a push transfer failed (e.g. their
    /// account was frozen). Withdraw with `claim`. Never blocks other members.
    pub owed: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Paid {
    OnTime = 0,
    Collateral = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Round {
    pub index: u32,
    pub recipient: Address,
    pub deadline: u64,
    /// Members who contributed themselves, on time.
    pub contributed: Vec<Address>,
    /// Members whose missed contribution was covered by their collateral.
    pub covered: Vec<Address>,
    /// Members who missed and had no collateral left (blocks payout).
    pub uncovered: Vec<Address>,
    /// Tokens collected for this round so far.
    pub pot: i128,
    pub paid_out: bool,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Reputation {
    pub circles_joined: u32,
    pub circles_completed: u32,
    pub rounds_on_time: u32,
    pub strikes: u32,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Token,
    NextId,
    Circle(u32),
    Member(u32, Address),
    Round(u32, u32),
    Rep(Address),
}

// ---------------------------------------------------------------- events

#[contractevent(topics = ["circle_created"])]
pub struct CircleCreated {
    #[topic]
    pub circle_id: u32,
    pub creator: Address,
    pub amount: i128,
    pub max_members: u32,
}

#[contractevent(topics = ["member_joined"])]
pub struct MemberJoined {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub position: u32,
    pub collateral: i128,
}

#[contractevent(topics = ["circle_started"])]
pub struct CircleStarted {
    #[topic]
    pub circle_id: u32,
    pub members: u32,
    pub first_deadline: u64,
}

#[contractevent(topics = ["contributed"])]
pub struct Contributed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent(topics = ["collateral_used"])]
pub struct CollateralUsed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub round: u32,
    pub amount: i128,
    pub strikes: u32,
}

#[contractevent(topics = ["circle_defaulted"])]
pub struct CircleDefaulted {
    #[topic]
    pub circle_id: u32,
    pub round: u32,
    pub uncovered: u32,
}

#[contractevent(topics = ["payout"])]
pub struct PaidOut {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub recipient: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent(topics = ["refund"])]
pub struct Refunded {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent(topics = ["owed"])]
pub struct Owed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent(topics = ["claimed"])]
pub struct Claimed {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent(topics = ["member_left"])]
pub struct MemberLeft {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub refund: i128,
}

#[contractevent(topics = ["circle_closed"])]
pub struct CircleClosed {
    #[topic]
    pub circle_id: u32,
    pub status: Status,
}

// ---------------------------------------------------------------- helpers

fn bump<K: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &K) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
}

fn load_circle(env: &Env, id: u32) -> Circle {
    let key = Key::Circle(id);
    match env.storage().persistent().get(&key) {
        Some(c) => {
            bump(env, &key);
            c
        }
        None => panic_with_error!(env, Error::CircleNotFound),
    }
}

fn save_circle(env: &Env, c: &Circle) {
    let key = Key::Circle(c.id);
    env.storage().persistent().set(&key, c);
    bump(env, &key);
}

fn load_member(env: &Env, id: u32, who: &Address) -> Member {
    let key = Key::Member(id, who.clone());
    match env.storage().persistent().get(&key) {
        Some(m) => m,
        None => panic_with_error!(env, Error::NotMember),
    }
}

fn save_member(env: &Env, id: u32, m: &Member) {
    let key = Key::Member(id, m.address.clone());
    env.storage().persistent().set(&key, m);
    bump(env, &key);
}

fn load_round(env: &Env, id: u32, index: u32) -> Option<Round> {
    env.storage().persistent().get(&Key::Round(id, index))
}

fn save_round(env: &Env, id: u32, r: &Round) {
    let key = Key::Round(id, r.index);
    env.storage().persistent().set(&key, r);
    bump(env, &key);
}

fn load_rep(env: &Env, who: &Address) -> Reputation {
    env.storage()
        .persistent()
        .get(&Key::Rep(who.clone()))
        .unwrap_or_default()
}

fn save_rep(env: &Env, who: &Address, r: &Reputation) {
    let key = Key::Rep(who.clone());
    env.storage().persistent().set(&key, r);
    bump(env, &key);
}

fn add(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_add(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn sub(env: &Env, a: i128, b: i128) -> i128 {
    let r = a
        .checked_sub(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow));
    if r < 0 {
        panic_with_error!(env, Error::Overflow);
    }
    r
}

fn inc(env: &Env, a: u32) -> u32 {
    a.checked_add(1)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn new_round(env: &Env, c: &Circle) -> Round {
    Round {
        index: c.current_round,
        recipient: c.members.get_unchecked(c.current_round),
        deadline: c.round_deadline,
        contributed: Vec::new(env),
        covered: Vec::new(env),
        uncovered: Vec::new(env),
        pot: 0,
        paid_out: false,
    }
}

/// Send `amount` to a member. If the token refuses (frozen or deauthorised
/// account), keep it in the contract as `owed` to that member instead of
/// reverting, so one blocked account can never lock everyone else's money.
/// Callers subtract from `held` before calling; on failure the tokens stay in
/// the contract, so they are added back and `held` still equals the balance.
fn pay_out(env: &Env, circle: &mut Circle, to: &Address, amount: i128) {
    if amount <= 0 {
        return;
    }
    let ok = token::TokenClient::new(env, &circle.token)
        .try_transfer(&env.current_contract_address(), to, &amount)
        .is_ok_and(|r| r.is_ok());
    if !ok {
        let mut m = load_member(env, circle.id, to);
        m.owed = add(env, m.owed, amount);
        save_member(env, circle.id, &m);
        circle.held = add(env, circle.held, amount);
        Owed {
            circle_id: circle.id,
            member: to.clone(),
            amount,
        }
        .publish(env);
    }
}

fn text_ok(s: &String, max: u32) -> bool {
    s.len() > 0 && s.len() <= max
}

// ---------------------------------------------------------------- contract

#[contract]
pub struct Orbit;

#[contractimpl]
impl Orbit {
    /// `token` is the only asset circles may use (testnet USDC SAC). Fixing it
    /// at deploy time means reputation can't be farmed with a worthless token.
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::NextId, &1u32);
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&Key::Token).unwrap()
    }

    /// Create a circle. The creator joins at position 0 and locks one
    /// contribution as collateral.
    pub fn create_circle(
        env: Env,
        creator: Address,
        name: String,
        term: String,
        amount: i128,
        max_members: u32,
        deposit_rounds: u32,
        round_secs: u64,
    ) -> u32 {
        creator.require_auth();
        if amount < MIN_AMOUNT {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members) {
            panic_with_error!(&env, Error::InvalidMemberCount);
        }
        if deposit_rounds < 1 || deposit_rounds > max_members - 1 {
            panic_with_error!(&env, Error::InvalidDeposit);
        }
        if !(MIN_ROUND_SECS..=MAX_ROUND_SECS).contains(&round_secs) {
            panic_with_error!(&env, Error::InvalidDuration);
        }
        if !text_ok(&name, MAX_NAME_LEN) || !text_ok(&term, MAX_TERM_LEN) {
            panic_with_error!(&env, Error::InvalidText);
        }
        // pot and deposit must not overflow
        amount
            .checked_mul(max_members as i128)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));

        let inst = env.storage().instance();
        let id: u32 = inst.get(&Key::NextId).unwrap();
        inst.set(&Key::NextId, &inc(&env, id));

        let circle = Circle {
            id,
            creator: creator.clone(),
            name,
            term,
            token: Self::token(env.clone()),
            amount,
            max_members,
            deposit_rounds,
            round_secs,
            status: Status::Forming,
            members: Vec::new(&env),
            current_round: 0,
            round_deadline: 0,
            held: 0,
            created_at: env.ledger().timestamp(),
        };
        save_circle(&env, &circle);
        CircleCreated {
            circle_id: id,
            creator: creator.clone(),
            amount,
            max_members,
        }
        .publish(&env);
        Self::join_inner(&env, id, &creator);
        id
    }

    /// Join a forming circle, locking one contribution as collateral.
    pub fn join(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        Self::join_inner(&env, circle_id, &member);
    }

    /// Creator starts the circle (needs at least 3 members). Payout order is
    /// join order. First deadline = now + round duration.
    pub fn start(env: Env, circle_id: u32, caller: Address) {
        caller.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != Status::Forming {
            panic_with_error!(&env, Error::NotForming);
        }
        if caller != c.creator {
            panic_with_error!(&env, Error::NotCreator);
        }
        if c.members.len() < MIN_MEMBERS {
            panic_with_error!(&env, Error::TooFewMembers);
        }
        c.status = Status::Active;
        c.current_round = 0;
        c.round_deadline = env.ledger().timestamp() + c.round_secs;
        save_round(&env, circle_id, &new_round(&env, &c));
        save_circle(&env, &c);
        CircleStarted {
            circle_id,
            members: c.members.len(),
            first_deadline: c.round_deadline,
        }
        .publish(&env);
    }

    /// Pay this round's contribution. Must be a member, the current round, on
    /// or before the deadline, and not already paid.
    pub fn contribute(env: Env, circle_id: u32, member: Address, round: u32) {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let mut m = load_member(&env, circle_id, &member);
        if round != c.current_round {
            panic_with_error!(&env, Error::WrongRound);
        }
        if env.ledger().timestamp() > c.round_deadline {
            panic_with_error!(&env, Error::DeadlinePassed);
        }
        let mut r = load_round(&env, circle_id, round).unwrap();
        if r.contributed.contains(&member) {
            panic_with_error!(&env, Error::AlreadyContributed);
        }
        token::TokenClient::new(&env, &c.token).transfer(
            &member,
            &env.current_contract_address(),
            &c.amount,
        );
        r.contributed.push_back(member.clone());
        r.pot = add(&env, r.pot, c.amount);
        c.held = add(&env, c.held, c.amount);
        m.rounds_on_time = inc(&env, m.rounds_on_time);
        let mut rep = load_rep(&env, &member);
        rep.rounds_on_time = inc(&env, rep.rounds_on_time);

        save_round(&env, circle_id, &r);
        save_member(&env, circle_id, &m);
        save_rep(&env, &member, &rep);
        save_circle(&env, &c);
        Contributed {
            circle_id,
            member,
            round,
            amount: c.amount,
        }
        .publish(&env);
    }

    /// Anyone may call. If the round is fully funded, pay the recipient.
    /// If the deadline has passed, first cover every missed contribution from
    /// that member's collateral (recording a strike). If collateral can't
    /// cover everyone, the circle moves to `Defaulted` and nothing is paid.
    /// Returns the status after the call.
    pub fn payout(env: Env, circle_id: u32) -> Status {
        let mut c = load_circle(&env, circle_id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let mut r = load_round(&env, circle_id, c.current_round).unwrap();
        let n = c.members.len();
        let now = env.ledger().timestamp();
        let recipient = c.members.get_unchecked(c.current_round);
        // A recipient who missed their own round is paid one payment less
        // instead of drawing on their deposit. Their missed payment would only
        // have come straight back to them, so nobody else is short.
        let mut self_missed = false;

        if r.contributed.len() < n {
            if now <= c.round_deadline {
                panic_with_error!(&env, Error::NotFunded);
            }
            // Pass 1: can collateral cover every unpaid member?
            let mut unpaid: Vec<Member> = Vec::new(&env);
            let mut uncovered: Vec<Address> = Vec::new(&env);
            for addr in c.members.iter() {
                if !r.contributed.contains(&addr) {
                    let m = load_member(&env, circle_id, &addr);
                    if addr == recipient {
                        self_missed = true;
                        continue;
                    }
                    if m.collateral < c.amount {
                        uncovered.push_back(addr.clone());
                    }
                    unpaid.push_back(m);
                }
            }
            if self_missed {
                let mut m = load_member(&env, circle_id, &recipient);
                m.strikes = inc(&env, m.strikes);
                save_member(&env, circle_id, &m);
                let mut rep = load_rep(&env, &recipient);
                rep.strikes = inc(&env, rep.strikes);
                save_rep(&env, &recipient, &rep);
            }
            if !uncovered.is_empty() {
                // Record the missed payments as strikes, block payout.
                for mut m in unpaid.iter() {
                    m.strikes = inc(&env, m.strikes);
                    save_member(&env, circle_id, &m);
                    let mut rep = load_rep(&env, &m.address);
                    rep.strikes = inc(&env, rep.strikes);
                    save_rep(&env, &m.address, &rep);
                }
                r.uncovered = uncovered.clone();
                c.status = Status::Defaulted;
                save_round(&env, circle_id, &r);
                save_circle(&env, &c);
                CircleDefaulted {
                    circle_id,
                    round: c.current_round,
                    uncovered: uncovered.len(),
                }
                .publish(&env);
                return Status::Defaulted;
            }
            // Pass 2: consume collateral exactly once per unpaid member.
            for mut m in unpaid.iter() {
                // Collateral moves from "locked" to "pot"; `held` is unchanged
                // because the tokens are already in the contract.
                m.collateral = sub(&env, m.collateral, c.amount);
                m.strikes = inc(&env, m.strikes);
                save_member(&env, circle_id, &m);
                let mut rep = load_rep(&env, &m.address);
                rep.strikes = inc(&env, rep.strikes);
                save_rep(&env, &m.address, &rep);
                r.covered.push_back(m.address.clone());
                r.pot = add(&env, r.pot, c.amount);
                CollateralUsed {
                    circle_id,
                    member: m.address.clone(),
                    round: c.current_round,
                    amount: c.amount,
                    strikes: m.strikes,
                }
                .publish(&env);
            }
        }

        // Full pot verified.
        let mut full = c.amount * n as i128;
        if self_missed {
            full = sub(&env, full, c.amount);
        }
        if r.pot != full {
            panic_with_error!(&env, Error::NotFunded);
        }
        c.held = sub(&env, c.held, full);
        r.paid_out = true;
        save_round(&env, circle_id, &r);
        let mut rm = load_member(&env, circle_id, &recipient);
        rm.received_payout = true;
        save_member(&env, circle_id, &rm);
        pay_out(&env, &mut c, &recipient, full);
        PaidOut {
            circle_id,
            recipient,
            round: c.current_round,
            amount: full,
        }
        .publish(&env);

        c.current_round = inc(&env, c.current_round);
        if c.current_round >= n {
            c.status = Status::Completed;
        } else {
            // Keep the schedule when paid out on time, but always give the next
            // round a full period from now. A late payout call can't squeeze
            // the next round into a few seconds and force everyone to miss.
            let next = c.round_deadline + c.round_secs;
            let floor = now + c.round_secs;
            c.round_deadline = if next > floor { next } else { floor };
            save_round(&env, circle_id, &new_round(&env, &c));
        }
        save_circle(&env, &c);
        c.status
    }

    /// Settle a circle and return funds. Anyone may call once it is
    /// `Completed` or `Defaulted`; only the creator may cancel a `Forming`
    /// circle (`caller` must be the creator in that case).
    /// - Completed: unused collateral refunded, `circles_completed` +1 each.
    /// - Defaulted: current-round contributions returned to payers and unused
    ///   collateral refunded. Consumed collateral is never refunded.
    /// - Forming: every member's collateral refunded (Cancelled).
    pub fn close_circle(env: Env, circle_id: u32, caller: Address) -> Status {
        let mut c = load_circle(&env, circle_id);
        let completed = c.status == Status::Completed;
        match c.status {
            Status::Forming => {
                caller.require_auth();
                if caller != c.creator {
                    panic_with_error!(&env, Error::NotCreator);
                }
            }
            Status::Completed | Status::Defaulted => {}
            _ => panic_with_error!(&env, Error::NotClosable),
        }

        if c.status == Status::Defaulted {
            let mut r = load_round(&env, circle_id, c.current_round).unwrap();
            for addr in r.contributed.iter() {
                c.held = sub(&env, c.held, c.amount);
                r.pot = sub(&env, r.pot, c.amount);
                let amt = c.amount;
                pay_out(&env, &mut c, &addr, amt);
                Refunded {
                    circle_id,
                    member: addr.clone(),
                    amount: c.amount,
                }
                .publish(&env);
            }
            save_round(&env, circle_id, &r);
        }

        for addr in c.members.iter() {
            let mut m = load_member(&env, circle_id, &addr);
            if m.refunded {
                continue;
            }
            let back = m.collateral;
            m.collateral = 0;
            m.refunded = true;
            save_member(&env, circle_id, &m);
            if back > 0 {
                c.held = sub(&env, c.held, back);
                pay_out(&env, &mut c, &addr, back);
                Refunded {
                    circle_id,
                    member: addr.clone(),
                    amount: back,
                }
                .publish(&env);
            }
            if completed {
                let mut rep = load_rep(&env, &addr);
                rep.circles_completed = inc(&env, rep.circles_completed);
                save_rep(&env, &addr, &rep);
            }
        }

        c.status = if c.status == Status::Forming {
            Status::Cancelled
        } else {
            Status::Closed
        };
        save_circle(&env, &c);
        CircleClosed {
            circle_id,
            status: c.status,
        }
        .publish(&env);
        c.status
    }

    /// Leave an orbit that hasn't started, getting the deposit back. Members
    /// behind you move up one place. The creator can't leave; they cancel.
    pub fn leave(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        if c.status != Status::Forming {
            panic_with_error!(&env, Error::NotForming);
        }
        if member == c.creator {
            panic_with_error!(&env, Error::NotClosable);
        }
        let m = load_member(&env, circle_id, &member);
        let idx = c
            .members
            .first_index_of(&member)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotMember));
        c.members.remove(idx);
        env.storage()
            .persistent()
            .remove(&Key::Member(circle_id, member.clone()));
        for i in idx..c.members.len() {
            let a = c.members.get_unchecked(i);
            let mut other = load_member(&env, circle_id, &a);
            other.position = i;
            save_member(&env, circle_id, &other);
        }
        let mut rep = load_rep(&env, &member);
        rep.circles_joined = rep.circles_joined.saturating_sub(1);
        save_rep(&env, &member, &rep);
        c.held = sub(&env, c.held, m.collateral);
        save_circle(&env, &c);
        // Leaving is the member's own action, so a failed transfer reverts.
        token::TokenClient::new(&env, &c.token).transfer(
            &env.current_contract_address(),
            &member,
            &m.collateral,
        );
        MemberLeft {
            circle_id,
            member,
            refund: m.collateral,
        }
        .publish(&env);
    }

    /// Withdraw money that couldn't be pushed to you earlier (see `owed`).
    pub fn claim(env: Env, circle_id: u32, member: Address) -> i128 {
        member.require_auth();
        let mut c = load_circle(&env, circle_id);
        let mut m = load_member(&env, circle_id, &member);
        if m.owed <= 0 {
            panic_with_error!(&env, Error::NothingOwed);
        }
        let amt = m.owed;
        m.owed = 0;
        save_member(&env, circle_id, &m);
        c.held = sub(&env, c.held, amt);
        save_circle(&env, &c);
        token::TokenClient::new(&env, &c.token).transfer(
            &env.current_contract_address(),
            &member,
            &amt,
        );
        Claimed {
            circle_id,
            member,
            amount: amt,
        }
        .publish(&env);
        amt
    }

    // ------------------------------------------------------------ reads

    pub fn get_circle(env: Env, circle_id: u32) -> Circle {
        load_circle(&env, circle_id)
    }

    pub fn get_member(env: Env, circle_id: u32, member: Address) -> Member {
        load_member(&env, circle_id, &member)
    }

    pub fn get_round(env: Env, circle_id: u32, round: u32) -> Round {
        match load_round(&env, circle_id, round) {
            Some(r) => r,
            None => panic_with_error!(&env, Error::WrongRound),
        }
    }

    pub fn get_reputation(env: Env, who: Address) -> Reputation {
        load_rep(&env, &who)
    }

    pub fn circle_count(env: Env) -> u32 {
        let next: u32 = env.storage().instance().get(&Key::NextId).unwrap();
        next - 1
    }
}

impl Orbit {
    fn join_inner(env: &Env, circle_id: u32, member: &Address) {
        let mut c = load_circle(env, circle_id);
        if c.status != Status::Forming {
            panic_with_error!(env, Error::NotForming);
        }
        if env
            .storage()
            .persistent()
            .has(&Key::Member(circle_id, member.clone()))
        {
            panic_with_error!(env, Error::AlreadyMember);
        }
        if c.members.len() >= c.max_members {
            panic_with_error!(env, Error::CircleFull);
        }
        let deposit = c
            .amount
            .checked_mul(c.deposit_rounds as i128)
            .unwrap_or_else(|| panic_with_error!(env, Error::Overflow));
        token::TokenClient::new(env, &c.token).transfer(
            member,
            &env.current_contract_address(),
            &deposit,
        );
        let position = c.members.len();
        c.members.push_back(member.clone());
        c.held = add(env, c.held, deposit);
        let m = Member {
            address: member.clone(),
            position,
            collateral: deposit,
            strikes: 0,
            rounds_on_time: 0,
            received_payout: false,
            refunded: false,
            owed: 0,
        };
        save_member(env, circle_id, &m);
        let mut rep = load_rep(env, member);
        rep.circles_joined = inc(env, rep.circles_joined);
        save_rep(env, member, &rep);
        save_circle(env, &c);
        MemberJoined {
            circle_id,
            member: member.clone(),
            position,
            collateral: deposit,
        }
        .publish(env);
    }
}
