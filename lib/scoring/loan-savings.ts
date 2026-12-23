import { INDIAN_BANK_BENCHMARKS, getScoreBand } from "@/lib/scoring/constants";
import type {
  AmortizationPoint,
  LoanSavingsInput,
  LoanSavingsResult,
} from "@/lib/types";

/**
 * Standard reducing-balance EMI formula: P * r * (1+r)^n / ((1+r)^n - 1)
 */
export function calculateEmi(
  principal: number,
  annualRatePct: number,
  tenureMonths: number,
): number {
  const P = Math.max(0, principal);
  const n = Math.max(1, Math.round(tenureMonths));
  const r = Math.max(0, annualRatePct) / 12 / 100;
  if (P === 0) return 0;
  if (r === 0) return Math.round(P / n);
  const factor = Math.pow(1 + r, n);
  return Math.round((P * r * factor) / (factor - 1));
}

function buildAmortizationSchedule(
  principal: number,
  currentRatePct: number,
  targetRatePct: number,
  tenureMonths: number,
): AmortizationPoint[] {
  const rCurr = Math.max(0, currentRatePct) / 12 / 100;
  const rNew = Math.max(0, targetRatePct) / 12 / 100;
  const emiCurr = calculateEmi(principal, currentRatePct, tenureMonths);
  const emiNew = calculateEmi(principal, targetRatePct, tenureMonths);

  let balCurr = principal;
  let balNew = principal;
  let cumIntCurr = 0;
  let cumIntNew = 0;

  const points: AmortizationPoint[] = [];
  const totalYears = Math.ceil(tenureMonths / 12);

  for (let m = 1; m <= tenureMonths; m++) {
    const intCurr = balCurr * rCurr;
    const intNew = balNew * rNew;
    cumIntCurr += intCurr;
    cumIntNew += intNew;
    balCurr = Math.max(0, balCurr - (emiCurr - intCurr));
    balNew = Math.max(0, balNew - (emiNew - intNew));

    if (m % 12 === 0 || m === tenureMonths) {
      const year = Math.min(totalYears, Math.ceil(m / 12));
      points.push({
        year,
        currentBalance: Math.round(balCurr),
        refinancedBalance: Math.round(balNew),
        currentCumInterest: Math.round(cumIntCurr),
        refinancedCumInterest: Math.round(cumIntNew),
        interestSavedSoFar: Math.max(0, Math.round(cumIntCurr - cumIntNew)),
      });
    }
  }

  return points;
}

export function calculateLoanRefinanceSavings(
  input: LoanSavingsInput,
): LoanSavingsResult {
  const principal = Math.max(0, Math.round(input.principal));
  const currentRatePct = Math.max(0.5, Math.min(24, Number(input.currentRatePct)));
  const remainingTenureMonths = Math.max(
    12,
    Math.min(360, Math.round(input.remainingTenureMonths)),
  );
  const targetBand = getScoreBand(input.targetScore);

  const suggestedRate = targetBand.typicalHomeLoanRate;
  const targetRatePct =
    input.targetRatePct !== undefined
      ? Math.max(0.5, Math.min(24, Number(input.targetRatePct)))
      : Math.min(currentRatePct, suggestedRate);

  const processingFeePct = input.processingFeePct ?? 0.5;
  // Typical Indian balance-transfer cost (processing + legal/valuation/MODT capped conservatively)
  const refinanceFeeCost =
    targetRatePct < currentRatePct
      ? Math.min(35000, Math.round(principal * (processingFeePct / 100)))
      : 0;

  const currentEmi = calculateEmi(principal, currentRatePct, remainingTenureMonths);
  const newEmi = calculateEmi(principal, targetRatePct, remainingTenureMonths);
  const monthlySavings = Math.max(0, currentEmi - newEmi);

  const currentTotalInterest = Math.max(
    0,
    currentEmi * remainingTenureMonths - principal,
  );
  const newTotalInterest = Math.max(0, newEmi * remainingTenureMonths - principal);
  const lifetimeInterestSaved = Math.max(0, currentTotalInterest - newTotalInterest);
  const netLifetimeSavings = Math.max(0, lifetimeInterestSaved - refinanceFeeCost);
  const breakEvenMonths =
    monthlySavings > 0 ? Math.ceil(refinanceFeeCost / monthlySavings) : null;

  const amortization = buildAmortizationSchedule(
    principal,
    currentRatePct,
    targetRatePct,
    remainingTenureMonths,
  );

  return {
    principal,
    currentRatePct: Number(currentRatePct.toFixed(2)),
    targetRatePct: Number(targetRatePct.toFixed(2)),
    rateReductionPct: Number(Math.max(0, currentRatePct - targetRatePct).toFixed(2)),
    remainingTenureMonths,
    currentEmi,
    newEmi,
    monthlySavings,
    currentTotalInterest,
    newTotalInterest,
    lifetimeInterestSaved,
    refinanceFeeCost,
    netLifetimeSavings,
    breakEvenMonths,
    targetBand,
    amortization,
    benchmarks: INDIAN_BANK_BENCHMARKS,
  };
}
