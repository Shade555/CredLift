import { analyzeProfile } from "@/lib/scoring/engine";
import { calculateLoanRefinanceSavings } from "@/lib/scoring/loan-savings";
import type {
  ActionCategory,
  ActionItem,
  ActionPriority,
  ActionTimeframe,
  CreditAccount,
  CreditProfile,
} from "@/lib/types";
import { formatINR } from "@/lib/utils";

export interface GeneratedActionDraft {
  actionKey: string;
  accountId: string | null;
  title: string;
  description: string;
  category: ActionCategory;
  timeframe: ActionTimeframe;
  priority: ActionPriority;
  estimatedPoints: number;
  rupeeImpact: number;
  sortOrder: number;
}

/**
 * Generates concrete, rupee-specific 30/60/90-day improvement actions tailored
 * to the user's exact Indian cards, loans, DPD flags, and inquiries.
 */
export function generateActionDrafts(
  profile: CreditProfile,
  accounts: CreditAccount[],
): GeneratedActionDraft[] {
  const analysis = analyzeProfile(profile, accounts);
  const drafts: GeneratedActionDraft[] = [];
  let order = 1;

  // 1. Utilization spike actions per card (highest ROI, 30-day cycle)
  for (const card of analysis.cardDetails) {
    if (card.utilizationPct > 30 && card.target30Paydown > 0) {
      const annualInterest = Math.round(
        card.target30Paydown * (card.interestRate / 100),
      );
      const pts =
        card.utilizationPct > 75 ? 28 : card.utilizationPct > 50 ? 20 : 12;
      drafts.push({
        actionKey: `util-30-${card.accountId}`,
        accountId: card.accountId,
        title: `Pay ${formatINR(card.target30Paydown)} on ${card.lender} ${card.accountName}`,
        description: `Drops this card from ${card.utilizationPct}% down to 30% utilization (${formatINR(card.limit)} limit). Pay 3 days before statement day (${card.statementDay ?? 15}th) so the bureau records the lower balance.`,
        category: "utilization",
        timeframe: "30d",
        priority: card.utilizationPct > 60 ? "high" : "medium",
        estimatedPoints: pts,
        rupeeImpact: annualInterest,
        sortOrder: order++,
      });
    }
  }

  // 2. Statement-date optimization if cards exist
  if (analysis.cardDetails.length > 0) {
    const topCard = analysis.cardDetails[0];
    drafts.push({
      actionKey: "statement-date-hack",
      accountId: topCard.accountId,
      title: `Shift bill payment before statement day (${topCard.statementDay ?? 15}th)`,
      description:
        "Even full-bill payers get hit by high utilization if spending crosses 30% before the statement generates. Pre-paying mid-cycle lowers reported utilization within 1 reporting cycle.",
      category: "utilization",
      timeframe: "30d",
      priority: analysis.overallUtilizationPct > 25 ? "high" : "low",
      estimatedPoints: analysis.overallUtilizationPct > 25 ? 10 : 4,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 3. Payment hygiene / Auto-debit
  if (analysis.missedPaymentsTotal > 0) {
    drafts.push({
      actionKey: "enable-auto-debit-streak",
      accountId: null,
      title: "Enable NACH / Auto-debit on all EMIs & card minimums",
      description: `You have ${analysis.missedPaymentsTotal} missed payment(s) in the last 12 months (max ${analysis.maxDpd}d DPD). Automating due payments builds a clean streak that outweighs older slips every month.`,
      category: "payment",
      timeframe: "30d",
      priority: "high",
      estimatedPoints: 24,
      rupeeImpact: 3600,
      sortOrder: order++,
    });
  } else {
    drafts.push({
      actionKey: "maintain-zero-dpd",
      accountId: null,
      title: "Maintain 100% on-time EMI & card autopay streak",
      description:
        "Payment history accounts for ~35% of your score. Fund your primary debit account at least 48 hours ahead of auto-debit dates to prevent accidental bounce charges.",
      category: "payment",
      timeframe: "60d",
      priority: "medium",
      estimatedPoints: 8,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 4. Settled / written-off remediation
  if (profile.hasSettledAccount || accounts.some((a) => a.status === "settled")) {
    drafts.push({
      actionKey: "convert-settled-to-closed",
      accountId: accounts.find((a) => a.status === "settled")?.id ?? null,
      title: "Convert 'Settled' remark to 'Closed' via NOC",
      description:
        "Contact the lender to pay the waived residual principal and collect a No Objection Certificate (NOC). Updating 'Settled' → 'Closed' removes a major red flag during loan underwriting.",
      category: "dispute",
      timeframe: "90d",
      priority: "high",
      estimatedPoints: 30,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 5. Inquiry freeze
  if (profile.hardInquiries6m >= 2) {
    drafts.push({
      actionKey: "freeze-hard-inquiries",
      accountId: null,
      title: `Pause new credit applications for 6 months (${profile.hardInquiries6m} pulls)`,
      description:
        "Every formal loan or card application logs a hard inquiry. Avoid comparison-site shotgun pulls and wait for existing inquiries to roll off the trailing 6-month window.",
      category: "inquiries",
      timeframe: "60d",
      priority: profile.hardInquiries6m >= 4 ? "high" : "medium",
      estimatedPoints: profile.hardInquiries6m >= 4 ? 22 : 11,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 6. Bureau report audit & dispute
  drafts.push({
    actionKey: "audit-bureau-report",
    accountId: null,
    title: "Audit full bureau report for DPD or limit errors",
    description:
      "Check your free annual report across CIBIL/Experian/Equifax for wrong DPD tags, outdated card limits, duplicate inquiries, or closed loans still reported as active.",
    category: "dispute",
    timeframe: "30d",
    priority: analysis.missedPaymentsTotal > 0 ? "high" : "medium",
    estimatedPoints: 12,
    rupeeImpact: 0,
    sortOrder: order++,
  });

  // 7. Credit limit increase (if utilization > 25% and payment record clean)
  if (analysis.overallUtilizationPct > 25 && analysis.missedPaymentsTotal === 0) {
    drafts.push({
      actionKey: "request-limit-enhancement",
      accountId: analysis.cardDetails[0]?.accountId ?? null,
      title: "Request a soft-pull credit limit increase",
      description:
        "Ask your primary card issuer for a pre-approved limit enhancement (no hard inquiry) to widen your denominator and drop utilization automatically.",
      category: "utilization",
      timeframe: "60d",
      priority: "medium",
      estimatedPoints: 14,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 8. Thin-file / Credit mix builder
  if (profile.isNewToCredit || analysis.activeAccountsCount <= 1) {
    drafts.push({
      actionKey: "fd-backed-secured-card",
      accountId: null,
      title: "Build history with a low-limit FD-backed secured card",
      description:
        "Keep monthly spends under 15% of the FD limit (e.g., ₹3,000 on a ₹25,000 limit) and auto-pay in full for 6–12 months to graduate to prime unsecured cards.",
      category: "mix",
      timeframe: "60d",
      priority: "high",
      estimatedPoints: 26,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  } else if (analysis.securedCount === 0) {
    drafts.push({
      actionKey: "protect-credit-mix",
      accountId: null,
      title: "Keep oldest card active to protect credit age & mix",
      description:
        "Avoid opening random personal loans solely for mix. Keep your oldest zero-annual-fee card open with a small recurring utility bill every quarter.",
      category: "history",
      timeframe: "90d",
      priority: "low",
      estimatedPoints: 8,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  } else {
    drafts.push({
      actionKey: "protect-oldest-card",
      accountId: analysis.oldestCardId,
      title: "Never close your oldest credit card account",
      description:
        "Your oldest card anchors your average credit age (15% of score). Keep it open with a small recurring bill (e.g., OTT or mobile recharge) on autopay.",
      category: "history",
      timeframe: "90d",
      priority: "low",
      estimatedPoints: 6,
      rupeeImpact: 0,
      sortOrder: order++,
    });
  }

  // 9. Sure-aligned Home Loan Refinance Opportunity!
  const homeLoan = accounts.find(
    (a) => a.status === "active" && a.accountType === "home_loan" && a.currentBalance > 0,
  );
  if (homeLoan && profile.targetScore >= 750 && homeLoan.interestRate > 8.4) {
    const savings = calculateLoanRefinanceSavings({
      principal: homeLoan.currentBalance,
      currentRatePct: homeLoan.interestRate,
      remainingTenureMonths: Math.max(24, homeLoan.remainingTenureMonths || 180),
      targetScore: profile.targetScore,
    });
    if (savings.netLifetimeSavings > 50000) {
      drafts.push({
        actionKey: `refinance-${homeLoan.id}`,
        accountId: homeLoan.id,
        title: `Refinance ${homeLoan.lender} home loan once you hit ${profile.targetScore}+`,
        description: `Moving from ${homeLoan.interestRate}% → ~${savings.targetRatePct}% cuts your EMI by ${formatINR(savings.monthlySavings)}/mo and saves ~${formatINR(savings.netLifetimeSavings, { compact: true })} net over the remaining tenure.`,
        category: "refinance",
        timeframe: "90d",
        priority: "high",
        estimatedPoints: 0,
        rupeeImpact: savings.netLifetimeSavings,
        sortOrder: order++,
      });
    }
  }

  return drafts;
}

export function hydrateActionDrafts(
  profileId: string,
  drafts: GeneratedActionDraft[],
): ActionItem[] {
  return drafts.map((d) => ({
    id: `${profileId}-${d.actionKey}`,
    profileId,
    accountId: d.accountId,
    title: d.title,
    description: d.description,
    category: d.category,
    timeframe: d.timeframe,
    priority: d.priority,
    estimatedPoints: d.estimatedPoints,
    rupeeImpact: d.rupeeImpact,
    isCompleted: false,
    completedAt: null,
    sortOrder: d.sortOrder,
    actionKey: d.actionKey,
  }));
}
