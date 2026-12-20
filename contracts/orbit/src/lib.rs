#![no_std]
//! Orbit: rotating savings groups ("orbits") on Soroban.
//!
//! One contract hosts many circles (keyed by `u32` id) and one shared,
//! address-keyed reputation table. Every circle's funds are tracked in its own
//! `held` counter so circles can never spend each other's money.
//!
//! Protection model ("position-priced deposits"):
//! - A member in payout position `r` (0-based) of `n` locks `n - 1 - r`
//!   payments: exactly what they could still owe after they are paid. The
//!   first in line locks the most, the last locks nothing.
//! - A payment missed *after* your payout is taken from your deposit.
//! - A payment missed *before* your payout becomes an IOU to that round's
//!   recipient, repaid out of your own payout when your turn comes.
//! - So every round pays out, the orbit never pauses, and a member who pays
//!   every round always ends with exactly what they put in.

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
    /// Unused since position-priced deposits. Kept so error codes don't shift.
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
    /// Unreachable since position-priced deposits (every round can pay out).
    /// Kept so status codes don't shift.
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
    /// Seats. Drops by one when a member leaves before start, so the deposit
    /// everyone locked still covers their final position.
    pub max_members: u32,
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
    /// Deposit still locked. `amount * (seats - 1 - position)` at join, trimmed
    /// at start to `amount * (members - 1 - position)`. Each payment missed
    /// after this member's payout consumes exactly `amount`.
    pub collateral: i128,
    pub strikes: u32,
    pub rounds_on_time: u32,
    pub received_payout: bool,
    pub refunded: bool,
    /// Money this member is entitled to but a push transfer failed (e.g. their
    /// account was frozen). Withdraw with `claim`. Never blocks other members.
    pub owed: i128,
    /// Payments this member missed before their payout. Repaid from their
    /// payout to `creditors` (one entry per missed round).
    pub debt: i128,
    pub creditors: Vec<Address>,
    /// IOUs other members owe this member, paid when each of them is paid out.
    pub due_in: i128,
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
    /// Members (already paid out) whose missed payment came from their deposit.
    pub covered: Vec<Address>,
    /// Members (not yet paid out) whose missed payment became an IOU to this
    /// round's recipient.
    pub deferred: Vec<Address>,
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

#[contractevent(topics = ["deferred"])]
pub struct Deferred {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub to: Address,
    pub round: u32,
    pub amount: i128,
    pub strikes: u32,
}

#[contractevent(topics = ["repaid"])]
pub struct Repaid {
    #[topic]
    pub circle_id: u32,
    #[topic]
    pub member: Address,
    pub to: Address,
    pub amount: i128,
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
        deferred: Vec::new(env),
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

    /// Create a circle. The creator joins at position 0 and locks
    /// `max_members - 1` payments.
    pub fn create_circle(
        env: Env,
        creator: Address,
        name: String,
        term: String,
        amount: i128,
        max_members: u32,
        round_secs: u64,
    ) -> u32 {
        creator.require_auth();
        if amount < MIN_AMOUNT {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members) {
            panic_with_error!(&env, Error::InvalidMemberCount);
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

    /// Join a forming circle at the back of the line, locking
    /// `seats - 1 - position` payments.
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
        // Trim each deposit to what this member's final position needs. It was
        // sized for a full orbit, so it can only be too big, never too small.
        let n = c.members.len();
        for (rank, addr) in c.members.iter().enumerate() {
            let mut m = load_member(&env, circle_id, &addr);
            let need = c.amount * (n - 1 - rank as u32) as i128;
            let extra = sub(&env, m.collateral, need);
            if extra > 0 {
                m.collateral = need;
                save_member(&env, circle_id, &m);
                c.held = sub(&env, c.held, extra);
                pay_out(&env, &mut c, &addr, extra);
                Refunded {
                    circle_id,
                    member: addr.clone(),
                    amount: extra,
                }
                .publish(&env);
            }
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

    /// Anyone may call. Pays this round's recipient once everyone has paid,
    /// or after the deadline. For each missed payment:
    /// - the member was already paid out: their deposit pays it;
    /// - the member wasn't paid out yet: it becomes an IOU to this round's
    ///   recipient, repaid from that member's own payout later;
    /// - the recipient missed their own payment: they get one payment less.
    /// Before the recipient is paid, any IOUs they owe are repaid from their
    /// payout. Every miss is a strike. Returns the status after the call.
    pub fn payout(env: Env, circle_id: u32) -> Status {
        let mut c = load_circle(&env, circle_id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let k = c.current_round;
        let mut r = load_round(&env, circle_id, k).unwrap();
        let n = c.members.len();
        let now = env.ledger().timestamp();
        let recipient = c.members.get_unchecked(k);

        if r.contributed.len() < n {
            if now <= c.round_deadline {
                panic_with_error!(&env, Error::NotFunded);
            }
            for addr in c.members.iter() {
                if r.contributed.contains(&addr) {
                    continue;
                }
                let mut m = load_member(&env, circle_id, &addr);
                m.strikes = inc(&env, m.strikes);
                let mut rep = load_rep(&env, &addr);
                rep.strikes = inc(&env, rep.strikes);
                save_rep(&env, &addr, &rep);
                if addr == recipient {
                    // Their payment would only come back to them.
                    save_member(&env, circle_id, &m);
                } else if m.received_payout {
                    // Position-priced deposit always covers post-payout misses.
                    m.collateral = sub(&env, m.collateral, c.amount);
                    save_member(&env, circle_id, &m);
                    r.covered.push_back(addr.clone());
                    r.pot = add(&env, r.pot, c.amount);
                    CollateralUsed {
                        circle_id,
                        member: addr.clone(),
                        round: k,
                        amount: c.amount,
                        strikes: m.strikes,
                    }
                    .publish(&env);
                } else {
                    m.debt = add(&env, m.debt, c.amount);
                    m.creditors.push_back(recipient.clone());
                    save_member(&env, circle_id, &m);
                    let mut rm = load_member(&env, circle_id, &recipient);
                    rm.due_in = add(&env, rm.due_in, c.amount);
                    save_member(&env, circle_id, &rm);
                    r.deferred.push_back(addr.clone());
                    Deferred {
                        circle_id,
                        member: addr.clone(),
                        to: recipient.clone(),
                        round: k,
                        amount: c.amount,
                        strikes: m.strikes,
                    }
                    .publish(&env);
                }
            }
        }

        // Cash for this round: everything paid in plus deposits used.
        let cash = r.pot;
        c.held = sub(&env, c.held, cash);
        r.paid_out = true;
        save_round(&env, circle_id, &r);

        // The recipient first repays IOUs from rounds they missed. Every earlier
        // member paid or was covered, so cash >= k payments >= their debt.
        let mut rm = load_member(&env, circle_id, &recipient);
        let creditors = rm.creditors.clone();
        let paid = sub(&env, cash, rm.debt);
        rm.debt = 0;
        rm.creditors = Vec::new(&env);
        rm.received_payout = true;
        save_member(&env, circle_id, &rm);
        for to in creditors.iter() {
            let mut cm = load_member(&env, circle_id, &to);
            cm.due_in = sub(&env, cm.due_in, c.amount);
            save_member(&env, circle_id, &cm);
            let amt = c.amount;
            pay_out(&env, &mut c, &to, amt);
            Repaid {
                circle_id,
                member: recipient.clone(),
                to: to.clone(),
                amount: c.amount,
            }
            .publish(&env);
        }
        pay_out(&env, &mut c, &recipient, paid);
        PaidOut {
            circle_id,
            recipient,
            round: k,
            amount: paid,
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

    /// Settle a circle and return deposits. Anyone may call once it is
    /// `Completed`; only the creator may cancel a `Forming` circle (`caller`
    /// must be the creator in that case).
    /// - Completed: unused deposits refunded, `circles_completed` +1 each.
    /// - Forming: every deposit refunded (Cancelled).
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
            Status::Completed => {}
            _ => panic_with_error!(&env, Error::NotClosable),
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
        // Close the seat. Members behind move up one place and would need a
        // bigger deposit if someone new could take a seat behind them.
        c.max_members -= 1;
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
        let position = c.members.len();
        let deposit = c
            .amount
            .checked_mul((c.max_members - 1 - position) as i128)
            .unwrap_or_else(|| panic_with_error!(env, Error::Overflow));
        if deposit > 0 {
            token::TokenClient::new(env, &c.token).transfer(
                member,
                &env.current_contract_address(),
                &deposit,
            );
        }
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
            debt: 0,
            creditors: Vec::new(env),
            due_in: 0,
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
