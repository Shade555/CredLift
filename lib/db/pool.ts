import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

const globalForPg = globalThis as unknown as {
  __credliftPool?: Pool;
  __credliftInitialized?: boolean;
};

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPool(): Pool | null {
  if (!hasDatabaseUrl()) return null;

  if (!globalForPg.__credliftPool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: false },
    });

    try {
      attachDatabasePool(pool);
    } catch {
      // No-op outside Vercel Fluid compute runtime
    }

    globalForPg.__credliftPool = pool;
  }

  return globalForPg.__credliftPool;
}

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS credit_profiles (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    persona_label TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Mumbai',
    summary TEXT NOT NULL DEFAULT '',
    monthly_income INTEGER NOT NULL DEFAULT 85000,
    target_score INTEGER NOT NULL DEFAULT 775,
    is_new_to_credit BOOLEAN NOT NULL DEFAULT FALSE,
    hard_inquiries_6m INTEGER NOT NULL DEFAULT 0,
    has_settled_account BOOLEAN NOT NULL DEFAULT FALSE,
    has_written_off_account BOOLEAN NOT NULL DEFAULT FALSE,
    clean_emi_streak_months INTEGER NOT NULL DEFAULT 12,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS credit_accounts (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES credit_profiles(id) ON DELETE CASCADE,
    lender TEXT NOT NULL,
    account_name TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK (account_type IN ('credit_card', 'home_loan', 'auto_loan', 'personal_loan', 'education_loan', 'secured_card')),
    is_secured BOOLEAN NOT NULL DEFAULT FALSE,
    credit_limit INTEGER NOT NULL DEFAULT 0,
    current_balance INTEGER NOT NULL DEFAULT 0,
    interest_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
    emi_amount INTEGER NOT NULL DEFAULT 0,
    remaining_tenure_months INTEGER NOT NULL DEFAULT 0,
    opened_date DATE NOT NULL,
    statement_day INTEGER,
    missed_payments_12m INTEGER NOT NULL DEFAULT 0,
    max_dpd_12m INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'settled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS action_items (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES credit_profiles(id) ON DELETE CASCADE,
    account_id TEXT REFERENCES credit_accounts(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('utilization', 'payment', 'inquiries', 'history', 'mix', 'dispute', 'refinance')),
    timeframe TEXT NOT NULL CHECK (timeframe IN ('30d', '60d', '90d')),
    priority TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    estimated_points INTEGER NOT NULL DEFAULT 0,
    rupee_impact INTEGER NOT NULL DEFAULT 0,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    sort_order INTEGER NOT NULL DEFAULT 0,
    action_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(profile_id, action_key)
  )`,
  `CREATE TABLE IF NOT EXISTS score_history (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES credit_profiles(id) ON DELETE CASCADE,
    recorded_month DATE NOT NULL,
    score INTEGER NOT NULL,
    utilization_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
    event_note TEXT,
    UNIQUE(profile_id, recorded_month)
  )`,
  `CREATE TABLE IF NOT EXISTS simulation_snapshots (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES credit_profiles(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    paydown_amount INTEGER NOT NULL DEFAULT 0,
    on_time_months INTEGER NOT NULL DEFAULT 0,
    limit_increase_amount INTEGER NOT NULL DEFAULT 0,
    avoid_new_inquiries BOOLEAN NOT NULL DEFAULT TRUE,
    add_secured_mix BOOLEAN NOT NULL DEFAULT FALSE,
    close_oldest_card BOOLEAN NOT NULL DEFAULT FALSE,
    clear_new_inquiries_wait BOOLEAN NOT NULL DEFAULT FALSE,
    base_score INTEGER NOT NULL,
    projected_score INTEGER NOT NULL,
    delta INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_credit_accounts_profile ON credit_accounts(profile_id)`,
  `CREATE INDEX IF NOT EXISTS idx_action_items_profile ON action_items(profile_id)`,
  `CREATE INDEX IF NOT EXISTS idx_score_history_profile ON score_history(profile_id)`,
  `CREATE INDEX IF NOT EXISTS idx_simulation_snapshots_profile ON simulation_snapshots(profile_id)`,
];
