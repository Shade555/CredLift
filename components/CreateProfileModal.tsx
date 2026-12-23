"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

interface CreateProfileModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (profileId: string) => void;
}

export function CreateProfileModal({
  open,
  onClose,
  onCreated,
}: CreateProfileModalProps) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("Mumbai");
  const [monthlyIncome, setMonthlyIncome] = useState(95000);
  const [targetScore, setTargetScore] = useState(775);
  const [hardInquiries6m, setHardInquiries6m] = useState(1);
  const [isNewToCredit, setIsNewToCredit] = useState(false);

  const [addCard, setAddCard] = useState(true);
  const [cardLender, setCardLender] = useState("HDFC Bank");
  const [cardName, setCardName] = useState("Millennia Card");
  const [cardLimit, setCardLimit] = useState(150000);
  const [cardBalance, setCardBalance] = useState(78000);
  const [cardMissed, setCardMissed] = useState(0);

  const [addHomeLoan, setAddHomeLoan] = useState(false);
  const [loanPrincipal, setLoanPrincipal] = useState(3500000);
  const [loanRate, setLoanRate] = useState(9.35);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Please enter a profile name (at least 2 characters).");
      return;
    }

    const accounts = [];
    if (addCard) {
      accounts.push({
        lender: cardLender.trim() || "HDFC Bank",
        accountName: cardName.trim() || "Credit Card",
        accountType: isNewToCredit ? "secured_card" : "credit_card",
        creditLimit: Number(cardLimit) || 0,
        currentBalance: Number(cardBalance) || 0,
        interestRate: 40.8,
        emiAmount: 0,
        remainingTenureMonths: 0,
        openedDate: isNewToCredit ? "2026-08-01" : "2023-06-01",
        statementDay: 18,
        missedPayments12m: Number(cardMissed) || 0,
        maxDpd12m: Number(cardMissed) > 0 ? 30 : 0,
        status: "active",
      });
    }
    if (addHomeLoan) {
      accounts.push({
        lender: "SBI / Bank",
        accountName: "Home Loan",
        accountType: "home_loan",
        creditLimit: Math.round(Number(loanPrincipal) * 1.15),
        currentBalance: Number(loanPrincipal) || 0,
        interestRate: Number(loanRate) || 9.25,
        emiAmount: Math.round((Number(loanPrincipal) * 0.009) || 0),
        remainingTenureMonths: 180,
        openedDate: "2022-05-01",
        statementDay: 5,
        missedPayments12m: 0,
        maxDpd12m: 0,
        status: "active",
      });
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          personaLabel: isNewToCredit ? "New-to-Credit Custom" : "Custom Credit Profile",
          city: city.trim() || "Mumbai",
          summary: `Custom credit profile created for ${name.trim()}.`,
          monthlyIncome: Number(monthlyIncome) || 85000,
          targetScore: Number(targetScore) || 775,
          isNewToCredit,
          hardInquiries6m: Number(hardInquiries6m) || 0,
          hasSettledAccount: false,
          hasWrittenOffAccount: false,
          cleanEmiStreakMonths: Number(cardMissed) > 0 ? 4 : 18,
          accounts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create profile");
      setName("");
      onCreated(data.profile.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create profile");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="anim-fade-in fixed inset-0 bg-[#0F1B2D]/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="anim-scale-in relative z-10 w-full max-w-xl rounded-2xl border border-[#E4E9F2] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E9F2] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#0F1B2D]">
              Create Custom Credit Profile
            </h2>
            <p className="text-xs text-[#5A6B82]">
              Saved directly to Postgres — auto-generates your 30/60/90-day plan
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5A6B82] hover:bg-[#F1F5F9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-4 overflow-y-auto px-6 py-5 text-sm">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                Full Name *
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kabir Sharma"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm outline-none focus:border-[#2D5BFF] focus:ring-2 focus:ring-[#2D5BFF]/15"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                City
              </span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm outline-none focus:border-[#2D5BFF] focus:ring-2 focus:ring-[#2D5BFF]/15"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                Monthly Income (₹)
              </span>
              <input
                type="number"
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#2D5BFF]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                Target Score
              </span>
              <input
                type="number"
                min={650}
                max={860}
                value={targetScore}
                onChange={(e) => setTargetScore(Number(e.target.value))}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#2D5BFF]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#334155]">
                Inquiries (6m)
              </span>
              <input
                type="number"
                min={0}
                max={12}
                value={hardInquiries6m}
                onChange={(e) => setHardInquiries6m(Number(e.target.value))}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums outline-none focus:border-[#2D5BFF]"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E4E9F2] bg-[#FAFBFD] px-3 py-2.5 text-xs font-medium text-[#334155]">
            <input
              type="checkbox"
              checked={isNewToCredit}
              onChange={(e) => setIsNewToCredit(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2D5BFF]"
            />
            New-to-Credit / Thin-file starter profile (under 9 months credit history)
          </label>

          {/* Starter credit card */}
          <div className="rounded-xl border border-[#E4E9F2] p-3.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-bold text-[#0F1B2D]">
              <span>Include Starter Credit Card</span>
              <input
                type="checkbox"
                checked={addCard}
                onChange={(e) => setAddCard(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2D5BFF]"
              />
            </label>
            {addCard && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <input
                  value={cardLender}
                  onChange={(e) => setCardLender(e.target.value)}
                  placeholder="Bank"
                  className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <input
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Card name"
                  className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={cardMissed}
                  onChange={(e) => setCardMissed(Number(e.target.value))}
                  min={0}
                  max={12}
                  placeholder="Missed EMIs"
                  className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums"
                  title="Missed payments in last 12 months"
                />
                <label className="text-[11px] text-[#5A6B82]">
                  Limit (₹)
                  <input
                    type="number"
                    value={cardLimit}
                    onChange={(e) => setCardLimit(Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-[#5A6B82]">
                  Current Balance (₹)
                  <input
                    type="number"
                    value={cardBalance}
                    onChange={(e) => setCardBalance(Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F1B2D] tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Optional home loan */}
          <div className="rounded-xl border border-[#E4E9F2] p-3.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-bold text-[#0F1B2D]">
              <span>Include Active Home Loan (for Refinance Savings)</span>
              <input
                type="checkbox"
                checked={addHomeLoan}
                onChange={(e) => setAddHomeLoan(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2D5BFF]"
              />
            </label>
            {addHomeLoan && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="text-[11px] text-[#5A6B82]">
                  Remaining Principal (₹)
                  <input
                    type="number"
                    value={loanPrincipal}
                    onChange={(e) => setLoanPrincipal(Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F1B2D] tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-[#5A6B82]">
                  Current Rate (% p.a.)
                  <input
                    type="number"
                    step="0.05"
                    value={loanRate}
                    onChange={(e) => setLoanRate(Number(e.target.value))}
                    className="mt-0.5 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F1B2D] tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E4E9F2] px-4 py-2 text-xs font-semibold text-[#5A6B82] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D5BFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting ? "Creating..." : "Create & Analyze"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
