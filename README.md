# CredLift — Indian Credit Score Diagnostics, Simulator & Loan Savings

> **Full-stack credit health platform** built for the **Vittancial Technovations Pvt. Ltd. (Sure)** Full Stack Developer task: *"Create a solution that helps users improve their credit score."*
>
> **Live App:** [https://credlift-five.vercel.app](https://credlift-five.vercel.app) &nbsp;·&nbsp; **Submission Deck:** [`CredLift_Sure_Submission.pdf`](./CredLift_Sure_Submission.pdf)

![Next.js](https://img.shields.io/badge/Next.js-16-0F1B2D?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-2D5BFF?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon_Postgres-17-0F9D7A?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?logo=tailwindcss&logoColor=white)

---

## Why CredLift?

Generic credit tips tell users *"pay bills on time and lower utilization."* **CredLift** goes further by combining **Indian bureau mechanics (300–900 scale)** with **concrete rupee actions and loan refinancing savings** — directly echoing **Sure's** (`sure.financial`) mission of helping Indian consumers stop overpaying on loans through better credit health.

### Core Features

1. **Credit Health "X-Ray" Dashboard (`300–900` Scale)**
   - Semi-circular score gauge with confidence interval (`±9 pts`), target marker, and bureau tier odds
   - Weighted 5-factor breakdown (**Payment History 35%**, **Credit Utilization 30%**, **Credit Age 15%**, **Credit Mix 10%**, **Hard Inquiries 10%**)
   - 12-month trajectory chart comparing *Status Quo* vs. *Optimized Plan*
   - Card-by-card utilization chart with the **30% golden threshold line**
   - Fixed Obligation to Income Ratio (**FOIR**) and monthly revolving card interest burn

2. **Personalized 30 / 60 / 90-Day Action Plan**
   - Auto-generated, **exact rupee** tasks tailored to each user's cards, statement dates, DPDs, and loans
   - Persisted completion toggles stored in **Neon Lakebase Postgres**
   - Built-in **Statement-Date Optimization Hack** (pay 3 days *before* statement generation!)
   - Interactive **5-Point Bureau Report Error & Dispute Checklist**

3. **Real-Time "What-If" Score Simulator**
   - Live sliders for lump-sum card paydowns, consecutive on-time EMI months, soft-pull limit enhancements, inquiry pauses, FD-backed secured cards, and the **"Close Oldest Card" anti-pattern**
   - Calls `POST /api/profiles/:id/simulate` with instant factor-by-factor deltas and plain-English explanations
   - Save and reload named comparison scenarios directly from PostgreSQL

4. **Card Debt & Payoff Optimizer**
   - Enter any spare budget (e.g., `₹50,000` or `₹1.2L`) to compare three exact per-card repayment strategies side-by-side:
     - **Utilization-First** — crushes peak single-card spikes past 75% → 50% → 30% for maximum score lift
     - **Debt Avalanche** — hits highest APR card first to minimize annual interest burn
     - **Debt Snowball** — zeroes smallest balance first for psychological momentum

5. **Home Loan Refinance Savings Calculator**
   - Pre-filled from the user's active home loan (principal, rate, remaining tenure)
   - Maps target credit score band (`700–749`, `750–799`, `800+`) to indicative Indian floating rate tiers
   - Computes reducing-balance **current vs. new EMI**, **net lifetime interest saved**, transfer/legal fee **break-even months**, cumulative interest chart, and indicative Indian lender rate ranges (SBI, HDFC, ICICI, Axis, Kotak)

6. **4 Realistic Indian Demo Personas + Custom Profile Builder**
   - **Aarav Mehta** (Mumbai) — High card utilization (`71%`), 30d DPD, `₹48L` home loan at `9.45%`
   - **Priya Nair** (Bengaluru) — Clean history, 5 hard inquiries in 6 months
   - **Rohan Deshmukh** (Pune) — Recovery mode with a settled loan remark & `82%` utilization
   - **Ananya Iyer** (Chennai) — New-to-Credit student with starter FD-backed card
   - **+ Create Custom Profile** & full Card/Loan CRUD persisted in Postgres, plus 1-click **Reset Demo Data**

---

## Architecture

```mermaid
flowchart LR
  UI["Next.js 16 Client Workspace\n(React 19 · Tailwind v4 · Recharts)"]
  API["Next.js Route Handlers\n(/api/profiles, /simulate, /optimize-payoff, /loan-savings)"]
  ZOD["Zod Input Validation"]
  ENG["Pure Deterministic Engines\n(scoring · payoff · loan-savings · actions)"]
  DB[("Neon Lakebase Postgres 17\n(Pooled node-postgres + Fluid Compute)")]

  UI -->|"REST JSON"| API
  API --> ZOD --> ENG
  API <-->|"Parameterized SQL"| DB
```

### Database Schema (Normalized & Indexed)

| Table | Purpose |
|---|---|
| `credit_profiles` | User/persona demographics, income, target score, inquiry count, remarks |
| `credit_accounts` | Credit cards & loans (limit, balance, APR, EMI, tenure, statement day, DPD, status) |
| `action_items` | Generated 30/60/90-day tasks with persistent `is_completed` state |
| `score_history` | Monthly score & utilization snapshots for trend tracking |
| `simulation_snapshots` | Saved what-if scenarios for side-by-side comparison |

### API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check + active data source (`neon_postgres` / `demo_memory`) |
| `GET` / `POST` | `/api/profiles` | List profiles with live scores / create custom profile |
| `GET` / `PATCH` / `DELETE` | `/api/profiles/:id` | Full X-ray bundle / update settings / delete custom profile |
| `POST` | `/api/profiles/:id/accounts` | Add card or loan & sync action plan |
| `PATCH` / `DELETE` | `/api/profiles/:id/accounts/:accountId` | Update or remove account |
| `PATCH` | `/api/profiles/:id/actions/:actionId` | Toggle & persist checklist step |
| `POST` | `/api/profiles/:id/simulate` | Run what-if simulation (optional `save: true`) |
| `DELETE` | `/api/profiles/:id/simulations/:simId` | Remove saved scenario |
| `POST` | `/api/profiles/:id/optimize-payoff` | Compute 3 payoff strategies for rupee budget |
| `POST` | `/api/loan-savings` | Calculate EMI, lifetime interest saved & break-even |
| `POST` | `/api/admin/reset-demo` | Restore clean demo personas |

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Add your Neon pooled DATABASE_URL in .env.local (optional — falls back to in-memory demo mode if unset)
npm run dev
```

### Verification Commands

```bash
npm run lint
npm run build
npx tsx --test tests/scoring.test.ts
```

---

## Vercel Deployment

1. Push this repository to GitHub.
2. Import the repo in [Vercel](https://vercel.com/new) (auto-detected as **Next.js**).
3. Under **Project Settings → Environment Variables**, add:
   - `DATABASE_URL` — your Neon pooled Postgres connection string (`...-pooler...aws.neon.tech/neondb?sslmode=require`)
4. Deploy. On the first request, CredLift automatically ensures schema tables exist and seeds the 4 Indian demo personas idempotently.

---

## Educational & Financial Disclaimer

> TransUnion CIBIL, Experian, Equifax, and CRIF High Mark use proprietary statistical models whose exact formulas are not public. CredLift uses illustrative, transparent **heuristic weights (35/30/15/10/10)** on the 300–900 Indian scale inspired by widely cited credit-literacy pillars, plus a heuristic **±9 pt display margin** (±14 pts for thin-file NTC profiles) to avoid false precision — **not** an official credit bureau score or statistically calibrated confidence interval. Loan rates are illustrative benchmarks (constant tenure, 0% RBI floating-rate foreclosure fee for individual borrowers, editable processing/legal/MODT fee capped at ₹35,000).
>
> **Verification:** `tests/scoring.test.ts` includes **26 unit & edge-case tests** covering monotonicity, zero/negative input clamps, single-card utilization spikes, empty credit history, card-closure balance displacement, payoff conservation, EMI reducing-balance convergence, fee caps, and Zod API schema validation.

---

## Future Scope

- **RBI Account Aggregator (Setu / Finvu)** integration for consented live bank statement & EMI cashflow reads
- **Bureau PDF Parser** (auto-extract active accounts, DPD grids, and inquiries from downloaded reports)
- **Automated Reminders** (WhatsApp / push alert 3 days before each card's statement generation date)
- **Hybrid ML Layer** (historical cohort delinquency forecasting layered over the deterministic explainable core)
