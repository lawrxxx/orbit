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
    fn orbit_with(&self, n: usize, deposit_rounds: u32) -> u32 {
        let e = &self.env;
        let id = self.orbit.create_circle(
            &self.u[0],
            &String::from_str(e, "Orbit"),
            &String::from_str(e, "orbit"),
            &A,
            &(n as u32),
            &deposit_rounds,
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

// ---------------------------------------------------------------- collateral model

/// F-01. With a one-payment deposit, the first recipient can take the payout and
/// stop paying. Their gain is exactly (n - 2) payments, paid by members still waiting.
/// This is the documented bound of the "1 payment" option, not a bug in accounting.
#[test]
fn f01_one_payment_deposit_loss_is_bounded_and_exact() {
    let n = 10;
    let w = world(n);
    let id = w.orbit_with(n, 1);
    assert_eq!(w.round(id, 0, &all_but(n, &[])), Status::Active);
    assert_eq!(w.round(id, 1, &all_but(n, &[0])), Status::Active); // deposit covers
    assert_eq!(w.round(id, 2, &all_but(n, &[0])), Status::Defaulted);
    w.orbit.close_circle(&id, &w.u[5]);
    w.check(id);
    assert_eq!(w.net(0), (n as i128 - 2) * A);
    let losers: i128 = (2..n).map(|i| w.net(i)).sum();
    assert_eq!(losers, -2 * (n as i128 - 2) * A);
}

/// F-01 fix. With full protection (deposit = n - 1 payments) the same attacker
/// gains nothing and every honest member ends exactly even.
#[test]
fn f01_full_deposit_makes_early_default_harmless() {
    let n = 10;
    let w = world(n);
    let id = w.orbit_with(n, (n - 1) as u32);
    w.round(id, 0, &all_but(n, &[]));
    for r in 1..n as u32 {
        assert_eq!(w.round(id, r, &all_but(n, &[0])), if r as usize == n - 1 { Status::Completed } else { Status::Active });
    }
    w.orbit.close_circle(&id, &w.u[3]);
    w.check(id);
    for i in 0..n {
        assert_eq!(w.net(i), 0, "member {i} should end even");
    }
    let m0 = w.orbit.get_member(&id, &w.u[0]);
    assert_eq!(m0.strikes, (n - 1) as u32);
    assert_eq!(w.orbit.get_reputation(&w.u[0]).strikes, (n - 1) as u32);
}

/// Half protection: loss is capped at (n - 1 - deposit_rounds) payments.
#[test]
fn f01_partial_deposit_caps_loss() {
    let n = 6;
    let w = world(n);
    let d = 3;
    let id = w.orbit_with(n, d);
    w.round(id, 0, &all_but(n, &[]));
    let mut r = 1;
    loop {
        let s = w.round(id, r, &all_but(n, &[0]));
        if s == Status::Defaulted {
            break;
        }
        r += 1;
    }
    assert_eq!(r, d + 1, "defaults on the first miss after the deposit runs out");
    w.orbit.close_circle(&id, &w.u[1]);
    w.check(id);
    assert_eq!(w.net(0), (n as i128 - 1 - d as i128) * A);
}

#[test]
fn repeated_misses_consume_one_payment_each() {
    let n = 4;
    let w = world(n);
    let id = w.orbit_with(n, 3);
    for r in 0..3u32 {
        w.round(id, r, &all_but(n, &[3]));
        let m = w.orbit.get_member(&id, &w.u[3]);
        assert_eq!(m.collateral, (3 - (r as i128 + 1)) * A);
        assert_eq!(m.strikes, r + 1);
    }
    // last round: member 3 is the recipient with no deposit left and misses again.
    // Their own missed payment is taken from their payout, so the orbit still completes.
    assert_eq!(w.round(id, 3, &all_but(n, &[3])), Status::Completed);
    assert_eq!(w.orbit.get_member(&id, &w.u[3]).strikes, 4);
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    for i in 0..3 {
        assert_eq!(w.net(i), 0, "members who paid every round end even");
    }
}

#[test]
fn several_members_miss_in_same_round() {
    let n = 5;
    let w = world(n);
    let id = w.orbit_with(n, 2);
    assert_eq!(w.round(id, 0, &all_but(n, &[1, 2, 4])), Status::Active);
    let rd = w.orbit.get_round(&id, &0);
    assert_eq!(rd.covered.len(), 3);
    assert!(rd.paid_out);
    for i in [1, 2, 4] {
        assert_eq!(w.orbit.get_member(&id, &w.u[i]).collateral, A);
    }
}

#[test]
fn last_recipient_missing_own_round_is_covered() {
    let n = 3;
    let w = world(n);
    let id = w.orbit_with(n, 1);
    w.round(id, 0, &all_but(n, &[]));
    w.round(id, 1, &all_but(n, &[]));
    assert_eq!(w.round(id, 2, &all_but(n, &[2])), Status::Completed);
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    assert_eq!(w.net(2), 0); // paid 2 + deposit, received 3 payments
}

#[test]
fn defaulted_orbit_refunds_current_round_once() {
    let n = 3;
    let w = world(n);
    let id = w.orbit_with(n, 1);
    w.round(id, 0, &all_but(n, &[2]));
    assert_eq!(w.round(id, 1, &all_but(n, &[2])), Status::Defaulted);
    // default can't be processed twice
    assert!(w.orbit.try_payout(&id).is_err());
    w.orbit.close_circle(&id, &w.u[1]);
    w.check(id);
    assert!(w.orbit.try_close_circle(&id, &w.u[1]).is_err());
    let before: SVec<i128> = (0..n).map(|i| w.net(i)).collect();
    assert!(w.orbit.try_close_circle(&id, &w.u[0]).is_err());
    let after: SVec<i128> = (0..n).map(|i| w.net(i)).collect();
    assert_eq!(before, after, "no second refund");
}

// ---------------------------------------------------------------- payout enforcement

#[test]
fn payout_rules() {
    let n = 3;
    let w = world(n);
    let id = w.orbit_with(n, 1);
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
    let id = w.orbit_with(n, 1);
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
    let id = w.orbit_with(n, 1);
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
    let id = w.orbit_with(n, 1);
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
    let id = w.orbit_with(n, 2);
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
    let id = w.orbit_with(n, 2);
    for r in 0..3 {
        w.round(id, r, &all_but(n, &[]));
    }
    w.sac.set_authorized(&w.u[2], &false);
    w.orbit.close_circle(&id, &w.u[0]);
    w.check(id);
    assert_eq!(w.net(0), 0);
    assert_eq!(w.orbit.get_member(&id, &w.u[2]).owed, 2 * A);
    // claim while still frozen fails and changes nothing
    assert!(w.orbit.try_claim(&id, &w.u[2]).is_err());
    assert_eq!(w.orbit.get_member(&id, &w.u[2]).owed, 2 * A);
    w.check(id);
}

#[test]
fn outsider_cannot_claim() {
    let w = world(4);
    let id = w.orbit_with(3, 1);
    assert!(w.orbit.try_claim(&id, &w.u[3]).is_err());
}

// ---------------------------------------------------------------- forming / leaving

/// F-04. A member used to be stuck if the creator never started or cancelled.
#[test]
fn f04_member_can_leave_before_start() {
    let w = world(4);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &4, &2, &R);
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
    w.orbit.join(&id, &w.u[1]);
    assert_eq!(w.orbit.get_member(&id, &w.u[1]).position, 3);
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
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &(MIN_AMOUNT - 1), &3, &1, &R).unwrap_err().unwrap(), Error::InvalidAmount.into());
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &A, &3, &0, &R).unwrap_err().unwrap(), Error::InvalidDeposit.into());
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &A, &3, &3, &R).unwrap_err().unwrap(), Error::InvalidDeposit.into());
    assert_eq!(w.orbit.try_create_circle(&w.u[0], &n(), &t(), &(i128::MAX / 2), &10, &9, &R).unwrap_err().unwrap(), Error::Overflow.into());
    w.orbit.create_circle(&w.u[0], &n(), &t(), &MIN_AMOUNT, &3, &2, &R);
}

// ---------------------------------------------------------------- authorization

#[test]
fn every_money_action_requires_the_members_signature() {
    let w = world(3);
    let e = &w.env;
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &3, &1, &R);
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
    let id = w.orbit.create_circle(&w.u[0], &String::from_str(e, "O"), &String::from_str(e, "orbit"), &A, &3, &1, &R);
    w.orbit.join(&id, &w.u[1]);
    w.orbit.join(&id, &w.u[2]);
    assert_eq!(w.orbit.try_start(&id, &w.u[1]).unwrap_err().unwrap(), Error::NotCreator.into());
    assert_eq!(w.orbit.try_close_circle(&id, &w.u[1]).unwrap_err().unwrap(), Error::NotCreator.into());
}

// ---------------------------------------------------------------- randomized invariants

/// Hundreds of random orbits with random misses and freezes. After every
/// operation: held == balance and total tokens are conserved. Honest members
/// (who never miss) never end below zero when the deposit is full protection.
#[test]
fn randomized_accounting_invariants() {
    let mut seed: u64 = 0x9E3779B97F4A7C15;
    let mut rnd = |m: u64| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed % m
    };
    for _case in 0..120 {
        let n = 3 + rnd(4) as usize;
        let w = world(n);
        let d = 1 + rnd((n - 1) as u64) as u32;
        let id = w.orbit_with(n, d);
        let mut liar: SVec<bool> = (0..n).map(|_| rnd(4) == 0).collect();
        let mut r = 0u32;
        let _ = &r;
        loop {
            let payers: SVec<usize> = (0..n).filter(|&i| !(liar[i] && rnd(2) == 0)).collect();
            if rnd(10) == 0 {
                let who = rnd(n as u64) as usize;
                w.sac.set_authorized(&w.u[who], &false);
                liar[who] = true; // a frozen member can't pay, so they count as missing
            }
            for &i in &payers {
                if w.orbit.try_contribute(&id, &w.u[i], &r).is_err() {
                    // frozen accounts can't pay; that's a miss
                }
            }
            if w.orbit.try_payout(&id).is_err() {
                w.past_deadline(id);
                w.orbit.payout(&id);
            }
            w.check(id);
            let c = w.orbit.get_circle(&id);
            if c.status != Status::Active {
                break;
            }
            r += 1;
        }
        w.orbit.close_circle(&id, &w.u[0]);
        w.check(id);
        for i in 0..n {
            w.sac.set_authorized(&w.u[i], &true);
            if w.orbit.get_member(&id, &w.u[i]).owed > 0 {
                w.orbit.claim(&id, &w.u[i]);
            }
        }
        w.check(id);
        assert_eq!(w.orbit.get_circle(&id).held, 0, "everything is paid out or refunded");
        if d as usize == n - 1 {
            for i in 0..n {
                if !liar[i] {
                    assert!(w.net(i) >= 0, "honest member {i} lost money with full protection: n={n} liar={liar:?} nets={:?} status={:?} r={r}", (0..n).map(|j| w.net(j)).collect::<SVec<_>>(), w.orbit.get_circle(&id).status);
                }
            }
        }
    }
}

/// F-01 worst case for one member. With any deposit below full protection, a
/// defaulter positioned so their deposit runs out in the last round makes the
/// last member lose every payment they made: (n - 1) payments.
#[test]
fn f01_partial_deposit_worst_case_for_last_member() {
    let n = 5;
    let w = world(n);
    let d = (n - 2) as u32; // largest deposit short of full protection
    let id = w.orbit_with(n, d);
    // attacker = position 0: paid out in round 0, then stops paying
    w.round(id, 0, &all_but(n, &[]));
    let mut r = 1;
    while w.round(id, r, &all_but(n, &[0])) == Status::Active {
        r += 1;
    }
    assert_eq!(r as usize, n - 1, "default lands on the last member's round");
    w.orbit.close_circle(&id, &w.u[1]);
    w.check(id);
    assert_eq!(w.net(n - 1), -((n as i128 - 1) * A));
    assert_eq!(w.net(0), (n as i128 - 1 - d as i128) * A);
}
