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

test("utilization curve is monotonically decreasing above 10% and optimal in 1-10%", () => {
  assert.equal(utilizationToScore(5), 100);
  assert.ok(utilizationToScore(10) > utilizationToScore(30));
  assert.ok(utilizationToScore(30) > utilizationToScore(50));
  assert.ok(utilizationToScore(50) > utilizationToScore(75));
  assert.ok(utilizationToScore(75) > utilizationToScore(95));
  assert.ok(utilizationToScore(0) < utilizationToScore(5));
});

test("all seeded Indian personas stay bounded within 300-900 and reflect distinct risk tiers", () => {
  const scores = new Map<string, number>();
  for (const b of DEMO_SEED_BUNDLES) {
    const res = analyzeProfile(b.profile, b.accounts);
    assert.ok(res.score >= 300 && res.score <= 900, `${b.profile.name} out of range: ${res.score}`);
    assert.equal(res.factors.length, 5);
    const weightSum = res.factors.reduce((s, f) => s + f.weightPct, 0);
    assert.equal(weightSum, 100);
    scores.set(b.profile.id, res.score);
  }
  // Priya (clean repayment, 38% util, inquiries) should outscore Aarav (71% util + 30d DPD) and Rohan (settled loan + 82% util)
  assert.ok(scores.get("prof-priya")! > scores.get("prof-aarav")!);
  assert.ok(scores.get("prof-aarav")! > scores.get("prof-rohan")!);
});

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

test("payoff optimizer compares all 3 strategies and allocates exact budget", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const opt = optimizeCardPayoff(aarav.profile, aarav.accounts, 120000);
  assert.equal(opt.strategies.length, 3);
  for (const s of opt.strategies) {
    assert.equal(s.budgetUsed, 120000);
    assert.ok(s.scoreDelta >= 0);
    assert.ok(s.annualInterestSaved > 0);
  }
  const utilFirst = opt.strategies.find((s) => s.id === "utilization_first")!;
  const avalanche = opt.strategies.find((s) => s.id === "avalanche")!;
  assert.ok(utilFirst.scoreDelta >= avalanche.scoreDelta);
  assert.ok(avalanche.annualInterestSaved >= utilFirst.annualInterestSaved);
});

test("home loan EMI and refinance savings calculations match reducing balance math", () => {
  // ₹48,00,000 at 9.45% for 192 months ≈ ₹48,600 range
  const emi = calculateEmi(4800000, 9.45, 192);
  assert.ok(emi > 47000 && emi < 50000, `Unexpected EMI: ${emi}`);

  const refi = calculateLoanRefinanceSavings({
    principal: 4800000,
    currentRatePct: 9.45,
    remainingTenureMonths: 192,
    targetScore: 780,
  });
  assert.ok(refi.targetRatePct < refi.currentRatePct);
  assert.ok(refi.netLifetimeSavings > 400000);
  assert.ok(refi.breakEvenMonths !== null && refi.breakEvenMonths < 24);
  assert.equal(refi.amortization.length, 16);
});

test("action plan generator emits utilization + refinance actions for Aarav", () => {
  const aarav = DEMO_SEED_BUNDLES[0];
  const drafts = generateActionDrafts(aarav.profile, aarav.accounts);
  assert.ok(drafts.some((d) => d.category === "utilization"));
  assert.ok(drafts.some((d) => d.category === "payment"));
  assert.ok(drafts.some((d) => d.category === "refinance"));
});
