"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  IndianRupee,
  Sparkles,
} from "lucide-react";
import { DISPUTE_CHECKLIST } from "@/lib/scoring/constants";
import type { ActionItem, ActionTimeframe, ProfileDetailResponse } from "@/lib/types";
import { formatINR } from "@/lib/utils";

interface ActionPlanViewProps {
  data: ProfileDetailResponse;
  onToggleAction: (actionId: string, nextVal: boolean) => Promise<void>;
}

const CATEGORY_META: Record<ActionItem["category"], { label: string; color: string }> = {
  utilization: { label: "Utilization", color: "bg-blue-50 text-blue-700" },
  payment: { label: "Payment", color: "bg-emerald-50 text-emerald-700" },
  inquiries: { label: "Inquiries", color: "bg-purple-50 text-purple-700" },
  history: { label: "Credit Age", color: "bg-slate-100 text-slate-700" },
  mix: { label: "Credit Mix", color: "bg-indigo-50 text-indigo-700" },
  dispute: { label: "Bureau Audit", color: "bg-amber-50 text-amber-700" },
  refinance: { label: "Refinance", color: "bg-teal-50 text-teal-800" },
};

const TIMEFRAME_LABELS: Record<ActionTimeframe, string> = {
  "30d": "First 30 Days",
  "60d": "30–60 Days",
  "90d": "60–90 Days",
};

export function ActionPlanView({ data, onToggleAction }: ActionPlanViewProps) {
  const { actions, analysis } = data;
  const [filter, setFilter] = useState<"all" | "30d" | "60d" | "90d" | "high" | "done">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkedDisputes, setCheckedDisputes] = useState<Record<string, boolean>>({});

  const completedCount = actions.filter((a) => a.isCompleted).length;
  const progressPct = actions.length > 0 ? Math.round((completedCount / actions.length) * 100) : 0;
  const completedPoints = actions
    .filter((a) => a.isCompleted)
    .reduce((s, a) => s + a.estimatedPoints, 0);
  const remainingPoints = actions
    .filter((a) => !a.isCompleted)
    .reduce((s, a) => s + a.estimatedPoints, 0);

  const filtered = useMemo(() => {
    return actions.filter((a) => {
      if (filter === "all") return true;
      if (filter === "high") return a.priority === "high";
      if (filter === "done") return a.isCompleted;
      return a.timeframe === filter;
    });
  }, [actions, filter]);

  async function handleToggle(item: ActionItem) {
    setBusyId(item.id);
    try {
      await onToggleAction(item.id, !item.isCompleted);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
          30 / 60 / 90-Day Action Plan
        </h1>
        <p className="mt-0.5 text-sm text-[#5A6B82]">
          Every action is auto-generated from your exact card balances, statement dates, and loan terms — persisted in Postgres as you check items off.
        </p>
      </div>

      {/* Progress summary bar */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs md:grid-cols-12 md:items-center">
        <div className="md:col-span-6">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-[#0F1B2D]">
              Plan Completion: {completedCount} of {actions.length} steps
            </span>
            <span className="font-mono text-[#0F9D7A] tabular-nums">{progressPct}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2D5BFF] to-[#0F9D7A] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:col-span-6">
          <div className="rounded-xl bg-[#ECFDF5] px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#047857]">Completed Impact</div>
            <div className="text-lg font-extrabold text-[#0F9D7A] tabular-nums">
              +{completedPoints} pts
            </div>
          </div>
          <div className="rounded-xl bg-[#EFF6FF] px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#1D4ED8]">Remaining Potential</div>
            <div className="text-lg font-extrabold text-[#2D5BFF] tabular-nums">
              +{remainingPoints} pts
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", `All (${actions.length})`],
            ["30d", "First 30 Days"],
            ["60d", "30–60 Days"],
            ["90d", "60–90 Days"],
            ["high", "High Priority"],
            ["done", `Completed (${completedCount})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === key
                ? "bg-[#0F1B2D] text-white shadow-xs"
                : "border border-[#E4E9F2] bg-white text-[#5A6B82] hover:bg-[#F8FAFC] hover:text-[#0F1B2D]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Checklist */}
        <div className="space-y-3 lg:col-span-8">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#5A6B82]">
              No tasks match this filter yet.
            </div>
          ) : (
            filtered.map((item) => {
              const cat = CATEGORY_META[item.category];
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => !isBusy && handleToggle(item)}
                  className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition ${
                    item.isCompleted
                      ? "border-emerald-200/80 bg-emerald-50/40"
                      : "border-[#E4E9F2] bg-white hover:border-[#2D5BFF]/40 hover:shadow-xs"
                  } ${isBusy ? "opacity-60" : ""}`}
                >
                  <button
                    type="button"
                    aria-label={item.isCompleted ? "Mark incomplete" : "Mark complete"}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                      item.isCompleted
                        ? "border-[#0F9D7A] bg-[#0F9D7A] text-white"
                        : "border-[#CBD5E1] bg-white text-transparent hover:border-[#2D5BFF]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${cat.color}`}>
                        {cat.label}
                      </span>
                      <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                        {TIMEFRAME_LABELS[item.timeframe]}
                      </span>
                      {item.priority === "high" && !item.isCompleted && (
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          High Priority
                        </span>
                      )}
                    </div>

                    <h3
                      className={`mt-1.5 text-sm font-bold ${
                        item.isCompleted
                          ? "text-[#475569] line-through"
                          : "text-[#0F1B2D]"
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#5A6B82]">
                      {item.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {item.estimatedPoints > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F9D7A] tabular-nums">
                          <Sparkles className="h-3 w-3" />
                          Est. +{item.estimatedPoints} pts
                        </span>
                      )}
                      {item.rupeeImpact > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
                          <IndianRupee className="h-3 w-3" />
                          ~{formatINR(item.rupeeImpact, { compact: true })} impact
                        </span>
                      )}
                      {item.isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F9D7A]">
                          <CheckCircle2 className="h-3 w-3" />
                          Saved to DB
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Side: Statement-Date Timing Hack + Bureau Dispute Checklist */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#2D5BFF]/20 bg-gradient-to-br from-[#EFF6FF] to-white p-5">
            <div className="mb-2 flex items-center gap-2 text-[#2D5BFF]">
              <CalendarClock className="h-4 w-4" />
              <h3 className="text-sm font-bold text-[#0F1B2D]">
                Statement-Date Hack
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#475569]">
              Indian banks report your card balance to bureaus on your{" "}
              <strong>statement generation date</strong> — not your payment due date.
              Even if you pay 100% on the due date, a high bill reports high utilization.
            </p>
            {analysis.cardDetails.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {analysis.cardDetails.map((c) => (
                  <div
                    key={c.accountId}
                    className="flex items-center justify-between rounded-xl border border-[#DBEAFE] bg-white px-3 py-2 text-[11px]"
                  >
                    <span className="font-semibold text-[#0F1B2D]">
                      {c.lender.replace(" Bank", "")} {c.accountName.split(" ")[0]}
                    </span>
                    <span className="font-mono font-semibold text-[#2D5BFF]">
                      Pay by {Math.max(1, (c.statementDay ?? 15) - 3)}th
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
            <div className="mb-2 flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#0F9D7A]" />
              <h3 className="text-sm font-bold text-[#0F1B2D]">
                Bureau Report Error Audit
              </h3>
            </div>
            <p className="mb-3 text-[11px] leading-relaxed text-[#5A6B82]">
              Check these 5 items on your free annual CIBIL / Experian report before applying for any loan.
            </p>
            <div className="space-y-2.5">
              {DISPUTE_CHECKLIST.map((d) => {
                const checked = Boolean(checkedDisputes[d.id]);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setCheckedDisputes((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                    }
                    className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      checked
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-[#E4E9F2] bg-[#FAFBFD] hover:border-[#CBD5E1]"
                    }`}
                  >
                    {checked ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F9D7A]" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
                    )}
                    <div>
                      <div
                        className={`text-[11px] font-bold ${
                          checked ? "text-emerald-800 line-through" : "text-[#0F1B2D]"
                        }`}
                      >
                        {d.title}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#5A6B82]">
                        {d.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
