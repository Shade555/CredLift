"use client";

import { useEffect, useState } from "react";
import { Info, Landmark, TrendingDown } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LoanSavingsResult, ProfileDetailResponse } from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface LoanSavingsViewProps {
  data: ProfileDetailResponse;
}

export function LoanSavingsView({ data }: LoanSavingsViewProps) {
  const { profile, accounts } = data;
  const homeLoan = accounts.find(
    (a) => a.status === "active" && a.accountType === "home_loan" && a.currentBalance > 0,
  );

  const [principal, setPrincipal] = useState(homeLoan?.currentBalance ?? 4000000);
  const [currentRatePct, setCurrentRatePct] = useState(homeLoan?.interestRate ?? 9.45);
  const [tenureYears, setTenureYears] = useState(
    homeLoan?.remainingTenureMonths ? Math.round(homeLoan.remainingTenureMonths / 12) : 15,
  );
  const [targetScore, setTargetScore] = useState(Math.max(profile.targetScore, 775));
  const [processingFeePct, setProcessingFeePct] = useState(0.5);
  const [result, setResult] = useState<LoanSavingsResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await fetch("/api/loan-savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          principal,
          currentRatePct,
          remainingTenureMonths: tenureYears * 12,
          targetScore,
          processingFeePct,
        }),
      });
      const json = await res.json();
      if (!cancelled && res.ok) setResult(json);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [principal, currentRatePct, tenureYears, targetScore, processingFeePct]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F9D7A]">
            <Landmark className="h-3.5 w-3.5" />
            Credit Score → Real Rupee Savings
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
            Home Loan Refinance Savings
          </h1>
          <p className="mt-0.5 text-sm text-[#5A6B82]">
            {homeLoan
              ? `Pre-filled from your active ${homeLoan.lender} home loan (${formatINR(homeLoan.currentBalance, { compact: true })} at ${homeLoan.interestRate}%).`
              : "Explore how reaching a prime 750–800+ score slashes interest rates on a typical Indian home loan."}
          </p>
        </div>
      </div>

      {/* Controls + Big Savings Hero */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-5">
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[#0F1B2D]">Outstanding Principal</span>
              <span className="font-mono font-bold text-[#2D5BFF] tabular-nums">
                {formatINR(principal, { compact: true })}
              </span>
            </div>
            <input
              type="range"
              min={1000000}
              max={15000000}
              step={100000}
              value={principal}
              onChange={(e) => setPrincipal(Number(e.target.value))}
              className="credlift-slider w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[#0F1B2D]">Current Interest Rate</span>
              <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                {currentRatePct.toFixed(2)}% p.a.
              </span>
            </div>
            <input
              type="range"
              min={7.5}
              max={11.5}
              step={0.05}
              value={currentRatePct}
              onChange={(e) => setCurrentRatePct(Number(e.target.value))}
              className="credlift-slider w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[#0F1B2D]">Remaining Tenure</span>
              <span className="font-mono font-bold text-[#0F1B2D] tabular-nums">
                {tenureYears} years ({tenureYears * 12} EMIs)
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={25}
              step={1}
              value={tenureYears}
              onChange={(e) => setTenureYears(Number(e.target.value))}
              className="credlift-slider w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[#0F1B2D]">Target Credit Score</span>
              <span className="font-mono font-bold text-[#0F9D7A] tabular-nums">
                {targetScore} ({result?.targetBand.label ?? "Prime"})
              </span>
            </div>
            <input
              type="range"
              min={650}
              max={850}
              step={5}
              value={targetScore}
              onChange={(e) => setTargetScore(Number(e.target.value))}
              className="credlift-slider w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-[#94A3B8]">
              <span>650 (9.45%)</span>
              <span>700 (8.75%)</span>
              <span>750 (8.20%)</span>
              <span>800+ (7.75%)</span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[#0F1B2D]">Transfer / Legal Fee %</span>
              <span className="font-mono font-bold text-[#5A6B82] tabular-nums">
                {processingFeePct.toFixed(2)}% (capped ₹35k)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={processingFeePct}
              onChange={(e) => setProcessingFeePct(Number(e.target.value))}
              className="credlift-slider w-full"
            />
          </div>
        </div>

        <div className="space-y-4 lg:col-span-7">
          {result && (
            <>
              <div className="anim-gradient-hero card-lift rounded-2xl bg-gradient-to-br from-[#0F1B2D] via-[#132944] to-[#0B3B36] p-6 text-white shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <TrendingDown className="h-4 w-4" />
                  Net Lifetime Interest Saved (After Refi Fees)
                </div>
                <div className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums">
                  {formatINR(result.netLifetimeSavings)}
                </div>
                <div className="mt-2 text-xs text-slate-300 tabular-nums">
                  Rate drop:{" "}
                  <strong className="text-white">
                    {result.currentRatePct}% → {result.targetRatePct}%
                  </strong>{" "}
                  (-{result.rateReductionPct}% p.a.) · Est. transfer fee:{" "}
                  {formatINR(result.refinanceFeeCost)}
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-xs">
                  <div>
                    <div className="text-slate-400">Current EMI</div>
                    <div className="mt-0.5 text-lg font-bold tabular-nums">
                      {formatINR(result.currentEmi)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Target EMI</div>
                    <div className="mt-0.5 text-lg font-bold text-emerald-300 tabular-nums">
                      {formatINR(result.newEmi)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Break-Even</div>
                    <div className="mt-0.5 text-lg font-bold tabular-nums">
                      {result.breakEvenMonths !== null
                        ? `${result.breakEvenMonths} mo`
                        : "—"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
                <h2 className="text-base font-bold text-[#0F1B2D]">
                  Cumulative Interest Paid Over Tenure
                </h2>
                <p className="mb-3 text-xs text-[#5A6B82]">
                  The emerald gap shows total rupees kept in your pocket as years compound
                </p>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={result.amortization}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E9F2" vertical={false} />
                      <XAxis
                        dataKey="year"
                        tickFormatter={(y) => `Y${y}`}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        width={46}
                        tickFormatter={(v) => formatINR(Number(v), { compact: true })}
                        tick={{ fontSize: 10, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val) => formatINR(Number(val))}
                        labelFormatter={(y) => `Year ${y}`}
                        contentStyle={{ borderRadius: 12, border: "1px solid #E4E9F2", fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area
                        type="monotone"
                        dataKey="currentCumInterest"
                        name="Current Rate Interest"
                        stroke="#DC2626"
                        fill="#FEE2E2"
                        fillOpacity={0.35}
                        strokeWidth={2}
                        animationDuration={450}
                      />
                      <Area
                        type="monotone"
                        dataKey="refinancedCumInterest"
                        name="Refinanced Rate Interest"
                        stroke="#0F9D7A"
                        fill="#D1FAE5"
                        fillOpacity={0.45}
                        strokeWidth={2.5}
                        animationDuration={550}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Indian Lender Benchmark Table */}
      {result && (
        <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Indicative Indian Lender Rate Tiers
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Typical floating home loan spreads mapped against credit score brackets
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-medium text-[#5A6B82]">
              <Info className="h-3 w-3" />
              Illustrative ranges — verify live lender quotes
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E9F2] text-[11px] uppercase tracking-wider text-[#5A6B82]">
                  <th className="py-2 pr-3 font-semibold">Lender</th>
                  <th className="py-2 px-3 font-semibold text-emerald-700">800+ Excellent</th>
                  <th className="py-2 px-3 font-semibold text-blue-700">750–799 Very Good</th>
                  <th className="py-2 px-3 font-semibold text-amber-700">700–749 Good</th>
                  <th className="py-2 pl-3 text-right font-semibold">Processing Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {result.benchmarks.map((b) => (
                  <tr key={b.bank} className="hover:bg-[#FAFBFD]">
                    <td className="py-2.5 pr-3 font-bold text-[#0F1B2D]">{b.bank}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0F9D7A] tabular-nums">
                      {b.rate800Plus}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#2D5BFF] tabular-nums">
                      {b.rate750to799}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#5A6B82] tabular-nums">
                      {b.rate700to749}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-[#5A6B82]">
                      {b.processingFee}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Transparent Calculation Assumptions */}
          <details className="mt-4 rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] px-4 py-3 text-xs text-[#475569]">
            <summary className="cursor-pointer font-bold text-[#0F1B2D]">
              View calculation assumptions, formulas &amp; RBI foreclosure note
            </summary>
            <ul className="mt-2.5 space-y-1.5 leading-relaxed">
              <li>
                <strong>EMI formula:</strong> Standard reducing-balance formula{" "}
                <code className="font-mono text-[11px]">P &times; r &times; (1+r)^n / ((1+r)^n - 1)</code>{" "}
                holding remaining tenure constant (no artificial tenure extension).
              </li>
              <li>
                <strong>Switching costs &amp; RBI rule:</strong> Under RBI guidelines, floating-rate home loans to individual borrowers carry{" "}
                <strong>0% foreclosure/prepayment penalty</strong>. Estimated fee ({processingFeePct.toFixed(2)}% of principal, capped at ₹35,000) covers lender processing, legal, valuation &amp; MODT stamp charges.
              </li>
              <li>
                <strong>Rate-tier assumption:</strong> Score-band interest rates (800+: 7.75%, 750–799: 8.20%, 700–749: 8.75%, 650–699: 9.45%) are illustrative planning benchmarks, not live bank offers. Actual quotes depend on lender spread, income, LTV ratio, and repo rate.
              </li>
              <li>
                <strong>Break-even calculation:</strong>{" "}
                <code className="font-mono text-[11px]">ceil(transferFee / monthlyEmiSavings)</code>. Returns N/A when the target rate is not lower than your current rate.
              </li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
