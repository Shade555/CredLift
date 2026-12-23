"use client";

import { useState } from "react";
import { Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import type { AccountType, CreditAccount, ProfileDetailResponse } from "@/lib/types";
import { formatAgeMonths, formatINR, monthsBetween } from "@/lib/utils";

interface AccountsViewProps {
  data: ProfileDetailResponse;
  onDataUpdated: (updated: ProfileDetailResponse) => void;
  onResetDemo: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  credit_card: "Credit Card",
  secured_card: "FD Secured Card",
  home_loan: "Home Loan",
  auto_loan: "Auto Loan",
  personal_loan: "Personal Loan",
  education_loan: "Education Loan",
};

const INDIAN_BANKS = [
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "SBI Card",
  "SBI / HFC",
  "Kotak Mahindra",
  "IDFC FIRST",
  "Bajaj Finserv",
  "IndusInd Bank",
];

export function AccountsView({
  data,
  onDataUpdated,
  onResetDemo,
  onToast,
}: AccountsViewProps) {
  const { profile, accounts } = data;

  const [income, setIncome] = useState(profile.monthlyIncome);
  const [targetScore, setTargetScore] = useState(profile.targetScore);
  const [inquiries, setInquiries] = useState(profile.hardInquiries6m);
  const [streak, setStreak] = useState(profile.cleanEmiStreakMonths);
  const [hasSettled, setHasSettled] = useState(profile.hasSettledAccount);
  const [savingProfile, setSavingProfile] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [lender, setLender] = useState("HDFC Bank");
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountType>("credit_card");
  const [creditLimit, setCreditLimit] = useState(100000);
  const [balance, setBalance] = useState(25000);
  const [rate, setRate] = useState(40.8);
  const [emi, setEmi] = useState(0);
  const [tenure, setTenure] = useState(0);
  const [openedDate, setOpenedDate] = useState("2024-01-15");
  const [missed, setMissed] = useState(0);
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function saveProfileSettings() {
    setSavingProfile(true);
    try {
      const res = await fetch(`/api/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthlyIncome: Number(income),
          targetScore: Number(targetScore),
          hardInquiries6m: Number(inquiries),
          cleanEmiStreakMonths: Number(streak),
          hasSettledAccount: hasSettled,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        onDataUpdated(json);
        onToast("Profile updated — score & action plan recalculated");
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accName.trim()) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/profiles/${profile.id}/accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lender: lender.trim() || "HDFC Bank",
          accountName: accName.trim(),
          accountType: accType,
          creditLimit: Number(creditLimit) || 0,
          currentBalance: Number(balance) || 0,
          interestRate: Number(rate) || 0,
          emiAmount: Number(emi) || 0,
          remainingTenureMonths: Number(tenure) || 0,
          openedDate,
          statementDay: 18,
          missedPayments12m: Number(missed) || 0,
          maxDpd12m: Number(missed) > 0 ? 30 : 0,
          status: "active",
        }),
      });
      const json = await res.json();
      if (res.ok) {
        onDataUpdated(json);
        setAccName("");
        setShowAdd(false);
        onToast("Account added & saved to database");
      }
    } finally {
      setAdding(false);
    }
  }

  async function handleDeleteAccount(acc: CreditAccount) {
    const res = await fetch(`/api/profiles/${profile.id}/accounts/${acc.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      onDataUpdated(json);
      onToast(`Removed ${acc.lender} ${acc.accountName}`);
    }
  }

  async function handleQuickPaydown(acc: CreditAccount, nextBal: number) {
    const res = await fetch(`/api/profiles/${profile.id}/accounts/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentBalance: Math.max(0, nextBal) }),
    });
    const json = await res.json();
    if (res.ok) {
      onDataUpdated(json);
      onToast(`Updated balance for ${acc.accountName}`);
    }
  }

  async function handleReset() {
    setResetting(true);
    try {
      await onResetDemo();
      onToast("Demo personas restored to initial state");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F1B2D]">
            Accounts &amp; Profile Parameters
          </h1>
          <p className="mt-0.5 text-sm text-[#5A6B82]">
            Add, edit, or pay down real cards and loans — every change persists to Postgres and updates the score engine instantly.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E9F2] bg-white px-3 py-2 text-xs font-semibold text-[#5A6B82] hover:bg-[#F8FAFC]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
            Reset Demo Data
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D5BFF] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Card / Loan
          </button>
        </div>
      </div>

      {/* Profile Settings */}
      <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-bold text-[#0F1B2D]">
          Profile-Level Scoring Inputs
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <label className="text-xs font-medium text-[#5A6B82]">
            Monthly Income (₹)
            <input
              type="number"
              value={income}
              onChange={(e) => setIncome(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
            />
          </label>
          <label className="text-xs font-medium text-[#5A6B82]">
            Target Score
            <input
              type="number"
              min={650}
              max={860}
              value={targetScore}
              onChange={(e) => setTargetScore(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
            />
          </label>
          <label className="text-xs font-medium text-[#5A6B82]">
            Hard Inquiries (6m)
            <input
              type="number"
              min={0}
              max={15}
              value={inquiries}
              onChange={(e) => setInquiries(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
            />
          </label>
          <label className="text-xs font-medium text-[#5A6B82]">
            Clean EMI Streak (mo)
            <input
              type="number"
              min={0}
              max={120}
              value={streak}
              onChange={(e) => setStreak(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
            />
          </label>
          <div className="flex flex-col justify-end">
            <button
              onClick={saveProfileSettings}
              disabled={savingProfile}
              className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#0F1B2D] px-3 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingProfile ? "Saving..." : "Save & Recalc"}
            </button>
          </div>
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
          <input
            type="checkbox"
            checked={hasSettled}
            onChange={(e) => setHasSettled(e.target.checked)}
            className="h-4 w-4 rounded accent-[#2D5BFF]"
          />
          Contains a &ldquo;Settled&rdquo; / waived loan remark on bureau report
        </label>
      </div>

      {/* Active Accounts Table */}
      <div className="rounded-2xl border border-[#E4E9F2] bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-base font-bold text-[#0F1B2D]">
          Reported Credit Lines ({accounts.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E9F2] text-[11px] uppercase tracking-wider text-[#5A6B82]">
                <th className="py-2 pr-3 font-semibold">Lender / Account</th>
                <th className="py-2 px-3 font-semibold">Type</th>
                <th className="py-2 px-3 font-semibold">Balance / Limit</th>
                <th className="py-2 px-3 font-semibold">APR</th>
                <th className="py-2 px-3 font-semibold">Age / Status</th>
                <th className="py-2 pl-3 text-right font-semibold">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {accounts.map((acc) => {
                const isCard =
                  acc.accountType === "credit_card" ||
                  acc.accountType === "secured_card";
                const util =
                  isCard && acc.creditLimit > 0
                    ? Math.round((acc.currentBalance / acc.creditLimit) * 100)
                    : null;
                return (
                  <tr key={acc.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 pr-3">
                      <div className="font-bold text-[#0F1B2D]">{acc.lender}</div>
                      <div className="text-[11px] text-[#5A6B82]">{acc.accountName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                        {ACCOUNT_TYPE_LABELS[acc.accountType]}
                      </span>
                      {acc.missedPayments12m > 0 && (
                        <span className="ml-1.5 rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                          {acc.missedPayments12m} missed
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">
                      <div className="font-bold text-[#0F1B2D]">
                        {formatINR(acc.currentBalance)}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        of {formatINR(acc.creditLimit)}
                        {util !== null && ` (${util}%)`}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#475569]">
                      {acc.interestRate.toFixed(2)}%
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-[#0F1B2D]">
                        {formatAgeMonths(monthsBetween(acc.openedDate))}
                      </div>
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          acc.status === "settled"
                            ? "text-red-600"
                            : acc.status === "active"
                              ? "text-[#0F9D7A]"
                              : "text-[#94A3B8]"
                        }`}
                      >
                        {acc.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isCard && acc.currentBalance > 0 && (
                          <button
                            onClick={() =>
                              handleQuickPaydown(
                                acc,
                                Math.round(acc.creditLimit * 0.25),
                              )
                            }
                            className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-[#0F9D7A] hover:bg-emerald-100"
                            title="Simulate paying balance down to 25% utilization and persist"
                          >
                            Set 25% Util
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteAccount(acc)}
                          className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete account"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Account Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="anim-fade-in fixed inset-0 bg-[#0F1B2D]/45 backdrop-blur-[2px]"
            onClick={() => setShowAdd(false)}
          />
          <div className="anim-scale-in relative z-10 w-full max-w-lg rounded-2xl border border-[#E4E9F2] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F1B2D]">
                Add Credit Card or Loan
              </h3>
              <button
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-[#5A6B82] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddAccount} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="font-semibold text-[#334155]">
                  Bank / Lender
                  <input
                    list="indian-banks"
                    value={lender}
                    onChange={(e) => setLender(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D]"
                  />
                  <datalist id="indian-banks">
                    {INDIAN_BANKS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>
                <label className="font-semibold text-[#334155]">
                  Account Name *
                  <input
                    required
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    placeholder="e.g., Sapphiro / Home Loan"
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="font-semibold text-[#334155]">
                  Account Type
                  <select
                    value={accType}
                    onChange={(e) => {
                      const t = e.target.value as AccountType;
                      setAccType(t);
                      if (t === "home_loan") setRate(9.1);
                      else if (t === "auto_loan") setRate(9.2);
                      else if (t === "personal_loan") setRate(14.5);
                      else setRate(40.8);
                    }}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D]"
                  >
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="font-semibold text-[#334155]">
                  Opened Date
                  <input
                    type="date"
                    value={openedDate}
                    onChange={(e) => setOpenedDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="font-semibold text-[#334155]">
                  Limit / Sanctioned (₹)
                  <input
                    type="number"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="font-semibold text-[#334155]">
                  Balance (₹)
                  <input
                    type="number"
                    value={balance}
                    onChange={(e) => setBalance(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="font-semibold text-[#334155]">
                  APR / Rate %
                  <input
                    type="number"
                    step="0.05"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="font-semibold text-[#334155]">
                  EMI (₹, if loan)
                  <input
                    type="number"
                    value={emi}
                    onChange={(e) => setEmi(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="font-semibold text-[#334155]">
                  Tenure Left (mo)
                  <input
                    type="number"
                    value={tenure}
                    onChange={(e) => setTenure(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="font-semibold text-[#334155]">
                  Missed (12m)
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={missed}
                    onChange={(e) => setMissed(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F1B2D] tabular-nums"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-[#E4E9F2] px-4 py-2 font-semibold text-[#5A6B82]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="rounded-xl bg-[#2D5BFF] px-4 py-2 font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {adding ? "Adding..." : "Save Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
