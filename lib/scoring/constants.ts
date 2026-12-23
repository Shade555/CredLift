import type { BankRateBenchmark, ScoreBand } from "@/lib/types";

export const SCORE_MIN = 300;
export const SCORE_MAX = 900;
export const SCORE_SPREAD = SCORE_MAX - SCORE_MIN; // 600

export const FACTOR_WEIGHTS = {
  payment_history: 0.35,
  utilization: 0.30,
  credit_age: 0.15,
  credit_mix: 0.10,
  inquiries: 0.10,
} as const;

export const SCORE_BANDS: ScoreBand[] = [
  {
    label: "Poor",
    tier: "poor",
    minScore: 300,
    maxScore: 649,
    color: "#DC2626",
    bgTint: "#FEF2F2",
    approvalOdds: "Low — high rejection or NBFC-only risk pricing",
    typicalHomeLoanRate: 10.35,
  },
  {
    label: "Fair",
    tier: "fair",
    minScore: 650,
    maxScore: 699,
    color: "#D97706",
    bgTint: "#FFFBEB",
    approvalOdds: "Moderate — typically approved with a 0.75–1.5% markup",
    typicalHomeLoanRate: 9.45,
  },
  {
    label: "Good",
    tier: "good",
    minScore: 700,
    maxScore: 749,
    color: "#2563EB",
    bgTint: "#EFF6FF",
    approvalOdds: "Strong — eligible at most banks, small spread above base",
    typicalHomeLoanRate: 8.75,
  },
  {
    label: "Very Good",
    tier: "very_good",
    minScore: 750,
    maxScore: 799,
    color: "#0F9D7A",
    bgTint: "#ECFDF5",
    approvalOdds: "Preferred — unlocks standard prime advertised rates",
    typicalHomeLoanRate: 8.20,
  },
  {
    label: "Excellent",
    tier: "excellent",
    minScore: 800,
    maxScore: 900,
    color: "#047857",
    bgTint: "#D1FAE5",
    approvalOdds: "Tier-1 Prime — lowest rate tiers & fee waiver leverage",
    typicalHomeLoanRate: 7.75,
  },
];

export function getScoreBand(score: number): ScoreBand {
  const clamped = Math.max(SCORE_MIN, Math.min(SCORE_MAX, Math.round(score)));
  return (
    SCORE_BANDS.find((b) => clamped >= b.minScore && clamped <= b.maxScore) ??
    SCORE_BANDS[0]
  );
}

/**
 * Indicative floating home loan rate bands across major Indian lenders.
 * Shown explicitly as illustrative benchmarks for refinancing awareness.
 */
export const INDIAN_BANK_BENCHMARKS: BankRateBenchmark[] = [
  {
    bank: "SBI Home Loan",
    rate800Plus: "7.55% – 7.95%",
    rate750to799: "7.85% – 8.25%",
    rate700to749: "8.40% – 8.95%",
    processingFee: "0.35% (capped)",
  },
  {
    bank: "HDFC Bank",
    rate800Plus: "7.75% – 8.15%",
    rate750to799: "8.05% – 8.50%",
    rate700to749: "8.60% – 9.15%",
    processingFee: "0.50% or ₹3,000+",
  },
  {
    bank: "ICICI Bank",
    rate800Plus: "7.80% – 8.20%",
    rate750to799: "8.10% – 8.55%",
    rate700to749: "8.70% – 9.25%",
    processingFee: "0.50% – 1.00%",
  },
  {
    bank: "Axis Bank",
    rate800Plus: "7.85% – 8.25%",
    rate750to799: "8.15% – 8.60%",
    rate700to749: "8.75% – 9.35%",
    processingFee: "Up to 1.00%",
  },
  {
    bank: "Kotak Mahindra",
    rate800Plus: "7.80% – 8.20%",
    rate750to799: "8.10% – 8.50%",
    rate700to749: "8.65% – 9.20%",
    processingFee: "0.50%",
  },
];

export const DISPUTE_CHECKLIST = [
  {
    id: "wrong-dpd",
    title: "Check for incorrect DPD (Days Past Due) tags",
    detail:
      "Verify every month's payment grid shows '000' or 'STD'. Even a bank-delayed auto-debit posted as '030' can suppress your score by 40–70 points.",
  },
  {
    id: "closed-still-active",
    title: "Confirm closed loans show 'Closed', not 'Settled' or 'Active'",
    detail:
      "A 'Settled' remark signals a partial write-off to lenders. Obtain an NOC and pay any residual waiver balance to update status to 'Closed'.",
  },
  {
    id: "unknown-accounts",
    title: "Audit PAN-linked accounts you don't recognize",
    detail:
      "Spot unauthorized credit cards, BNPL credit lines, or consumer durable loans mistakenly tagged to your PAN.",
  },
  {
    id: "duplicate-inquiries",
    title: "Flag duplicate or unauthorized hard inquiries",
    detail:
      "Loan comparison portals sometimes trigger multiple pulls within 24 hours. Dispute unconsented inquiries directly on the bureau portal.",
  },
  {
    id: "wrong-limit",
    title: "Verify reported credit card limits match actual limits",
    detail:
      "If a bank reports an older, lower limit after a limit hike, your reported utilization stays artificially inflated.",
  },
];
