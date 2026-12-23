import { z } from "zod";

export const accountInputSchema = z.object({
  lender: z.string().trim().min(1).max(80),
  accountName: z.string().trim().min(1).max(80),
  accountType: z.enum([
    "credit_card",
    "home_loan",
    "auto_loan",
    "personal_loan",
    "education_loan",
    "secured_card",
  ]),
  isSecured: z.boolean().optional(),
  creditLimit: z.number().int().min(0).max(100_000_000).default(0),
  currentBalance: z.number().int().min(0).max(100_000_000).default(0),
  interestRate: z.number().min(0).max(60).default(0),
  emiAmount: z.number().int().min(0).max(5_000_000).default(0),
  remainingTenureMonths: z.number().int().min(0).max(480).default(0),
  openedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  statementDay: z.number().int().min(1).max(28).nullable().optional(),
  missedPayments12m: z.number().int().min(0).max(12).default(0),
  maxDpd12m: z.number().int().min(0).max(180).default(0),
  status: z.enum(["active", "closed", "settled"]).default("active"),
});

export const accountPatchSchema = accountInputSchema.partial();

export const createProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  personaLabel: z.string().trim().min(2).max(80).default("Custom Credit Profile"),
  city: z.string().trim().min(2).max(50).default("Mumbai"),
  summary: z.string().trim().max(300).default(""),
  monthlyIncome: z.number().int().min(5000).max(50_000_000).default(85000),
  targetScore: z.number().int().min(600).max(880).default(775),
  isNewToCredit: z.boolean().default(false),
  hardInquiries6m: z.number().int().min(0).max(20).default(0),
  hasSettledAccount: z.boolean().default(false),
  hasWrittenOffAccount: z.boolean().default(false),
  cleanEmiStreakMonths: z.number().int().min(0).max(240).default(12),
  accounts: z.array(accountInputSchema).max(20).optional(),
});

export const patchProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  personaLabel: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(50).optional(),
  summary: z.string().trim().max(300).optional(),
  monthlyIncome: z.number().int().min(5000).max(50_000_000).optional(),
  targetScore: z.number().int().min(600).max(880).optional(),
  isNewToCredit: z.boolean().optional(),
  hardInquiries6m: z.number().int().min(0).max(20).optional(),
  hasSettledAccount: z.boolean().optional(),
  hasWrittenOffAccount: z.boolean().optional(),
  cleanEmiStreakMonths: z.number().int().min(0).max(240).optional(),
});

export const simulateSchema = z.object({
  paydownAmount: z.number().min(0).max(10_000_000).default(0),
  onTimeMonths: z.number().int().min(0).max(24).default(0),
  limitIncreaseAmount: z.number().min(0).max(5_000_000).default(0),
  avoidNewInquiries: z.boolean().default(true),
  addSecuredMix: z.boolean().default(false),
  closeOldestCard: z.boolean().default(false),
  clearNewInquiriesWait: z.boolean().default(false),
  save: z.boolean().optional(),
  label: z.string().trim().min(2).max(80).optional(),
});

export const actionToggleSchema = z.object({
  isCompleted: z.boolean(),
});

export const payoffSchema = z.object({
  budget: z.number().min(1000).max(10_000_000),
});

export const loanSavingsSchema = z.object({
  principal: z.number().min(100_000).max(200_000_000),
  currentRatePct: z.number().min(4).max(20),
  remainingTenureMonths: z.number().int().min(12).max(360),
  targetScore: z.number().int().min(300).max(900),
  targetRatePct: z.number().min(4).max(20).optional(),
  processingFeePct: z.number().min(0).max(3).optional(),
});
