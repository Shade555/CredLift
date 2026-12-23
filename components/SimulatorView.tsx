"use client";

import { useEffect, useState } from "react";
import { BookmarkPlus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { ScoreGauge } from "@/components/ScoreGauge";
import type {
  ProfileDetailResponse,
  SimulationInput,
  SimulationResult,
  SimulationSnapshot,
} from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface SimulatorViewProps {
  data: ProfileDetailResponse;
  onScenarioSaved: () => Promise<void>;
  onDeleteScenario: (simId: string) => Promise<void>;
}

const DEFAULT_SIM: SimulationInput = {
  paydownAmount: 0,
  onTimeMonths: 0,
  limitIncreaseAmount: 0,
  avoidNewInquiries: true,
  addSecuredMix: false,
  closeOldestCard: false,
  clearNewInquiriesWait: false,
};

export function SimulatorView({
  data,
  onScenarioSaved,
  onDeleteScenario,
}: SimulatorViewProps) {
  const { profile, analysis, simulations } = data;
  const maxPaydown = Math.max(50000, analysis.totalRevolvingBalance);

  const [input, setInput] = useState<SimulationInput>({
    ...DEFAULT_SIM,
    paydownAmount: Math.min(
      analysis.totalRevolvingBalance,
      Math.round((analysis.totalRevolvingBalance * 0.4) / 5000) * 5000,
    ),
    onTimeMonths: 6,
  });
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [saveLabel, setSaveLabel] = useState("");
  const [saving, setSaving] = useState(false);

  // Debounced live server API simulation
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/profiles/${profile.id}/simulate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const json = await res.json();
        if (!cancelled && res.ok) setResult(json);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [profile.id, input]);

  async function handleSaveScenario() {
    setSaving(true);
    try {
      const label =
        saveLabel.trim() ||
        `Pay ${formatINR(input.paydownAmount, { compact: true })} + ${input.onTimeMonths}m`;
      const res = await fetch(`/api/profiles/${profile.id}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, save: true, label }),
      });
      if (res.ok) {
        setSaveLabel("");
        await onScenarioSaved();
      }
    } finally {
      setSaving(false);
    }
  }

  function loadSnapshot(snap: SimulationSnapshot) {
    setInput({
      paydownAmount: snap.paydownAmount,
      onTimeMonths: snap.onTimeMonths,
      limitIncreaseAmount: snap.limitIncreaseAmount,
      avoidNewInquiries: snap.avoidNewInquiries,
      addSecuredMix: snap.addSecuredMix,
      closeOldestCard: snap.closeOldestCard,
      clearNewInquiriesWait: snap.clearNewInquiriesWait,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
            What-If Score Simulator
          </h1>
          <p className="mt-0.5 text-sm text-[#5A6B82]">
            Test real financial moves against <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-xs">POST /api/profiles/:id/simulate</code> before committing rupees.
          </p>
        </div>
        <button
          onClick={() => setInput(DEFAULT_SIM)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E9F2] bg-white px-3 py-2 text-xs font-semibold text-[#5A6B82] hover:bg-[#F8FAFC] hover:text-[#0F1B2D]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Sliders
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Controls */}
        <div className="space-y-5 rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs lg:col-span-6">
          {/* Card paydown slider */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-[#0F1B2D]">
                Pay Down Credit Card Balance
              </label>
              <span className="font-mono text-sm font-bold text-[#2D5BFF] tabular-nums">
                {formatINR(input.paydownAmount)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxPaydown}
              step={5000}
              value={Math.min(input.paydownAmount, maxPaydown)}
              onChange={(e) =>
                setInput((p) => ({ ...p, paydownAmount: Number(e.target.value) }))
              }
              className="credlift-slider w-full"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#94A3B8] tabular-nums">
              <span>₹0</span>
              <span>Current Card Debt: {formatINR(analysis.totalRevolvingBalance, { compact: true })}</span>
            </div>
          </div>

          {/* On-time months slider */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-[#0F1B2D]">
                On-Time EMI &amp; Card Payments Streak
              </label>
              <span className="font-mono text-sm font-bold text-[#0F9D7A] tabular-nums">
                {input.onTimeMonths} months
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={18}
              step={1}
              value={input.onTimeMonths}
              onChange={(e) =>
                setInput((p) => ({ ...p, onTimeMonths: Number(e.target.value) }))
              }
              className="credlift-slider w-full"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#94A3B8]">
              <span>Today</span>
              <span>6m (inquiry decay)</span>
              <span>12m (DPD reset)</span>
              <span>18m</span>
            </div>
          </div>

          {/* Credit limit increase slider */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-[#0F1B2D]">
                Soft-Pull Credit Limit Enhancement
              </label>
              <span className="font-mono text-sm font-bold text-[#0F1B2D] tabular-nums">
                +{formatINR(input.limitIncreaseAmount)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={300000}
              step={10000}
              value={input.limitIncreaseAmount}
              onChange={(e) =>
                setInput((p) => ({ ...p, limitIncreaseAmount: Number(e.target.value) }))
              }
              className="credlift-slider w-full"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#94A3B8]">
              <span>₹0</span>
              <span>₹1.5L</span>
              <span>₹3L</span>
            </div>
          </div>

          {/* Behavior Toggles */}
          <div className="space-y-2.5 border-t border-[#F1F5F9] pt-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A6B82]">
              Behavior &amp; Anti-Patterns
            </div>
            {[
              {
                key: "avoidNewInquiries" as const,
                title: "Pause new card / loan applications",
                desc: "Prevents fresh hard inquiries (+2 pulls simulated if turned off).",
                good: true,
              },
              {
                key: "clearNewInquiriesWait" as const,
                title: "Wait for recent hard inquiries to age past 6m",
                desc: `Clears all ${profile.hardInquiries6m} recent inquiry penalties from the trailing window.`,
                good: true,
              },
              {
                key: "addSecuredMix" as const,
                title: "Open ₹50k FD-backed secured card (≤10% spend)",
                desc: "Boosts secured mix and expands total available credit limit.",
                good: true,
              },
              {
                key: "closeOldestCard" as const,
                title: "Close your oldest credit card (see the trap!)",
                desc: "Demonstrates how shrinking total limit & history can drop your score.",
                good: false,
              },
            ].map((tog) => (
              <label
                key={tog.key}
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition ${
                  input[tog.key]
                    ? tog.good
                      ? "border-[#2D5BFF]/35 bg-[#EFF6FF]/60"
                      : "border-red-200 bg-red-50/70"
                    : "border-[#E4E9F2] bg-[#FAFBFD]"
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-[#0F1B2D]">{tog.title}</div>
                  <div className="text-[11px] text-[#5A6B82]">{tog.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={input[tog.key]}
                  onChange={(e) =>
                    setInput((p) => ({ ...p, [tog.key]: e.target.checked }))
                  }
                  className={`mt-0.5 h-4 w-4 shrink-0 rounded ${
                    tog.good ? "accent-[#2D5BFF]" : "accent-[#DC2626]"
                  }`}
                />
              </label>
            ))}
          </div>

          {/* Save scenario to Postgres */}
          <div className="flex gap-2 border-t border-[#F1F5F9] pt-4">
            <input
              value={saveLabel}
              onChange={(e) => setSaveLabel(e.target.value)}
              placeholder="Name this scenario (e.g., Bonus Paydown Plan)"
              className="flex-1 rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs outline-none focus:border-[#2D5BFF]"
            />
            <button
              onClick={handleSaveScenario}
              disabled={saving}
              className="btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0F1B2D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {/* Right: Live Result Panel */}
        <div className="space-y-4 lg:col-span-6">
          <div className="card-lift rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
                Live Simulated Score
              </span>
              <span className="text-[11px] font-medium text-[#5A6B82]">
                {loading ? "Calculating via API..." : `Est. timeline: ${result?.timelineMonths ?? 1} mo`}
              </span>
            </div>

            <ScoreGauge
              score={analysis.score}
              projectedScore={result?.projectedScore ?? analysis.score}
              confidenceRange={result?.confidenceRange ?? analysis.confidenceRange}
              targetScore={profile.targetScore}
            />

            {result && (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                    <div className="text-[10px] font-medium text-[#5A6B82]">Projected Delta</div>
                    <div
                      className={`text-lg font-extrabold tabular-nums ${
                        result.delta > 0
                          ? "text-[#0F9D7A]"
                          : result.delta < 0
                            ? "text-[#DC2626]"
                            : "text-[#0F1B2D]"
                      }`}
                    >
                      {result.delta > 0 ? `+${result.delta}` : result.delta} pts
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-2.5">
                    <div className="text-[10px] font-medium text-[#5A6B82]">Card Int. Saved/yr</div>
                    <div className="text-lg font-extrabold text-[#0F1B2D] tabular-nums">
                      {formatINR(result.annualInterestSaved, { compact: true })}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#ECFDF5] p-2.5">
                    <div className="text-[10px] font-medium text-[#047857]">Loan Rate Drop</div>
                    <div className="text-lg font-extrabold text-[#0F9D7A] tabular-nums">
                      -{result.homeLoanRateUnlockDeltaPct}%
                    </div>
                  </div>
                </div>

                {/* Factor deltas */}
                <div className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A6B82]">
                    Factor-by-Factor Shift
                  </div>
                  {result.factorDeltas.map((fd) => (
                    <div
                      key={fd.key}
                      className="flex items-center justify-between rounded-lg bg-[#FAFBFD] px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-[#334155]">{fd.label}</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="text-[#94A3B8]">
                          {fd.before} → {fd.after}
                        </span>
                        <span
                          className={`min-w-[46px] rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold ${
                            fd.pointDelta > 0
                              ? "bg-emerald-50 text-[#0F9D7A]"
                              : fd.pointDelta < 0
                                ? "bg-red-50 text-[#DC2626]"
                                : "bg-[#F1F5F9] text-[#64748B]"
                          }`}
                        >
                          {fd.pointDelta > 0 ? `+${fd.pointDelta}` : fd.pointDelta}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Plain English Explanation */}
                <div className="mt-4 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 p-3.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Why your score moves
                  </div>
                  <ul className="space-y-1 text-xs leading-relaxed text-[#334155]">
                    {result.explanation.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Saved Scenarios Comparison Table */}
      <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-[#0F1B2D]">
          Saved Scenarios ({simulations.length})
        </h2>
        <p className="mb-3 text-xs text-[#5A6B82]">
          Compare strategies saved to your profile database — click any row to reload its sliders.
        </p>

        {simulations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAFBFD] py-6 text-center text-xs text-[#5A6B82]">
            No saved scenarios yet. Dial in a combination above and click <strong>Save</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E9F2] text-[11px] uppercase tracking-wider text-[#5A6B82]">
                  <th className="py-2 pr-3 font-semibold">Scenario</th>
                  <th className="py-2 px-3 font-semibold">Paydown</th>
                  <th className="py-2 px-3 font-semibold">Streak</th>
                  <th className="py-2 px-3 font-semibold">Result</th>
                  <th className="py-2 pl-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {simulations.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => loadSnapshot(s)}
                    className="cursor-pointer transition hover:bg-[#F8FAFC]"
                  >
                    <td className="py-2.5 pr-3 font-semibold text-[#0F1B2D]">
                      {s.label}
                      {s.closeOldestCard && (
                        <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-700">
                          Closed oldest
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#475569]">
                      {formatINR(s.paydownAmount)}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#475569]">
                      {s.onTimeMonths} mo
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <span className="text-[#5A6B82]">{s.baseScore} → </span>
                      <span className="font-bold text-[#0F1B2D]">{s.projectedScore}</span>
                      <span
                        className={`ml-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.delta >= 0
                            ? "bg-emerald-50 text-[#0F9D7A]"
                            : "bg-red-50 text-[#DC2626]"
                        }`}
                      >
                        {s.delta >= 0 ? `+${s.delta}` : s.delta}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScenario(s.id);
                        }}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                        aria-label="Delete scenario"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
