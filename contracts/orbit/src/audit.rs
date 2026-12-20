//! Adversarial test suite. Each test is an attack or failure scenario from
//! SECURITY_AUDIT.md. Every test checks that the contract's `held` counter
//! equals its real token balance, and that no tokens are created or lost.
#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String,
};
use std::vec::Vec as SVec;

const A: i128 = 10_0000000; // 10 USDC
const R: u64 = 7 * 24 * 3600;
const BAL: i128 = 10_000_0000000;

struct W {
    env: Env,
    orbit: OrbitClient<'static>,
    token: TokenClient<'static>,
    sac: StellarAssetClient<'static>,
    u: SVec<Address>,
}

fn world(n: usize) -> W {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let admin = StellarAssetClient::new(&env, &sac.address());
    let token = TokenClient::new(&env, &sac.address());
    let orbit = OrbitClient::new(&env, &env.register(Orbit, (sac.address(),)));
    let u: SVec<Address> = (0..n)
        .map(|_| {
            let a = Address::generate(&env);
            admin.mint(&a, &BAL);
            a
        })
        .collect();
    W { env, orbit, token, sac: admin, u }
}

impl W {
    fn orbit(&self, n: usize) -> u32 {
        let e = &self.env;
        let id = self.orbit.create_circle(
            &self.u[0],
            &String::from_str(e, "Orbit"),
            &String::from_str(e, "orbit"),
            &A,
            &(n as u32),
            &R,
        );
        for m in &self.u[1..n] {
            self.orbit.join(&id, m);
        }
        self.orbit.start(&id, &self.u[0]);
        id
    }
    fn later(&self, secs: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + secs);
    }
    fn past_deadline(&self, id: u32) {
        let d = self.orbit.get_circle(&id).round_deadline;
        self.env.ledger().set_timestamp(d + 1);
    }
    fn net(&self, i: usize) -> i128 {
        self.token.balance(&self.u[i]) - BAL
    }
    /// Invariants: held == real balance; total supply across users + contract is conserved.
    fn check(&self, id: u32) {
        let bal = self.token.balance(&self.orbit.address);
        assert_eq!(self.orbit.get_circle(&id).held, bal, "held != token balance");
        let total: i128 = self.u.iter().map(|a| self.token.balance(a)).sum::<i128>() + bal;
        assert_eq!(total, BAL * self.u.len() as i128, "tokens created or destroyed");
    }
    /// Round `r`: everyone in `payers` contributes, then payout after the deadline if needed.
    fn round(&self, id: u32, r: u32, payers: &[usize]) -> Status {
        for &i in payers {
            self.orbit.contribute(&id, &self.u[i], &r);
        }
        let c = self.orbit.get_circle(&id);
        if payers.len() < c.members.len() as usize {
            self.past_deadline(id);
        }
        let s = self.orbit.payout(&id);
        self.check(id);
        s
    }
}

fn all_but(n: usize, skip: &[usize]) -> SVec<usize> {
    (0..n).filter(|i| !skip.contains(i)).collect()
}

// ---------------------------------------------------------------- position-priced deposits

fn collateral(w: &W, id: u32, i: usize) -> i128 {
    w.orbit.get_member(&id, &w.u[i]).collateral
}

/// The member at position r of n locks (n - 1 - r) payments. Last in line locks nothing.
#[test]
fn deposits_are_priced_by_position() {
    let n = 4;
    let w = world(n);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &4, &R);
    for i in 1..n {
        w.orbit.join(&id, &w.u[i]);
    }
    for i in 0..n {
        assert_eq!(collateral(&w, id, i), (n as i128 - 1 - i as i128) * A);
    }
    w.check(id);
    assert_eq!(w.token.balance(&w.orbit.address), 6 * A);
}

/// Deposits are sized for the seat count at join, then trimmed at start to the real size.
#[test]
fn start_trims_deposits_to_actual_size() {
    let w = world(3);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &6, &R);
    w.orbit.join(&id, &w.u[1]);
    w.orbit.join(&id, &w.u[2]);
    assert_eq!(collateral(&w, id, 0), 5 * A);
    w.orbit.start(&id, &w.u[0]);
    w.check(id);
    assert_eq!(collateral(&w, id, 0), 2 * A);
    assert_eq!(collateral(&w, id, 1), A);
    assert_eq!(collateral(&w, id, 2), 0);
    assert_eq!(w.net(0), -2 * A);
    assert_eq!(w.net(2), 0);
}

/// F-01, solved by design. The first recipient takes the pot and stops paying.
/// Their deposit pays every later round, so nobody else loses anything.
#[test]
fn f01_early_recipient_who_stops_paying_takes_nothing() {
    for n in 3..=6usize {
        let w = world(n);
        let id = w.orbit(n);
        w.round(id, 0, &all_but(n, &[]));
        for r in 1..n as u32 {
            let s = w.round(id, r, &all_but(n, &[0]));
            assert_eq!(s, if r as usize == n - 1 { Status::Completed } else { Status::Active });
        }
        w.orbit.close_circle(&id, &w.u[1]);
        w.check(id);
        for i in 0..n {
            assert_eq!(w.net(i), 0, "n={n} member {i}");
        }
        assert_eq!(w.orbit.get_reputation(&w.u[0]).strikes, n as u32 - 1);
    }
}

/// A miss before your payout becomes an IOU to that round's recipient,
/// repaid from your own payout. The orbit never pauses.
#[test]
fn miss_before_payout_becomes_iou_repaid_from_own_payout() {
    let n = 4;
    let w = world(n);
    let id = w.orbit(n);
    let before = w.token.balance(&w.u[0]);
    assert_eq!(w.round(id, 0, &all_but(n, &[3])), Status::Active);
    assert_eq!(w.token.balance(&w.u[0]) - before, 2 * A); // pot of 3, minus own payment
    assert_eq!(w.orbit.get_round(&id, &0).deferred.len(), 1);
    w.round(id, 1, &all_but(n, &[3]));
    let m = w.orbit.get_member(&id, &w.u[3]);
    assert_eq!((m.debt, m.creditors.len(), m.strikes), (2 * A, 2, 2));
    assert_eq!(w.orbit.get_member(&id, &w.u[0]).due_in, A);
    assert_eq!(w.orbit.get_member(&id, &w.u[1]).due_in, A);
    w.round(id, 2, &all_but(n, &[]));
    let before = w.token.balance(&w.u[3]);
    assert_eq!(w.round(id, 3, &all_but(n, &[])), Status::Completed);
    assert_eq!(w.token.balance(&w.u[3]) - before, A); // pot 4, minus 2 owed, minus own payment
    let m = w.orbit.get_member(&id, &w.u[3]);
    assert_eq!((m.debt, m.creditors.len()), (0, 0));
    for i in 0..n {
        assert_eq!(w.orbit.get_member(&id, &w.u[i]).due_in, 0);
    }
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    for i in 0..n {
        assert_eq!(w.net(i), 0);
    }
}

#[test]
fn several_members_miss_in_same_round() {
    let n = 5;
    let w = world(n);
    let id = w.orbit(n);
    w.round(id, 0, &all_but(n, &[]));
    // u0 already paid out (deposit covers), u2 and u4 have not (IOUs to u1)
    assert_eq!(w.round(id, 1, &all_but(n, &[0, 2, 4])), Status::Active);
    let rd = w.orbit.get_round(&id, &1);
    assert_eq!((rd.covered.len(), rd.deferred.len()), (1, 2));
    assert_eq!(w.orbit.get_member(&id, &w.u[1]).due_in, 2 * A);
    for r in 2..n as u32 {
        w.round(id, r, &all_but(n, &[]));
    }
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    for i in 0..n {
        assert_eq!(w.net(i), 0);
    }
}

/// A recipient who misses their own round just receives one payment less.
#[test]
fn recipient_missing_own_round_gets_one_less() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    w.round(id, 0, &all_but(n, &[]));
    w.round(id, 1, &all_but(n, &[]));
    let before = w.token.balance(&w.u[2]);
    assert_eq!(w.round(id, 2, &all_but(n, &[2])), Status::Completed);
    assert_eq!(w.token.balance(&w.u[2]) - before, 2 * A);
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    for i in 0..n {
        assert_eq!(w.net(i), 0);
    }
}

/// Nobody pays at all: the orbit still completes and nobody gains or loses.
#[test]
fn nobody_pays_still_completes_with_no_loss() {
    let n = 4;
    let w = world(n);
    let id = w.orbit(n);
    for r in 0..n as u32 {
        w.round(id, r, &[]);
    }
    assert_eq!(w.orbit.get_circle(&id).status, Status::Completed);
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    for i in 0..n {
        assert_eq!(w.net(i), 0);
    }
}


// ---------------------------------------------------------------- payout enforcement

#[test]
fn payout_rules() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    // before deadline, unfunded -> refused
    w.orbit.contribute(&id, &w.u[0], &0);
    assert_eq!(w.orbit.try_payout(&id).unwrap_err().unwrap(), Error::NotFunded.into());
    // contributing to a future round or twice -> refused
    assert!(w.orbit.try_contribute(&id, &w.u[1], &1).is_err());
    assert!(w.orbit.try_contribute(&id, &w.u[0], &0).is_err());
    w.orbit.contribute(&id, &w.u[1], &0);
    w.orbit.contribute(&id, &w.u[2], &0);
    let before = w.token.balance(&w.u[0]);
    w.orbit.payout(&id);
    // recipient is exactly position 0, amount exactly n * A
    assert_eq!(w.token.balance(&w.u[0]) - before, n as i128 * A);
    // repeated payout for the new round is refused until funded/deadline
    assert!(w.orbit.try_payout(&id).is_err());
    // paying after the deadline is refused
    w.past_deadline(id);
    assert_eq!(w.orbit.try_contribute(&id, &w.u[0], &1).unwrap_err().unwrap(), Error::DeadlinePassed.into());
    w.check(id);
}

#[test]
fn completed_orbit_cannot_pay_out_again() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    for r in 0..3 {
        w.round(id, r, &all_but(n, &[]));
    }
    assert!(w.orbit.try_payout(&id).is_err());
    w.orbit.close_circle(&id, &w.u[0]);
    assert!(w.orbit.try_payout(&id).is_err());
    for i in 0..n {
        assert_eq!(w.net(i), 0);
        assert_eq!(w.orbit.get_reputation(&w.u[i]).circles_completed, 1);
    }
}

/// F-03. A late payout call used to leave the next round only seconds to pay.
#[test]
fn f03_late_payout_still_gives_a_full_round() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    for i in 0..n {
        w.orbit.contribute(&id, &w.u[i], &0);
    }
    w.later(2 * R - 1);
    w.orbit.payout(&id);
    let c = w.orbit.get_circle(&id);
    assert!(c.round_deadline - w.env.ledger().timestamp() >= R);
}

#[test]
fn on_time_payout_keeps_schedule() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    let d0 = w.orbit.get_circle(&id).round_deadline;
    w.round(id, 0, &all_but(n, &[]));
    assert_eq!(w.orbit.get_circle(&id).round_deadline, d0 + R);
}

// ---------------------------------------------------------------- failed transfers

/// F-02. A recipient whose account can't receive (frozen by the issuer, or
/// trustline removed) used to revert every payout, locking all funds forever.
#[test]
fn f02_frozen_recipient_cannot_lock_the_orbit() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    for i in 0..n {
        w.orbit.contribute(&id, &w.u[i], &0);
    }
    w.sac.set_authorized(&w.u[0], &false);
    assert_eq!(w.orbit.payout(&id), Status::Active);
    w.check(id);
    assert_eq!(w.orbit.get_member(&id, &w.u[0]).owed, n as i128 * A);
    // the rest of the orbit carries on (u0's deposit covers their missed payments)
    w.round(id, 1, &[1, 2]);
    w.round(id, 2, &[1, 2]);
    w.orbit.close_circle(&id, &w.u[1]);
    w.check(id);
    assert_eq!(w.net(1), 0);
    assert_eq!(w.net(2), 0);
    // once unfrozen, u0 claims exactly once
    w.sac.set_authorized(&w.u[0], &true);
    let got = w.orbit.claim(&id, &w.u[0]);
    assert_eq!(got, n as i128 * A);
    assert_eq!(w.orbit.try_claim(&id, &w.u[0]).unwrap_err().unwrap(), Error::NothingOwed.into());
    w.check(id);
    assert_eq!(w.orbit.get_circle(&id).held, 0);
}

#[test]
fn f02_frozen_member_cannot_block_refunds() {
    let n = 3;
    let w = world(n);
    let id = w.orbit(n);
    for r in 0..3 {
        w.round(id, r, &all_but(n, &[]));
    }
    w.sac.set_authorized(&w.u[0], &false);
    w.orbit.close_circle(&id, &w.u[1]);
    w.check(id);
    assert_eq!(w.net(1), 0);
    assert_eq!(w.orbit.get_member(&id, &w.u[0]).owed, 2 * A);
    // claim while still frozen fails and changes nothing
    assert!(w.orbit.try_claim(&id, &w.u[0]).is_err());
    assert_eq!(w.orbit.get_member(&id, &w.u[0]).owed, 2 * A);
    w.check(id);
}

#[test]
fn outsider_cannot_claim() {
    let w = world(4);
    let id = w.orbit(3);
    assert!(w.orbit.try_claim(&id, &w.u[3]).is_err());
}

// ---------------------------------------------------------------- forming / leaving

/// F-04. A member used to be stuck if the creator never started or cancelled.
#[test]
fn f04_member_can_leave_before_start() {
    let w = world(4);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &4, &R);
    w.orbit.join(&id, &w.u[1]);
    w.orbit.join(&id, &w.u[2]);
    w.orbit.join(&id, &w.u[3]);
    w.orbit.leave(&id, &w.u[1]);
    w.check(id);
    assert_eq!(w.net(1), 0);
    let c = w.orbit.get_circle(&id);
    assert_eq!(c.members.len(), 3);
    assert_eq!(w.orbit.get_member(&id, &w.u[2]).position, 1);
    assert_eq!(w.orbit.get_member(&id, &w.u[3]).position, 2);
    assert_eq!(w.orbit.get_reputation(&w.u[1]).circles_joined, 0);
    // can't leave twice, creator can't leave, can rejoin at the back
    assert!(w.orbit.try_leave(&id, &w.u[1]).is_err());
    assert!(w.orbit.try_leave(&id, &w.u[0]).is_err());
    // leaving closes the seat, so every deposit still matches its position
    assert_eq!(c.max_members, 3);
    assert_eq!(w.orbit.try_join(&id, &w.u[1]).unwrap_err().unwrap(), Error::CircleFull.into());
    w.orbit.start(&id, &w.u[0]);
    // no leaving once running
    assert!(w.orbit.try_leave(&id, &w.u[2]).is_err());
    w.check(id);
}

// ---------------------------------------------------------------- parameters

#[test]
fn f05_parameter_bounds() {
    let w = world(1);
    let e = &w.env;
    let n = || String::from_str(e, "O");
    let t = || String::from_str(e, "orbit");
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &(MIN_AMOUNT - 1), &3, &R).unwrap_err().unwrap(), Error::InvalidAmount.into());
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &(i128::MAX / 2), &10, &R).unwrap_err().unwrap(), Error::Overflow.into());
    w.orbit.create_circle(&w.u[0], &n(), &t(), &MIN_AMOUNT, &3, &R);
}

// ---------------------------------------------------------------- authorization

#[test]
fn every_money_action_requires_the_members_signature() {
    let w = world(3);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &4, &R);
    let check = |who: &Address| {
        let a = w.env.auths();
        assert!(a.iter().any(|(addr, _)| addr == who), "expected {who:?} to sign");
    };
    check(&w.u[0]);
    w.orbit.join(&id, &w.u[1]);
    check(&w.u[1]);
    w.orbit.leave(&id, &w.u[1]);
    check(&w.u[1]);
    w.orbit.join(&id, &w.u[1]);
    w.orbit.join(&id, &w.u[2]);
    w.orbit.start(&id, &w.u[0]);
    check(&w.u[0]);
    w.orbit.contribute(&id, &w.u[2], &0);
    check(&w.u[2]);
}

#[test]
fn start_and_cancel_are_creator_only() {
    let w = world(3);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &3, &R);
    w.orbit.join(&id, &w.u[1]);
    w.orbit.join(&id, &w.u[2]);
    assert_eq!(w.orbit.try_start(&id, &w.u[1]).unwrap_err().unwrap(), Error::NotCreator.into());
    assert_eq!(w.orbit.try_close_circle(&id, &w.u[1]).unwrap_err().unwrap(), Error::NotCreator.into());
}

// ---------------------------------------------------------------- randomized invariants

/// Hundreds of random orbits: random seat counts (trimmed at start), random
/// misses and frozen accounts. After every operation held == real balance and
/// tokens are conserved. Every orbit completes. After close and claims the
/// contract holds nothing, every IOU is repaid, members who paid every round
/// end exactly even, and nobody who missed ends ahead.
#[test]
fn randomized_accounting_invariants() {
    let mut seed: u64 = 0x9E3779B97F4A7C15;
    let mut rnd = |m: u64| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed % m
    };
    for _case in 0..200 {
        let n = 3 + rnd(5) as usize;
        let w = world(n);
        let seats = (n + rnd(3) as usize).min(10);
        let e = &w.env;
        let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &(seats as u32), &R);
        for i in 1..n {
            w.orbit.join(&id, &w.u[i]);
        }
        w.check(id);
        w.orbit.start(&id, &w.u[0]);
        w.check(id);
        let mut liar: SVec<bool> = (0..n).map(|_| rnd(3) == 0).collect();
        let mut r = 0u32;
        loop {
            if rnd(10) == 0 {
                let who = rnd(n as u64) as usize;
                w.sac.set_authorized(&w.u[who], &false);
                liar[who] = true;
            }
            for i in 0..n {
                if !(liar[i] && rnd(2) == 0) {
                    let _ = w.orbit.try_contribute(&id, &w.u[i], &r);
                }
            }
            if w.orbit.try_payout(&id).is_err() {
                w.past_deadline(id);
                w.orbit.payout(&id);
            }
            w.check(id);
            let c = w.orbit.get_circle(&id);
            if c.status == Status::Completed {
                break;
            }
            assert_eq!(c.status, Status::Active);
            r += 1;
        }
        assert_eq!(r as usize, n - 1, "every round ran");
        w.orbit.close_circle(&id, &w.u[0]);
        w.check(id);
        for i in 0..n {
            w.sac.set_authorized(&w.u[i], &true);
            if w.orbit.get_member(&id, &w.u[i]).owed > 0 {
                w.orbit.claim(&id, &w.u[i]);
            }
            let m = w.orbit.get_member(&id, &w.u[i]);
            assert_eq!((m.debt, m.due_in, m.owed), (0, 0, 0));
        }
        w.check(id);
        assert_eq!(w.orbit.get_circle(&id).held, 0, "everything is paid out or refunded");
        let nets: SVec<i128> = (0..n).map(|j| w.net(j)).collect();
        for i in 0..n {
            if liar[i] {
                assert!(nets[i] <= 0, "member who missed gained: {nets:?} liar={liar:?}");
            } else {
                assert_eq!(nets[i], 0, "honest member {i} not even: {nets:?} liar={liar:?}");
            }
        }
    }
}
