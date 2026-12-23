"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Flame,
  Landmark,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ScoreGauge } from "@/components/ScoreGauge";
import { calculateLoanRefinanceSavings } from "@/lib/scoring/loan-savings";
import type { FactorStatus, ProfileDetailResponse } from "@/lib/types";
import { formatINR } from "@/lib/utils";

type NavView =
  | "overview"
  | "actions"
  | "simulator"
  | "payoff"
  | "refinance"
  | "accounts";

interface OverviewViewProps {
  data: ProfileDetailResponse;
  onNavigate: (view: NavView) => void;
}

const STATUS_STYLE: Record<
  FactorStatus,
  { badge: string; bar: string; label: string }
> = {
  excellent: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bar: "#0F9D7A",
    label: "Excellent",
  },
  good: {
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    bar: "#2D5BFF",
    label: "Good",
  },
  fair: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    bar: "#D97706",
    label: "Fair",
  },
  poor: {
    badge: "bg-red-50 text-red-700 border-red-200",
    bar: "#DC2626",
    label: "Needs Work",
  },
};

export function OverviewView({ data, onNavigate }: OverviewViewProps) {
  const { profile, accounts, actions, analysis, trajectory, potentialLiftPoints } =
    data;

  const pendingActions = actions.filter((a) => !a.isCompleted);
  const completedCount = actions.length - pendingActions.length;
  const topQuickWins = pendingActions.slice(0, 3);

  const homeLoan = accounts.find(
    (a) => a.status === "active" && a.accountType === "home_loan" && a.currentBalance > 0,
  );
  const refinancePreview = homeLoan
    ? calculateLoanRefinanceSavings({
        principal: homeLoan.currentBalance,
        currentRatePct: homeLoan.interestRate,
        remainingTenureMonths: Math.max(24, homeLoan.remainingTenureMonths || 180),
        targetScore: Math.max(profile.targetScore, 755),
      })
    : null;

  const cardChartData = analysis.cardDetails.map((c) => ({
    name: `${c.lender.replace(" Bank", "")} ${c.accountName.split(" ")[0]}`,
    utilization: c.utilizationPct,
    balance: c.balance,
    limit: c.limit,
    paydown: c.target30Paydown,
  }));

  const targetGap = Math.max(0, profile.targetScore - analysis.score);

  return (
    <div className="space-y-6">
      {/* Top header summary */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2D5BFF]">
              {profile.personaLabel}
            </span>
            <span className="text-xs text-[#5A6B82]">{profile.city}</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
            {profile.name}&rsquo;s Credit X-Ray
          </h1>
          <p className="mt-0.5 max-w-2xl text-sm text-[#5A6B82]">
            {profile.summary}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate("simulator")}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#E4E9F2] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2D] shadow-xs hover:border-[#2D5BFF]/40 hover:bg-[#FAFBFD]"
          >
            Simulate Move
            <ArrowRight className="arrow-nudge h-3.5 w-3.5 text-[#2D5BFF]" />
          </button>
          <button
            onClick={() => onNavigate("actions")}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#2D5BFF] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            Start Action Plan
            <ArrowRight className="arrow-nudge h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hero Grid: Score Gauge + 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="anim-fade-up delay-1 card-lift flex flex-col items-center justify-between rounded-2xl border border-[#E4E9F2] bg-white p-6 shadow-xs lg:col-span-5">
          <div className="mb-1 flex w-full items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
              Composite Bureau Model
            </span>
            <span className="text-[11px] font-medium text-[#5A6B82]">
              300 – 900 Scale
            </span>
          </div>

          <ScoreGauge
            score={analysis.score}
            targetScore={profile.targetScore}
            confidenceRange={analysis.confidenceRange}
            isThinFile={analysis.isThinFile}
          />

          <p className="mt-4 text-center text-xs leading-relaxed text-[#5A6B82]">
            {analysis.band.approvalOdds}
          </p>

          <div className="mt-4 grid w-full grid-cols-2 gap-2.5 border-t border-[#F1F5F9] pt-4 text-center">
            <div className="rounded-xl bg-[#F8FAFC] px-3 py-2">
              <div className="text-[11px] font-medium text-[#5A6B82]">
                Gap to Target
              </div>
              <div className="mt-0.5 text-base font-bold text-[#0F1B2D] tabular-nums">
                {targetGap > 0 ? `+${targetGap} pts` : "Reached"}
              </div>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] px-3 py-2">
              <div className="text-[11px] font-medium text-[#047857]">
                Action Plan Progress
              </div>
              <div className="mt-0.5 text-base font-bold text-[#0F9D7A] tabular-nums">
                {completedCount}/{actions.length} done
              </div>
            </div>
          </div>
        </div>

        {/* 4 Actionable KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          <div className="anim-fade-up delay-1 card-lift flex flex-col justify-between rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold text-[#5A6B82]">
                Credit Utilization
              </span>
              <div
                className={`rounded-lg p-2 ${
                  analysis.overallUtilizationPct > 30
                    ? "bg-red-50 text-red-600"
                    : "bg-emerald-50 text-emerald-600"
                }`}
              >
                <CreditCard className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[#0F1B2D] tabular-nums">
                {analysis.overallUtilizationPct.toFixed(1)}%
              </div>
              <div className="mt-1 text-xs text-[#5A6B82] tabular-nums">
                {formatINR(analysis.totalRevolvingBalance, { compact: true })} of{" "}
                {formatINR(analysis.totalRevolvingLimit, { compact: true })} used · Peak card{" "}
                <span className="font-semibold text-[#0F1B2D]">
                  {analysis.maxCardUtilizationPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, analysis.overallUtilizationPct)}%`,
                  backgroundColor:
                    analysis.overallUtilizationPct > 50
                      ? "#DC2626"
                      : analysis.overallUtilizationPct > 30
                        ? "#D97706"
                        : "#0F9D7A",
                }}
              />
            </div>
          </div>

          <div className="anim-fade-up delay-2 card-lift flex flex-col justify-between rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold text-[#5A6B82]">
                Biggest Score Drag
              </span>
              <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-xl font-extrabold tracking-tight text-[#0F1B2D]">
                {analysis.biggestDrag.label}
              </div>
              <div className="mt-1 text-xs text-[#5A6B82] tabular-nums">
                Weight {analysis.biggestDrag.weightPct}% ·{" "}
                <span className="font-semibold text-amber-700">
                  {analysis.biggestDrag.maxWeightedPoints -
                    analysis.biggestDrag.weightedPoints}{" "}
                  pts recoverable
                </span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#5A6B82]">
              {analysis.biggestDrag.metricDisplay}
            </p>
          </div>

          <div className="anim-fade-up delay-3 card-lift flex flex-col justify-between rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold text-[#5A6B82]">
                Projected Plan Upside
              </span>
              <div className="rounded-lg bg-emerald-50 p-2 text-[#0F9D7A]">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[#0F9D7A] tabular-nums">
                +{Math.min(180, potentialLiftPoints)} pts
              </div>
              <div className="mt-1 text-xs text-[#5A6B82]">
                Across {pendingActions.length} open 30/60/90-day actions
              </div>
            </div>
            <button
              onClick={() => onNavigate("payoff")}
              className="no-print mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2D5BFF] hover:underline"
            >
              Optimize rupee payoff split
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="anim-fade-up delay-4 card-lift flex flex-col justify-between rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold text-[#5A6B82]">
                Card Interest Burn &amp; FOIR
              </span>
              <div className="rounded-lg bg-rose-50 p-2 text-rose-600">
                <Flame className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-[#0F1B2D] tabular-nums">
                {formatINR(analysis.monthlyInterestBurn)}
                <span className="text-sm font-medium text-[#5A6B82]">/mo</span>
              </div>
              <div className="mt-1 text-xs text-[#5A6B82] tabular-nums">
                Revolving est. · FOIR{" "}
                <span className="font-semibold text-[#0F1B2D]">
                  {analysis.foirPct}%
                </span>{" "}
                of {formatINR(profile.monthlyIncome, { compact: true })} income
              </div>
            </div>
            <div className="mt-3 text-[11px] font-medium text-[#5A6B82]">
              Indian banks prefer FOIR under 45–50% for prime home loans.
            </div>
          </div>
        </div>
      </div>

      {/* Sure-aligned Loan Refinancing Banner */}
      {refinancePreview && refinancePreview.netLifetimeSavings > 40000 && (
        <div className="anim-fade-up delay-3 anim-gradient-hero card-lift flex flex-col justify-between gap-4 rounded-2xl border border-[#0F9D7A]/25 bg-gradient-to-r from-[#0F1B2D] via-[#12304D] to-[#0E443E] p-5 text-white shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Why Score Matters · Refinance Savings Opportunity
              </div>
              <h2 className="mt-0.5 text-lg font-bold tracking-tight">
                Unlock ~{formatINR(refinancePreview.netLifetimeSavings, { compact: true })} net
                savings on your {homeLoan?.lender} home loan
              </h2>
              <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
                Lifting your score from {analysis.score} to {Math.max(profile.targetScore, 755)}+ can drop
                rates from {homeLoan?.interestRate}% toward ~{refinancePreview.targetRatePct}% — saving{" "}
                {formatINR(refinancePreview.monthlySavings)}/month in EMI.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("refinance")}
            className="no-print inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-bold text-[#0F1B2D] transition hover:bg-emerald-300"
          >
            Open Refinance Calculator
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Middle Row: 12-Month Trajectory + 5-Factor Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">
                12-Month Score Trajectory
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Current habits vs. executing your CredLift improvement plan
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-[#5A6B82]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F9D7A]" />
                Optimized Plan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
                Status Quo
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trajectory}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="optGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F9D7A" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#0F9D7A" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E9F2" vertical={false} />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[
                    Math.max(300, Math.floor((analysis.score - 40) / 25) * 25),
                    Math.min(900, Math.ceil((Math.max(profile.targetScore, analysis.score + 60) + 20) / 25) * 25),
                  ]}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #E4E9F2",
                    boxShadow: "0 10px 25px rgba(15,27,45,0.08)",
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={750}
                  stroke="#0F9D7A"
                  strokeDasharray="4 4"
                  strokeOpacity={0.5}
                  label={{
                    value: "750 Prime",
                    position: "insideTopRight",
                    fill: "#047857",
                    fontSize: 10,
                    fontWeight: 600,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="currentPath"
                  name="Status Quo"
                  stroke="#94A3B8"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  fill="transparent"
                  animationDuration={500}
                />
                <Area
                  type="monotone"
                  dataKey="optimizedPath"
                  name="Optimized Plan"
                  stroke="#0F9D7A"
                  strokeWidth={2.5}
                  fill="url(#optGrad)"
                  animationDuration={600}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5 Factor Health Breakdown */}
        <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-base font-bold text-[#0F1B2D]">
            5-Factor Score Breakdown
          </h2>
          <p className="mb-4 text-xs text-[#5A6B82]">
            Weighted contribution above the 300-point floor (max 600 pts)
          </p>
          <div className="space-y-3.5">
            {analysis.factors.map((f) => {
              const st = STATUS_STYLE[f.status];
              return (
                <div key={f.key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F1B2D]">
                      {f.label}{" "}
                      <span className="font-normal text-[#94A3B8]">
                        ({f.weightPct}%)
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#0F1B2D] tabular-nums">
                        {f.weightedPoints}/{f.maxWeightedPoints}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                      >
                        {st.label}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="anim-bar-grow h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${f.score}%`,
                        backgroundColor: st.bar,
                      }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-[#5A6B82]">
                    {f.metricDisplay}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Card Utilization Chart + Top 3 Quick Wins */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Card-by-Card Utilization
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Keep every individual card below the 30% golden threshold
              </p>
            </div>
          </div>

          {cardChartData.length === 0 ? (
            <div className="flex h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAFBFD] text-center">
              <p className="text-sm font-semibold text-[#0F1B2D]">
                No active credit cards added yet
              </p>
              <button
                onClick={() => onNavigate("accounts")}
                className="mt-2 text-xs font-semibold text-[#2D5BFF] hover:underline"
              >
                Add a credit card to inspect utilization →
              </button>
            </div>
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cardChartData}
                  margin={{ top: 10, right: 64, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E9F2" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val}%`, "Utilization"]}
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #E4E9F2",
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine
                    y={30}
                    stroke="#0F9D7A"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    label={{
                      value: "30% Goal",
                      position: "right",
                      fill: "#047857",
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                  <Bar
                    dataKey="utilization"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={56}
                    animationDuration={500}
                  >
                    {cardChartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.utilization > 65
                            ? "#DC2626"
                            : entry.utilization > 30
                              ? "#D97706"
                              : "#0F9D7A"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Highest-ROI Next Steps
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Ranked by estimated score lift and rupee impact
              </p>
            </div>
            <button
              onClick={() => onNavigate("actions")}
              className="no-print text-xs font-semibold text-[#2D5BFF] hover:underline"
            >
              View all {actions.length}
            </button>
          </div>

          <div className="space-y-3">
            {topQuickWins.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0F9D7A]" />
                Every action item on this plan is complete! Try the What-If Simulator to test next goals.
              </div>
            ) : (
              topQuickWins.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onNavigate("actions")}
                  className="group cursor-pointer rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] p-3.5 transition hover:border-[#2D5BFF]/40 hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#0F1B2D] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {item.timeframe}
                        </span>
                        <span className="text-xs font-bold text-[#0F1B2D] group-hover:text-[#2D5BFF]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5A6B82]">
                        {item.description}
                      </p>
                    </div>
                    {item.estimatedPoints > 0 && (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#0F9D7A] tabular-nums">
                        +{item.estimatedPoints} pts
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
