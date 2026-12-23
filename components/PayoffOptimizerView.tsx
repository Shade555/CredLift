"use client";

import { useEffect, useState } from "react";
import { Award, CheckCircle2, Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  PayoffOptimizerResult,
  PayoffStrategyId,
  ProfileDetailResponse,
} from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface PayoffOptimizerViewProps {
  data: ProfileDetailResponse;
}

export function PayoffOptimizerView({ data }: PayoffOptimizerViewProps) {
  const { profile, analysis } = data;
  const maxBudget = Math.max(10000, analysis.totalRevolvingBalance);
  const [budget, setBudget] = useState(
    Math.min(
      maxBudget,
      Math.max(10000, Math.round((analysis.totalRevolvingBalance * 0.45) / 5000) * 5000),
    ),
  );
  const [result, setResult] = useState<PayoffOptimizerResult | null>(null);
  const [activeStrategyId, setActiveStrategyId] =
    useState<PayoffStrategyId>("utilization_first");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (analysis.totalRevolvingBalance === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/profiles/${profile.id}/optimize-payoff`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ budget }),
        });
        const json = await res.json();
        if (!cancelled && res.ok) setResult(json);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [profile.id, budget, analysis.totalRevolvingBalance]);

  if (analysis.totalRevolvingBalance === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
          Card Debt &amp; Payoff Optimizer
        </h1>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-8 text-center">
          <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-[#0F9D7A]" />
          <h2 className="text-base font-bold text-[#0F1B2D]">
            Zero revolving card balance!
          </h2>
          <p className="mt-1 text-xs text-[#475569]">
            Switch to <strong>Aarav Mehta</strong> or add an active credit card balance to compare Utilization-First vs. Avalanche vs. Snowball payoff splits.
          </p>
        </div>
      </div>
    );
  }

  const activeStrategy =
    result?.strategies.find((s) => s.id === activeStrategyId) ??
    result?.strategies[0];

  const chartData =
    activeStrategy?.allocations.map((a) => ({
      name: `${a.lender.replace(" Bank", "")} ${a.accountName.split(" ")[0]}`,
      Before: a.currentUtilizationPct,
      After: a.newUtilizationPct,
    })) ?? [];

  const presets = [25000, 50000, 100000, 175000, analysis.totalRevolvingBalance].filter(
    (v, i, arr) => v > 0 && v <= analysis.totalRevolvingBalance && arr.indexOf(v) === i,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
          Card Debt &amp; Payoff Optimizer
        </h1>
        <p className="mt-0.5 text-sm text-[#5A6B82]">
          Enter any extra rupee budget to see the exact per-card split comparing score-maximization against interest savings.
        </p>
      </div>

      {/* Budget input panel */}
      <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
              Spare Repayment Budget
            </span>
            <div className="text-2xl font-extrabold text-[#0F1B2D] tabular-nums">
              {formatINR(budget)}
              <span className="ml-2 text-xs font-medium text-[#5A6B82]">
                of {formatINR(analysis.totalRevolvingBalance)} total card debt
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((val) => (
              <button
                key={val}
                onClick={() => setBudget(val)}
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition ${
                  budget === val
                    ? "bg-[#2D5BFF] text-white"
                    : "border border-[#E4E9F2] bg-[#FAFBFD] text-[#475569] hover:border-[#2D5BFF]/40"
                }`}
              >
                {val === analysis.totalRevolvingBalance
                  ? "Full Clear"
                  : formatINR(val, { compact: true })}
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={5000}
          max={maxBudget}
          step={5000}
          value={Math.min(budget, maxBudget)}
          onChange={(e) => setBudget(Number(e.target.value))}
          className="credlift-slider mt-2 w-full"
        />
      </div>

      {/* 3 Strategy Comparison Cards */}
      {result && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {result.strategies.map((s) => {
            const isSelected = s.id === activeStrategyId;
            const isRec = s.id === result.recommendedStrategyId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveStrategyId(s.id)}
                className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
                  isSelected
                    ? "border-[#2D5BFF] bg-white shadow-md ring-2 ring-[#2D5BFF]/15"
                    : "border-[#E4E9F2] bg-white hover:border-[#CBD5E1]"
                }`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#334155]">
                      {s.bestForBadge}
                    </span>
                    {isRec && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#0F9D7A]">
                        <Award className="h-3 w-3" />
                        Recommended
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[#0F1B2D]">{s.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A6B82]">
                    {s.tagline}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#F1F5F9] pt-3">
                  <div>
                    <div className="text-[10px] font-medium text-[#5A6B82]">
                      Score Lift
                    </div>
                    <div className="text-lg font-extrabold text-[#0F9D7A] tabular-nums">
                      +{s.scoreDelta} pts
                    </div>
                    <div className="text-[10px] text-[#94A3B8] tabular-nums">
                      {result.baseScore} → {s.projectedScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium text-[#5A6B82]">
                      Interest Saved / yr
                    </div>
                    <div className="text-lg font-extrabold text-[#0F1B2D] tabular-nums">
                      {formatINR(s.annualInterestSaved, { compact: true })}
                    </div>
                    <div className="text-[10px] text-[#94A3B8] tabular-nums">
                      {s.cardsBroughtUnder30} card(s) &lt;30% · {s.cardsCleared} zeroed
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Strategy Breakdown + Chart */}
      {activeStrategy && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#0F1B2D]">
                  <Zap className="h-4 w-4 text-[#2D5BFF]" />
                  {activeStrategy.name} — Exact Card Split
                </h2>
                <p className="text-xs text-[#5A6B82]">
                  {loading ? "Recalculating..." : `Total allocated: ${formatINR(activeStrategy.budgetUsed)}`}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E9F2] text-[11px] uppercase tracking-wider text-[#5A6B82]">
                    <th className="py-2 pr-2 font-semibold">Card</th>
                    <th className="py-2 px-2 font-semibold">APR</th>
                    <th className="py-2 px-2 font-semibold">Pay Now</th>
                    <th className="py-2 px-2 font-semibold">New Balance</th>
                    <th className="py-2 pl-2 text-right font-semibold">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {activeStrategy.allocations.map((a) => (
                    <tr key={a.accountId}>
                      <td className="py-3 pr-2">
                        <div className="font-bold text-[#0F1B2D]">{a.lender}</div>
                        <div className="text-[11px] text-[#5A6B82]">{a.accountName}</div>
                      </td>
                      <td className="py-3 px-2 font-mono text-[#5A6B82] tabular-nums">
                        {a.interestRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block rounded-lg px-2 py-1 font-mono font-bold tabular-nums ${
                            a.payAmount > 0
                              ? "bg-[#EFF6FF] text-[#2D5BFF]"
                              : "bg-[#F8FAFC] text-[#94A3B8]"
                          }`}
                        >
                          {formatINR(a.payAmount)}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-mono text-[#0F1B2D] tabular-nums">
                        {formatINR(a.newBalance)}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono tabular-nums">
                        <span className="text-[#94A3B8]">{a.currentUtilizationPct}%</span>
                        <span className="mx-1 text-[#CBD5E1]">→</span>
                        <span
                          className={`font-bold ${
                            a.newUtilizationPct <= 30
                              ? "text-[#0F9D7A]"
                              : a.newUtilizationPct <= 55
                                ? "text-[#D97706]"
                                : "text-[#DC2626]"
                          }`}
                        >
                          {a.newUtilizationPct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-5">
            <h2 className="text-base font-bold text-[#0F1B2D]">
              Before vs. After Utilization
            </h2>
            <p className="mb-3 text-xs text-[#5A6B82]">
              Visualizing how your budget pushes cards below the 30% line
            </p>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 36, left: -16, bottom: 0 }}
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
                    formatter={(v) => [`${v}%`, "Utilization"]}
                    contentStyle={{ borderRadius: 12, border: "1px solid #E4E9F2", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine
                    y={30}
                    stroke="#0F9D7A"
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                    label={{ value: "30%", position: "right", fontSize: 10, fontWeight: 700, fill: "#047857" }}
                  />
                  <Bar dataKey="Before" fill="#CBD5E1" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="After" fill="#2D5BFF" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
