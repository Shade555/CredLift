import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_SEED_BUNDLES } from "@/lib/db/seed-data";
import { generateActionDrafts } from "@/lib/scoring/actions-generator";
import {
  analyzeProfile,
  simulateProfile,
  utilizationToScore,
} from "@/lib/scoring/engine";
import {
  calculateEmi,
  calculateLoanRefinanceSavings,
} from "@/lib/scoring/loan-savings";
import { optimizeCardPayoff } from "@/lib/scoring/payoff-optimizer";
import type { CreditAccount, CreditProfile } from "@/lib/types";
import {
  accountInputSchema,
  loanSavingsSchema,
  simulateSchema,
} from "@/lib/validators";

function makeBaseProfile(overrides: Partial<CreditProfile> = {}): CreditProfile {
  return {
    id: "test-prof",
    slug: "test-prof",
    name: "Test User",
    personaLabel: "Test",
    city: "Mumbai",
    summary: "",
    monthlyIncome: 100000,
    targetScore: 780,
    isNewToCredit: false,
    hardInquiries6m: 0,
    hasSettledAccount: false,
    hasWrittenOffAccount: false,
    cleanEmiStreakMonths: 24,
    isDemo: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeCard(overrides: Partial<CreditAccount> = {}): CreditAccount {
  return {
    id: "test-card",
    profileId: "test-prof",
    lender: "HDFC Bank",
    accountName: "Test Card",
    accountType: "credit_card",
    isSecured: false,
    creditLimit: 100000,
    currentBalance: 10000,
    interestRate: 40,
    emiAmount: 0,
    remainingTenureMonths: 0,
    openedDate: "2021-01-01",
    statementDay: 15,
    missedPayments12m: 0,
    maxDpd12m: 0,
    status: "active",
    ...overrides,
  };
}

/* ==================== 1. Utilization Curve & Monotonicity ==================== */

test("utilization curve is optimal in 1-10% and strictly decreasing through 100%+", () => {
  assert.equal(utilizationToScore(1), 100);
  assert.equal(utilizationToScore(10), 100);
  assert.ok(utilizationToScore(0) < utilizationToScore(5));
  const samples = [10, 20, 30, 40, 50, 65, 75, 90, 100, 120];
  for (let i = 1; i < samples.length; i++) {
    assert.ok(
      utilizationToScore(samples[i]) < utilizationToScore(samples[i - 1]),
      `Expected score(${samples[i]}) < score(${samples[i - 1]})`,
    );
  }
});

test("utilization curve clamps negative and extreme over-limit inputs safely", () => {
  assert.equal(utilizationToScore(-25), utilizationToScore(0));
  assert.ok(utilizationToScore(500) >= 5 && utilizationToScore(500) <= 14);
});

/* ==================== 2. Scoring Engine Bounds & Edge Cases ==================== */

test("all seeded Indian personas stay bounded within 300-900 and reflect distinct risk tiers", () => {
  const scores = new Map<string, number>();
  for (const b of DEMO_SEED_BUNDLES) {
    const res = analyzeProfile(b.profile, b.accounts);
    assert.ok(res.score >= 300 && res.score <= 900, `${b.profile.name} out of range: ${res.score}`);
    assert.equal(res.factors.length, 5);
    assert.equal(res.factors.reduce((s, f) => s + f.weightPct, 0), 100);
    assert.ok(res.confidenceRange[0] >= 300 && res.confidenceRange[1] <= 900);
    assert.ok(res.confidenceRange[0] <= res.score && res.score <= res.confidenceRange[1]);
    scores.set(b.profile.id, res.score);
  }
  assert.ok(scores.get("prof-priya")! > scores.get("prof-aarav")!);
  assert.ok(scores.get("prof-aarav")! > scores.get("prof-rohan")!);
});

test("empty account list (no credit history) handles division-by-zero cleanly", () => {
  const res = analyzeProfile(makeBaseProfile({ isNewToCredit: true }), []);
  assert.ok(res.score >= 300 && res.score <= 900);
  assert.equal(res.overallUtilizationPct, 0);
  assert.equal(res.totalRevolvingLimit, 0);
  assert.equal(res.oldestAccountMonths, 0);
  assert.equal(res.activeAccountsCount, 0);
  assert.equal(res.isThinFile, true);
  assert.equal(res.confidenceRange[1] - res.score <= 14, true);
});

test("zero-limit credit card does not produce NaN or Infinity", () => {
  const res = analyzeProfile(makeBaseProfile(), [makeCard({ creditLimit: 0, currentBalance: 5000 })]);
  assert.ok(Number.isFinite(res.score));
  assert.ok(Number.isFinite(res.overallUtilizationPct));
  assert.ok(Number.isFinite(res.maxCardUtilizationPct));
});

test("negative balances and negative missed payments are clamped to zero", () => {
  const clean = analyzeProfile(makeBaseProfile(), [makeCard({ currentBalance: 0, missedPayments12m: 0 })]);
  const neg = analyzeProfile(makeBaseProfile(), [makeCard({ currentBalance: -15000, missedPayments12m: -3 })]);
  assert.equal(neg.score, clean.score);
  assert.equal(neg.totalRevolvingBalance, 0);
  assert.equal(neg.missedPaymentsTotal, 0);
});

test("single-card spike penalizes score independently of aggregate utilization", () => {
  // Both setups use 35% aggregate (₹70k / ₹2L), but skewed setup has 1 card maxed at 70%
  const balanced = analyzeProfile(makeBaseProfile(), [
    makeCard({ id: "c1", creditLimit: 100000, currentBalance: 35000 }),
    makeCard({ id: "c2", creditLimit: 100000, currentBalance: 35000 }),
  ]);
  const skewed = analyzeProfile(makeBaseProfile(), [
    makeCard({ id: "c1", creditLimit: 100000, currentBalance: 70000 }),
    makeCard({ id: "c2", creditLimit: 100000, currentBalance: 0 }),
  ]);
  assert.equal(balanced.overallUtilizationPct, skewed.overallUtilizationPct);
  assert.ok(skewed.score < balanced.score, `Skewed ${skewed.score} should be < balanced ${balanced.score}`);
});

test("hard inquiries monotonically reduce inquiry factor score from 0 to 8 pulls", () => {
  let prev = Infinity;
  for (const pulls of [0, 1, 2, 3, 4, 5, 8]) {
    const res = analyzeProfile(makeBaseProfile({ hardInquiries6m: pulls }), [makeCard()]);
    const inqFactor = res.factors.find((f) => f.key === "inquiries")!;
    assert.ok(inqFactor.score <= prev, `Pulls=${pulls} score ${inqFactor.score} exceeded ${prev}`);
    prev = inqFactor.score;
  }
});

test("missed payment and DPD severity monotonically lower payment history score", () => {
  const clean = analyzeProfile(makeBaseProfile(), [makeCard()]);
  const dpd30 = analyzeProfile(makeBaseProfile(), [makeCard({ missedPayments12m: 1, maxDpd12m: 30 })]);
  const dpd60 = analyzeProfile(makeBaseProfile(), [makeCard({ missedPayments12m: 2, maxDpd12m: 60 })]);
  const dpd90 = analyzeProfile(makeBaseProfile({ hasSettledAccount: true }), [
    makeCard({ missedPayments12m: 3, maxDpd12m: 90 }),
  ]);
  assert.ok(clean.score > dpd30.score);
  assert.ok(dpd30.score > dpd60.score);
  assert.ok(dpd60.score > dpd90.score);
});

test("severe delinquency & written-off profile still clamps strictly at >= 300", () => {
  const worst = analyzeProfile(
    makeBaseProfile({
      hardInquiries6m: 15,
      hasSettledAccount: true,
      hasWrittenOffAccount: true,
      cleanEmiStreakMonths: 0,
    }),
    [makeCard({ creditLimit: 50000, currentBalance: 75000, missedPayments12m: 12, maxDpd12m: 180 })],
  );
  assert.ok(worst.score >= 300 && worst.score <= 900);
});

test("ideal spotless diversified profile stays bounded <= 900 and hits Excellent band", () => {
  const ideal = analyzeProfile(
    makeBaseProfile({ hardInquiries6m: 0, cleanEmiStreakMonths: 60 }),
    [
      makeCard({ id: "c1", openedDate: "2014-01-01", creditLimit: 500000, currentBalance: 15000 }),
      makeCard({
        id: "l1",
        accountType: "home_loan",
        isSecured: true,
        openedDate: "2016-01-01",
        creditLimit: 5000000,
        currentBalance: 2000000,
        emiAmount: 25000,
      }),
      makeCard({
        id: "l2",
        accountType: "auto_loan",
        isSecured: true,
        openedDate: "2019-01-01",
        creditLimit: 1000000,
        currentBalance: 300000,
        emiAmount: 12000,
      }),
    ],
  );
  assert.ok(ideal.score >= 820 && ideal.score <= 900, `Expected Excellent, got ${ideal.score}`);
  assert.equal(ideal.band.tier, "excellent");
});

/* ==================== 3. What-If Simulator Tests ==================== */

test("paydown + clean streak simulation strictly improves Aarav's score", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const sim = simulateProfile(aarav.profile, aarav.accounts, {
    paydownAmount: 180000,
    onTimeMonths: 6,
    limitIncreaseAmount: 0,
    avoidNewInquiries: true,
    addSecuredMix: false,
    closeOldestCard: false,
    clearNewInquiriesWait: true,
  });
  assert.ok(sim.delta >= 40, `Expected substantial lift, got ${sim.delta}`);
  assert.ok(sim.projectedScore > sim.baseScore);
  assert.ok(sim.annualInterestSaved > 0);
  // Ensure sum of factor deltas matches overall score delta
  const sumFactorDelta = sim.factorDeltas.reduce((s, d) => s + d.pointDelta, 0);
  assert.equal(sim.delta, sumFactorDelta);
});

test("closing oldest card reduces Aarav's score compared to baseline", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const sim = simulateProfile(aarav.profile, aarav.accounts, {
    paydownAmount: 0,
    onTimeMonths: 0,
    limitIncreaseAmount: 0,
    avoidNewInquiries: true,
    addSecuredMix: false,
    closeOldestCard: true,
    clearNewInquiriesWait: false,
  });
  assert.ok(sim.delta <= 0, `Closing oldest card should hurt score, got ${sim.delta}`);
});

test("no-op simulation yields zero delta and preserves base score", () => {
  const priya = DEMO_SEED_BUNDLES[1];
  const sim = simulateProfile(priya.profile, priya.accounts, {
    paydownAmount: 0,
    onTimeMonths: 0,
    limitIncreaseAmount: 0,
    avoidNewInquiries: true,
    addSecuredMix: false,
    closeOldestCard: false,
    clearNewInquiriesWait: false,
  });
  assert.equal(sim.delta, 0);
  assert.equal(sim.projectedScore, sim.baseScore);
});

test("turning off inquiry pause penalizes score compared to pausing", () => {
  const priya = DEMO_SEED_BUNDLES[1];
  const paused = simulateProfile(priya.profile, priya.accounts, {
    paydownAmount: 0,
    onTimeMonths: 0,
    limitIncreaseAmount: 0,
    avoidNewInquiries: true,
    addSecuredMix: false,
    closeOldestCard: false,
    clearNewInquiriesWait: false,
  });
  const applying = simulateProfile(priya.profile, priya.accounts, {
    paydownAmount: 0,
    onTimeMonths: 0,
    limitIncreaseAmount: 0,
    avoidNewInquiries: false,
    addSecuredMix: false,
    closeOldestCard: false,
    clearNewInquiriesWait: false,
  });
  assert.ok(applying.projectedScore < paused.projectedScore);
});

test("simulation does not mutate original input accounts or profile", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const origBal = aarav.accounts[0].currentBalance;
  const origInq = aarav.profile.hardInquiries6m;
  simulateProfile(aarav.profile, aarav.accounts, {
    paydownAmount: 250000,
    onTimeMonths: 12,
    limitIncreaseAmount: 100000,
    avoidNewInquiries: true,
    addSecuredMix: true,
    closeOldestCard: true,
    clearNewInquiriesWait: true,
  });
  assert.equal(aarav.accounts[0].currentBalance, origBal);
  assert.equal(aarav.profile.hardInquiries6m, origInq);
});

/* ==================== 4. Payoff Optimizer Tests ==================== */

test("payoff optimizer compares all 3 strategies and allocates exact budget", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const opt = optimizeCardPayoff(aarav.profile, aarav.accounts, 120000);
  assert.equal(opt.strategies.length, 3);
  for (const s of opt.strategies) {
    assert.equal(s.budgetUsed, 120000);
    assert.ok(s.scoreDelta >= 0);
    assert.ok(s.annualInterestSaved > 0);
    const sumAlloc = s.allocations.reduce((sum, a) => sum + a.payAmount, 0);
    assert.equal(sumAlloc, s.budgetUsed);
  }
  const utilFirst = opt.strategies.find((s) => s.id === "utilization_first")!;
  const avalanche = opt.strategies.find((s) => s.id === "avalanche")!;
  assert.ok(utilFirst.scoreDelta >= avalanche.scoreDelta);
  assert.ok(avalanche.annualInterestSaved >= utilFirst.annualInterestSaved);
});

test("payoff optimizer caps allocation at total card debt without overpayment", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const opt = optimizeCardPayoff(aarav.profile, aarav.accounts, 10_000_000);
  for (const s of opt.strategies) {
    assert.equal(s.budgetUsed, opt.totalCardBalance);
    assert.ok(s.allocations.every((a) => a.newBalance === 0));
  }
});

test("payoff optimizer handles zero card balances safely", () => {
  const opt = optimizeCardPayoff(makeBaseProfile(), [makeCard({ currentBalance: 0 })], 50000);
  assert.equal(opt.totalCardBalance, 0);
  assert.ok(opt.strategies.every((s) => s.budgetUsed === 0 && s.scoreDelta === 0));
});

/* ==================== 5. Loan Refinance & EMI Precision ==================== */

test("EMI formula handles zero principal and zero interest rate without NaN", () => {
  assert.equal(calculateEmi(0, 9.5, 120), 0);
  assert.equal(calculateEmi(120000, 0, 12), 10000);
  assert.equal(calculateEmi(100000, 10, 0), calculateEmi(100000, 10, 1));
});

test("home loan EMI, fee cap, break-even, and amortization match reducing-balance math", () => {
  const emi = calculateEmi(4800000, 9.45, 192);
  assert.equal(emi, 48572);

  const refi = calculateLoanRefinanceSavings({
    principal: 4800000,
    currentRatePct: 9.45,
    remainingTenureMonths: 192,
    targetScore: 780,
    processingFeePct: 0.5,
  });
  assert.equal(refi.refinanceFeeCost, 24000);
  assert.equal(refi.newEmi, 44961);
  assert.equal(refi.monthlySavings, 3611);
  assert.equal(refi.breakEvenMonths, Math.ceil(24000 / 3611));
  assert.equal(refi.netLifetimeSavings, refi.lifetimeInterestSaved - refi.refinanceFeeCost);
  assert.equal(refi.amortization.length, 16);

  // Principal converges close to zero at end of tenure (small rounding tolerance due to rounded integer EMI)
  const finalPoint = refi.amortization[refi.amortization.length - 1];
  assert.ok(finalPoint.currentBalance < 5000, `Final balance too high: ${finalPoint.currentBalance}`);
  assert.ok(finalPoint.refinancedBalance < 5000, `Final refi balance too high: ${finalPoint.refinancedBalance}`);
});

test("refinance calculator caps processing fee at ₹35,000 for large loans", () => {
  const big = calculateLoanRefinanceSavings({
    principal: 20_000_000,
    currentRatePct: 9.5,
    remainingTenureMonths: 240,
    targetScore: 810,
    processingFeePct: 1.0,
  });
  assert.equal(big.refinanceFeeCost, 35000);
});

test("refinance calculator returns zero savings and null break-even when rate does not drop", () => {
  const same = calculateLoanRefinanceSavings({
    principal: 3000000,
    currentRatePct: 7.75,
    remainingTenureMonths: 180,
    targetScore: 780,
  });
  assert.equal(same.rateReductionPct, 0);
  assert.equal(same.monthlySavings, 0);
  assert.equal(same.lifetimeInterestSaved, 0);
  assert.equal(same.refinanceFeeCost, 0);
  assert.equal(same.breakEvenMonths, null);
});

/* ==================== 6. Action Plan Generator ==================== */

test("action plan generator emits utilization + refinance actions for Aarav", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const drafts = generateActionDrafts(aarav.profile, aarav.accounts);
  assert.ok(drafts.some((d) => d.category === "utilization"));
  assert.ok(drafts.some((d) => d.category === "payment"));
  assert.ok(drafts.some((d) => d.category === "refinance"));
});

test("action plan generator emits dispute conversion action for settled loan persona", () => {
  const rohan = DEMO_SEED_BUNDLES[2];
  const drafts = generateActionDrafts(rohan.profile, rohan.accounts);
  assert.ok(drafts.some((d) => d.actionKey === "convert-settled-to-closed"));
});

/* ==================== 7. API Input Validation (Zod) ==================== */

test("Zod schemas reject malformed account, simulation, and loan payloads", () => {
  assert.equal(
    accountInputSchema.safeParse({
      lender: "HDFC Bank",
      accountName: "Test",
      accountType: "credit_card",
      currentBalance: -100,
      openedDate: "2024-01-01",
    }).success,
    false,
  );
  assert.equal(
    accountInputSchema.safeParse({
      lender: "HDFC Bank",
      accountName: "Test",
      accountType: "credit_card",
      openedDate: "01-01-2024",
    }).success,
    false,
  );
  assert.equal(
    simulateSchema.safeParse({ onTimeMonths: 48 }).success,
    false,
  );
  assert.equal(
    loanSavingsSchema.safeParse({
      principal: 50000,
      currentRatePct: 9.2,
      remainingTenureMonths: 180,
      targetScore: 780,
    }).success,
    false,
  );
  assert.equal(
    loanSavingsSchema.safeParse({
      principal: 4800000,
      currentRatePct: 9.45,
      remainingTenureMonths: 192,
      targetScore: 780,
    }).success,
    true,
  );
});
