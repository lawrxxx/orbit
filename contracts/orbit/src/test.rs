#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String,
};

const AMT: i128 = 10_0000000; // 10 USDC (7 dp)
const ROUND: u64 = 7 * 24 * 3600;
const START_BAL: i128 = 1_000_0000000;

struct T {
    env: Env,
    orbit: OrbitClient<'static>,
    token: TokenClient<'static>,
    users: std::vec::Vec<Address>,
}

fn setup(n: usize) -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    // Real USDC's issuer can freeze accounts; model that so transfer failures are testable.
    sac.issuer().set_flag(soroban_sdk::testutils::IssuerFlags::RevocableFlag);
    let admin = StellarAssetClient::new(&env, &sac.address());
    let token = TokenClient::new(&env, &sac.address());
    let id = env.register(Orbit, (sac.address(),));
    let orbit = OrbitClient::new(&env, &id);
    let mut users = std::vec::Vec::new();
    for _ in 0..n {
        let u = Address::generate(&env);
        admin.mint(&u, &START_BAL);
        users.push(u);
    }
    T {
        env,
        orbit,
        token,
        users,
    }
}

fn s(env: &Env, v: &str) -> String {
    String::from_str(env, v)
}

/// creates circle with users[0..n] joined and started
fn active(t: &T, n: usize) -> u32 {
    let id = t.orbit.create_circle(
        &t.users[0],
        &s(&t.env, "Lagos crew"),
        &s(&t.env, "ajo"),
        &AMT,
        &(n as u32),
        &1,
        &ROUND,
    );
    for u in &t.users[1..n] {
        t.orbit.join(&id, u);
    }
    t.orbit.start(&id, &t.users[0]);
    id
}

fn advance(t: &T, secs: u64) {
    let now = t.env.ledger().timestamp();
    t.env.ledger().set_timestamp(now + secs);
}

fn contract_bal(t: &T) -> i128 {
    t.token.balance(&t.orbit.address)
}

/// held must always equal what the contract actually holds (single circle)
fn assert_held(t: &T, id: u32) {
    assert_eq!(t.orbit.get_circle(&id).held, contract_bal(t));
}

#[test]
fn happy_path_full_cycle() {
    let t = setup(4);
    let id = active(&t, 4);
    assert_eq!(contract_bal(&t), AMT * 4); // collateral
    for round in 0..4u32 {
        for u in &t.users {
            t.orbit.contribute(&id, u, &round);
        }
        let r = t.orbit.get_round(&id, &round);
        assert_eq!(r.pot, AMT * 4);
        let before = t.token.balance(&t.users[round as usize]);
        let st = t.orbit.payout(&id);
        assert_eq!(t.token.balance(&t.users[round as usize]) - before, AMT * 4);
        assert_held(&t, id);
        if round < 3 {
            assert_eq!(st, Status::Active);
        } else {
            assert_eq!(st, Status::Completed);
        }
    }
    assert_eq!(t.orbit.close_circle(&id, &t.users[2]), Status::Closed);
    assert_eq!(contract_bal(&t), 0);
    for u in &t.users {
        assert_eq!(t.token.balance(u), START_BAL); // everyone whole
        let rep = t.orbit.get_reputation(u);
        assert_eq!(rep.circles_completed, 1);
        assert_eq!(rep.rounds_on_time, 4);
        assert_eq!(rep.strikes, 0);
        assert_eq!(rep.circles_joined, 1);
    }
}

#[test]
fn payout_order_is_join_order() {
    let t = setup(3);
    let id = active(&t, 3);
    let c = t.orbit.get_circle(&id);
    for i in 0..3 {
        assert_eq!(c.members.get(i).unwrap(), t.users[i as usize]);
        assert_eq!(t.orbit.get_member(&id, &t.users[i as usize]).position, i);
    }
    assert_eq!(t.orbit.get_round(&id, &0).recipient, t.users[0]);
}

#[test]
fn default_consumes_collateral_and_records_strike() {
    let t = setup(4);
    let id = active(&t, 4);
    let raj = t.users[3].clone();
    for u in &t.users[..3] {
        t.orbit.contribute(&id, u, &0);
    }
    // before deadline: not funded
    assert_eq!(
        t.orbit.try_payout(&id).err().unwrap().unwrap(),
        Error::NotFunded.into()
    );
    advance(&t, ROUND + 1);
    // late contribution rejected
    assert_eq!(
        t.orbit.try_contribute(&id, &raj, &0).err().unwrap().unwrap(),
        Error::DeadlinePassed.into()
    );
    let before = t.token.balance(&t.users[0]);
    assert_eq!(t.orbit.payout(&id), Status::Active);
    assert_eq!(t.token.balance(&t.users[0]) - before, AMT * 4);
    let m = t.orbit.get_member(&id, &raj);
    assert_eq!(m.collateral, 0);
    assert_eq!(m.strikes, 1);
    assert_eq!(t.orbit.get_reputation(&raj).strikes, 1);
    let r = t.orbit.get_round(&id, &0);
    assert_eq!(r.covered.len(), 1);
    assert!(r.paid_out);
    assert_held(&t, id);
}

#[test]
fn insufficient_collateral_blocks_payout_then_dissolves() {
    let t = setup(3);
    let id = active(&t, 3);
    let bad = t.users[2].clone();
    // round 0: bad misses, collateral covers
    t.orbit.contribute(&id, &t.users[0], &0);
    t.orbit.contribute(&id, &t.users[1], &0);
    advance(&t, ROUND + 1);
    t.orbit.payout(&id);
    // round 1: bad misses again, no collateral
    t.orbit.contribute(&id, &t.users[0], &1);
    t.orbit.contribute(&id, &t.users[1], &1);
    advance(&t, ROUND + 1);
    let u1_before = t.token.balance(&t.users[1]);
    assert_eq!(t.orbit.payout(&id), Status::Defaulted);
    assert_eq!(t.token.balance(&t.users[1]), u1_before); // nothing paid
    assert_eq!(t.orbit.get_reputation(&bad).strikes, 2);
    assert_eq!(t.orbit.get_round(&id, &1).uncovered.len(), 1);
    // payout now blocked
    assert_eq!(
        t.orbit.try_payout(&id).err().unwrap().unwrap(),
        Error::NotActive.into()
    );
    assert_held(&t, id);
    // dissolve: round-1 contributions + unused collateral returned
    assert_eq!(t.orbit.close_circle(&id, &t.users[0]), Status::Closed);
    assert_eq!(contract_bal(&t), 0);
    // consumed collateral is not refunded to the defaulter
    assert_eq!(t.orbit.get_member(&id, &bad).collateral, 0);
    // users[0] got round-0 pot (3*AMT) and paid 1 round + collateral back
    assert_eq!(t.token.balance(&t.users[0]), START_BAL - AMT + 3 * AMT);
    assert_eq!(t.token.balance(&t.users[1]), START_BAL - AMT);
    assert_eq!(t.token.balance(&bad), START_BAL - AMT);
    // no circles_completed for a dissolved circle
    assert_eq!(t.orbit.get_reputation(&t.users[0]).circles_completed, 0);
}

#[test]
fn no_double_payout() {
    let t = setup(3);
    let id = active(&t, 3);
    for u in &t.users {
        t.orbit.contribute(&id, u, &0);
    }
    t.orbit.payout(&id);
    // next round is unfunded and before deadline -> NotFunded
    assert_eq!(
        t.orbit.try_payout(&id).err().unwrap().unwrap(),
        Error::NotFunded.into()
    );
    assert_eq!(t.orbit.get_circle(&id).current_round, 1);
}

#[test]
fn no_double_contribution_or_wrong_round() {
    let t = setup(3);
    let id = active(&t, 3);
    t.orbit.contribute(&id, &t.users[0], &0);
    assert_eq!(
        t.orbit
            .try_contribute(&id, &t.users[0], &0)
            .err()
            .unwrap()
            .unwrap(),
        Error::AlreadyContributed.into()
    );
    assert_eq!(
        t.orbit
            .try_contribute(&id, &t.users[1], &1)
            .err()
            .unwrap()
            .unwrap(),
        Error::WrongRound.into()
    );
}

#[test]
fn outsider_cannot_contribute() {
    let t = setup(4);
    let id = active(&t, 3);
    assert_eq!(
        t.orbit
            .try_contribute(&id, &t.users[3], &0)
            .err()
            .unwrap()
            .unwrap(),
        Error::NotMember.into()
    );
}

#[test]
fn membership_rules() {
    let t = setup(5);
    let id = t.orbit.create_circle(
        &t.users[0],
        &s(&t.env, "Tanda"),
        &s(&t.env, "tanda"),
        &AMT,
        &3,
        &1,
        &ROUND,
    );
    assert_eq!(
        t.orbit.try_join(&id, &t.users[0]).err().unwrap().unwrap(),
        Error::AlreadyMember.into()
    );
    t.orbit.join(&id, &t.users[1]);
    // too few to start
    assert_eq!(
        t.orbit.try_start(&id, &t.users[0]).err().unwrap().unwrap(),
        Error::TooFewMembers.into()
    );
    t.orbit.join(&id, &t.users[2]);
    assert_eq!(
        t.orbit.try_join(&id, &t.users[3]).err().unwrap().unwrap(),
        Error::CircleFull.into()
    );
    // only creator starts
    assert_eq!(
        t.orbit.try_start(&id, &t.users[1]).err().unwrap().unwrap(),
        Error::NotCreator.into()
    );
    t.orbit.start(&id, &t.users[0]);
    assert_eq!(
        t.orbit.try_join(&id, &t.users[4]).err().unwrap().unwrap(),
        Error::NotForming.into()
    );
}

#[test]
fn invalid_params() {
    let t = setup(1);
    let u = &t.users[0];
    let e = &t.env;
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, "x"), &s(e, "ajo"), &0, &3, &1, &ROUND)
        .is_err());
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, "x"), &s(e, "ajo"), &AMT, &2, &1, &ROUND)
        .is_err());
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, "x"), &s(e, "ajo"), &AMT, &11, &1, &ROUND)
        .is_err());
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, "x"), &s(e, "ajo"), &AMT, &3, &1, &10)
        .is_err());
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, ""), &s(e, "ajo"), &AMT, &3, &1, &ROUND)
        .is_err());
    assert!(t
        .orbit
        .try_create_circle(u, &s(e, "x"), &s(e, "ajo"), &i128::MAX, &3, &1, &ROUND)
        .is_err());
}

#[test]
fn cancel_forming_refunds_collateral() {
    let t = setup(3);
    let id = t.orbit.create_circle(
        &t.users[0],
        &s(&t.env, "Hui"),
        &s(&t.env, "hui"),
        &AMT,
        &5,
        &1,
        &ROUND,
    );
    t.orbit.join(&id, &t.users[1]);
    assert_eq!(
        t.orbit
            .try_close_circle(&id, &t.users[1])
            .err()
            .unwrap()
            .unwrap(),
        Error::NotCreator.into()
    );
    assert_eq!(t.orbit.close_circle(&id, &t.users[0]), Status::Cancelled);
    assert_eq!(t.token.balance(&t.users[1]), START_BAL);
    assert_eq!(contract_bal(&t), 0);
}

#[test]
fn cannot_close_active_or_twice() {
    let t = setup(3);
    let id = active(&t, 3);
    assert_eq!(
        t.orbit
            .try_close_circle(&id, &t.users[0])
            .err()
            .unwrap()
            .unwrap(),
        Error::NotClosable.into()
    );
    for r in 0..3u32 {
        for u in &t.users {
            t.orbit.contribute(&id, u, &r);
        }
        t.orbit.payout(&id);
    }
    t.orbit.close_circle(&id, &t.users[0]);
    // second close: no double refund, no double reputation
    assert!(t.orbit.try_close_circle(&id, &t.users[0]).is_err());
    assert_eq!(t.orbit.get_reputation(&t.users[0]).circles_completed, 1);
}

#[test]
fn collateral_refund_excludes_consumed() {
    let t = setup(3);
    let id = active(&t, 3);
    // round 0: users[2] misses
    t.orbit.contribute(&id, &t.users[0], &0);
    t.orbit.contribute(&id, &t.users[1], &0);
    advance(&t, ROUND + 1);
    t.orbit.payout(&id);
    for r in 1..3u32 {
        for u in &t.users {
            t.orbit.contribute(&id, u, &r);
        }
        t.orbit.payout(&id);
        assert_held(&t, id);
    }
    t.orbit.close_circle(&id, &t.users[0]);
    assert_eq!(contract_bal(&t), 0);
    // users[2] paid 2 rounds + lost collateral, got pot of 3 → net +0
    assert_eq!(t.token.balance(&t.users[2]), START_BAL);
    // users[0]: paid 3, got 3 → net 0 ; but round0 pot included u2's collateral
    assert_eq!(t.token.balance(&t.users[0]), START_BAL);
    assert_eq!(t.orbit.get_member(&id, &t.users[2]).refunded, true);
    let rep = t.orbit.get_reputation(&t.users[2]);
    assert_eq!((rep.strikes, rep.rounds_on_time, rep.circles_completed), (1, 2, 1));
}

#[test]
fn circles_are_isolated_and_reputation_shared() {
    let t = setup(4);
    let a = active(&t, 3);
    let b = t.orbit.create_circle(
        &t.users[1],
        &s(&t.env, "Chit"),
        &s(&t.env, "chit fund"),
        &(AMT * 2),
        &3,
        &1,
        &ROUND,
    );
    t.orbit.join(&b, &t.users[2]);
    t.orbit.join(&b, &t.users[3]);
    t.orbit.start(&b, &t.users[1]);
    for u in &t.users[..3] {
        t.orbit.contribute(&a, u, &0);
    }
    t.orbit.payout(&a);
    let ca = t.orbit.get_circle(&a);
    let cb = t.orbit.get_circle(&b);
    assert_eq!(ca.held, AMT * 3);
    assert_eq!(cb.held, AMT * 2 * 3);
    assert_eq!(contract_bal(&t), ca.held + cb.held);
    // circle b can't be paid out from circle a's money
    assert!(t.orbit.try_payout(&b).is_err());
    assert_eq!(t.orbit.get_reputation(&t.users[1]).circles_joined, 2);
    assert_eq!(t.orbit.circle_count(), 2);
}

#[test]
fn auth_is_required_for_member_actions() {
    let t = setup(3);
    let id = active(&t, 3);
    t.orbit.contribute(&id, &t.users[1], &0);
    let auths = t.env.auths();
    assert_eq!(auths[0].0, t.users[1]);
}

#[test]
#[should_panic]
fn contribute_without_auth_fails() {
    let t = setup(3);
    let id = active(&t, 3);
    t.env.set_auths(&[]);
    let env2 = t.env.clone();
    // clear mocked auths: a fresh client call without auth must fail
    env2.set_auths(&[]);
    let c = OrbitClient::new(&env2, &t.orbit.address);
    c.contribute(&id, &t.users[1], &0);
}

#[test]
fn payout_can_be_triggered_by_anyone() {
    let t = setup(3);
    let id = active(&t, 3);
    for u in &t.users {
        t.orbit.contribute(&id, u, &0);
    }
    t.orbit.payout(&id);
    // payout takes no address & requires no auth
    assert!(t.env.auths().is_empty());
}
