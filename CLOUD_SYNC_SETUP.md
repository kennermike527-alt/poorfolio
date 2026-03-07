# Poorfolio Cloud Sync Setup (Supabase)

Poorfolio now supports cloud holdings sync across devices.

## Current behavior
- If Supabase config is missing, app runs local-only.
- If configured, app syncs holdings by user email.
- Sync cadence: on auth/startup, on holdings changes, and every 60s while app is active.

## 1) Create Supabase project
1. Create project at https://supabase.com
2. Copy:
   - Project URL
   - anon public key

## 2) Create table
Run this SQL in Supabase SQL editor:

```sql
create table if not exists public.portfolio_states (
  email text primary key,
  holdings jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
```

## 3) Enable row-level security + policy

```sql
alter table public.portfolio_states enable row level security;

-- MVP permissive policy (tighten later with proper auth/JWT)
create policy "public_rw_portfolio_states"
on public.portfolio_states
for all
using (true)
with check (true);
```

> Security note: this permissive policy is for MVP only. Tighten once backend auth/JWT claims are wired.

## 4) Add config in app.json

```json
"expo": {
  "extra": {
    "supabaseSync": {
      "url": "https://YOUR_PROJECT.supabase.co",
      "anonKey": "YOUR_SUPABASE_ANON_KEY",
      "table": "portfolio_states"
    }
  }
}
```

## 5) Restart app

```bash
npm run dev:android:emulator
# or build new APK
```

Then verify in app details panel:
- `Cloud sync: OK`
- `Last cloud sync: ...`

## Future hardening
- Replace permissive RLS with email-bound policy via authenticated JWT.
- Add conflict resolution strategy (merge rules / revision ids).
- Add explicit “Sync now” action and offline queue diagnostics.
