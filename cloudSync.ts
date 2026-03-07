import Constants from 'expo-constants';

export type RemotePortfolioRow = {
  email: string;
  holdings: unknown[];
  updated_at: string;
};

type SupabaseSyncConfig = {
  url?: string;
  anonKey?: string;
  table?: string;
};

const getConfig = (): Required<SupabaseSyncConfig> => {
  const raw = ((Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.supabaseSync ?? {}) as SupabaseSyncConfig;

  return {
    url: (raw.url ?? '').trim(),
    anonKey: (raw.anonKey ?? '').trim(),
    table: (raw.table ?? 'portfolio_states').trim() || 'portfolio_states',
  };
};

export const isCloudSyncConfigured = (): boolean => {
  const cfg = getConfig();
  return !!cfg.url && !!cfg.anonKey;
};

const buildHeaders = (anonKey: string): Record<string, string> => ({
  apikey: anonKey,
  Authorization: `Bearer ${anonKey}`,
  'Content-Type': 'application/json',
});

export const fetchRemotePortfolio = async (email: string): Promise<RemotePortfolioRow | null> => {
  const cfg = getConfig();
  if (!cfg.url || !cfg.anonKey) return null;

  const endpoint = `${cfg.url}/rest/v1/${cfg.table}?email=eq.${encodeURIComponent(
    email.toLowerCase()
  )}&select=email,holdings,updated_at&limit=1`;

  const res = await fetch(endpoint, {
    headers: buildHeaders(cfg.anonKey),
  });

  if (!res.ok) {
    throw new Error(`Cloud fetch failed (${res.status})`);
  }

  const rows = (await res.json()) as RemotePortfolioRow[];
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const row = rows[0];
  if (!Array.isArray(row.holdings)) row.holdings = [];
  return row;
};

export const upsertRemotePortfolio = async (email: string, holdings: unknown[], updatedAtIso: string): Promise<void> => {
  const cfg = getConfig();
  if (!cfg.url || !cfg.anonKey) return;

  const endpoint = `${cfg.url}/rest/v1/${cfg.table}`;
  const body = [
    {
      email: email.toLowerCase(),
      holdings,
      updated_at: updatedAtIso,
    },
  ];

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      ...buildHeaders(cfg.anonKey),
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Cloud upsert failed (${res.status})`);
  }
};
