import { analyzeProfile } from "@/lib/scoring/engine";
import type {
  CreditAccount,
  CreditProfile,
  PayoffAllocation,
  PayoffOptimizerResult,
  PayoffStrategyId,
  PayoffStrategyResult,
} from "@/lib/types";

function isActiveCard(a: CreditAccount): boolean {
  return (
    a.status === "active" &&
    (a.accountType === "credit_card" || a.accountType === "secured_card") &&
    a.currentBalance > 0
  );
}

function runAllocationStrategy(
  id: PayoffStrategyId,
  name: string,
  tagline: string,
  bestForBadge: string,
  profile: CreditProfile,
  accounts: CreditAccount[],
  baseScore: number,
  budget: number,
  allocator: (cards: CreditAccount[], remainingBudget: number) => Map<string, number>,
): PayoffStrategyResult {
  const cards = accounts.filter(isActiveCard);
  const paymentMap = allocator(cards, Math.max(0, Math.round(budget)));

  const simulatedAccounts: CreditAccount[] = accounts.map((a) => {
    const pay = paymentMap.get(a.id) ?? 0;
    return {
      ...a,
      currentBalance: Math.max(0, a.currentBalance - pay),
    };
  });

  const projectedAnalysis = analyzeProfile(profile, simulatedAccounts);

  const allocations: PayoffAllocation[] = cards.map((card) => {
    const payAmount = Math.round(paymentMap.get(card.id) ?? 0);
    const newBalance = Math.max(0, card.currentBalance - payAmount);
    const currentUtil = card.creditLimit > 0 ? (card.currentBalance / card.creditLimit) * 100 : 0;
    const newUtil = card.creditLimit > 0 ? (newBalance / card.creditLimit) * 100 : 0;
    const annualInterestSaved = Math.round(payAmount * (card.interestRate / 100));

    return {
      accountId: card.id,
      lender: card.lender,
      accountName: card.accountName,
      currentBalance: card.currentBalance,
      limit: card.creditLimit,
      interestRate: card.interestRate,
      currentUtilizationPct: Number(currentUtil.toFixed(1)),
      payAmount,
      newBalance,
      newUtilizationPct: Number(newUtil.toFixed(1)),
      annualInterestSaved,
      clearsCard: newBalance === 0,
      crosses30Threshold: currentUtil > 30 && newUtil <= 30,
    };
  });

  const budgetUsed = allocations.reduce((s, a) => s + a.payAmount, 0);
  const annualInterestSaved = allocations.reduce((s, a) => s + a.annualInterestSaved, 0);
  const cardsCleared = allocations.filter((a) => a.clearsCard).length;
  const cardsBroughtUnder30 = allocations.filter((a) => a.crosses30Threshold).length;

  return {
    id,
    name,
    tagline,
    budgetUsed,
    projectedScore: projectedAnalysis.score,
    scoreDelta: projectedAnalysis.score - baseScore,
    annualInterestSaved,
    cardsCleared,
    cardsBroughtUnder30,
    allocations: allocations.sort((a, b) => b.payAmount - a.payAmount),
    bestForBadge,
  };
}

/**
 * Compares 3 repayment allocations for any spare rupee budget:
 * 1) Utilization-First: brings highest-utilization cards down past 75%, 50%, 30%, 10%
 * 2) Avalanche: hits highest APR card first to save maximum annual interest
 * 3) Snowball: clears smallest balance card first for quick psychological wins
 */
export function optimizeCardPayoff(
  profile: CreditProfile,
  accounts: CreditAccount[],
  rawBudget: number,
): PayoffOptimizerResult {
  const baseAnalysis = analyzeProfile(profile, accounts);
  const activeCards = accounts.filter(isActiveCard);
  const totalCardBalance = activeCards.reduce((s, c) => s + c.currentBalance, 0);
  const budget = Math.max(0, Math.min(Math.round(rawBudget), Math.max(totalCardBalance, 500000)));

  const utilizationFirst = runAllocationStrategy(
    "utilization_first",
    "Utilization-First",
    "Targets peak single-card spikes above 75%, 50%, and 30% first for fastest bureau lift.",
    "Max Score Lift",
    profile,
    accounts,
    baseAnalysis.score,
    budget,
    (cards, remBudget) => {
      const map = new Map<string, number>();
      const balances = new Map<string, number>(cards.map((c) => [c.id, c.currentBalance]));
      let left = remBudget;

      // Waterfall across bureau threshold bands to crush single-card spikes evenly
      for (const threshold of [0.75, 0.5, 0.3, 0.1, 0.0]) {
        if (left <= 0) break;
        const candidates = [...cards]
          .filter((c) => c.creditLimit > 0 && (balances.get(c.id) ?? 0) > c.creditLimit * threshold)
          .sort((a, b) => {
            const ua = (balances.get(a.id) ?? 0) / a.creditLimit;
            const ub = (balances.get(b.id) ?? 0) / b.creditLimit;
            return ub - ua;
          });

        for (const c of candidates) {
          if (left <= 0) break;
          const bal = balances.get(c.id) ?? 0;
          const targetBal = Math.floor(c.creditLimit * threshold);
          const needed = Math.max(0, bal - targetBal);
          const pay = Math.min(needed, left);
          if (pay > 0) {
            balances.set(c.id, bal - pay);
            map.set(c.id, (map.get(c.id) ?? 0) + pay);
            left -= pay;
          }
        }
      }
      return map;
    },
  );

  const avalanche = runAllocationStrategy(
    "avalanche",
    "Debt Avalanche",
    "Directs every spare rupee to the highest APR card first to slash annual interest burn.",
    "Max Interest Saved",
    profile,
    accounts,
    baseAnalysis.score,
    budget,
    (cards, remBudget) => {
      const map = new Map<string, number>();
      let left = remBudget;
      const sorted = [...cards].sort((a, b) => b.interestRate - a.interestRate);
      for (const c of sorted) {
        if (left <= 0) break;
        const pay = Math.min(c.currentBalance, left);
        map.set(c.id, pay);
        left -= pay;
      }
      return map;
    },
  );

  const snowball = runAllocationStrategy(
    "snowball",
    "Debt Snowball",
    "Eliminates the smallest card balance first to free mental bandwidth and reduce open balances.",
    "Fastest Card Zeroed",
    profile,
    accounts,
    baseAnalysis.score,
    budget,
    (cards, remBudget) => {
      const map = new Map<string, number>();
      let left = remBudget;
      const sorted = [...cards].sort((a, b) => a.currentBalance - b.currentBalance);
      for (const c of sorted) {
        if (left <= 0) break;
        const pay = Math.min(c.currentBalance, left);
        map.set(c.id, pay);
        left -= pay;
      }
      return map;
    },
  );

  const strategies = [utilizationFirst, avalanche, snowball];
  const recommendedStrategyId: PayoffStrategyId =
    utilizationFirst.scoreDelta >= avalanche.scoreDelta
      ? "utilization_first"
      : "avalanche";

  return {
    budget,
    totalCardBalance,
    baseScore: baseAnalysis.score,
    strategies,
    recommendedStrategyId,
  };
}
