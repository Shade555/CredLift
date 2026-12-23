"use client";

import { Database, Info, Layers, ShieldAlert, X } from "lucide-react";

interface MethodologyDrawerProps {
  open: boolean;
  onClose: () => void;
  dataSource: "neon_postgres" | "demo_memory";
}

const FACTORS = [
  {
    name: "Payment History",
    weight: "35%",
    color: "bg-[#2D5BFF]",
    detail:
      "Penalizes missed payments in trailing 12m, DPD severity (30 / 60 / 90+), and 'Settled' / 'Written-off' remarks. Rewards clean EMI streaks.",
  },
  {
    name: "Credit Utilization",
    weight: "30%",
    color: "bg-[#0F9D7A]",
    detail:
      "Blends aggregate card utilization (65%) with highest single-card utilization (35%). Smooth piecewise curve: 1–10% optimal, ≤30% healthy, >50% heavy drag.",
  },
  {
    name: "Length of History",
    weight: "15%",
    color: "bg-[#6366F1]",
    detail:
      "Weights oldest active/historical account (60%) and average account age (40%). Protects against closing your oldest fee-free card.",
  },
  {
    name: "Credit Mix",
    weight: "10%",
    color: "bg-[#D97706]",
    detail:
      "Rewards holding both secured (home/auto/FD-backed card) and unsecured (credit cards/personal loans) credit lines responsibly.",
  },
  {
    name: "New Credit & Inquiries",
    weight: "10%",
    color: "bg-[#DC2626]",
    detail:
      "Tracks hard inquiries in the trailing 6 months. 0–1 is clean; 4+ signals credit-hungry behavior to underwriting engines.",
  },
];

const API_ROUTES = [
  ["GET /api/profiles", "List profiles + computed scores"],
  ["POST /api/profiles", "Create custom user profile"],
  ["GET /api/profiles/:id", "Full X-ray, accounts, plan, trajectory"],
  ["POST /api/profiles/:id/accounts", "Add card/loan & regenerate actions"],
  ["PATCH /api/profiles/:id/actions/:aid", "Persist action checklist state"],
  ["POST /api/profiles/:id/simulate", "Run & optionally save what-if scenario"],
  ["POST /api/profiles/:id/optimize-payoff", "Utilization-First / Avalanche / Snowball"],
  ["POST /api/loan-savings", "EMI, net savings & break-even calc"],
];

export function MethodologyDrawer({
  open,
  onClose,
  dataSource,
}: MethodologyDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="anim-fade-in fixed inset-0 bg-[#0F1B2D]/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="anim-drawer-right relative z-10 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E9F2] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2D5BFF]">
              <Info className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F1B2D]">
                Scoring Methodology & Architecture
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Transparent, deterministic Indian credit engine
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5A6B82] transition hover:bg-[#F1F5F9] hover:text-[#0F1B2D]"
            aria-label="Close methodology panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5 text-sm">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-900">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Educational Simulation Disclaimer
            </div>
            TransUnion CIBIL, Experian, Equifax, and CRIF High Mark use
            proprietary statistical bureau models whose exact formulas are not
            public. CredLift uses illustrative, transparent heuristic weights
            (35/30/15/10/10, 300–900 scale) inspired by widely cited credit
            literacy pillars, plus a heuristic ±9 pt display margin (±14 pts for
            thin-file NTC profiles) to avoid false precision. Not an official
            bureau score or live bank quote.
          </div>

          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
              <Layers className="h-3.5 w-3.5" />
              Weighted Formula (300 + 600 × Σ wᵢ·sᵢ)
            </h3>
            <div className="space-y-2.5">
              {FACTORS.map((f) => (
                <div
                  key={f.name}
                  className="rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] p-3"
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold text-[#0F1B2D]">
                      <span className={`h-2.5 w-2.5 rounded-full ${f.color}`} />
                      {f.name}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#0F1B2D] tabular-nums">
                      {f.weight}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5A6B82]">
                    {f.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
              <Database className="h-3.5 w-3.5" />
              Live Stack & Persistence
            </h3>
            <div className="rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] p-3 text-xs leading-relaxed text-[#475569]">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-[#0F1B2D]">Active Data Store</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    dataSource === "neon_postgres"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {dataSource === "neon_postgres"
                    ? "Neon Lakebase Postgres"
                    : "In-Memory Demo Fallback"}
                </span>
              </div>
              <p>
                Built with Next.js App Router, TypeScript, Tailwind CSS, Recharts,
                Zod validation, and normalized PostgreSQL tables (
                <code className="font-mono text-[11px]">credit_profiles</code>,{" "}
                <code className="font-mono text-[11px]">credit_accounts</code>,{" "}
                <code className="font-mono text-[11px]">action_items</code>,{" "}
                <code className="font-mono text-[11px]">score_history</code>,{" "}
                <code className="font-mono text-[11px]">simulation_snapshots</code>).
              </p>
            </div>
          </section>

          <section>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#5A6B82]">
              REST API Surface
            </h3>
            <div className="overflow-hidden rounded-xl border border-[#E4E9F2]">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-[#E4E9F2]">
                  {API_ROUTES.map(([endpoint, desc]) => (
                    <tr key={endpoint} className="bg-white">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-medium text-[#2D5BFF]">
                        {endpoint}
                      </td>
                      <td className="px-3 py-2 text-[#5A6B82]">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
