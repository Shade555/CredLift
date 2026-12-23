export type AccountType =
  | "credit_card"
  | "home_loan"
  | "auto_loan"
  | "personal_loan"
  | "education_loan"
  | "secured_card";

export type AccountStatus = "active" | "closed" | "settled";

export type ActionCategory =
  | "utilization"
  | "payment"
  | "inquiries"
  | "history"
  | "mix"
  | "dispute"
  | "refinance";

export type ActionTimeframe = "30d" | "60d" | "90d";
export type ActionPriority = "high" | "medium" | "low";
export type FactorStatus = "excellent" | "good" | "fair" | "poor";

export interface CreditProfile {
  id: string;
  slug: string;
  name: string;
  personaLabel: string;
  city: string;
  summary: string;
  monthlyIncome: number;
  targetScore: number;
  isNewToCredit: boolean;
  hardInquiries6m: number;
  hasSettledAccount: boolean;
  hasWrittenOffAccount: boolean;
  cleanEmiStreakMonths: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreditAccount {
  id: string;
  profileId: string;
  lender: string;
  accountName: string;
  accountType: AccountType;
  isSecured: boolean;
  creditLimit: number;
  currentBalance: number;
  interestRate: number;
  emiAmount: number;
  remainingTenureMonths: number;
  openedDate: string;
  statementDay: number | null;
  missedPayments12m: number;
  maxDpd12m: number;
  status: AccountStatus;
  createdAt?: string;
}

export interface ActionItem {
  id: string;
  profileId: string;
  accountId: string | null;
  title: string;
  description: string;
  category: ActionCategory;
  timeframe: ActionTimeframe;
  priority: ActionPriority;
  estimatedPoints: number;
  rupeeImpact: number;
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
  actionKey: string;
}

export interface ScoreHistoryPoint {
  id: string;
  profileId: string;
  recordedMonth: string;
  score: number;
  utilizationPct: number;
  eventNote: string | null;
}

export interface SimulationSnapshot {
  id: string;
  profileId: string;
  label: string;
  paydownAmount: number;
  onTimeMonths: number;
  limitIncreaseAmount: number;
  avoidNewInquiries: boolean;
  addSecuredMix: boolean;
  closeOldestCard: boolean;
  clearNewInquiriesWait: boolean;
  baseScore: number;
  projectedScore: number;
  delta: number;
  createdAt: string;
}

export interface FactorBreakdown {
  key: "payment_history" | "utilization" | "credit_age" | "credit_mix" | "inquiries";
  label: string;
  weightPct: number;
  score: number; // 0..100
  weightedPoints: number; // contribution out of 600 points above 300 floor
  maxWeightedPoints: number;
  status: FactorStatus;
  metricDisplay: string;
  insight: string;
  recommendation: string;
}

export interface ScoreBand {
  label: string;
  tier: "poor" | "fair" | "good" | "very_good" | "excellent";
  minScore: number;
  maxScore: number;
  color: string;
  bgTint: string;
  approvalOdds: string;
  typicalHomeLoanRate: number;
}

export interface CardUtilizationDetail {
  accountId: string;
  lender: string;
  accountName: string;
  limit: number;
  balance: number;
  utilizationPct: number;
  interestRate: number;
  statementDay: number | null;
  target30Paydown: number;
  target10Paydown: number;
  status: FactorStatus;
}

export interface ScoreAnalysis {
  score: number;
  band: ScoreBand;
  confidenceRange: [number, number];
  isThinFile: boolean;
  factors: FactorBreakdown[];
  biggestDrag: FactorBreakdown;
  overallUtilizationPct: number;
  maxCardUtilizationPct: number;
  totalRevolvingLimit: number;
  totalRevolvingBalance: number;
  totalLoanBalance: number;
  totalMonthlyEmi: number;
  foirPct: number; // Fixed Obligation to Income Ratio
  oldestAccountMonths: number;
  averageAccountMonths: number;
  oldestCardId: string | null;
  securedCount: number;
  unsecuredCount: number;
  activeAccountsCount: number;
  missedPaymentsTotal: number;
  maxDpd: number;
  cardDetails: CardUtilizationDetail[];
  quickSummary: string;
  monthlyInterestBurn: number;
}

export interface SimulationInput {
  paydownAmount: number;
  onTimeMonths: number;
  limitIncreaseAmount: number;
  avoidNewInquiries: boolean;
  addSecuredMix: boolean;
  closeOldestCard: boolean;
  clearNewInquiriesWait: boolean;
}

export interface TrajectoryPoint {
  monthLabel: string;
  monthIndex: number;
  currentPath: number;
  optimizedPath: number;
  milestone?: string;
}

export interface SimulationResult {
  baseScore: number;
  projectedScore: number;
  delta: number;
  projectedBand: ScoreBand;
  confidenceRange: [number, number];
  baseAnalysis: ScoreAnalysis;
  projectedAnalysis: ScoreAnalysis;
  factorDeltas: {
    key: FactorBreakdown["key"];
    label: string;
    before: number;
    after: number;
    pointDelta: number;
  }[];
  timelineMonths: number;
  annualInterestSaved: number;
  homeLoanRateUnlockDeltaPct: number;
  explanation: string[];
}

export type PayoffStrategyId = "utilization_first" | "avalanche" | "snowball";

export interface PayoffAllocation {
  accountId: string;
  lender: string;
  accountName: string;
  currentBalance: number;
  limit: number;
  interestRate: number;
  currentUtilizationPct: number;
  payAmount: number;
  newBalance: number;
  newUtilizationPct: number;
  annualInterestSaved: number;
  clearsCard: boolean;
  crosses30Threshold: boolean;
}

export interface PayoffStrategyResult {
  id: PayoffStrategyId;
  name: string;
  tagline: string;
  budgetUsed: number;
  projectedScore: number;
  scoreDelta: number;
  annualInterestSaved: number;
  cardsCleared: number;
  cardsBroughtUnder30: number;
  allocations: PayoffAllocation[];
  bestForBadge: string;
}

export interface PayoffOptimizerResult {
  budget: number;
  totalCardBalance: number;
  baseScore: number;
  strategies: PayoffStrategyResult[];
  recommendedStrategyId: PayoffStrategyId;
}

export interface LoanSavingsInput {
  principal: number;
  currentRatePct: number;
  remainingTenureMonths: number;
  targetScore: number;
  targetRatePct?: number;
  processingFeePct?: number;
}

export interface AmortizationPoint {
  year: number;
  currentBalance: number;
  refinancedBalance: number;
  currentCumInterest: number;
  refinancedCumInterest: number;
  interestSavedSoFar: number;
}

export interface BankRateBenchmark {
  bank: string;
  rate800Plus: string;
  rate750to799: string;
  rate700to749: string;
  processingFee: string;
}

export interface LoanSavingsResult {
  principal: number;
  currentRatePct: number;
  targetRatePct: number;
  rateReductionPct: number;
  remainingTenureMonths: number;
  currentEmi: number;
  newEmi: number;
  monthlySavings: number;
  currentTotalInterest: number;
  newTotalInterest: number;
  lifetimeInterestSaved: number;
  refinanceFeeCost: number;
  netLifetimeSavings: number;
  breakEvenMonths: number | null;
  targetBand: ScoreBand;
  amortization: AmortizationPoint[];
  benchmarks: BankRateBenchmark[];
}

export interface ProfileSummary {
  id: string;
  slug: string;
  name: string;
  personaLabel: string;
  city: string;
  summary: string;
  targetScore: number;
  isNewToCredit: boolean;
  isDemo: boolean;
  score: number;
  band: ScoreBand;
  utilizationPct: number;
  pendingActions: number;
  completedActions: number;
  potentialPoints: number;
}

export interface ProfileDetailResponse {
  profile: CreditProfile;
  accounts: CreditAccount[];
  actions: ActionItem[];
  history: ScoreHistoryPoint[];
  simulations: SimulationSnapshot[];
  analysis: ScoreAnalysis;
  trajectory: TrajectoryPoint[];
  potentialLiftPoints: number;
  dataSource: "neon_postgres" | "demo_memory";
}
