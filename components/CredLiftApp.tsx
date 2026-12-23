"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckSquare,
  ChevronDown,
  Database,
  Info,
  Landmark,
  LayoutDashboard,
  Menu,
  Plus,
  Printer,
  SlidersHorizontal,
  WalletCards,
  X,
  Zap,
} from "lucide-react";
import { AccountsView } from "@/components/AccountsView";
import { ActionPlanView } from "@/components/ActionPlanView";
import { BrandLogo } from "@/components/BrandLogo";
import { CreateProfileModal } from "@/components/CreateProfileModal";
import { LoanSavingsView } from "@/components/LoanSavingsView";
import { MethodologyDrawer } from "@/components/MethodologyDrawer";
import { OverviewView } from "@/components/OverviewView";
import { PayoffOptimizerView } from "@/components/PayoffOptimizerView";
import { SimulatorView } from "@/components/SimulatorView";
import type { ProfileDetailResponse, ProfileSummary } from "@/lib/types";

type NavView =
  | "overview"
  | "actions"
  | "simulator"
  | "payoff"
  | "refinance"
  | "accounts";

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  shortDesc: string;
}> = [
  { id: "overview", label: "Credit X-Ray", icon: LayoutDashboard, shortDesc: "Score & drivers" },
  { id: "actions", label: "Action Plan", icon: CheckSquare, shortDesc: "30/60/90-day tasks" },
  { id: "simulator", label: "What-If Simulator", icon: SlidersHorizontal, shortDesc: "Test scenarios" },
  { id: "payoff", label: "Payoff Optimizer", icon: Zap, shortDesc: "Smart rupee split" },
  { id: "refinance", label: "Loan Savings", icon: Landmark, shortDesc: "Refinance impact" },
  { id: "accounts", label: "Accounts & Profile", icon: WalletCards, shortDesc: "Manage cards & loans" },
];

export function CredLiftApp() {
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProfileDetailResponse | null>(null);
  const [dataSource, setDataSource] = useState<"neon_postgres" | "demo_memory">("neon_postgres");
  const [view, setView] = useState<NavView>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadProfilesList = useCallback(async (preferId?: string) => {
    const res = await fetch("/api/profiles", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load profiles");
    const json = await res.json();
    setProfiles(json.profiles);
    setDataSource(json.dataSource);
    const nextId =
      preferId && json.profiles.some((p: ProfileSummary) => p.id === preferId)
        ? preferId
        : json.profiles[0]?.id ?? null;
    return nextId as string | null;
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/profiles/${id}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load profile detail");
    const json: ProfileDetailResponse = await res.json();
    setDetail(json);
    setDataSource(json.dataSource);
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === json.profile.id
          ? {
              ...p,
              score: json.analysis.score,
              band: json.analysis.band,
              utilizationPct: json.analysis.overallUtilizationPct,
              pendingActions: json.actions.filter((a) => !a.isCompleted).length,
              completedActions: json.actions.filter((a) => a.isCompleted).length,
            }
          : p,
      ),
    );
  }, []);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const initialId = await loadProfilesList();
        if (initialId) {
          setSelectedId(initialId);
          await loadDetail(initialId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not initialize CredLift");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadProfilesList, loadDetail]);

  async function selectProfile(id: string) {
    setSwitcherOpen(false);
    setMobileNavOpen(false);
    setSelectedId(id);
    setLoading(true);
    try {
      await loadDetail(id);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleAction(actionId: string, nextVal: boolean) {
    if (!detail) return;
    const res = await fetch(`/api/profiles/${detail.profile.id}/actions/${actionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCompleted: nextVal }),
    });
    if (res.ok) {
      const updated: ProfileDetailResponse = await res.json();
      setDetail(updated);
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === updated.profile.id
            ? {
                ...p,
                pendingActions: updated.actions.filter((a) => !a.isCompleted).length,
                completedActions: updated.actions.filter((a) => a.isCompleted).length,
              }
            : p,
        ),
      );
      showToast(nextVal ? "Step marked complete (saved to DB)" : "Step reopened");
    }
  }

  async function handleScenarioSaved() {
    if (!selectedId) return;
    await loadDetail(selectedId);
    showToast("Scenario saved to Neon Postgres");
  }

  async function handleDeleteScenario(simId: string) {
    if (!detail) return;
    const res = await fetch(`/api/profiles/${detail.profile.id}/simulations/${simId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadDetail(detail.profile.id);
      showToast("Saved scenario removed");
    }
  }

  async function handleResetDemo() {
    await fetch("/api/admin/reset-demo", { method: "POST" });
    const firstId = await loadProfilesList(selectedId ?? undefined);
    if (firstId) {
      setSelectedId(firstId);
      await loadDetail(firstId);
    }
  }

  const pendingBadge = detail?.actions.filter((a) => !a.isCompleted).length ?? 0;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-[#E4E9F2] px-5 py-4">
        <BrandLogo />
      </div>

      {/* Persona Switcher */}
      <div className="relative px-3.5 pt-4">
        <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
          Active Credit Profile
        </div>
        <button
          onClick={() => setSwitcherOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] px-3 py-2.5 text-left transition hover:border-[#2D5BFF]/40"
        >
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-[#0F1B2D]">
              {detail?.profile.name ?? "Loading..."}
            </div>
            <div className="truncate text-[10px] text-[#5A6B82]">
              {detail?.profile.personaLabel ?? ""}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {detail && (
              <span
                className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                style={{
                  backgroundColor: detail.analysis.band.bgTint,
                  color: detail.analysis.band.color,
                }}
              >
                {detail.analysis.score}
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-[#5A6B82]" />
          </div>
        </button>

        {switcherOpen && (
          <div className="anim-dropdown absolute left-3.5 right-3.5 z-30 mt-1.5 overflow-hidden rounded-xl border border-[#E4E9F2] bg-white shadow-xl">
            <div className="max-h-72 overflow-y-auto py-1">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  onClick={() => selectProfile(p.id)}
                  className={`flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-[#F8FAFC] ${
                    p.id === selectedId ? "bg-[#EFF6FF]/70" : ""
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-bold text-[#0F1B2D]">
                      {p.name}
                    </div>
                    <div className="truncate text-[10px] text-[#5A6B82]">
                      {p.personaLabel}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: p.band.bgTint,
                      color: p.band.color,
                    }}
                  >
                    {p.score}
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setSwitcherOpen(false);
                setCreateOpen(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 border-t border-[#E4E9F2] bg-[#FAFBFD] py-2.5 text-xs font-bold text-[#2D5BFF] hover:bg-[#EFF6FF]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Custom Profile
            </button>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="mt-5 flex-1 space-y-1 px-3">
        <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setView(item.id);
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                active
                  ? "bg-[#0F1B2D] text-white shadow-sm"
                  : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F1B2D]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 ${active ? "text-emerald-300" : "text-[#64748B]"}`}
                />
                {item.label}
              </span>
              {item.id === "actions" && pendingBadge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#EFF6FF] text-[#2D5BFF]"
                  }`}
                >
                  {pendingBadge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="space-y-2 border-t border-[#E4E9F2] p-3.5">
        <button
          onClick={() => window.print()}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E4E9F2] bg-white px-3 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Summary Report
        </button>
        <button
          onClick={() => setMethodOpen(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#2D5BFF] hover:bg-[#DBEAFE]"
        >
          <Info className="h-3.5 w-3.5" />
          Methodology &amp; API Docs
        </button>
        <div className="flex items-center justify-center gap-1.5 pt-1 text-[10px] font-medium text-[#64748B]">
          <span
            className={`anim-live-dot h-2 w-2 rounded-full ${
              dataSource === "neon_postgres"
                ? "bg-[#0F9D7A] text-[#0F9D7A]"
                : "bg-amber-500 text-amber-500"
            }`}
          />
          <Database className="h-3 w-3 opacity-60" />
          {dataSource === "neon_postgres"
            ? "Synced with Neon Postgres"
            : "Demo Memory Mode"}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FB]">
      {/* Desktop Sticky Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-[256px] shrink-0 border-r border-[#E4E9F2] bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="anim-fade-in fixed inset-0 bg-[#0F1B2D]/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="anim-drawer-left relative z-10 h-full w-[264px] bg-white shadow-2xl">
            <button
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-[#5A6B82]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-[#E4E9F2] bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <BrandLogo />
          <button
            onClick={() => setMobileNavOpen(true)}
            className="rounded-xl border border-[#E4E9F2] p-2 text-[#0F1B2D]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              {error}
            </div>
          ) : loading && !detail ? (
            <div className="space-y-5 animate-pulse">
              <div className="h-10 w-64 rounded-xl bg-[#E4E9F2]" />
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="h-72 rounded-2xl bg-white lg:col-span-5" />
                <div className="grid grid-cols-2 gap-4 lg:col-span-7">
                  <div className="h-32 rounded-2xl bg-white" />
                  <div className="h-32 rounded-2xl bg-white" />
                  <div className="h-32 rounded-2xl bg-white" />
                  <div className="h-32 rounded-2xl bg-white" />
                </div>
              </div>
            </div>
          ) : detail ? (
            <>
              <div key={`${view}-${detail.profile.id}`} className="anim-view">
                {view === "overview" && (
                  <OverviewView data={detail} onNavigate={setView} />
                )}
                {view === "actions" && (
                  <ActionPlanView
                    data={detail}
                    onToggleAction={handleToggleAction}
                  />
                )}
                {view === "simulator" && (
                  <SimulatorView
                    data={detail}
                    onScenarioSaved={handleScenarioSaved}
                    onDeleteScenario={handleDeleteScenario}
                  />
                )}
                {view === "payoff" && (
                  <PayoffOptimizerView data={detail} />
                )}
                {view === "refinance" && (
                  <LoanSavingsView data={detail} />
                )}
                {view === "accounts" && (
                  <AccountsView
                    data={detail}
                    onDataUpdated={(updated) => {
                      setDetail(updated);
                      loadProfilesList(updated.profile.id);
                    }}
                    onResetDemo={handleResetDemo}
                    onToast={showToast}
                  />
                )}
              </div>

              <footer className="mt-10 border-t border-[#E4E9F2] pt-4 text-[11px] leading-relaxed text-[#64748B]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>CredLift</strong> — Simulated Indian credit health diagnostics (300–900 scale) for educational planning, not an official TransUnion CIBIL / Experian / Equifax bureau score.
                  </span>
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    Next.js · TypeScript · Neon Postgres · Vercel-Ready
                  </span>
                </div>
              </footer>
            </>
          ) : null}
        </main>
      </div>

      {/* Modals & Drawers */}
      <CreateProfileModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={async (newId) => {
          await loadProfilesList(newId);
          setSelectedId(newId);
          await loadDetail(newId);
          setView("overview");
          showToast("Custom profile created & analyzed!");
        }}
      />

      <MethodologyDrawer
        open={methodOpen}
        onClose={() => setMethodOpen(false)}
        dataSource={dataSource}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="anim-toast fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-[#0F1B2D] px-4 py-2.5 text-xs font-semibold text-white shadow-xl ring-1 ring-white/10">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
