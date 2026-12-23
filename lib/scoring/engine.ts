import {
  FACTOR_WEIGHTS,
  SCORE_MAX,
  SCORE_MIN,
  SCORE_SPREAD,
  getScoreBand,
} from "@/lib/scoring/constants";
import type {
  CardUtilizationDetail,
  CreditAccount,
  CreditProfile,
  FactorBreakdown,
  FactorStatus,
  ScoreAnalysis,
  SimulationInput,
  SimulationResult,
  TrajectoryPoint,
} from "@/lib/types";
import { formatAgeMonths, formatINR, monthsBetween } from "@/lib/utils";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(x: number, x0: number, y0: number, x1: number, y1: number): number {
  if (x1 === x0) return y0;
  const t = clamp((x - x0) / (x1 - x0), 0, 1);
  return y0 + (y1 - y0) * t;
}

function toStatus(factorScore: number): FactorStatus {
  if (factorScore >= 85) return "excellent";
  if (factorScore >= 70) return "good";
  if (factorScore >= 50) return "fair";
  return "poor";
}

function isRevolving(account: CreditAccount): boolean {
  return account.accountType === "credit_card" || account.accountType === "secured_card";
}

/**
 * Piecewise utilization curve mapping effective utilization % -> [0..100].
 * Optimal zone in Indian credit bureaus is 1%-10% (tiny reported spend, paid in full).
 */
export function utilizationToScore(utilPct: number): number {
  const u = Math.max(0, utilPct);
  if (u === 0) return 96;
  if (u <= 10) return 100;
  if (u <= 30) return lerp(u, 10, 100, 30, 84);
  if (u <= 50) return lerp(u, 30, 84, 50, 62);
  if (u <= 75) return lerp(u, 50, 62, 75, 36);
  if (u <= 100) return lerp(u, 75, 36, 100, 14);
  return clamp(14 - (u - 100) * 0.25, 5, 14);
}

/**
 * Credit history length curve blending oldest account age (60%) and average age (40%).
 */
function ageMonthsToScore(oldestMonths: number, avgMonths: number): number {
  const blended = oldestMonths * 0.6 + avgMonths * 0.4;
  if (blended <= 3) return 20;
  if (blended <= 6) return lerp(blended, 3, 20, 6, 30);
  if (blended <= 12) return lerp(blended, 6, 30, 12, 44);
  if (blended <= 24) return lerp(blended, 12, 44, 24, 60);
  if (blended <= 48) return lerp(blended, 24, 60, 48, 78);
  if (blended <= 84) return lerp(blended, 48, 78, 84, 94);
  return clamp(lerp(blended, 84, 94, 120, 100), 94, 100);
}

/**
 * Hard inquiry penalty curve for inquiries in the trailing 6 months.
 */
function inquiriesToScore(count6m: number): number {
  const n = Math.max(0, Math.round(count6m));
  if (n === 0) return 100;
  if (n === 1) return 93;
  if (n === 2) return 82;
  if (n === 3) return 66;
  if (n === 4) return 48;
  if (n === 5) return 34;
  return clamp(34 - (n - 5) * 6, 10, 34);
}

export function analyzeProfile(
  profile: CreditProfile,
  accounts: CreditAccount[],
  refDate = new Date(),
): ScoreAnalysis {
  const activeAccounts = accounts.filter((a) => a.status === "active");
  const activeCards = activeAccounts.filter(isRevolving);
  const activeLoans = activeAccounts.filter((a) => !isRevolving(a));

  // 1. Payment History (35%)
  const missedPaymentsTotal = accounts.reduce(
    (sum, a) => sum + Math.max(0, a.missedPayments12m),
    0,
  );
  const maxDpd = accounts.reduce((m, a) => Math.max(m, a.maxDpd12m || 0), 0);
  const hasSettled =
    profile.hasSettledAccount || accounts.some((a) => a.status === "settled");

  let paymentScore = 96;
  if (profile.cleanEmiStreakMonths >= 24) paymentScore += 4;
  else if (profile.cleanEmiStreakMonths >= 12) paymentScore += 2;
  else if (profile.cleanEmiStreakMonths <= 3 && accounts.length > 0) paymentScore -= 4;

  paymentScore -= Math.min(48, missedPaymentsTotal * 14);
  if (maxDpd >= 90) paymentScore -= 32;
  else if (maxDpd >= 60) paymentScore -= 22;
  else if (maxDpd >= 30) paymentScore -= 12;

  if (hasSettled) paymentScore -= 14;
  if (profile.hasWrittenOffAccount) paymentScore -= 30;

  const isThinFile =
    profile.isNewToCredit &&
    (accounts.length === 0 ||
      (activeLoans.length === 0 &&
        Math.max(0, ...accounts.map((a) => monthsBetween(a.openedDate, refDate))) < 9));

  if (isThinFile && missedPaymentsTotal === 0) {
    paymentScore = Math.min(paymentScore, 64);
  }
  paymentScore = clamp(Math.round(paymentScore), 8, 100);

  // 2. Credit Utilization (30%)
  const totalRevolvingLimit = activeCards.reduce(
    (sum, c) => sum + Math.max(0, c.creditLimit),
    0,
  );
  const totalRevolvingBalance = activeCards.reduce(
    (sum, c) => sum + Math.max(0, c.currentBalance),
    0,
  );
  const overallUtilizationPct =
    totalRevolvingLimit > 0
      ? (totalRevolvingBalance / totalRevolvingLimit) * 100
      : 0;

  const cardDetails: CardUtilizationDetail[] = activeCards
    .map((c) => {
      const limit = Math.max(0, c.creditLimit);
      const balance = Math.max(0, c.currentBalance);
      const utilizationPct = limit > 0 ? (balance / limit) * 100 : 0;
      const target30Paydown = Math.max(0, Math.ceil(balance - limit * 0.3));
      const target10Paydown = Math.max(0, Math.ceil(balance - limit * 0.1));
      const utilScore = utilizationToScore(utilizationPct);
      return {
        accountId: c.id,
        lender: c.lender,
        accountName: c.accountName,
        limit,
        balance,
        utilizationPct: Number(utilizationPct.toFixed(1)),
        interestRate: c.interestRate,
        statementDay: c.statementDay,
        target30Paydown,
        target10Paydown,
        status: toStatus(utilScore),
      };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct);

  const maxCardUtilizationPct =
    cardDetails.length > 0 ? cardDetails[0].utilizationPct : 0;

  // Blend aggregate (65%) + highest single-card utilization (35%)
  const effectiveUtil =
    totalRevolvingLimit > 0
      ? overallUtilizationPct * 0.65 + maxCardUtilizationPct * 0.35
      : 0;
  let utilizationScore =
    totalRevolvingLimit > 0 ? Math.round(utilizationToScore(effectiveUtil)) : 52;
  if (isThinFile) {
    // Bureaus discount low utilization slightly until >=9 months of revolving track record exist
    utilizationScore = Math.round(utilizationScore * 0.72);
  }

  // 3. Credit Age (15%) — active accounts carry full weight; closed accounts age off impact
  const activeForAge = activeAccounts.length > 0 ? activeAccounts : accounts;
  const accountAges = activeForAge.map((a) => ({
    id: a.id,
    isCard: isRevolving(a) && a.status === "active",
    months: monthsBetween(a.openedDate, refDate),
  }));
  const oldestAccountMonths =
    accountAges.length > 0 ? Math.max(...accountAges.map((a) => a.months)) : 0;
  const averageAccountMonths =
    accountAges.length > 0
      ? Math.round(
          accountAges.reduce((sum, a) => sum + a.months, 0) / accountAges.length,
        )
      : 0;
  const oldestCard = accountAges
    .filter((a) => a.isCard)
    .sort((a, b) => b.months - a.months)[0];
  const ageScore =
    accounts.length > 0
      ? Math.round(ageMonthsToScore(oldestAccountMonths, averageAccountMonths))
      : 18;

  // 4. Credit Mix (10%)
  const securedCount = activeAccounts.filter((a) => a.isSecured).length;
  const unsecuredCount = activeAccounts.filter((a) => !a.isSecured).length;
  const uniqueTypes = new Set(activeAccounts.map((a) => a.accountType)).size;
  let mixScore = 18;
  if (securedCount > 0 && unsecuredCount > 0) {
    mixScore = activeAccounts.length >= 3 || uniqueTypes >= 3 ? 96 : 86;
  } else if (unsecuredCount > 0) {
    mixScore = uniqueTypes >= 2 ? 68 : unsecuredCount >= 2 ? 58 : 40;
  } else if (securedCount > 0) {
    mixScore = uniqueTypes >= 2 ? 70 : 54;
  }
  mixScore = clamp(Math.round(mixScore), 15, 100);

  // 5. Hard Inquiries (10%)
  const inquiryScore = Math.round(inquiriesToScore(profile.hardInquiries6m));

  const factors: FactorBreakdown[] = [
    {
      key: "payment_history",
      label: "Payment History",
      weightPct: 35,
      score: paymentScore,
      weightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.payment_history * (paymentScore / 100)),
      maxWeightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.payment_history),
      status: toStatus(paymentScore),
      metricDisplay:
        missedPaymentsTotal === 0 && !hasSettled
          ? `${profile.cleanEmiStreakMonths} mo clean streak`
          : `${missedPaymentsTotal} missed · max ${maxDpd}d DPD`,
      insight: hasSettled
        ? "A settled/waived remark flags risk to prime lenders even after closure."
        : missedPaymentsTotal > 0
          ? `${missedPaymentsTotal} late payment(s) in the last 12 months are suppressing your score heavily.`
          : isThinFile
            ? "Clean start, but bureaus need 6–12 months of reported EMIs/card bills to build confidence."
            : "Flawless repayment record — your strongest anchor with Indian banks.",
      recommendation: hasSettled
        ? "Request the lender for residual dues closure so the remark updates from 'Settled' to 'Closed'."
        : missedPaymentsTotal > 0
          ? "Enable NACH/auto-debit on every card minimum & loan EMI for the next 6+ months straight."
          : "Keep all auto-debits funded 2 days before the due date.",
    },
    {
      key: "utilization",
      label: "Credit Utilization",
      weightPct: 30,
      score: utilizationScore,
      weightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.utilization * (utilizationScore / 100)),
      maxWeightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.utilization),
      status: toStatus(utilizationScore),
      metricDisplay:
        totalRevolvingLimit > 0
          ? `${overallUtilizationPct.toFixed(1)}% total · ${maxCardUtilizationPct.toFixed(0)}% peak card`
          : "No active card",
      insight:
        totalRevolvingLimit === 0
          ? "Without an active revolving card, you miss out on the easiest 30% scoring lever."
          : maxCardUtilizationPct > 75
            ? `Your highest card is at ${maxCardUtilizationPct.toFixed(0)}% — single-card spikes penalize scores even if total utilization is lower.`
            : overallUtilizationPct > 30
              ? `Using ${overallUtilizationPct.toFixed(1)}% of your ${formatINR(totalRevolvingLimit, { compact: true })} limit signals elevated credit reliance.`
              : "Healthy utilization under 30% — keeping it between 1–10% maximizes this pillar.",
      recommendation:
        totalRevolvingLimit === 0
          ? "Open a low-limit FD-backed secured card and report <15% utilization monthly."
          : overallUtilizationPct > 30
            ? `Pay ${formatINR(Math.max(0, Math.ceil(totalRevolvingBalance - totalRevolvingLimit * 0.3)))} before statement generation to drop total utilization to 30%.`
            : "Pay down card balances 3 days before statement date to lock in low reported utilization.",
    },
    {
      key: "credit_age",
      label: "Length of Credit History",
      weightPct: 15,
      score: ageScore,
      weightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.credit_age * (ageScore / 100)),
      maxWeightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.credit_age),
      status: toStatus(ageScore),
      metricDisplay:
        accounts.length > 0
          ? `${formatAgeMonths(oldestAccountMonths)} oldest · ${formatAgeMonths(averageAccountMonths)} avg`
          : "0 mo",
      insight:
        oldestAccountMonths < 12
          ? "Young credit profile. Time and avoiding unnecessary account closures will lift this steadily."
          : oldestAccountMonths < 48
            ? "Solid growing history — protecting your oldest card keeps average age rising."
            : "Mature credit history gives lenders strong confidence in long-term stability.",
      recommendation:
        "Never close your oldest zero-fee credit card; put one small recurring bill on it every quarter.",
    },
    {
      key: "credit_mix",
      label: "Credit Mix",
      weightPct: 10,
      score: mixScore,
      weightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.credit_mix * (mixScore / 100)),
      maxWeightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.credit_mix),
      status: toStatus(mixScore),
      metricDisplay: `${securedCount} secured · ${unsecuredCount} unsecured`,
      insight:
        securedCount > 0 && unsecuredCount > 0
          ? "Balanced mix of secured and unsecured credit demonstrates versatile debt management."
          : "Reliance on only unsecured credit (or a single starter line) leaves mix points on the table.",
      recommendation:
        securedCount === 0
          ? "Only add secured credit (like an FD-backed card or needed asset loan) organically — never borrow solely for mix."
          : "Maintain your balanced mix; avoid taking short-term personal loans just for score diversity.",
    },
    {
      key: "inquiries",
      label: "New Credit & Inquiries",
      weightPct: 10,
      score: inquiryScore,
      weightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.inquiries * (inquiryScore / 100)),
      maxWeightedPoints: Math.round(SCORE_SPREAD * FACTOR_WEIGHTS.inquiries),
      status: toStatus(inquiryScore),
      metricDisplay: `${profile.hardInquiries6m} in last 6m`,
      insight:
        profile.hardInquiries6m >= 4
          ? "Multiple recent applications flag 'credit-hungry' behavior to automated underwriting."
          : profile.hardInquiries6m >= 2
            ? "A couple of recent hard pulls caused a mild temporary dip; they fade after 6–12 months."
            : "Minimal recent credit applications — clean inquiry footprint.",
      recommendation:
        profile.hardInquiries6m >= 2
          ? "Pause all new card/loan applications for the next 6 months so inquiries age off."
          : "Use pre-approved soft-check offers before triggering any hard bureau pull.",
    },
  ];

  const totalWeightedPoints = factors.reduce((sum, f) => sum + f.weightedPoints, 0);
  const score = clamp(SCORE_MIN + totalWeightedPoints, SCORE_MIN, SCORE_MAX);
  const band = getScoreBand(score);
  const confidenceMargin = isThinFile ? 14 : 9;
  const confidenceRange: [number, number] = [
    clamp(score - confidenceMargin, SCORE_MIN, SCORE_MAX),
    clamp(score + confidenceMargin, SCORE_MIN, SCORE_MAX),
  ];

  const biggestDrag = [...factors].sort(
    (a, b) => (b.maxWeightedPoints - b.weightedPoints) - (a.maxWeightedPoints - a.weightedPoints),
  )[0];

  const totalLoanBalance = activeLoans.reduce(
    (sum, l) => sum + Math.max(0, l.currentBalance),
    0,
  );
  const totalMonthlyEmi =
    activeLoans.reduce((sum, l) => sum + Math.max(0, l.emiAmount), 0) +
    Math.round(totalRevolvingBalance * 0.05); // approx 5% min due obligation on cards
  const foirPct =
    profile.monthlyIncome > 0
      ? Number(((totalMonthlyEmi / profile.monthlyIncome) * 100).toFixed(1))
      : 0;

  // Approximate monthly revolving credit card interest burn (APR / 12)
  const monthlyInterestBurn = Math.round(
    activeCards.reduce(
      (sum, c) => sum + (Math.max(0, c.currentBalance) * (c.interestRate / 100)) / 12,
      0,
    ),
  );

  const quickSummary = isThinFile
    ? `New-to-credit starter profile (~${score} estimated). Building 6–12 months of low-utilization, on-time reporting can establish a 750+ score.`
    : `${band.label} standing (${score}/900). Biggest upside is ${biggestDrag.label} (${biggestDrag.maxWeightedPoints - biggestDrag.weightedPoints} pts recoverable).`;

  return {
    score,
    band,
    confidenceRange,
    isThinFile,
    factors,
    biggestDrag,
    overallUtilizationPct: Number(overallUtilizationPct.toFixed(1)),
    maxCardUtilizationPct: Number(maxCardUtilizationPct.toFixed(1)),
    totalRevolvingLimit,
    totalRevolvingBalance,
    totalLoanBalance,
    totalMonthlyEmi,
    foirPct,
    oldestAccountMonths,
    averageAccountMonths,
    oldestCardId: oldestCard?.id ?? null,
    securedCount,
    unsecuredCount,
    activeAccountsCount: activeAccounts.length,
    missedPaymentsTotal,
    maxDpd,
    cardDetails,
    quickSummary,
    monthlyInterestBurn,
  };
}

/**
 * Pure What-If Simulator: mutates cloned profile & accounts, runs analyzeProfile(),
 * and returns side-by-side deltas + plain-English explanation.
 */
export function simulateProfile(
  profile: CreditProfile,
  accounts: CreditAccount[],
  input: SimulationInput,
  refDate = new Date(),
): SimulationResult {
  const baseAnalysis = analyzeProfile(profile, accounts, refDate);
  const simProfile: CreditProfile = { ...profile };
  const simAccounts: CreditAccount[] = accounts.map((a) => ({ ...a }));

  const explanation: string[] = [];

  // 1. Apply lump-sum credit card paydown (highest utilization card first for score impact)
  let remainingPaydown = Math.max(0, input.paydownAmount);
  let annualInterestSaved = 0;
  if (remainingPaydown > 0) {
    const activeCards = simAccounts
      .filter((a) => a.status === "active" && isRevolving(a) && a.currentBalance > 0)
      .sort((a, b) => {
        const ua = a.creditLimit > 0 ? a.currentBalance / a.creditLimit : 0;
        const ub = b.creditLimit > 0 ? b.currentBalance / b.creditLimit : 0;
        return ub - ua;
      });

    let actuallyPaid = 0;
    for (const card of activeCards) {
      if (remainingPaydown <= 0) break;
      const pay = Math.min(card.currentBalance, remainingPaydown);
      card.currentBalance -= pay;
      remainingPaydown -= pay;
      actuallyPaid += pay;
      annualInterestSaved += pay * (card.interestRate / 100);
    }
    if (actuallyPaid > 0) {
      explanation.push(
        `Paying ${formatINR(actuallyPaid)} across your highest-utilization cards drops overall utilization immediately in the next reporting cycle.`,
      );
    }
  }

  // 2. Credit limit increase (distributed proportionally on active cards)
  if (input.limitIncreaseAmount > 0) {
    const activeCards = simAccounts.filter(
      (a) => a.status === "active" && isRevolving(a),
    );
    if (activeCards.length > 0) {
      activeCards[0].creditLimit += input.limitIncreaseAmount;
      explanation.push(
        `A ${formatINR(input.limitIncreaseAmount)} credit limit increase reduces utilization ratio without extra cash outlay.`,
      );
    }
  }

  // 3. Consecutive on-time EMI months (reduces recency penalty of prior missed payments & ages accounts)
  const simRefDate = new Date(refDate);
  if (input.onTimeMonths > 0) {
    simRefDate.setMonth(simRefDate.getMonth() + input.onTimeMonths);
    simProfile.cleanEmiStreakMonths += input.onTimeMonths;
    if (simProfile.isNewToCredit && input.onTimeMonths >= 6) {
      simProfile.isNewToCredit = false;
    }

    // As months pass cleanly, trailing 12m missed payments age off
    const decayFactor = clamp(1 - input.onTimeMonths / 12, 0, 1);
    for (const acc of simAccounts) {
      if (acc.missedPayments12m > 0) {
        acc.missedPayments12m =
          input.onTimeMonths >= 12
            ? 0
            : Math.round(acc.missedPayments12m * decayFactor);
      }
      if (acc.maxDpd12m > 0 && input.onTimeMonths >= 9) {
        acc.maxDpd12m = input.onTimeMonths >= 12 ? 0 : Math.min(30, acc.maxDpd12m);
      }
    }
    if (simProfile.hasSettledAccount && input.onTimeMonths >= 12) {
      explanation.push(
        "12 months of uninterrupted on-time payments builds strong recovery momentum, though a 'Settled' tag stays visible longer.",
      );
    } else {
      explanation.push(
        `${input.onTimeMonths} straight month(s) of on-time payments ages past delinquencies and lengthens your credit history.`,
      );
    }
  }

  // 4. Pause hard inquiries / wait for inquiries to age past 6 months
  if (input.clearNewInquiriesWait || (input.avoidNewInquiries && input.onTimeMonths >= 6)) {
    const prev = simProfile.hardInquiries6m;
    simProfile.hardInquiries6m = 0;
    if (prev > 0) {
      explanation.push(
        `Letting ${prev} hard inquiry(ies) roll past the 6-month window removes the inquiry drag completely.`,
      );
    }
  } else if (!input.avoidNewInquiries) {
    simProfile.hardInquiries6m += 2;
    explanation.push(
      "Applying for 2 new credit lines in this period adds hard inquiries and temporarily trims your score.",
    );
  }

  // 5. Add a secured credit builder / FD card
  if (input.addSecuredMix) {
    simAccounts.push({
      id: "sim-secured-card",
      profileId: profile.id,
      lender: "Simulated FD Card",
      accountName: "FD-Backed Secured Card",
      accountType: "secured_card",
      isSecured: true,
      creditLimit: 50000,
      currentBalance: 4000, // 8% optimal spend
      interestRate: 24,
      emiAmount: 0,
      remainingTenureMonths: 0,
      openedDate: refDate.toISOString().slice(0, 10),
      statementDay: 20,
      missedPayments12m: 0,
      maxDpd12m: 0,
      status: "active",
    });
    explanation.push(
      "Adding a small FD-backed secured card improves credit mix and expands total available limit.",
    );
  }

  // 6. Close oldest credit card (anti-pattern demo!)
  if (input.closeOldestCard && baseAnalysis.oldestCardId) {
    const target = simAccounts.find((a) => a.id === baseAnalysis.oldestCardId);
    if (target) {
      const displacedBalance = target.currentBalance;
      target.status = "closed";
      target.currentBalance = 0;

      // Realistically, closing a card removes its limit; existing revolving spend shifts onto remaining cards
      const otherCard = simAccounts.find(
        (a) => a.id !== target.id && a.status === "active" && isRevolving(a),
      );
      if (otherCard && displacedBalance > 0) {
        otherCard.currentBalance += displacedBalance;
      }

      explanation.push(
        `Closing ${target.lender} ${target.accountName} wipes ${formatINR(target.creditLimit)} from your limit pool while keeping your spending need — spiking utilization and reducing active revolving age.`,
      );
    }
  }

  const projectedAnalysis = analyzeProfile(simProfile, simAccounts, simRefDate);
  const delta = projectedAnalysis.score - baseAnalysis.score;

  const factorDeltas = baseAnalysis.factors.map((bf) => {
    const af = projectedAnalysis.factors.find((f) => f.key === bf.key)!;
    return {
      key: bf.key,
      label: bf.label,
      before: bf.weightedPoints,
      after: af.weightedPoints,
      pointDelta: af.weightedPoints - bf.weightedPoints,
    };
  });

  const timelineMonths = Math.max(
    input.onTimeMonths,
    input.clearNewInquiriesWait ? 6 : 0,
    input.paydownAmount > 0 || input.limitIncreaseAmount > 0 ? 2 : 0,
    1,
  );

  const homeLoanRateUnlockDeltaPct = Number(
    Math.max(
      0,
      baseAnalysis.band.typicalHomeLoanRate -
        projectedAnalysis.band.typicalHomeLoanRate,
    ).toFixed(2),
  );

  if (explanation.length === 0) {
    explanation.push(
      "Adjust sliders above to preview how balance paydowns, clean EMI streaks, and inquiry discipline move your score.",
    );
  }

  return {
    baseScore: baseAnalysis.score,
    projectedScore: projectedAnalysis.score,
    delta,
    projectedBand: projectedAnalysis.band,
    confidenceRange: projectedAnalysis.confidenceRange,
    baseAnalysis,
    projectedAnalysis,
    factorDeltas,
    timelineMonths,
    annualInterestSaved: Math.round(annualInterestSaved),
    homeLoanRateUnlockDeltaPct,
    explanation,
  };
}

/**
 * Generates a realistic 12-month score trajectory comparing status quo vs optimized plan.
 */
export function buildProjectedTrajectory(
  analysis: ScoreAnalysis,
  targetScore: number,
  completedActionPoints = 0,
  totalActionPoints = 0,
): TrajectoryPoint[] {
  const start = analysis.score;
  const maxRealisticLift = Math.max(
    25,
    Math.min(targetScore - start + 15, totalActionPoints > 0 ? totalActionPoints : 85),
  );
  const endScore = clamp(start + maxRealisticLift, SCORE_MIN, 855);
  const completionBoost = Math.round(completedActionPoints * 0.6);

  const months = ["Now", "M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8", "M9", "M10", "M11", "M12"];
  return months.map((label, idx) => {
    // Utilization wins arrive fast (M1-M3), payment streak & inquiry decay compound (M4-M12)
    const progress = idx === 0 ? 0 : 1 - Math.exp(-idx / 4.2);
    const baselineDrift = idx === 0 ? 0 : Math.min(18, Math.round(idx * (analysis.missedPaymentsTotal > 0 ? 1.1 : 1.5)));
    const optimized = clamp(
      Math.round(start + completionBoost * (idx === 0 ? 0 : 0.25) + (endScore - start) * progress),
      SCORE_MIN,
      SCORE_MAX,
    );
    const currentPath = clamp(start + baselineDrift, SCORE_MIN, SCORE_MAX);

    let milestone: string | undefined;
    if (idx === 2 && analysis.overallUtilizationPct > 30) milestone = "Utilization <30%";
    else if (idx === 6) milestone = "6m Inquiry Decay";
    else if (idx === 9 && endScore >= 750) milestone = "Prime Refi Band";

    return {
      monthLabel: label,
      monthIndex: idx,
      currentPath: idx === 0 ? start : currentPath,
      optimizedPath: idx === 0 ? start : optimized,
      milestone,
    };
  });
}
