import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number, opts?: { compact?: boolean }): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (opts?.compact) {
    const abs = Math.abs(safe);
    const sign = safe < 0 ? "-" : "";
    if (abs >= 1_00_00_000) {
      return `${sign}₹${(abs / 1_00_00_000).toFixed(2).replace(/\.00$/, "")}Cr`;
    }
    if (abs >= 1_00_000) {
      return `${sign}₹${(abs / 1_00_000).toFixed(2).replace(/\.00$/, "")}L`;
    }
    if (abs >= 1_000) {
      return `${sign}₹${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return `${sign}₹${abs}`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatPct(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(digits).replace(/\.0$/, "")}%`;
}

export function monthsBetween(fromIsoDate: string, refDate = new Date()): number {
  const d = new Date(fromIsoDate);
  if (Number.isNaN(d.getTime())) return 0;
  const years = refDate.getFullYear() - d.getFullYear();
  const months = refDate.getMonth() - d.getMonth();
  return Math.max(0, years * 12 + months);
}

export function formatAgeMonths(months: number): string {
  if (months < 12) return `${months} mo`;
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) return `${yrs} yr${yrs === 1 ? "" : "s"}`;
  return `${yrs}y ${rem}m`;
}
