import crypto from "node:crypto";
import { DEMO_SEED_BUNDLES } from "@/lib/db/seed-data";
import { SCHEMA_STATEMENTS, getPool } from "@/lib/db/pool";
import {
  generateActionDrafts,
  hydrateActionDrafts,
} from "@/lib/scoring/actions-generator";
import {
  analyzeProfile,
  buildProjectedTrajectory,
} from "@/lib/scoring/engine";
import type {
  ActionItem,
  CreditAccount,
  CreditProfile,
  ProfileDetailResponse,
  ProfileSummary,
  ScoreHistoryPoint,
  SimulationInput,
  SimulationSnapshot,
} from "@/lib/types";

type MemoryStore = {
  profiles: CreditProfile[];
  accounts: CreditAccount[];
  actions: ActionItem[];
  history: ScoreHistoryPoint[];
  simulations: SimulationSnapshot[];
};

const globalStore = globalThis as unknown as {
  __credliftMemory?: MemoryStore;
  __credliftDbReady?: Promise<void>;
};

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString("hex")}`;
}

function toIsoDate(val: unknown): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function toIsoTimestamp(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
  return `${base || "profile"}-${crypto.randomBytes(2).toString("hex")}`;
}

function mapProfile(row: Record<string, unknown>): CreditProfile {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    personaLabel: String(row.persona_label),
    city: String(row.city),
    summary: String(row.summary),
    monthlyIncome: Number(row.monthly_income),
    targetScore: Number(row.target_score),
    isNewToCredit: Boolean(row.is_new_to_credit),
    hardInquiries6m: Number(row.hard_inquiries_6m),
    hasSettledAccount: Boolean(row.has_settled_account),
    hasWrittenOffAccount: Boolean(row.has_written_off_account),
    cleanEmiStreakMonths: Number(row.clean_emi_streak_months),
    isDemo: Boolean(row.is_demo),
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapAccount(row: Record<string, unknown>): CreditAccount {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    lender: String(row.lender),
    accountName: String(row.account_name),
    accountType: row.account_type as CreditAccount["accountType"],
    isSecured: Boolean(row.is_secured),
    creditLimit: Number(row.credit_limit),
    currentBalance: Number(row.current_balance),
    interestRate: Number(row.interest_rate),
    emiAmount: Number(row.emi_amount),
    remainingTenureMonths: Number(row.remaining_tenure_months),
    openedDate: toIsoDate(row.opened_date),
    statementDay: row.statement_day === null || row.statement_day === undefined ? null : Number(row.statement_day),
    missedPayments12m: Number(row.missed_payments_12m),
    maxDpd12m: Number(row.max_dpd_12m),
    status: row.status as CreditAccount["status"],
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function mapAction(row: Record<string, unknown>): ActionItem {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    accountId: row.account_id ? String(row.account_id) : null,
    title: String(row.title),
    description: String(row.description),
    category: row.category as ActionItem["category"],
    timeframe: row.timeframe as ActionItem["timeframe"],
    priority: row.priority as ActionItem["priority"],
    estimatedPoints: Number(row.estimated_points),
    rupeeImpact: Number(row.rupee_impact),
    isCompleted: Boolean(row.is_completed),
    completedAt: row.completed_at ? toIsoTimestamp(row.completed_at) : null,
    sortOrder: Number(row.sort_order),
    actionKey: String(row.action_key),
  };
}

function mapHistory(row: Record<string, unknown>): ScoreHistoryPoint {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    recordedMonth: toIsoDate(row.recorded_month),
    score: Number(row.score),
    utilizationPct: Number(row.utilization_pct),
    eventNote: row.event_note ? String(row.event_note) : null,
  };
}

function mapSimulation(row: Record<string, unknown>): SimulationSnapshot {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    label: String(row.label),
    paydownAmount: Number(row.paydown_amount),
    onTimeMonths: Number(row.on_time_months),
    limitIncreaseAmount: Number(row.limit_increase_amount),
    avoidNewInquiries: Boolean(row.avoid_new_inquiries),
    addSecuredMix: Boolean(row.add_secured_mix),
    closeOldestCard: Boolean(row.close_oldest_card),
    clearNewInquiriesWait: Boolean(row.clear_new_inquiries_wait),
    baseScore: Number(row.base_score),
    projectedScore: Number(row.projected_score),
    delta: Number(row.delta),
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function buildFreshMemoryStore(): MemoryStore {
  const profiles: CreditProfile[] = [];
  const accounts: CreditAccount[] = [];
  const actions: ActionItem[] = [];
  const history: ScoreHistoryPoint[] = [];
  const simulations: SimulationSnapshot[] = [];

  for (const b of DEMO_SEED_BUNDLES) {
    profiles.push({ ...b.profile });
    accounts.push(...b.accounts.map((a) => ({ ...a })));
    history.push(...b.history.map((h) => ({ ...h })));
    simulations.push(...b.simulations.map((s) => ({ ...s })));
    const drafts = generateActionDrafts(b.profile, b.accounts);
    actions.push(...hydrateActionDrafts(b.profile.id, drafts));
  }

  return { profiles, accounts, actions, history, simulations };
}

function getMemory(): MemoryStore {
  if (!globalStore.__credliftMemory) {
    globalStore.__credliftMemory = buildFreshMemoryStore();
  }
  return globalStore.__credliftMemory;
}

async function seedDemoIntoPostgres(): Promise<void> {
  const pool = getPool();
  if (!pool) return;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const bundle of DEMO_SEED_BUNDLES) {
      const p = bundle.profile;
      await client.query(
        `INSERT INTO credit_profiles (
          id, slug, name, persona_label, city, summary, monthly_income, target_score,
          is_new_to_credit, hard_inquiries_6m, has_settled_account, has_written_off_account,
          clean_emi_streak_months, is_demo
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (id) DO NOTHING`,
        [
          p.id,
          p.slug,
          p.name,
          p.personaLabel,
          p.city,
          p.summary,
          p.monthlyIncome,
          p.targetScore,
          p.isNewToCredit,
          p.hardInquiries6m,
          p.hasSettledAccount,
          p.hasWrittenOffAccount,
          p.cleanEmiStreakMonths,
          p.isDemo,
        ],
      );

      for (const a of bundle.accounts) {
        await client.query(
          `INSERT INTO credit_accounts (
            id, profile_id, lender, account_name, account_type, is_secured,
            credit_limit, current_balance, interest_rate, emi_amount,
            remaining_tenure_months, opened_date, statement_day,
            missed_payments_12m, max_dpd_12m, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          ON CONFLICT (id) DO NOTHING`,
          [
            a.id,
            a.profileId,
            a.lender,
            a.accountName,
            a.accountType,
            a.isSecured,
            a.creditLimit,
            a.currentBalance,
            a.interestRate,
            a.emiAmount,
            a.remainingTenureMonths,
            a.openedDate,
            a.statementDay,
            a.missedPayments12m,
            a.maxDpd12m,
            a.status,
          ],
        );
      }

      const liveScore = analyzeProfile(p, bundle.accounts);
      for (let i = 0; i < bundle.history.length; i++) {
        const h = bundle.history[i];
        const isLast = i === bundle.history.length - 1;
        await client.query(
          `INSERT INTO score_history (id, profile_id, recorded_month, score, utilization_pct, event_note)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (profile_id, recorded_month) DO NOTHING`,
          [
            h.id,
            h.profileId,
            h.recordedMonth,
            isLast ? liveScore.score : h.score,
            isLast ? liveScore.overallUtilizationPct : h.utilizationPct,
            h.eventNote,
          ],
        );
      }

      const drafts = generateActionDrafts(p, bundle.accounts);
      for (const d of drafts) {
        await client.query(
          `INSERT INTO action_items (
            id, profile_id, account_id, title, description, category, timeframe,
            priority, estimated_points, rupee_impact, sort_order, action_key
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
          ON CONFLICT (profile_id, action_key) DO NOTHING`,
          [
            `${p.id}-${d.actionKey}`,
            p.id,
            d.accountId,
            d.title,
            d.description,
            d.category,
            d.timeframe,
            d.priority,
            d.estimatedPoints,
            d.rupeeImpact,
            d.sortOrder,
            d.actionKey,
          ],
        );
      }

      for (const s of bundle.simulations) {
        await client.query(
          `INSERT INTO simulation_snapshots (
            id, profile_id, label, paydown_amount, on_time_months, limit_increase_amount,
            avoid_new_inquiries, add_secured_mix, close_oldest_card, clear_new_inquiries_wait,
            base_score, projected_score, delta
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
          ON CONFLICT (id) DO NOTHING`,
          [
            s.id,
            s.profileId,
            s.label,
            s.paydownAmount,
            s.onTimeMonths,
            s.limitIncreaseAmount,
            s.avoidNewInquiries,
            s.addSecuredMix,
            s.closeOldestCard,
            s.clearNewInquiriesWait,
            liveScore.score,
            s.projectedScore,
            s.projectedScore - liveScore.score,
          ],
        );
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureDbReady(): Promise<"neon_postgres" | "demo_memory"> {
  const pool = getPool();
  if (!pool) return "demo_memory";

  if (!globalStore.__credliftDbReady) {
    globalStore.__credliftDbReady = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      const { rows } = await pool.query<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM credit_profiles",
      );
      if (Number(rows[0]?.cnt ?? 0) === 0) {
        await seedDemoIntoPostgres();
      }
    })().catch((err) => {
      globalStore.__credliftDbReady = undefined;
      throw err;
    });
  }

  await globalStore.__credliftDbReady;
  return "neon_postgres";
}

async function syncProfileActionsInDb(profileId: string): Promise<void> {
  const pool = getPool();
  if (!pool) return;

  const pRes = await pool.query("SELECT * FROM credit_profiles WHERE id = $1", [profileId]);
  if (pRes.rows.length === 0) return;
  const profile = mapProfile(pRes.rows[0]);
  const aRes = await pool.query("SELECT * FROM credit_accounts WHERE profile_id = $1", [profileId]);
  const accounts = aRes.rows.map(mapAccount);

  const drafts = generateActionDrafts(profile, accounts);
  const existingRes = await pool.query(
    "SELECT action_key, is_completed, completed_at FROM action_items WHERE profile_id = $1",
    [profileId],
  );
  const completionMap = new Map<string, { isCompleted: boolean; completedAt: string | null }>();
  for (const r of existingRes.rows) {
    completionMap.set(String(r.action_key), {
      isCompleted: Boolean(r.is_completed),
      completedAt: r.completed_at ? toIsoTimestamp(r.completed_at) : null,
    });
  }

  // Replace stale generated items while preserving completion states by action_key
  await pool.query("DELETE FROM action_items WHERE profile_id = $1", [profileId]);
  for (const d of drafts) {
    const prev = completionMap.get(d.actionKey);
    await pool.query(
      `INSERT INTO action_items (
        id, profile_id, account_id, title, description, category, timeframe,
        priority, estimated_points, rupee_impact, is_completed, completed_at, sort_order, action_key
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        `${profileId}-${d.actionKey}`,
        profileId,
        d.accountId,
        d.title,
        d.description,
        d.category,
        d.timeframe,
        d.priority,
        d.estimatedPoints,
        d.rupeeImpact,
        prev?.isCompleted ?? false,
        prev?.completedAt ?? null,
        d.sortOrder,
        d.actionKey,
      ],
    );
  }

  // Refresh latest month score snapshot
  const live = analyzeProfile(profile, accounts);
  const currentMonth = `${new Date().toISOString().slice(0, 7)}-01`;
  await pool.query(
    `INSERT INTO score_history (id, profile_id, recorded_month, score, utilization_pct, event_note)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (profile_id, recorded_month)
     DO UPDATE SET score = EXCLUDED.score, utilization_pct = EXCLUDED.utilization_pct, event_note = EXCLUDED.event_note`,
    [
      `hist-${profileId}-${currentMonth}`,
      profileId,
      currentMonth,
      live.score,
      live.overallUtilizationPct,
      "Live updated snapshot",
    ],
  );
}

function syncProfileActionsInMemory(profileId: string): void {
  const mem = getMemory();
  const profile = mem.profiles.find((p) => p.id === profileId);
  if (!profile) return;
  const accounts = mem.accounts.filter((a) => a.profileId === profileId);
  const prevMap = new Map(
    mem.actions
      .filter((a) => a.profileId === profileId)
      .map((a) => [a.actionKey, a]),
  );
  const fresh = hydrateActionDrafts(profileId, generateActionDrafts(profile, accounts)).map(
    (item) => {
      const prev = prevMap.get(item.actionKey);
      return prev
        ? { ...item, isCompleted: prev.isCompleted, completedAt: prev.completedAt }
        : item;
    },
  );
  mem.actions = mem.actions.filter((a) => a.profileId !== profileId).concat(fresh);
}

export async function listProfileSummaries(): Promise<{
  profiles: ProfileSummary[];
  dataSource: "neon_postgres" | "demo_memory";
}> {
  const source = await ensureDbReady();
  const pool = getPool();

  let profiles: CreditProfile[] = [];
  let accounts: CreditAccount[] = [];
  let actions: ActionItem[] = [];

  if (source === "neon_postgres" && pool) {
    const [pRes, aRes, actRes] = await Promise.all([
      pool.query("SELECT * FROM credit_profiles ORDER BY is_demo DESC, created_at ASC"),
      pool.query("SELECT * FROM credit_accounts"),
      pool.query("SELECT * FROM action_items"),
    ]);
    profiles = pRes.rows.map(mapProfile);
    accounts = aRes.rows.map(mapAccount);
    actions = actRes.rows.map(mapAction);
  } else {
    const mem = getMemory();
    profiles = mem.profiles;
    accounts = mem.accounts;
    actions = mem.actions;
  }

  const summaries: ProfileSummary[] = profiles.map((p) => {
    const pAcc = accounts.filter((a) => a.profileId === p.id);
    const pAct = actions.filter((a) => a.profileId === p.id);
    const analysis = analyzeProfile(p, pAcc);
    const pending = pAct.filter((a) => !a.isCompleted);
    const completed = pAct.filter((a) => a.isCompleted);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      personaLabel: p.personaLabel,
      city: p.city,
      summary: p.summary,
      targetScore: p.targetScore,
      isNewToCredit: p.isNewToCredit,
      isDemo: p.isDemo,
      score: analysis.score,
      band: analysis.band,
      utilizationPct: analysis.overallUtilizationPct,
      pendingActions: pending.length,
      completedActions: completed.length,
      potentialPoints: pending.reduce((s, a) => s + a.estimatedPoints, 0),
    };
  });

  return { profiles: summaries, dataSource: source };
}

export async function getProfileDetail(id: string): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();

  let profile: CreditProfile | undefined;
  let accounts: CreditAccount[] = [];
  let actions: ActionItem[] = [];
  let history: ScoreHistoryPoint[] = [];
  let simulations: SimulationSnapshot[] = [];

  if (source === "neon_postgres" && pool) {
    const pRes = await pool.query(
      "SELECT * FROM credit_profiles WHERE id = $1 OR slug = $1 LIMIT 1",
      [id],
    );
    if (pRes.rows.length === 0) return null;
    profile = mapProfile(pRes.rows[0]);

    const [aRes, actRes, hRes, sRes] = await Promise.all([
      pool.query(
        "SELECT * FROM credit_accounts WHERE profile_id = $1 ORDER BY opened_date ASC",
        [profile.id],
      ),
      pool.query(
        "SELECT * FROM action_items WHERE profile_id = $1 ORDER BY is_completed ASC, sort_order ASC",
        [profile.id],
      ),
      pool.query(
        "SELECT * FROM score_history WHERE profile_id = $1 ORDER BY recorded_month ASC",
        [profile.id],
      ),
      pool.query(
        "SELECT * FROM simulation_snapshots WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 12",
        [profile.id],
      ),
    ]);
    accounts = aRes.rows.map(mapAccount);
    actions = actRes.rows.map(mapAction);
    history = hRes.rows.map(mapHistory);
    simulations = sRes.rows.map(mapSimulation);
  } else {
    const mem = getMemory();
    profile = mem.profiles.find((p) => p.id === id || p.slug === id);
    if (!profile) return null;
    accounts = mem.accounts.filter((a) => a.profileId === profile!.id);
    actions = mem.actions
      .filter((a) => a.profileId === profile!.id)
      .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.sortOrder - b.sortOrder);
    history = mem.history
      .filter((h) => h.profileId === profile!.id)
      .sort((a, b) => a.recordedMonth.localeCompare(b.recordedMonth));
    simulations = mem.simulations
      .filter((s) => s.profileId === profile!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const analysis = analyzeProfile(profile, accounts);
  const completedPoints = actions
    .filter((a) => a.isCompleted)
    .reduce((s, a) => s + a.estimatedPoints, 0);
  const totalActionPoints = actions.reduce((s, a) => s + a.estimatedPoints, 0);
  const potentialLiftPoints = actions
    .filter((a) => !a.isCompleted)
    .reduce((s, a) => s + a.estimatedPoints, 0);
  const trajectory = buildProjectedTrajectory(
    analysis,
    profile.targetScore,
    completedPoints,
    totalActionPoints,
  );

  return {
    profile,
    accounts,
    actions,
    history,
    simulations,
    analysis,
    trajectory,
    potentialLiftPoints,
    dataSource: source,
  };
}

export interface CreateProfileInput {
  name: string;
  personaLabel: string;
  city: string;
  summary: string;
  monthlyIncome: number;
  targetScore: number;
  isNewToCredit: boolean;
  hardInquiries6m: number;
  hasSettledAccount: boolean;
  hasWrittenOffAccount: boolean;
  cleanEmiStreakMonths: number;
  accounts?: Array<Omit<CreditAccount, "id" | "profileId" | "createdAt" | "isSecured"> & { isSecured?: boolean }>;
}

function inferIsSecured(type: CreditAccount["accountType"], explicit?: boolean): boolean {
  if (typeof explicit === "boolean") return explicit;
  return type === "home_loan" || type === "auto_loan" || type === "secured_card";
}

export async function createProfile(input: CreateProfileInput): Promise<ProfileDetailResponse> {
  const source = await ensureDbReady();
  const pool = getPool();
  const id = makeId("prof");
  const slug = slugify(input.name);
  const nowIso = new Date().toISOString();

  const accountsInput = (input.accounts ?? []).map((a) => ({
    id: makeId("acc"),
    profileId: id,
    lender: a.lender,
    accountName: a.accountName,
    accountType: a.accountType,
    isSecured: inferIsSecured(a.accountType, a.isSecured),
    creditLimit: a.creditLimit,
    currentBalance: a.currentBalance,
    interestRate: a.interestRate,
    emiAmount: a.emiAmount,
    remainingTenureMonths: a.remainingTenureMonths,
    openedDate: a.openedDate,
    statementDay: a.statementDay ?? 15,
    missedPayments12m: a.missedPayments12m,
    maxDpd12m: a.maxDpd12m,
    status: a.status,
  }));

  if (source === "neon_postgres" && pool) {
    await pool.query(
      `INSERT INTO credit_profiles (
        id, slug, name, persona_label, city, summary, monthly_income, target_score,
        is_new_to_credit, hard_inquiries_6m, has_settled_account, has_written_off_account,
        clean_emi_streak_months, is_demo
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,FALSE)`,
      [
        id,
        slug,
        input.name,
        input.personaLabel,
        input.city,
        input.summary || `Custom credit profile for ${input.name}.`,
        input.monthlyIncome,
        input.targetScore,
        input.isNewToCredit,
        input.hardInquiries6m,
        input.hasSettledAccount,
        input.hasWrittenOffAccount,
        input.cleanEmiStreakMonths,
      ],
    );

    for (const a of accountsInput) {
      await pool.query(
        `INSERT INTO credit_accounts (
          id, profile_id, lender, account_name, account_type, is_secured,
          credit_limit, current_balance, interest_rate, emi_amount,
          remaining_tenure_months, opened_date, statement_day,
          missed_payments_12m, max_dpd_12m, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          a.id,
          a.profileId,
          a.lender,
          a.accountName,
          a.accountType,
          a.isSecured,
          a.creditLimit,
          a.currentBalance,
          a.interestRate,
          a.emiAmount,
          a.remainingTenureMonths,
          a.openedDate,
          a.statementDay,
          a.missedPayments12m,
          a.maxDpd12m,
          a.status,
        ],
      );
    }

    await syncProfileActionsInDb(id);
  } else {
    const mem = getMemory();
    const profile: CreditProfile = {
      id,
      slug,
      name: input.name,
      personaLabel: input.personaLabel,
      city: input.city,
      summary: input.summary || `Custom credit profile for ${input.name}.`,
      monthlyIncome: input.monthlyIncome,
      targetScore: input.targetScore,
      isNewToCredit: input.isNewToCredit,
      hardInquiries6m: input.hardInquiries6m,
      hasSettledAccount: input.hasSettledAccount,
      hasWrittenOffAccount: input.hasWrittenOffAccount,
      cleanEmiStreakMonths: input.cleanEmiStreakMonths,
      isDemo: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mem.profiles.push(profile);
    mem.accounts.push(...accountsInput);
    const live = analyzeProfile(profile, accountsInput);
    mem.history.push({
      id: makeId("hist"),
      profileId: id,
      recordedMonth: `${nowIso.slice(0, 7)}-01`,
      score: live.score,
      utilizationPct: live.overallUtilizationPct,
      eventNote: "Profile created",
    });
    syncProfileActionsInMemory(id);
  }

  return (await getProfileDetail(id))!;
}

export async function updateProfile(
  id: string,
  patch: Partial<Omit<CreditProfile, "id" | "slug" | "isDemo" | "createdAt" | "updatedAt">>,
): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();

  if (source === "neon_postgres" && pool) {
    const existing = await pool.query("SELECT * FROM credit_profiles WHERE id = $1", [id]);
    if (existing.rows.length === 0) return null;
    const curr = mapProfile(existing.rows[0]);
    const next = { ...curr, ...patch };
    await pool.query(
      `UPDATE credit_profiles SET
        name=$2, persona_label=$3, city=$4, summary=$5, monthly_income=$6,
        target_score=$7, is_new_to_credit=$8, hard_inquiries_6m=$9,
        has_settled_account=$10, has_written_off_account=$11,
        clean_emi_streak_months=$12, updated_at=NOW()
       WHERE id=$1`,
      [
        id,
        next.name,
        next.personaLabel,
        next.city,
        next.summary,
        next.monthlyIncome,
        next.targetScore,
        next.isNewToCredit,
        next.hardInquiries6m,
        next.hasSettledAccount,
        next.hasWrittenOffAccount,
        next.cleanEmiStreakMonths,
      ],
    );
    await syncProfileActionsInDb(id);
  } else {
    const mem = getMemory();
    const idx = mem.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    mem.profiles[idx] = {
      ...mem.profiles[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    syncProfileActionsInMemory(id);
  }

  return getProfileDetail(id);
}

export async function deleteProfile(id: string): Promise<boolean> {
  const source = await ensureDbReady();
  const pool = getPool();
  if (source === "neon_postgres" && pool) {
    const res = await pool.query(
      "DELETE FROM credit_profiles WHERE id = $1 AND is_demo = FALSE RETURNING id",
      [id],
    );
    return (res.rowCount ?? 0) > 0;
  }
  const mem = getMemory();
  const idx = mem.profiles.findIndex((p) => p.id === id && !p.isDemo);
  if (idx === -1) return false;
  mem.profiles.splice(idx, 1);
  mem.accounts = mem.accounts.filter((a) => a.profileId !== id);
  mem.actions = mem.actions.filter((a) => a.profileId !== id);
  mem.history = mem.history.filter((h) => h.profileId !== id);
  mem.simulations = mem.simulations.filter((s) => s.profileId !== id);
  return true;
}

export async function addAccount(
  profileId: string,
  input: Omit<CreditAccount, "id" | "profileId" | "createdAt" | "isSecured"> & { isSecured?: boolean },
): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();
  const accId = makeId("acc");
  const isSecured = inferIsSecured(input.accountType, input.isSecured);

  if (source === "neon_postgres" && pool) {
    const pCheck = await pool.query("SELECT id FROM credit_profiles WHERE id = $1", [profileId]);
    if (pCheck.rows.length === 0) return null;

    await pool.query(
      `INSERT INTO credit_accounts (
        id, profile_id, lender, account_name, account_type, is_secured,
        credit_limit, current_balance, interest_rate, emi_amount,
        remaining_tenure_months, opened_date, statement_day,
        missed_payments_12m, max_dpd_12m, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        accId,
        profileId,
        input.lender,
        input.accountName,
        input.accountType,
        isSecured,
        input.creditLimit,
        input.currentBalance,
        input.interestRate,
        input.emiAmount,
        input.remainingTenureMonths,
        input.openedDate,
        input.statementDay ?? 15,
        input.missedPayments12m,
        input.maxDpd12m,
        input.status,
      ],
    );
    await syncProfileActionsInDb(profileId);
  } else {
    const mem = getMemory();
    if (!mem.profiles.some((p) => p.id === profileId)) return null;
    mem.accounts.push({
      ...input,
      id: accId,
      profileId,
      isSecured,
      statementDay: input.statementDay ?? 15,
    });
    syncProfileActionsInMemory(profileId);
  }

  return getProfileDetail(profileId);
}

export async function updateAccount(
  profileId: string,
  accountId: string,
  patch: Partial<Omit<CreditAccount, "id" | "profileId" | "createdAt">>,
): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();

  if (source === "neon_postgres" && pool) {
    const existing = await pool.query(
      "SELECT * FROM credit_accounts WHERE id = $1 AND profile_id = $2",
      [accountId, profileId],
    );
    if (existing.rows.length === 0) return null;
    const curr = mapAccount(existing.rows[0]);
    const next = { ...curr, ...patch };
    next.isSecured = inferIsSecured(next.accountType, patch.isSecured ?? next.isSecured);

    await pool.query(
      `UPDATE credit_accounts SET
        lender=$3, account_name=$4, account_type=$5, is_secured=$6,
        credit_limit=$7, current_balance=$8, interest_rate=$9, emi_amount=$10,
        remaining_tenure_months=$11, opened_date=$12, statement_day=$13,
        missed_payments_12m=$14, max_dpd_12m=$15, status=$16
       WHERE id=$1 AND profile_id=$2`,
      [
        accountId,
        profileId,
        next.lender,
        next.accountName,
        next.accountType,
        next.isSecured,
        next.creditLimit,
        next.currentBalance,
        next.interestRate,
        next.emiAmount,
        next.remainingTenureMonths,
        next.openedDate,
        next.statementDay,
        next.missedPayments12m,
        next.maxDpd12m,
        next.status,
      ],
    );
    await syncProfileActionsInDb(profileId);
  } else {
    const mem = getMemory();
    const idx = mem.accounts.findIndex(
      (a) => a.id === accountId && a.profileId === profileId,
    );
    if (idx === -1) return null;
    mem.accounts[idx] = { ...mem.accounts[idx], ...patch };
    syncProfileActionsInMemory(profileId);
  }

  return getProfileDetail(profileId);
}

export async function deleteAccount(
  profileId: string,
  accountId: string,
): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();

  if (source === "neon_postgres" && pool) {
    const del = await pool.query(
      "DELETE FROM credit_accounts WHERE id = $1 AND profile_id = $2 RETURNING id",
      [accountId, profileId],
    );
    if ((del.rowCount ?? 0) === 0) return null;
    await syncProfileActionsInDb(profileId);
  } else {
    const mem = getMemory();
    const prevLen = mem.accounts.length;
    mem.accounts = mem.accounts.filter(
      (a) => !(a.id === accountId && a.profileId === profileId),
    );
    if (mem.accounts.length === prevLen) return null;
    syncProfileActionsInMemory(profileId);
  }

  return getProfileDetail(profileId);
}

export async function toggleActionItem(
  profileId: string,
  actionId: string,
  isCompleted: boolean,
): Promise<ProfileDetailResponse | null> {
  const source = await ensureDbReady();
  const pool = getPool();

  if (source === "neon_postgres" && pool) {
    const res = await pool.query(
      `UPDATE action_items
       SET is_completed = $3, completed_at = CASE WHEN $3 THEN NOW() ELSE NULL END
       WHERE id = $1 AND profile_id = $2
       RETURNING id`,
      [actionId, profileId, isCompleted],
    );
    if ((res.rowCount ?? 0) === 0) return null;
  } else {
    const mem = getMemory();
    const item = mem.actions.find((a) => a.id === actionId && a.profileId === profileId);
    if (!item) return null;
    item.isCompleted = isCompleted;
    item.completedAt = isCompleted ? new Date().toISOString() : null;
  }

  return getProfileDetail(profileId);
}

export async function saveSimulationSnapshot(
  profileId: string,
  label: string,
  input: SimulationInput,
  baseScore: number,
  projectedScore: number,
): Promise<SimulationSnapshot> {
  const source = await ensureDbReady();
  const pool = getPool();
  const id = makeId("sim");
  const delta = projectedScore - baseScore;
  const nowIso = new Date().toISOString();

  if (source === "neon_postgres" && pool) {
    await pool.query(
      `INSERT INTO simulation_snapshots (
        id, profile_id, label, paydown_amount, on_time_months, limit_increase_amount,
        avoid_new_inquiries, add_secured_mix, close_oldest_card, clear_new_inquiries_wait,
        base_score, projected_score, delta
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id,
        profileId,
        label,
        Math.round(input.paydownAmount),
        input.onTimeMonths,
        Math.round(input.limitIncreaseAmount),
        input.avoidNewInquiries,
        input.addSecuredMix,
        input.closeOldestCard,
        input.clearNewInquiriesWait,
        baseScore,
        projectedScore,
        delta,
      ],
    );
  } else {
    getMemory().simulations.unshift({
      id,
      profileId,
      label,
      paydownAmount: Math.round(input.paydownAmount),
      onTimeMonths: input.onTimeMonths,
      limitIncreaseAmount: Math.round(input.limitIncreaseAmount),
      avoidNewInquiries: input.avoidNewInquiries,
      addSecuredMix: input.addSecuredMix,
      closeOldestCard: input.closeOldestCard,
      clearNewInquiriesWait: input.clearNewInquiriesWait,
      baseScore,
      projectedScore,
      delta,
      createdAt: nowIso,
    });
  }

  return {
    id,
    profileId,
    label,
    paydownAmount: Math.round(input.paydownAmount),
    onTimeMonths: input.onTimeMonths,
    limitIncreaseAmount: Math.round(input.limitIncreaseAmount),
    avoidNewInquiries: input.avoidNewInquiries,
    addSecuredMix: input.addSecuredMix,
    closeOldestCard: input.closeOldestCard,
    clearNewInquiriesWait: input.clearNewInquiriesWait,
    baseScore,
    projectedScore,
    delta,
    createdAt: nowIso,
  };
}

export async function deleteSimulationSnapshot(
  profileId: string,
  simId: string,
): Promise<boolean> {
  const source = await ensureDbReady();
  const pool = getPool();
  if (source === "neon_postgres" && pool) {
    const res = await pool.query(
      "DELETE FROM simulation_snapshots WHERE id = $1 AND profile_id = $2 RETURNING id",
      [simId, profileId],
    );
    return (res.rowCount ?? 0) > 0;
  }
  const mem = getMemory();
  const prev = mem.simulations.length;
  mem.simulations = mem.simulations.filter(
    (s) => !(s.id === simId && s.profileId === profileId),
  );
  return mem.simulations.length < prev;
}

export async function resetDemoData(): Promise<"neon_postgres" | "demo_memory"> {
  const source = await ensureDbReady();
  const pool = getPool();

  if (source === "neon_postgres" && pool) {
    for (const bundle of DEMO_SEED_BUNDLES) {
      await pool.query("DELETE FROM credit_profiles WHERE id = $1", [bundle.profile.id]);
    }
    await seedDemoIntoPostgres();
    return "neon_postgres";
  }

  globalStore.__credliftMemory = buildFreshMemoryStore();
  return "demo_memory";
}
