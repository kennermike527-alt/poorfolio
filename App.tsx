import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import * as ScreenCapture from 'expo-screen-capture';
import ConfettiCannon from 'react-native-confetti-cannon';
import Svg, { Circle, Path } from 'react-native-svg';
import { fetchRemotePortfolio, isCloudSyncConfigured, upsertRemotePortfolio } from './cloudSync';

type Screen = 'portfolio' | 'add' | 'watchlist' | 'alerts';
type ChartRange = '1D' | '7D' | '30D' | 'ALL';

type CoinRef = {
  id: string;
  symbol: string;
  name: string;
};

type Holding = {
  id: string;
  coinId: string;
  symbol: string;
  name: string;
  amount: number;
  buyPrice: number;
  buyDate: string; // YYYY-MM-DD
};

type PriceMap = Record<string, number>; // key: coinId
type ChangeMap = Record<string, number>; // key: coinId

type HistoryPoint = {
  date: string;
  label: string;
  value: number;
};

type AuthMode = 'login' | 'register';

type AppUser = {
  email: string;
  password: string;
  createdAt: string;
};

type CelebrationState = {
  firstSyncConfettiDone: boolean;
};

type AlertCondition = 'above' | 'below' | 'change_up' | 'change_down';

type AlertRule = {
  id: string;
  coinId: string;
  symbol: string;
  name: string;
  condition: AlertCondition;
  target: number;
  repeat: boolean;
  enabled: boolean;
  createdAt: string;
  lastTriggeredAt?: string;
};

type AlertEvent = {
  id: string;
  ruleId: string;
  coinId: string;
  symbol: string;
  name: string;
  condition: AlertCondition;
  target: number;
  observedPrice: number;
  observedChange: number;
  triggeredAt: string;
};

type AnalyticsEvent = {
  id: string;
  name: string;
  ts: string;
  meta?: Record<string, string | number | boolean | null>;
};

type CrashReport = {
  id: string;
  ts: string;
  message: string;
  stack?: string;
  isFatal?: boolean;
  context?: string;
};

const STORAGE_USER = 'poorfolio:user';
const STORAGE_SESSION = 'poorfolio:session';
const STORAGE_HOLDINGS = 'poorfolio:holdings';
const STORAGE_HOLDINGS_EDITED_AT = 'poorfolio:holdings_edited_at';
const STORAGE_CELEBRATIONS = 'poorfolio:celebrations';
const STORAGE_ALERT_RULES = 'poorfolio:alert_rules';
const STORAGE_ALERT_EVENTS = 'poorfolio:alert_events';
const STORAGE_ANALYTICS_EVENTS = 'poorfolio:analytics_events';
const STORAGE_CRASH_REPORTS = 'poorfolio:crash_reports';

const AUTO_REFRESH_MS = 60_000;

const alertConditionLabel = (condition: AlertCondition): string => {
  if (condition === 'above') return 'Price above';
  if (condition === 'below') return 'Price below';
  if (condition === 'change_up') return '24h change above';
  return '24h change below';
};

const DEFAULT_COINS: CoinRef[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
];

const todayYmd = () => new Date().toISOString().slice(0, 10);

const parseYmd = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
};

const toYmd = (d: Date): string =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

WebBrowser.maybeCompleteAuthSession();

const daysBetween = (a: Date, b: Date): number => {
  const ms = Math.abs(b.getTime() - a.getTime());
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
};

const labelFromYmd = (s: string): string => {
  const dt = parseYmd(s);
  if (!dt) return s;
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${m}/${d}`;
};

function findPriceAtOrBefore(series: Array<{ date: string; price: number }>, ymd: string): number {
  let out = 0;
  for (const row of series) {
    if (row.date <= ymd) out = row.price;
    else break;
  }
  return out;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('portfolio');

  const [authReady, setAuthReady] = useState(false);
  const [isAuthed, setIsAuthed] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [savedUser, setSavedUser] = useState<AppUser | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  const googleAuthConfig = ((Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.googleAuth ?? {}) as {
    expoClientId?: string;
    androidClientId?: string;
    iosClientId?: string;
    webClientId?: string;
  };

  const googleConfigured =
    Platform.OS === 'android'
      ? !!googleAuthConfig.androidClientId
      : Platform.OS === 'ios'
        ? !!googleAuthConfig.iosClientId
        : !!(googleAuthConfig.webClientId || googleAuthConfig.expoClientId);

  const cloudSyncConfigured = isCloudSyncConfigured();

  const [googleRequest, googleResponse, promptGoogleAuth] = Google.useAuthRequest({
    clientId: googleAuthConfig.expoClientId || googleAuthConfig.webClientId || 'MISSING_WEB_CLIENT_ID',
    androidClientId: googleAuthConfig.androidClientId || 'MISSING_ANDROID_CLIENT_ID',
    iosClientId: googleAuthConfig.iosClientId || 'MISSING_IOS_CLIENT_ID',
    webClientId: googleAuthConfig.webClientId || 'MISSING_WEB_CLIENT_ID',
  });

  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [symbolInput, setSymbolInput] = useState('BTC');
  const [amountInput, setAmountInput] = useState('');
  const [buyPriceInput, setBuyPriceInput] = useState('');
  const [buyDateInput, setBuyDateInput] = useState(todayYmd());

  const [coinCatalog, setCoinCatalog] = useState<CoinRef[]>(DEFAULT_COINS);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [coinQuery, setCoinQuery] = useState('');
  const [coinResultLimit, setCoinResultLimit] = useState(12);
  const [selectedCoin, setSelectedCoin] = useState<CoinRef | null>(DEFAULT_COINS[0]);

  const [prices, setPrices] = useState<PriceMap>({});
  const [changes, setChanges] = useState<ChangeMap>({});
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<string>('never');

  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [chartRange, setChartRange] = useState<ChartRange>('30D');
  const [chartTouchIndex, setChartTouchIndex] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [manualRefreshStepDone, setManualRefreshStepDone] = useState(false);
  const [refreshPulse, setRefreshPulse] = useState(false);
  const [celebrations, setCelebrations] = useState<CelebrationState>({ firstSyncConfettiDone: false });
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [alertEvents, setAlertEvents] = useState<AlertEvent[]>([]);
  const [alertSymbolInput, setAlertSymbolInput] = useState('BTC');
  const [alertCondition, setAlertCondition] = useState<AlertCondition>('above');
  const [alertTargetInput, setAlertTargetInput] = useState('');
  const [alertRepeat, setAlertRepeat] = useState(false);
  const [assetDetailCoinId, setAssetDetailCoinId] = useState<string | null>(null);
  const [editingHoldingId, setEditingHoldingId] = useState<string | null>(null);
  const [editAmountInput, setEditAmountInput] = useState('');
  const [editBuyPriceInput, setEditBuyPriceInput] = useState('');
  const [editBuyDateInput, setEditBuyDateInput] = useState(todayYmd());
  const [localHoldingsEditedAt, setLocalHoldingsEditedAt] = useState<string>(new Date(0).toISOString());
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'off' | 'syncing' | 'ok' | 'error'>('off');
  const [lastCloudSync, setLastCloudSync] = useState<string>('never');
  const [priceFeedStatus, setPriceFeedStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [historyFeedStatus, setHistoryFeedStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [lastRefreshAtMs, setLastRefreshAtMs] = useState<number | null>(null);
  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEvent[]>([]);
  const [crashReports, setCrashReports] = useState<CrashReport[]>([]);

  const contentOpacity = useRef(new Animated.Value(1)).current;
  const appStateRef = useRef(AppState.currentState);
  const screenshotWarnTsRef = useRef(0);
  const autoRefreshBusyRef = useRef(false);
  const cloudSyncBusyRef = useRef(false);
  const applyingRemoteHoldingsRef = useRef(false);
  const refreshAllRef = useRef<(source?: 'auto' | 'manual') => Promise<void>>(async () => undefined);
  const runCloudSyncRef = useRef<(reason?: 'startup' | 'interval' | 'holdings_change') => Promise<void>>(async () => undefined);

  const trackedCoins = useMemo(() => {
    const map = new Map<string, CoinRef>();
    for (const c of DEFAULT_COINS) map.set(c.id, c);
    for (const h of holdings) map.set(h.coinId, { id: h.coinId, symbol: h.symbol, name: h.name });
    return Array.from(map.values());
  }, [holdings]);

  const heldCoinIds = useMemo(() => new Set(holdings.map((h) => h.coinId)), [holdings]);

  const watchlistCoins = useMemo(() => trackedCoins.filter((c) => !heldCoinIds.has(c.id)), [trackedCoins, heldCoinIds]);

  const symbolVariantCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of coinCatalog) {
      map.set(c.symbol, (map.get(c.symbol) ?? 0) + 1);
    }
    return map;
  }, [coinCatalog]);

  const rankedCoins = useMemo(() => {
    const q = coinQuery.trim().toLowerCase();
    if (!q) return [];

    const scored = coinCatalog
      .map((c) => {
        const s = c.symbol.toLowerCase();
        const n = c.name.toLowerCase();
        const id = c.id.toLowerCase();

        let score = 999;
        if (s === q) score = 0;
        else if (s.startsWith(q)) score = 1;
        else if (id === q || n === q) score = 2;
        else if (id.startsWith(q) || n.startsWith(q)) score = 3;
        else if (s.includes(q)) score = 4;
        else if (n.includes(q) || id.includes(q)) score = 5;

        return { coin: c, score };
      })
      .filter((x) => x.score < 999)
      .sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        if (a.coin.symbol.length !== b.coin.symbol.length) return a.coin.symbol.length - b.coin.symbol.length;
        return a.coin.name.localeCompare(b.coin.name);
      })
      .map((x) => x.coin);

    return scored;
  }, [coinCatalog, coinQuery]);

  const filteredCoins = useMemo(() => rankedCoins.slice(0, coinResultLimit), [rankedCoins, coinResultLimit]);
  const hasMoreCoinResults = rankedCoins.length > filteredCoins.length;

  const summary = useMemo(() => {
    let costBasis = 0;
    let currentValue = 0;
    let dailyChangeValue = 0;

    for (const h of holdings) {
      const px = prices[h.coinId] ?? 0;
      const current = h.amount * px;
      const dailyPct = Number(changes[h.coinId] ?? 0);

      costBasis += h.amount * h.buyPrice;
      currentValue += current;
      dailyChangeValue += current * (dailyPct / 100);
    }

    const pnl = currentValue - costBasis;
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
    const dailyChangePct = currentValue > 0 ? (dailyChangeValue / currentValue) * 100 : 0;

    return { costBasis, currentValue, pnl, pnlPct, dailyChangeValue, dailyChangePct };
  }, [holdings, prices, changes]);

  const holdingSnapshots = useMemo(() => {
    const byCoin = new Map<
      string,
      {
        coinId: string;
        symbol: string;
        name: string;
        amount: number;
        costBasis: number;
        currentValue: number;
        allocation: number;
        change24h: number;
      }
    >();

    for (const h of holdings) {
      const px = Number(prices[h.coinId] ?? 0);
      const current = h.amount * px;
      const existing = byCoin.get(h.coinId);
      if (!existing) {
        byCoin.set(h.coinId, {
          coinId: h.coinId,
          symbol: h.symbol,
          name: h.name,
          amount: h.amount,
          costBasis: h.amount * h.buyPrice,
          currentValue: current,
          allocation: 0,
          change24h: Number(changes[h.coinId] ?? 0),
        });
      } else {
        existing.amount += h.amount;
        existing.costBasis += h.amount * h.buyPrice;
        existing.currentValue += current;
      }
    }

    const total = [...byCoin.values()].reduce((sum, row) => sum + row.currentValue, 0);
    const rows = [...byCoin.values()].map((row) => ({
      ...row,
      allocation: total > 0 ? (row.currentValue / total) * 100 : 0,
    }));

    return rows.sort((a, b) => b.currentValue - a.currentValue);
  }, [holdings, prices, changes]);

  const topHoldingsPreview = useMemo(() => holdingSnapshots.slice(0, 5), [holdingSnapshots]);

  const moversPreview = useMemo(() => {
    return trackedCoins
      .map((coin) => ({
        coinId: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        price: Number(prices[coin.id] ?? 0),
        change24h: Number(changes[coin.id] ?? 0),
      }))
      .sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h))
      .slice(0, 5);
  }, [trackedCoins, prices, changes]);

  const activeAlertCount = useMemo(() => alertRules.filter((rule) => rule.enabled).length, [alertRules]);
  const triggeredTodayCount = useMemo(() => {
    const today = todayYmd();
    return alertEvents.filter((event) => event.triggeredAt.slice(0, 10) === today).length;
  }, [alertEvents]);

  const refreshAgeMinutes = useMemo(() => {
    if (!lastRefreshAtMs) return null;
    return Math.floor((Date.now() - lastRefreshAtMs) / 60000);
  }, [lastRefreshAtMs, lastRefresh]);

  const healthBanner = useMemo(() => {
    if (priceFeedStatus === 'error') {
      return 'Live prices are delayed. Showing last known values.';
    }
    if (historyFeedStatus === 'error') {
      return 'History feed degraded. Chart is using fallback mode.';
    }
    if (cloudSyncStatus === 'error') {
      return 'Cloud sync failed. Local data is still safe on this device.';
    }
    if (refreshAgeMinutes != null && refreshAgeMinutes >= 3) {
      return `Data is ${refreshAgeMinutes}m old. Pull to refresh.`;
    }
    return null;
  }, [priceFeedStatus, historyFeedStatus, cloudSyncStatus, refreshAgeMinutes]);

  const assetDetail = useMemo(() => {
    if (!assetDetailCoinId) return null;

    const coin = trackedCoins.find((c) => c.id === assetDetailCoinId) ?? null;
    if (!coin) return null;

    const txs = holdings
      .filter((h) => h.coinId === assetDetailCoinId)
      .sort((a, b) => (a.buyDate > b.buyDate ? -1 : 1));

    const totalAmount = txs.reduce((sum, t) => sum + t.amount, 0);
    const totalCost = txs.reduce((sum, t) => sum + t.amount * t.buyPrice, 0);
    const avgBuy = totalAmount > 0 ? totalCost / totalAmount : 0;
    const currentPrice = Number(prices[assetDetailCoinId] ?? 0);
    const currentValue = totalAmount * currentPrice;
    const pnl = currentValue - totalCost;
    const pnlPct = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
    const change24h = Number(changes[assetDetailCoinId] ?? 0);

    return {
      coin,
      txs,
      totalAmount,
      totalCost,
      avgBuy,
      currentPrice,
      currentValue,
      pnl,
      pnlPct,
      change24h,
    };
  }, [assetDetailCoinId, trackedCoins, holdings, prices, changes]);

  const rangedHistory = useMemo(() => {
    if (history.length === 0) return [];
    if (chartRange === 'ALL') return history;

    const cap = chartRange === '1D' ? 2 : chartRange === '7D' ? 7 : 30;
    return history.slice(-cap);
  }, [history, chartRange]);

  const chartMeta = useMemo(() => {
    if (rangedHistory.length === 0) return null;
    const vals = rangedHistory.map((h) => h.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return { min, max, range: Math.max(1e-6, max - min) };
  }, [rangedHistory]);

  const activeChartIndex = useMemo(() => {
    if (rangedHistory.length === 0) return null;
    if (chartTouchIndex == null) return rangedHistory.length - 1;
    return Math.max(0, Math.min(rangedHistory.length - 1, chartTouchIndex));
  }, [chartTouchIndex, rangedHistory.length]);

  const activeChartPoint = useMemo(() => {
    if (activeChartIndex == null) return null;
    return rangedHistory[activeChartIndex] ?? null;
  }, [activeChartIndex, rangedHistory]);

  const chartDeltaVsNow = useMemo(() => {
    if (!activeChartPoint) return { value: 0, pct: 0 };
    const delta = summary.currentValue - activeChartPoint.value;
    const pct = activeChartPoint.value > 0 ? (delta / activeChartPoint.value) * 100 : 0;
    return { value: delta, pct };
  }, [activeChartPoint, summary.currentValue]);

  const confettiChecklist = useMemo(
    () => ({
      addedFirstPosition: holdings.length > 0,
      refreshedManually: manualRefreshStepDone,
    }),
    [holdings.length, manualRefreshStepDone]
  );

  const canTriggerFirstConfetti =
    isAuthed &&
    confettiChecklist.addedFirstPosition &&
    confettiChecklist.refreshedManually &&
    !celebrations.firstSyncConfettiDone;

  const bootstrapSession = async () => {
    try {
      const [
        userRaw,
        sessionRaw,
        holdingsRaw,
        celebrationsRaw,
        holdingsEditedRaw,
        alertRulesRaw,
        alertEventsRaw,
        analyticsEventsRaw,
        crashReportsRaw,
      ] = await Promise.all([
        AsyncStorage.getItem(STORAGE_USER),
        AsyncStorage.getItem(STORAGE_SESSION),
        AsyncStorage.getItem(STORAGE_HOLDINGS),
        AsyncStorage.getItem(STORAGE_CELEBRATIONS),
        AsyncStorage.getItem(STORAGE_HOLDINGS_EDITED_AT),
        AsyncStorage.getItem(STORAGE_ALERT_RULES),
        AsyncStorage.getItem(STORAGE_ALERT_EVENTS),
        AsyncStorage.getItem(STORAGE_ANALYTICS_EVENTS),
        AsyncStorage.getItem(STORAGE_CRASH_REPORTS),
      ]);

      if (userRaw) {
        const parsed = JSON.parse(userRaw) as AppUser;
        if (parsed?.email && parsed?.password) {
          setSavedUser(parsed);
          setEmailInput(parsed.email);
        }
      } else {
        const autoUser: AppUser = {
          email: 'autoboot@poorfolio.app',
          password: 'Poorfolio!123',
          createdAt: new Date().toISOString(),
        };
        await Promise.all([
          AsyncStorage.setItem(STORAGE_USER, JSON.stringify(autoUser)),
          AsyncStorage.setItem(STORAGE_SESSION, '1'),
        ]);
        setSavedUser(autoUser);
        setEmailInput(autoUser.email);
        setPasswordInput(autoUser.password);
        setConfirmInput(autoUser.password);
        setIsAuthed(true);
        trackEvent('autoboot_login');
      }

      if (holdingsRaw) {
        const parsed = JSON.parse(holdingsRaw) as Holding[];
        if (Array.isArray(parsed)) setHoldings(parsed);
      }

      if (holdingsEditedRaw) {
        setLocalHoldingsEditedAt(holdingsEditedRaw);
      } else {
        const nowIso = new Date().toISOString();
        setLocalHoldingsEditedAt(nowIso);
        await AsyncStorage.setItem(STORAGE_HOLDINGS_EDITED_AT, nowIso);
      }

      if (celebrationsRaw) {
        const parsed = JSON.parse(celebrationsRaw) as CelebrationState;
        if (typeof parsed?.firstSyncConfettiDone === 'boolean') {
          setCelebrations(parsed);
        }
      }

      if (alertRulesRaw) {
        const parsed = JSON.parse(alertRulesRaw) as AlertRule[];
        if (Array.isArray(parsed)) {
          setAlertRules(parsed);
        }
      }

      if (alertEventsRaw) {
        const parsed = JSON.parse(alertEventsRaw) as AlertEvent[];
        if (Array.isArray(parsed)) {
          setAlertEvents(parsed);
        }
      }

      if (analyticsEventsRaw) {
        const parsed = JSON.parse(analyticsEventsRaw) as AnalyticsEvent[];
        if (Array.isArray(parsed)) {
          setAnalyticsEvents(parsed);
        }
      }

      if (crashReportsRaw) {
        const parsed = JSON.parse(crashReportsRaw) as CrashReport[];
        if (Array.isArray(parsed)) {
          setCrashReports(parsed);
        }
      }

      if (userRaw) {
        setIsAuthed(sessionRaw === '1');
      }
    } catch (err) {
      console.warn(err);
      setIsAuthed(false);
    } finally {
      setAuthReady(true);
    }
  };

  const persistHoldings = async (next: Holding[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_HOLDINGS, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const persistCelebrations = async (next: CelebrationState) => {
    try {
      await AsyncStorage.setItem(STORAGE_CELEBRATIONS, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const persistAlertRules = async (next: AlertRule[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_ALERT_RULES, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const persistAlertEvents = async (next: AlertEvent[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_ALERT_EVENTS, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const persistAnalyticsEvents = async (next: AnalyticsEvent[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_ANALYTICS_EVENTS, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const persistCrashReports = async (next: CrashReport[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_CRASH_REPORTS, JSON.stringify(next));
    } catch (err) {
      console.warn(err);
    }
  };

  const markLocalHoldingsEditedNow = async () => {
    const nowIso = new Date().toISOString();
    setLocalHoldingsEditedAt(nowIso);
    try {
      await AsyncStorage.setItem(STORAGE_HOLDINGS_EDITED_AT, nowIso);
    } catch (err) {
      console.warn(err);
    }
  };

  const trackEvent = (name: string, meta?: Record<string, string | number | boolean | null>) => {
    const event: AnalyticsEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      ts: new Date().toISOString(),
      meta,
    };

    setAnalyticsEvents((prev) => [event, ...prev].slice(0, 250));
  };

  const reportCrash = (error: unknown, context?: string, isFatal?: boolean) => {
    const errObj = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
    const report: CrashReport = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: new Date().toISOString(),
      message: errObj.message,
      stack: errObj.stack,
      context,
      isFatal,
    };

    setCrashReports((prev) => [report, ...prev].slice(0, 120));
  };

  const clearDiagnostics = () => {
    setAnalyticsEvents([]);
    setCrashReports([]);
  };

  const quickCreateDemoAccount = async () => {
    const seed = Math.random().toString(36).slice(2, 7);
    const email = `degen-${seed}@poorfolio.app`;
    const password = `Poorfolio!${seed}`;
    const nextUser: AppUser = { email, password, createdAt: new Date().toISOString() };

    try {
      await Promise.all([
        AsyncStorage.setItem(STORAGE_USER, JSON.stringify(nextUser)),
        AsyncStorage.setItem(STORAGE_SESSION, '1'),
      ]);
      setSavedUser(nextUser);
      setEmailInput(email);
      setPasswordInput(password);
      setConfirmInput(password);
      setIsAuthed(true);
      trackEvent('demo_account_created');
      setAuthMode('login');
      Alert.alert('Demo account created', `Email: ${email}\nPassword: ${password}`);
    } catch (err) {
      console.warn(err);
      Alert.alert('Account setup failed', 'Could not create demo account locally.');
    }
  };

  const submitAuth = async () => {
    const email = emailInput.trim().toLowerCase();
    const pass = passwordInput;

    if (!email.includes('@')) {
      Alert.alert('Invalid email', 'Use a valid email format.');
      return;
    }
    if (pass.length < 8) {
      Alert.alert('Weak password', 'Use at least 8 characters.');
      return;
    }

    if (authMode === 'register') {
      if (confirmInput !== pass) {
        Alert.alert('Password mismatch', 'Confirm password must match.');
        return;
      }

      const nextUser: AppUser = { email, password: pass, createdAt: new Date().toISOString() };
      try {
        await Promise.all([
          AsyncStorage.setItem(STORAGE_USER, JSON.stringify(nextUser)),
          AsyncStorage.setItem(STORAGE_SESSION, '1'),
        ]);
        setSavedUser(nextUser);
        setIsAuthed(true);
        trackEvent('register_success', { emailDomain: email.split('@')[1] ?? 'unknown' });
      } catch (err) {
        console.warn(err);
        Alert.alert('Register failed', 'Could not save account locally.');
      }
      return;
    }

    if (!savedUser) {
      Alert.alert('No account found', 'Create an account first.');
      setAuthMode('register');
      return;
    }

    if (savedUser.email.toLowerCase() !== email || savedUser.password !== pass) {
      Alert.alert('Login failed', 'Credentials do not match local account.');
      return;
    }

    try {
      await AsyncStorage.setItem(STORAGE_SESSION, '1');
      setIsAuthed(true);
      trackEvent('login_success', { mode: 'password' });
    } catch (err) {
      console.warn(err);
      Alert.alert('Login failed', 'Could not persist session.');
    }
  };

  const signInWithGoogleToken = async (accessToken: string) => {
    try {
      const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!profileResp.ok) {
        throw new Error(`Google profile request failed: ${profileResp.status}`);
      }

      const profile = (await profileResp.json()) as { email?: string };
      const email = (profile.email ?? '').trim().toLowerCase();
      if (!email.includes('@')) {
        throw new Error('Google account did not return a valid email');
      }

      const nextUser: AppUser = {
        email,
        password: 'GOOGLE_OAUTH',
        createdAt: new Date().toISOString(),
      };

      await Promise.all([
        AsyncStorage.setItem(STORAGE_USER, JSON.stringify(nextUser)),
        AsyncStorage.setItem(STORAGE_SESSION, '1'),
      ]);

      setSavedUser(nextUser);
      setEmailInput(nextUser.email);
      setPasswordInput('');
      setConfirmInput('');
      setAuthMode('login');
      setIsAuthed(true);
      trackEvent('login_success', { mode: 'google' });
    } catch (err) {
      console.warn(err);
      Alert.alert('Google sign-in failed', 'Could not complete Google login. Check OAuth client IDs in app config.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const startGoogleSignIn = async () => {
    if (!googleConfigured) {
      Alert.alert('Google login not configured', 'Set Google OAuth client IDs in app.json > expo.extra.googleAuth first.');
      return;
    }
    if (!googleRequest) {
      Alert.alert('Google login not ready', 'OAuth request is still initializing. Try again in a second.');
      return;
    }

    try {
      void runSelectionHaptic();
      setGoogleLoading(true);
      const result = await promptGoogleAuth();
      if (result.type !== 'success') {
        setGoogleLoading(false);
      }
    } catch (err) {
      console.warn(err);
      setGoogleLoading(false);
      Alert.alert('Google sign-in failed', 'Could not open Google sign-in flow.');
    }
  };

  const logout = async () => {
    try {
      await AsyncStorage.setItem(STORAGE_SESSION, '0');
    } catch (err) {
      console.warn(err);
    }
    trackEvent('logout');
    setManualRefreshStepDone(false);
    setShowConfetti(false);
    setIsAuthed(false);
  };

  useEffect(() => {
    void bootstrapSession();
    void loadCoinCatalog();

    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);

    return () => {
      sub?.remove?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const g = global as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () => ((error: Error, isFatal?: boolean) => void) | undefined;
        setGlobalHandler?: (handler: (error: Error, isFatal?: boolean) => void) => void;
      };
    };

    const errorUtils = g.ErrorUtils;
    if (!errorUtils?.getGlobalHandler || !errorUtils?.setGlobalHandler) return;

    const previous = errorUtils.getGlobalHandler();

    errorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
      reportCrash(error, 'global_handler', isFatal);
      previous?.(error, isFatal);
    });

    return () => {
      if (previous) {
        errorUtils.setGlobalHandler?.(previous);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void persistHoldings(holdings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, authReady]);

  useEffect(() => {
    if (!authReady) return;
    void persistAlertRules(alertRules);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertRules, authReady]);

  useEffect(() => {
    if (!authReady) return;
    void persistAlertEvents(alertEvents);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertEvents, authReady]);

  useEffect(() => {
    if (!authReady) return;
    void persistAnalyticsEvents(analyticsEvents);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analyticsEvents, authReady]);

  useEffect(() => {
    if (!authReady) return;
    void persistCrashReports(crashReports);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crashReports, authReady]);

  useEffect(() => {
    if (!assetDetailCoinId) return;
    const stillTracked = trackedCoins.some((coin) => coin.id === assetDetailCoinId);
    if (!stillTracked) {
      setAssetDetailCoinId(null);
      setEditingHoldingId(null);
    }
  }, [assetDetailCoinId, trackedCoins]);

  useEffect(() => {
    if (!editingHoldingId) return;
    const exists = holdings.some((h) => h.id === editingHoldingId);
    if (!exists) setEditingHoldingId(null);
  }, [editingHoldingId, holdings]);

  useEffect(() => {
    setCoinResultLimit(12);
  }, [coinQuery]);

  useEffect(() => {
    const token =
      googleResponse?.type === 'success'
        ? googleResponse.authentication?.accessToken ?? (googleResponse.params as { access_token?: string } | undefined)?.access_token
        : null;

    if (!token) {
      if (googleResponse && googleResponse.type !== 'success') {
        setGoogleLoading(false);
      }
      return;
    }

    void signInWithGoogleToken(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleResponse]);

  useEffect(() => {
    if (!isAuthed) return;
    void refreshAll('auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, isAuthed]);

  useEffect(() => {
    if (lastRefresh === 'never') return;
    setRefreshPulse(true);
    const t = setTimeout(() => setRefreshPulse(false), 1400);
    return () => clearTimeout(t);
  }, [lastRefresh]);

  useEffect(() => {
    if (!canTriggerFirstConfetti) return;

    if (!reduceMotion) {
      setShowConfetti(true);
    }

    const nextCelebrations: CelebrationState = { ...celebrations, firstSyncConfettiDone: true };
    setCelebrations(nextCelebrations);
    void persistCelebrations(nextCelebrations);
  }, [canTriggerFirstConfetti, celebrations, reduceMotion]);

  useEffect(() => {
    if (celebrations.firstSyncConfettiDone) return;
    if (holdings.length === 0 && manualRefreshStepDone) {
      setManualRefreshStepDone(false);
    }
  }, [celebrations.firstSyncConfettiDone, holdings.length, manualRefreshStepDone]);

  useEffect(() => {
    const appSub = AppState.addEventListener('change', (state) => {
      appStateRef.current = state;
    });

    const screenshotSub = ScreenCapture.addScreenshotListener(() => {
      if (appStateRef.current !== 'active') return;
      if (!isAuthed) return;
      if (summary.pnl <= 0) return;

      const now = Date.now();
      if (now - screenshotWarnTsRef.current < 15000) return;
      screenshotWarnTsRef.current = now;

      Alert.alert(
        'Karmic warning ⚡',
        'Careful anon — sharing green screenshots invites instant market karma. Maybe secure profits before the flex 😅'
      );
    });

    return () => {
      appSub.remove();
      screenshotSub.remove();
    };
  }, [isAuthed, summary.pnl]);

  const loadCoinCatalog = async () => {
    setCatalogLoading(true);
    try {
      // Open catalog (CoinGecko list) for broad "any coin" support.
      const res = await fetch('https://api.coingecko.com/api/v3/coins/list?include_platform=false');
      const data = (await res.json()) as Array<{ id: string; symbol: string; name: string }>;
      if (Array.isArray(data) && data.length > 0) {
        const mapped: CoinRef[] = data
          .filter((x) => x.id && x.symbol && x.name)
          .map((x) => ({ id: x.id, symbol: x.symbol.toUpperCase(), name: x.name }));
        setCoinCatalog(mapped);
      }
    } catch (err) {
      console.warn(err);
      Alert.alert('Coin catalog fallback', 'Could not load full catalog; default coins still work.');
    } finally {
      setCatalogLoading(false);
    }
  };

  const resolveCoin = (symbolOrQuery: string): CoinRef | null => {
    const s = symbolOrQuery.trim().toLowerCase();
    if (!s) return null;

    const exactSym = coinCatalog.find((c) => c.symbol.toLowerCase() === s);
    if (exactSym) return exactSym;

    const exactId = coinCatalog.find((c) => c.id.toLowerCase() === s || c.name.toLowerCase() === s);
    if (exactId) return exactId;

    const prefix = coinCatalog.find((c) => c.symbol.toLowerCase().startsWith(s) || c.name.toLowerCase().startsWith(s));
    return prefix ?? null;
  };

  const evaluateAlertRules = (nextPrices: PriceMap, nextChanges: ChangeMap) => {
    if (alertRules.length === 0) return;

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const triggered: AlertEvent[] = [];

    setAlertRules((prev) => {
      let changed = false;
      const next = prev.map((rule) => {
        if (!rule.enabled) return rule;

        const observedPrice = Number(nextPrices[rule.coinId] ?? 0);
        const observedChange = Number(nextChanges[rule.coinId] ?? 0);

        let met = false;
        if (rule.condition === 'above') met = observedPrice >= rule.target;
        else if (rule.condition === 'below') met = observedPrice <= rule.target;
        else if (rule.condition === 'change_up') met = observedChange >= rule.target;
        else met = observedChange <= -Math.abs(rule.target);

        if (!met) return rule;

        const lastMs = Date.parse(rule.lastTriggeredAt ?? '1970-01-01T00:00:00.000Z');
        const withinCooldown = Number.isFinite(lastMs) && nowMs - lastMs < 5 * 60 * 1000;
        if (rule.repeat && withinCooldown) return rule;

        triggered.push({
          id: `${rule.id}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
          ruleId: rule.id,
          coinId: rule.coinId,
          symbol: rule.symbol,
          name: rule.name,
          condition: rule.condition,
          target: rule.target,
          observedPrice,
          observedChange,
          triggeredAt: nowIso,
        });

        changed = true;
        return {
          ...rule,
          enabled: rule.repeat,
          lastTriggeredAt: nowIso,
        };
      });

      return changed ? next : prev;
    });

    if (triggered.length > 0) {
      setAlertEvents((prev) => [...triggered, ...prev].slice(0, 120));
      trackEvent('alert_rule_triggered', { count: triggered.length, symbol: triggered[0]?.symbol ?? 'unknown' });
      const first = triggered[0];
      Alert.alert(
        `Alert hit: ${first.symbol}`,
        `${alertConditionLabel(first.condition)} ${first.target.toFixed(4)}\nNow ${first.observedPrice.toFixed(4)} (${first.observedChange.toFixed(2)}%)`
      );
    }
  };

  const addAlertRule = () => {
    const coin = resolveCoin(alertSymbolInput);
    if (!coin) {
      Alert.alert('Coin not found', 'Enter a valid symbol, name, or coin ID first.');
      return;
    }

    const target = Number(alertTargetInput);
    if (!Number.isFinite(target) || target <= 0) {
      Alert.alert('Invalid target', 'Target must be a number greater than 0.');
      return;
    }

    const nextRule: AlertRule = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      coinId: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      condition: alertCondition,
      target,
      repeat: alertRepeat,
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    setAlertRules((prev) => [nextRule, ...prev]);
    trackEvent('alert_rule_created', { symbol: coin.symbol, condition: alertCondition, target, repeat: alertRepeat });
    setAlertTargetInput('');
    Alert.alert('Alert created', `${coin.symbol} · ${alertConditionLabel(alertCondition)} ${target.toFixed(4)}`);
  };

  const toggleAlertRule = (id: string) => {
    setAlertRules((prev) => prev.map((rule) => (rule.id === id ? { ...rule, enabled: !rule.enabled } : rule)));
    trackEvent('alert_rule_toggled', { ruleId: id });
  };

  const removeAlertRule = (id: string) => {
    setAlertRules((prev) => prev.filter((rule) => rule.id !== id));
    trackEvent('alert_rule_removed', { ruleId: id });
  };

  const clearAlertEvents = () => {
    setAlertEvents([]);
    trackEvent('alert_events_cleared');
  };

  const refreshPrices = async () => {
    setLoading(true);
    trackEvent('refresh_prices_start', { trackedCoins: trackedCoins.length });

    try {
      const ids = trackedCoins.map((c) => c.id).join(',');
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
      const res = await fetch(url);
      const data = await res.json();

      const nextPrices: PriceMap = {};
      const nextChanges: ChangeMap = {};

      for (const coin of trackedCoins) {
        nextPrices[coin.id] = Number(data?.[coin.id]?.usd ?? 0);
        nextChanges[coin.id] = Number(data?.[coin.id]?.usd_24h_change ?? 0);
      }

      setPrices(nextPrices);
      setChanges(nextChanges);
      evaluateAlertRules(nextPrices, nextChanges);
      setPriceFeedStatus('ok');
      setLastRefresh(new Date().toLocaleTimeString());
      setLastRefreshAtMs(Date.now());
      trackEvent('refresh_prices_success', { trackedCoins: trackedCoins.length });
    } catch (err) {
      console.warn(err);
      setPriceFeedStatus('error');
      reportCrash(err, 'refresh_prices');
      trackEvent('refresh_prices_failed', { trackedCoins: trackedCoins.length });
      Alert.alert('Price fetch failed', 'Using last known values (or zero if none).');
    } finally {
      setLoading(false);
    }
  };

  const refreshHistory = async () => {
    if (holdings.length === 0) {
      setHistory([]);
      setHistoryFeedStatus('idle');
      return;
    }

    setHistoryLoading(true);
    trackEvent('refresh_history_start', { holdings: holdings.length });

    try {
      let minDate = parseYmd(holdings[0].buyDate) ?? new Date();
      for (const h of holdings) {
        const d = parseYmd(h.buyDate);
        if (d && d < minDate) minDate = d;
      }

      const now = new Date();
      const days = Math.min(730, Math.max(2, daysBetween(minDate, now) + 2));

      const ids = Array.from(new Set(holdings.map((h) => h.coinId)));
      const coinSeries: Record<string, Array<{ date: string; price: number }>> = {};

      await Promise.all(
        ids.map(async (id) => {
          try {
            const url = `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${days}&interval=daily`;
            const res = await fetch(url);
            const data = await res.json();
            const arr = Array.isArray(data?.prices) ? data.prices : [];

            const byDate = new Map<string, number>();
            for (const row of arr) {
              const ts = Number(row?.[0]);
              const px = Number(row?.[1]);
              if (!Number.isFinite(ts) || !Number.isFinite(px)) continue;
              const ymd = toYmd(new Date(ts));
              byDate.set(ymd, px);
            }

            const sorted = Array.from(byDate.entries())
              .sort((a, b) => (a[0] < b[0] ? -1 : 1))
              .map(([date, price]) => ({ date, price }));

            coinSeries[id] = sorted;
          } catch {
            coinSeries[id] = [];
          }
        })
      );

      const fullDates: string[] = [];
      const cursor = new Date(Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), minDate.getUTCDate()));
      const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      while (cursor <= today) {
        fullDates.push(toYmd(cursor));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }

      const step = Math.max(1, Math.ceil(fullDates.length / 48));
      const sampledDates = fullDates.filter((_, i) => i % step === 0 || i === fullDates.length - 1);

      const points: HistoryPoint[] = sampledDates.map((date) => {
        let value = 0;
        for (const h of holdings) {
          if (h.buyDate > date) continue;
          const series = coinSeries[h.coinId] ?? [];
          const px = findPriceAtOrBefore(series, date) || prices[h.coinId] || h.buyPrice;
          value += h.amount * px;
        }
        return { date, label: labelFromYmd(date), value };
      });

      setHistory(points);
      setHistoryFeedStatus('ok');
      trackEvent('refresh_history_success', { points: points.length });
    } catch (err) {
      console.warn(err);
      setHistoryFeedStatus('error');
      reportCrash(err, 'refresh_history');
      trackEvent('refresh_history_failed', { holdings: holdings.length });
      Alert.alert('History fetch issue', 'Using simplified chart fallback.');
      // fallback chart
      const valueNow = summary.currentValue;
      const valueStart = summary.costBasis;
      setHistory([
        { date: holdings[0]?.buyDate ?? todayYmd(), label: 'Start', value: valueStart },
        { date: todayYmd(), label: 'Now', value: valueNow },
      ]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const runSelectionHaptic = async () => {
    if (reduceMotion) return;
    try {
      await Haptics.selectionAsync();
    } catch {
      // noop
    }
  };

  const switchScreen = (next: Screen) => {
    if (next === screen) return;

    void runSelectionHaptic();
    trackEvent('screen_switch', { from: screen, to: next });

    if (reduceMotion) {
      setScreen(next);
      return;
    }

    Animated.timing(contentOpacity, { toValue: 0, duration: 90, useNativeDriver: true }).start(() => {
      setScreen(next);
      Animated.timing(contentOpacity, { toValue: 1, duration: 130, useNativeDriver: true }).start();
    });
  };

  const refreshAll = async (source: 'auto' | 'manual' = 'auto') => {
    if (autoRefreshBusyRef.current) return;
    autoRefreshBusyRef.current = true;

    try {
      if (source === 'manual' && holdings.length > 0) {
        setManualRefreshStepDone(true);
      }
      await refreshPrices();
      await refreshHistory();
    } finally {
      autoRefreshBusyRef.current = false;
    }
  };

  const runCloudSync = async (reason: 'startup' | 'interval' | 'holdings_change' = 'interval') => {
    if (!cloudSyncConfigured || !isAuthed || !savedUser?.email) {
      setCloudSyncStatus('off');
      return;
    }

    if (cloudSyncBusyRef.current) return;
    cloudSyncBusyRef.current = true;
    setCloudSyncStatus('syncing');
    trackEvent('cloud_sync_start', { reason });

    try {
      const remote = await fetchRemotePortfolio(savedUser.email);
      const localTs = Date.parse(localHoldingsEditedAt || new Date(0).toISOString());
      const remoteTs = Date.parse(remote?.updated_at ?? new Date(0).toISOString());

      if (remote && remoteTs > localTs + 1000) {
        const remoteHoldings = (Array.isArray(remote.holdings) ? remote.holdings : []) as Holding[];
        applyingRemoteHoldingsRef.current = true;
        setHoldings(remoteHoldings);
        await persistHoldings(remoteHoldings);
        setLocalHoldingsEditedAt(remote.updated_at);
        await AsyncStorage.setItem(STORAGE_HOLDINGS_EDITED_AT, remote.updated_at);
      } else if (reason === 'startup' || reason === 'holdings_change' || reason === 'interval') {
        const ts = localHoldingsEditedAt || new Date().toISOString();
        await upsertRemotePortfolio(savedUser.email, holdings, ts);
      }

      setCloudSyncStatus('ok');
      setLastCloudSync(new Date().toLocaleTimeString());
      trackEvent('cloud_sync_success', { reason });
    } catch (err) {
      console.warn(err);
      setCloudSyncStatus('error');
      reportCrash(err, 'cloud_sync');
      trackEvent('cloud_sync_failed', { reason });
    } finally {
      cloudSyncBusyRef.current = false;
    }
  };

  useEffect(() => {
    refreshAllRef.current = refreshAll;
    runCloudSyncRef.current = runCloudSync;
  }, [refreshAll, runCloudSync]);

  useEffect(() => {
    if (!isAuthed) return;

    const interval = setInterval(() => {
      if (appStateRef.current !== 'active') return;
      void refreshAllRef.current('auto');
      void runCloudSyncRef.current('interval');
    }, AUTO_REFRESH_MS);

    return () => clearInterval(interval);
  }, [isAuthed]);

  useEffect(() => {
    if (!cloudSyncConfigured || !isAuthed || !savedUser?.email) {
      setCloudSyncStatus('off');
      return;
    }
    void runCloudSync('startup');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudSyncConfigured, isAuthed, savedUser?.email]);

  useEffect(() => {
    if (!authReady || !cloudSyncConfigured || !isAuthed || !savedUser?.email) return;

    if (applyingRemoteHoldingsRef.current) {
      applyingRemoteHoldingsRef.current = false;
      return;
    }

    void runCloudSync('holdings_change');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, authReady, cloudSyncConfigured, isAuthed, savedUser?.email]);

  const getActiveCoinForForm = (): CoinRef | null => selectedCoin ?? resolveCoin(symbolInput);

  const isAddPositionFormValid = (): boolean => {
    const amount = Number(amountInput);
    const buyPrice = Number(buyPriceInput);
    const buyDate = buyDateInput.trim();
    const coin = getActiveCoinForForm();

    return (
      Number.isFinite(amount) &&
      amount > 0 &&
      Number.isFinite(buyPrice) &&
      buyPrice > 0 &&
      !!parseYmd(buyDate) &&
      !!coin
    );
  };

  const addHolding = () => {
    const amount = Number(amountInput);
    const buyPrice = Number(buyPriceInput);

    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Invalid amount', 'Amount must be a number > 0.');
      return;
    }
    if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
      Alert.alert('Invalid buy price', 'Buy price must be a number > 0.');
      return;
    }

    const buyDate = buyDateInput.trim();
    if (!parseYmd(buyDate)) {
      Alert.alert('Invalid date', 'Use YYYY-MM-DD (example: 2026-02-25).');
      return;
    }

    const coin = getActiveCoinForForm();
    if (!coin) {
      Alert.alert('Coin not found', 'Use search and pick a coin first.');
      return;
    }

    const next: Holding = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      coinId: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      amount,
      buyPrice,
      buyDate,
    };

    setHoldings((prev) => [next, ...prev]);
    trackEvent('holding_added', { coinId: coin.id, symbol: coin.symbol, amount });
    void markLocalHoldingsEditedNow();
    setAmountInput('');
    setBuyPriceInput('');
    setBuyDateInput(todayYmd());
    setCoinQuery('');
  };

  const removeHolding = (id: string) => {
    const target = holdings.find((h) => h.id === id);
    setHoldings((prev) => prev.filter((h) => h.id !== id));
    trackEvent('holding_removed', { holdingId: id, symbol: target?.symbol ?? 'unknown' });
    void markLocalHoldingsEditedNow();
  };

  const openAssetDetail = (coinId: string) => {
    setAssetDetailCoinId(coinId);
    setEditingHoldingId(null);
    trackEvent('asset_detail_opened', { coinId });
  };

  const closeAssetDetail = () => {
    setAssetDetailCoinId(null);
    setEditingHoldingId(null);
  };

  const startEditHolding = (holding: Holding) => {
    setEditingHoldingId(holding.id);
    setEditAmountInput(String(holding.amount));
    setEditBuyPriceInput(String(holding.buyPrice));
    setEditBuyDateInput(holding.buyDate);
  };

  const saveHoldingEdit = () => {
    if (!editingHoldingId) return;

    const amount = Number(editAmountInput);
    const buyPrice = Number(editBuyPriceInput);
    const buyDate = editBuyDateInput.trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Invalid amount', 'Amount must be a number > 0.');
      return;
    }
    if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
      Alert.alert('Invalid buy price', 'Buy price must be a number > 0.');
      return;
    }
    if (!parseYmd(buyDate)) {
      Alert.alert('Invalid date', 'Use YYYY-MM-DD (example: 2026-02-25).');
      return;
    }

    setHoldings((prev) =>
      prev.map((h) =>
        h.id === editingHoldingId
          ? {
              ...h,
              amount,
              buyPrice,
              buyDate,
            }
          : h
      )
    );

    trackEvent('holding_edited', { holdingId: editingHoldingId, amount, buyPrice });
    void markLocalHoldingsEditedNow();
    setEditingHoldingId(null);
  };

  const openAddForCoin = (coin: CoinRef) => {
    setSelectedCoin(coin);
    setSymbolInput(coin.symbol);
    setCoinQuery(`${coin.name} (${coin.symbol})`);
    closeAssetDetail();
    switchScreen('add');
  };

  const updateChartTouch = (locationX: number) => {
    if (rangedHistory.length === 0 || chartWidth <= 0) return;
    const unit = chartWidth / rangedHistory.length;
    const idx = Math.max(0, Math.min(rangedHistory.length - 1, Math.floor(locationX / Math.max(1, unit))));
    setChartTouchIndex(idx);
  };

  const chartPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) >= Math.abs(g.dy),
        onPanResponderGrant: (evt) => updateChartTouch(evt.nativeEvent.locationX),
        onPanResponderMove: (evt) => updateChartTouch(evt.nativeEvent.locationX),
        onPanResponderRelease: () => setChartTouchIndex(null),
        onPanResponderTerminate: () => setChartTouchIndex(null),
      }),
    [chartWidth, rangedHistory.length]
  );

  const renderGrowthCard = () => {
    const chartHeight = 160;
    const horizontalPadding = 8;
    const verticalPadding = 10;
    const computedWidth = chartWidth > 0 ? chartWidth : 320;

    const points =
      rangedHistory.length > 0 && chartMeta
        ? rangedHistory.map((p, idx) => {
            const xStep =
              rangedHistory.length > 1
                ? (computedWidth - horizontalPadding * 2) / (rangedHistory.length - 1)
                : 0;
            const x = horizontalPadding + xStep * idx;
            const normalized = (p.value - chartMeta.min) / chartMeta.range;
            const y =
              chartHeight -
              verticalPadding -
              Math.max(0, Math.min(1, normalized)) * (chartHeight - verticalPadding * 2);
            return { x, y, value: p.value, label: p.label };
          })
        : [];

    const linePath = points
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
      .join(' ');

    const areaPath =
      points.length > 0
        ? `${linePath} L ${(computedWidth - horizontalPadding).toFixed(2)} ${(chartHeight - verticalPadding).toFixed(2)} L ${horizontalPadding.toFixed(2)} ${(chartHeight - verticalPadding).toFixed(2)} Z`
        : '';

    const activePoint =
      activeChartIndex != null && points[activeChartIndex]
        ? points[activeChartIndex]
        : points.length > 0
          ? points[points.length - 1]
          : null;

    return (
      <View style={styles.summaryPanel}>
        <Text style={styles.summaryLabel}>Total value</Text>
        <Text style={styles.summaryValue}>${summary.currentValue.toFixed(2)}</Text>
        <Text style={[styles.summaryDelta, summary.dailyChangeValue >= 0 ? styles.green : styles.red]}>
          {summary.dailyChangeValue >= 0 ? '+' : ''}${summary.dailyChangeValue.toFixed(2)} ({summary.dailyChangePct >= 0 ? '+' : ''}{summary.dailyChangePct.toFixed(2)}%) · 24h
        </Text>
        <Text style={styles.summaryMeta}>Cost basis ${summary.costBasis.toFixed(2)} • All-time {summary.pnl >= 0 ? '+' : ''}${summary.pnl.toFixed(2)}</Text>

        <View style={styles.rangeTabsCompact}>
          {(['1D', '7D', '30D', 'ALL'] as ChartRange[]).map((r) => (
            <Pressable
              key={r}
              onPress={() => setChartRange(r)}
              style={[styles.rangeTabCompact, chartRange === r && styles.rangeTabCompactActive]}
            >
              <Text style={[styles.rangeTabCompactText, chartRange === r && styles.rangeTabCompactTextActive]}>{r}</Text>
            </Pressable>
          ))}
        </View>

        {historyLoading ? (
          <View style={styles.chartLoading}>
            <ActivityIndicator color="#5EA9FF" />
            <Text style={styles.muted}>Updating performance…</Text>
          </View>
        ) : points.length === 0 ? (
          <Text style={styles.muted}>Add positions to see portfolio performance.</Text>
        ) : (
          <>
            <View
              style={styles.lineChartWrap}
              onLayout={(evt) => setChartWidth(evt.nativeEvent.layout.width)}
              {...chartPanResponder.panHandlers}
            >
              <Svg width="100%" height={chartHeight}>
                <Path d={areaPath} fill="rgba(94,169,255,0.12)" />
                <Path d={linePath} stroke="#5EA9FF" strokeWidth={2} fill="none" />
                {activePoint && <Circle cx={activePoint.x} cy={activePoint.y} r={4} fill="#5EA9FF" />}
              </Svg>
            </View>
            <View style={styles.chartAxisRow}>
              <Text style={styles.muted}>{rangedHistory[0]?.label ?? '-'}</Text>
              <Text style={styles.muted}>{activeChartPoint?.label ?? '-'}</Text>
              <Text style={styles.muted}>{rangedHistory[rangedHistory.length - 1]?.label ?? '-'}</Text>
            </View>
            {activeChartPoint && (
              <Text style={[styles.chartScrubValue, chartDeltaVsNow.value >= 0 ? styles.green : styles.red]}>
                {activeChartPoint.label} ${activeChartPoint.value.toFixed(2)} • {chartDeltaVsNow.value >= 0 ? '+' : ''}${chartDeltaVsNow.value.toFixed(2)}
              </Text>
            )}
          </>
        )}
      </View>
    );
  };

  const renderAdd = () => (
    <>
      {!celebrations.firstSyncConfettiDone && (
        <View style={styles.questCard}>
          <Text style={styles.questTitle}>Unlock confetti</Text>
          <Text style={styles.questItem}>{confettiChecklist.addedFirstPosition ? '[x]' : '[ ]'} Add your first position</Text>
          <Text style={styles.questItem}>{confettiChecklist.refreshedManually ? '[x]' : '[ ]'} Pull down to refresh once</Text>
          <Text style={styles.questHint}>One-time celebration only. No spam.</Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>Add position (any coin)</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>Search coins and add your position.</Text>

        <TextInput
          value={coinQuery}
          onChangeText={setCoinQuery}
          placeholder="Search coin (e.g. pepe, sui, doge)"
          style={styles.input}
        />

        {catalogLoading && <Text style={styles.muted}>Loading coin catalog...</Text>}

        {!catalogLoading && coinQuery.trim().length > 0 && rankedCoins.length === 0 && (
          <Text style={styles.muted}>No matches found. Try coin ID (e.g. bitcoin) or full name.</Text>
        )}

        {filteredCoins.length > 0 && (
          <>
            <View style={styles.suggestionWrap}>
              {filteredCoins.map((coin) => (
                <Pressable
                  key={coin.id}
                  style={({ pressed }) => [
                    styles.suggestionChip,
                    selectedCoin?.id === coin.id && styles.suggestionChipActive,
                    pressed && !reduceMotion && styles.pressShrink,
                  ]}
                  onPress={() => {
                    setSelectedCoin(coin);
                    setSymbolInput(coin.symbol);
                    setCoinQuery(`${coin.name} (${coin.symbol})`);
                  }}
                >
                  <Text style={styles.suggestionText}>{coin.name}</Text>
                  <Text style={styles.suggestionMeta}>{coin.symbol} · {coin.id}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.suggestionFooter}>
              <Text style={styles.suggestionCount}>Showing {filteredCoins.length} of {rankedCoins.length} matches</Text>
              {hasMoreCoinResults && (
                <Pressable
                  style={({ pressed }) => [styles.suggestionMoreBtn, pressed && !reduceMotion && styles.pressShrink]}
                  onPress={() => setCoinResultLimit((v) => v + 12)}
                >
                  <Text style={styles.suggestionMoreText}>Show more</Text>
                </Pressable>
              )}
            </View>
          </>
        )}

        {(() => {
          const activeCoin = getActiveCoinForForm();
          if (!activeCoin) return null;
          const px = prices[activeCoin.id] ?? 0;
          const ch = changes[activeCoin.id] ?? 0;
          const symbolVariants = symbolVariantCount.get(activeCoin.symbol) ?? 1;
          return (
            <View style={styles.activeCoinCard}>
              <View>
                <Text style={styles.activeCoinTitle}>{activeCoin.symbol}</Text>
                <Text style={styles.activeCoinSub}>{activeCoin.name}</Text>
                <Text style={styles.activeCoinId}>ID: {activeCoin.id}</Text>
                {symbolVariants > 1 && (
                  <Text style={styles.activeCoinWarn}>Ticker collision: {symbolVariants} coins use {activeCoin.symbol}</Text>
                )}
              </View>
              <View style={styles.activeCoinRight}>
                <Text style={styles.activeCoinPrice}>${px.toFixed(4)}</Text>
                <Text style={[styles.activeCoinChange, ch >= 0 ? styles.green : styles.red]}>
                  {ch >= 0 ? '+' : ''}{ch.toFixed(2)}%
                </Text>
              </View>
            </View>
          );
        })()}

        <TextInput
          value={symbolInput}
          onChangeText={setSymbolInput}
          placeholder="Fallback symbol (BTC)"
          autoCapitalize="characters"
          style={styles.input}
        />
        <TextInput
          value={amountInput}
          onChangeText={setAmountInput}
          placeholder="Amount"
          keyboardType="decimal-pad"
          style={styles.input}
        />
        <TextInput
          value={buyPriceInput}
          onChangeText={setBuyPriceInput}
          placeholder="Buy price (USD)"
          keyboardType="decimal-pad"
          style={styles.input}
        />
        <TextInput
          value={buyDateInput}
          onChangeText={setBuyDateInput}
          placeholder="Buy date YYYY-MM-DD"
          style={styles.input}
        />
        <Pressable
          disabled={!isAddPositionFormValid()}
          accessibilityRole="button"
          accessibilityLabel="Add position"
          style={({ pressed }) => [
            styles.button,
            !isAddPositionFormValid() && styles.buttonDisabled,
            pressed && !reduceMotion && isAddPositionFormValid() && styles.pressShrink,
          ]}
          onPress={() => {
            if (!isAddPositionFormValid()) return;
            void runSelectionHaptic();
            addHolding();
          }}
        >
          <Text style={styles.buttonText}>{isAddPositionFormValid() ? 'Add position' : 'Complete fields to add'}</Text>
        </Pressable>
      </View>
    </>
  );

  const renderPortfolio = () => (
    <>
      {renderGrowthCard()}

      <View style={styles.syncFootnoteWrap}>
        <Text style={styles.syncFootnoteText}>
          Updated {lastRefresh} • Sync {cloudSyncStatus === 'ok' ? 'ok' : cloudSyncStatus}
        </Text>
      </View>

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitleCompact}>Holdings</Text>
        <Pressable onPress={() => switchScreen('add')}>
          <Text style={styles.sectionLink}>Add</Text>
        </Pressable>
      </View>

      {loading && topHoldingsPreview.length === 0 ? (
        <>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineShort} />
          </View>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineShort} />
          </View>
        </>
      ) : topHoldingsPreview.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No positions yet. Add your first transaction to start tracking.</Text>
          <Pressable style={styles.button} onPress={() => switchScreen('add')}>
            <Text style={styles.buttonText}>Add first position</Text>
          </Pressable>
        </View>
      ) : (
        topHoldingsPreview.map((row) => (
          <View key={row.coinId} style={styles.rowCardMinimal}>
            <Pressable onPress={() => openAssetDetail(row.coinId)} style={styles.rowMainPressable}>
              <View style={{ flex: 1 }}>
                <Text style={styles.holdingTitle}>{row.symbol}</Text>
                <Text style={styles.holdingSubTitle}>{row.name}</Text>
              </View>
              <View style={styles.watchRight}>
                <Text style={styles.holdingValue}>${row.currentValue.toFixed(2)}</Text>
                <Text style={[styles.watchChange, row.change24h >= 0 ? styles.green : styles.red]}>
                  {row.change24h >= 0 ? '+' : ''}{row.change24h.toFixed(2)}%
                </Text>
                <Text style={styles.muted}>{row.allocation.toFixed(1)}% alloc</Text>
              </View>
            </Pressable>
          </View>
        ))
      )}

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitleCompact}>Movers</Text>
        <Pressable onPress={() => switchScreen('watchlist')}>
          <Text style={styles.sectionLink}>View all</Text>
        </Pressable>
      </View>

      {moversPreview.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No movers yet. Add assets to your watchlist.</Text>
        </View>
      ) : (
        moversPreview.map((coin) => (
          <View key={coin.coinId} style={styles.rowCardMinimal}>
            <Pressable onPress={() => openAssetDetail(coin.coinId)} style={styles.rowMainPressable}>
              <View style={{ flex: 1 }}>
                <Text style={styles.holdingTitle}>{coin.symbol}</Text>
                <Text style={styles.holdingSubTitle}>{coin.name}</Text>
              </View>
              <View style={styles.watchRight}>
                <Text style={styles.watchPrice}>${coin.price.toFixed(4)}</Text>
                <Text style={[styles.watchChange, coin.change24h >= 0 ? styles.green : styles.red]}>
                  {coin.change24h >= 0 ? '+' : ''}{coin.change24h.toFixed(2)}%
                </Text>
              </View>
            </Pressable>
          </View>
        ))
      )}
    </>
  );

  const renderWatchlist = () => (
    <>
      <Text style={styles.sectionTitle}>Watchlist</Text>
      <Text style={styles.muted}>Track assets outside your current holdings.</Text>

      {priceFeedStatus === 'error' && (
        <View style={styles.card}>
          <Text style={styles.muted}>Price feed issue detected. Pull to refresh or try again in a minute.</Text>
          <Pressable style={styles.button} onPress={() => void refreshAll('manual')}>
            <Text style={styles.buttonText}>Retry now</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineShort} />
          </View>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonLineWide} />
            <View style={styles.skeletonLineShort} />
          </View>
        </>
      ) : watchlistCoins.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No extra watchlist coins right now. Add holdings or keep tracking defaults.</Text>
        </View>
      ) : (
        watchlistCoins.map((coin) => {
          const px = prices[coin.id] ?? 0;
          const ch = changes[coin.id] ?? 0;
          return (
            <View key={coin.id} style={styles.watchCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.holdingTitle}>{coin.symbol}</Text>
                <Text style={styles.holdingSubTitle}>{coin.name}</Text>
              </View>
              <View style={styles.watchRight}>
                <Text style={styles.watchPrice}>${px.toFixed(4)}</Text>
                <Text style={[styles.watchChange, ch >= 0 ? styles.green : styles.red]}>
                  {ch >= 0 ? '+' : ''}{ch.toFixed(2)}%
                </Text>
                <Pressable onPress={() => openAssetDetail(coin.id)} style={styles.smallActionBtn}>
                  <Text style={styles.smallActionText}>Details</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      <View style={styles.adBanner}>
        <Text style={styles.adText}>Ad slot placeholder</Text>
      </View>
    </>
  );

  const renderAlerts = () => {
    const suggestedCoins = trackedCoins.slice(0, 8);

    return (
      <>
        <Text style={styles.sectionTitle}>Price alerts</Text>
        <View style={styles.card}>
          <Text style={styles.muted}>Active rules: {activeAlertCount} · Triggered today: {triggeredTodayCount}</Text>

          <TextInput
            value={alertSymbolInput}
            onChangeText={setAlertSymbolInput}
            placeholder="Coin symbol / name / id (e.g. BTC, sui)"
            autoCapitalize="characters"
            style={styles.input}
          />

          {suggestedCoins.length > 0 && (
            <View style={styles.quickChipRow}>
              {suggestedCoins.map((coin) => (
                <Pressable
                  key={coin.id}
                  style={({ pressed }) => [styles.quickChip, pressed && !reduceMotion && styles.pressShrink]}
                  onPress={() => setAlertSymbolInput(coin.symbol)}
                >
                  <Text style={styles.quickChipText}>{coin.symbol}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <View style={styles.conditionRow}>
            {([
              { key: 'above', label: 'Price above' },
              { key: 'below', label: 'Price below' },
              { key: 'change_up', label: '24h ↑' },
              { key: 'change_down', label: '24h ↓' },
            ] as Array<{ key: AlertCondition; label: string }>).map((item) => (
              <Pressable
                key={item.key}
                style={({ pressed }) => [
                  styles.conditionChip,
                  alertCondition === item.key && styles.conditionChipActive,
                  pressed && !reduceMotion && styles.pressShrink,
                ]}
                onPress={() => setAlertCondition(item.key)}
              >
                <Text style={[styles.conditionChipText, alertCondition === item.key && styles.conditionChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={alertTargetInput}
            onChangeText={setAlertTargetInput}
            placeholder={alertCondition.startsWith('change') ? 'Target percent (e.g. 5)' : 'Target price USD'}
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <Pressable
            style={({ pressed }) => [styles.inlineToggle, alertRepeat && styles.inlineToggleActive, pressed && !reduceMotion && styles.pressShrink]}
            onPress={() => setAlertRepeat((v) => !v)}
          >
            <Text style={[styles.inlineToggleText, alertRepeat && styles.inlineToggleTextActive]}>
              Repeat alert every time condition is met
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.button, pressed && !reduceMotion && styles.pressShrink]}
            onPress={() => {
              void runSelectionHaptic();
              addAlertRule();
            }}
          >
            <Text style={styles.buttonText}>Create alert</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Active alerts</Text>
        {alertRules.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.muted}>No rules yet. Create one above.</Text>
          </View>
        ) : (
          alertRules.map((rule) => (
            <View key={rule.id} style={styles.holdingCard}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.holdingTitle}>{rule.symbol}</Text>
                <Text style={styles.holdingSubTitle}>{alertConditionLabel(rule.condition)} {rule.target.toFixed(4)}</Text>
                <Text style={styles.muted}>Mode: {rule.repeat ? 'repeat' : 'one-time'} · {rule.enabled ? 'enabled' : 'paused'}</Text>
                {!!rule.lastTriggeredAt && <Text style={styles.muted}>Last hit: {new Date(rule.lastTriggeredAt).toLocaleString()}</Text>}
              </View>
              <View style={{ gap: 6 }}>
                <Pressable style={styles.smallActionBtn} onPress={() => toggleAlertRule(rule.id)}>
                  <Text style={styles.smallActionText}>{rule.enabled ? 'Pause' : 'Resume'}</Text>
                </Pressable>
                <Pressable style={styles.deleteButton} onPress={() => removeAlertRule(rule.id)}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Recent triggers</Text>
        {alertEvents.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.muted}>No alerts triggered yet.</Text>
          </View>
        ) : (
          <>
            <Pressable style={styles.ghostButton} onPress={clearAlertEvents}>
              <Text style={styles.ghostButtonText}>Clear triggered history</Text>
            </Pressable>
            {alertEvents.slice(0, 20).map((event) => (
              <View key={event.id} style={styles.watchCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.holdingTitle}>{event.symbol}</Text>
                  <Text style={styles.holdingSubTitle}>{alertConditionLabel(event.condition)} {event.target.toFixed(4)}</Text>
                  <Text style={styles.muted}>{new Date(event.triggeredAt).toLocaleString()}</Text>
                </View>
                <View style={styles.watchRight}>
                  <Text style={styles.watchPrice}>${event.observedPrice.toFixed(4)}</Text>
                  <Text style={[styles.watchChange, event.observedChange >= 0 ? styles.green : styles.red]}>
                    {event.observedChange >= 0 ? '+' : ''}{event.observedChange.toFixed(2)}%
                  </Text>
                </View>
              </View>
            ))}
          </>
        )}

        <View style={styles.adBanner}>
          <Text style={styles.adText}>Banner Ad Placeholder</Text>
        </View>
      </>
    );
  };

  const renderAssetDetail = () => {
    if (!assetDetail) return null;

    const { coin, txs, totalAmount, avgBuy, currentPrice, currentValue, pnl, pnlPct, change24h } = assetDetail;

    return (
      <View style={styles.assetDetailOverlay}>
        <SafeAreaView style={styles.assetDetailSafe} edges={['top', 'bottom']}>
          <View style={styles.assetDetailHeader}>
            <View>
              <Text style={styles.assetDetailTitle}>{coin.symbol}</Text>
              <Text style={styles.assetDetailSubTitle}>{coin.name}</Text>
            </View>
            <Pressable style={styles.smallActionBtn} onPress={closeAssetDetail}>
              <Text style={styles.smallActionText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.assetDetailContent}>
            <View style={[styles.card, styles.assetDetailHero]}>
              <Text style={styles.dashboardLabel}>Asset overview</Text>
              <Text style={styles.metricBig}>${currentPrice.toFixed(4)}</Text>
              <Text style={[styles.metric, change24h >= 0 ? styles.green : styles.red]}>
                24h {change24h >= 0 ? '+' : ''}{change24h.toFixed(2)}%
              </Text>

              <View style={styles.assetMetricGrid}>
                <View style={styles.assetMetricItem}>
                  <Text style={styles.assetMetricLabel}>Held</Text>
                  <Text style={styles.assetMetricValue}>{totalAmount.toFixed(6)}</Text>
                </View>
                <View style={styles.assetMetricItem}>
                  <Text style={styles.assetMetricLabel}>Value</Text>
                  <Text style={styles.assetMetricValue}>${currentValue.toFixed(2)}</Text>
                </View>
                <View style={styles.assetMetricItem}>
                  <Text style={styles.assetMetricLabel}>Avg Buy</Text>
                  <Text style={styles.assetMetricValue}>${avgBuy.toFixed(4)}</Text>
                </View>
                <View style={styles.assetMetricItem}>
                  <Text style={styles.assetMetricLabel}>PnL</Text>
                  <Text style={[styles.assetMetricValue, pnl >= 0 ? styles.green : styles.red]}>
                    {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} ({pnlPct.toFixed(2)}%)
                  </Text>
                </View>
              </View>

              <View style={styles.assetActionRow}>
                <Pressable style={styles.button} onPress={() => openAddForCoin(coin)}>
                  <Text style={styles.buttonText}>Add position</Text>
                </Pressable>
                <Pressable
                  style={styles.ghostButton}
                  onPress={() => {
                    setAlertSymbolInput(coin.symbol);
                    closeAssetDetail();
                    switchScreen('alerts');
                  }}
                >
                  <Text style={styles.ghostButtonText}>Set alert</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Transaction history</Text>
            {txs.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.muted}>No transactions for this asset yet.</Text>
                <Pressable style={styles.button} onPress={() => openAddForCoin(coin)}>
                  <Text style={styles.buttonText}>Add first transaction</Text>
                </Pressable>
              </View>
            ) : (
              txs.map((tx) => {
                const txValue = tx.amount * currentPrice;
                const txCost = tx.amount * tx.buyPrice;
                const txPnl = txValue - txCost;

                return (
                  <View key={tx.id} style={styles.holdingCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.holdingTitle}>{tx.amount} {tx.symbol}</Text>
                      <Text style={styles.holdingSubTitle}>Buy {tx.buyDate} · ${tx.buyPrice.toFixed(4)}</Text>
                      <Text style={[styles.metric, txPnl >= 0 ? styles.green : styles.red]}>
                        {txPnl >= 0 ? '+' : ''}${txPnl.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.assetTxnActions}>
                      <Pressable style={styles.smallActionBtn} onPress={() => startEditHolding(tx)}>
                        <Text style={styles.smallActionText}>Edit</Text>
                      </Pressable>
                      <Pressable style={styles.deleteButton} onPress={() => removeHolding(tx.id)}>
                        <Text style={styles.deleteText}>Delete</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}

            {editingHoldingId && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Edit transaction</Text>
                <TextInput
                  value={editAmountInput}
                  onChangeText={setEditAmountInput}
                  placeholder="Amount"
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
                <TextInput
                  value={editBuyPriceInput}
                  onChangeText={setEditBuyPriceInput}
                  placeholder="Buy price"
                  keyboardType="decimal-pad"
                  style={styles.input}
                />
                <TextInput
                  value={editBuyDateInput}
                  onChangeText={setEditBuyDateInput}
                  placeholder="Buy date YYYY-MM-DD"
                  style={styles.input}
                />
                <View style={styles.assetActionRow}>
                  <Pressable style={styles.button} onPress={saveHoldingEdit}>
                    <Text style={styles.buttonText}>Save changes</Text>
                  </Pressable>
                  <Pressable style={styles.ghostButton} onPress={() => setEditingHoldingId(null)}>
                    <Text style={styles.ghostButtonText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  };

  const renderAuth = () => (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.authWrap}>
        <Text style={styles.title}>Poorfolio</Text>
        <Text style={styles.authTagline}>Track your portfolio, price moves, and alerts in seconds.</Text>

        <View style={styles.card}>
          <View style={styles.authModeRow}>
            <Pressable
              style={[styles.authModeBtn, authMode === 'register' && styles.authModeBtnActive]}
              onPress={() => setAuthMode('register')}
            >
              <Text style={[styles.authModeText, authMode === 'register' && styles.authModeTextActive]}>REGISTER</Text>
            </Pressable>
            <Pressable
              style={[styles.authModeBtn, authMode === 'login' && styles.authModeBtnActive]}
              onPress={() => setAuthMode('login')}
            >
              <Text style={[styles.authModeText, authMode === 'login' && styles.authModeTextActive]}>LOGIN</Text>
            </Pressable>
          </View>

          <TextInput
            value={emailInput}
            onChangeText={setEmailInput}
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
          />
          <TextInput
            value={passwordInput}
            onChangeText={setPasswordInput}
            placeholder="Password"
            secureTextEntry
            style={styles.input}
          />

          {authMode === 'register' && (
            <TextInput
              value={confirmInput}
              onChangeText={setConfirmInput}
              placeholder="Confirm password"
              secureTextEntry
              style={styles.input}
            />
          )}

          <Pressable style={styles.button} onPress={submitAuth}>
            <Text style={styles.buttonText}>{authMode === 'register' ? 'Create account' : 'Login'}</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.googleButton,
              (!googleConfigured || googleLoading || !googleRequest) && styles.googleButtonDisabled,
              pressed && !reduceMotion && styles.pressShrink,
            ]}
            onPress={startGoogleSignIn}
            disabled={!googleConfigured || googleLoading || !googleRequest}
          >
            <Text style={styles.googleButtonText}>{googleLoading ? 'Opening Google...' : 'Continue with Google'}</Text>
          </Pressable>

          {!googleConfigured && (
            <Text style={styles.muted}>Google OAuth client IDs not configured yet (see GOOGLE_LOGIN_SETUP.md).</Text>
          )}

          <Pressable style={styles.ghostButton} onPress={quickCreateDemoAccount}>
            <Text style={styles.ghostButtonText}>Auto-create demo credentials</Text>
          </Pressable>

          <Text style={styles.muted}>
            Local auth + optional Google social login.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  if (!authReady) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.bootWrap}>
          <ActivityIndicator color="#93C5FD" />
          <Text style={styles.muted}>Booting Poorfolio...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isAuthed) {
    return renderAuth();
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.portfolioSwitcher, pressed && !reduceMotion && styles.pressShrink]}
          onPress={() => Alert.alert('Portfolios', 'Multi-portfolio switcher is next in queue.')}
        >
          <Text style={styles.portfolioSwitcherText}>Main portfolio ▾</Text>
        </Pressable>

        <View style={styles.headerActionsCompact}>
          <Pressable
            style={({ pressed }) => [styles.topAction, pressed && !reduceMotion && styles.pressShrink]}
            onPress={() => switchScreen('watchlist')}
          >
            <Text style={styles.topActionText}>Search</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.topActionPrimary, pressed && !reduceMotion && styles.pressShrink]}
            onPress={() => switchScreen('add')}
          >
            <Text style={styles.topActionPrimaryText}>Add</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.topAction, pressed && !reduceMotion && styles.pressShrink]}
            onPress={() =>
              Alert.alert('Account', savedUser?.email ?? 'local user', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Log out',
                  style: 'destructive',
                  onPress: () => {
                    void logout();
                  },
                },
              ])
            }
          >
            <Text style={styles.topActionText}>•••</Text>
          </Pressable>
        </View>
      </View>

      <Text style={[styles.subhead, refreshPulse && styles.subheadPulse]}>
        Updated {lastRefresh} • Alerts {activeAlertCount}
      </Text>

      {!!healthBanner && (
        <View style={styles.warningStrip}>
          <Text style={styles.warningStripText}>{healthBanner}</Text>
        </View>
      )}

      <Animated.View style={{ flex: 1, opacity: contentOpacity }}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={loading || historyLoading}
              onRefresh={() => {
                void runSelectionHaptic();
                void refreshAll('manual');
              }}
              tintColor="#93C5FD"
            />
          }
        >
          {screen === 'portfolio' && renderPortfolio()}
          {screen === 'add' && renderAdd()}
          {screen === 'watchlist' && renderWatchlist()}
          {screen === 'alerts' && renderAlerts()}
        </ScrollView>
      </Animated.View>

      {renderAssetDetail()}

      <View style={styles.bottomBar}>
        {([
          { key: 'portfolio', label: 'Home' },
          { key: 'add', label: 'Add' },
          { key: 'watchlist', label: 'Watch' },
          { key: 'alerts', label: 'Alerts' },
        ] as Array<{ key: Screen; label: string }>).map((item) => (
          <Pressable
            key={item.key}
            onPress={() => switchScreen(item.key)}
            accessibilityRole="tab"
            accessibilityLabel={`${item.label} tab`}
            accessibilityState={{ selected: screen === item.key }}
            style={({ pressed }) => [
              styles.bottomTab,
              screen === item.key && styles.bottomTabActive,
              pressed && !reduceMotion && styles.pressShrink,
            ]}
          >
            <Text style={[styles.bottomTabText, screen === item.key && styles.bottomTabTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {showConfetti && !reduceMotion && (
        <View pointerEvents="none" style={styles.confettiLayer}>
          <ConfettiCannon
            count={90}
            origin={{ x: 200, y: 0 }}
            fadeOut
            fallSpeed={2600}
            autoStart
            onAnimationEnd={() => setShowConfetti(false)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0C0F14' },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 5,
  },
  title: { color: '#F5F7FA', fontSize: 28, fontWeight: '700' },
  headerUser: { color: '#7E8A9B', fontSize: 12, marginTop: 2 },
  portfolioSwitcher: {
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#151C26',
  },
  portfolioSwitcherText: {
    color: '#E8EDF5',
    fontSize: 13,
    fontWeight: '600',
  },
  headerActionsCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topAction: {
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#151C26',
  },
  topActionText: {
    color: '#A8B3C2',
    fontSize: 12,
    fontWeight: '600',
  },
  topActionPrimary: {
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#233245',
  },
  topActionPrimaryText: {
    color: '#5EA9FF',
    fontSize: 12,
    fontWeight: '700',
  },
  subhead: { color: '#9AA7B8', paddingHorizontal: 16, marginBottom: 6, fontSize: 12 },
  subheadPulse: { color: '#BBD5FF' },
  warningStrip: {
    borderWidth: 1,
    borderColor: '#5A4030',
    backgroundColor: '#2A1D15',
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  warningStripText: {
    color: '#F3C99A',
    fontSize: 12,
    fontWeight: '600',
  },
  bootWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  authWrap: { padding: 16, gap: 10, paddingTop: 36, paddingBottom: 28 },
  authTagline: { color: '#7FB5FF', marginBottom: 8 },
  authModeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  authModeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#293241',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#151C26',
  },
  authModeBtnActive: {
    borderColor: '#5EA9FF',
    backgroundColor: '#1B2735',
  },
  authModeText: { color: '#9AA7B8', fontWeight: '600', fontSize: 12 },
  authModeTextActive: { color: '#DFE7F3' },
  bottomBar: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#0C0F14',
  },
  bottomTab: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  bottomTabActive: {
    backgroundColor: '#151C26',
  },
  bottomTabText: {
    color: '#7E8A9B',
    fontWeight: '600',
    fontSize: 11,
  },
  bottomTabTextActive: {
    color: '#E8EDF5',
  },
  content: { padding: 16, gap: 10, paddingBottom: 88 },
  sectionTitle: { color: '#E8EDF5', fontSize: 16, fontWeight: '600', marginTop: 6 },
  sectionTitleCompact: { color: '#E8EDF5', fontSize: 15, fontWeight: '600' },
  sectionHeaderRow: {
    marginTop: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLink: {
    color: '#5EA9FF',
    fontSize: 12,
    fontWeight: '600',
  },
  dashboardLabel: { color: '#A8B3C2', fontWeight: '600', fontSize: 12 },
  metricBig: { color: '#F5F7FA', fontSize: 34, fontWeight: '700', marginTop: 2 },
  summaryPanel: {
    backgroundColor: '#11161E',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  summaryLabel: { color: '#A8B3C2', fontSize: 12, fontWeight: '600' },
  summaryValue: { color: '#F5F7FA', fontSize: 36, fontWeight: '700' },
  summaryDelta: { fontSize: 15, fontWeight: '600' },
  summaryMeta: { color: '#8D99AA', fontSize: 12, marginTop: 1 },
  syncFootnoteWrap: {
    marginTop: 2,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  syncFootnoteText: {
    color: '#7E8A9B',
    fontSize: 11,
  },
  heroWojakBg: {
    position: 'absolute',
    right: -16,
    top: -12,
    opacity: 0.18,
  },
  heroInlineMeta: {
    color: '#9FB1D1',
    fontSize: 12,
    marginTop: 3,
  },
  moodChip: {
    minWidth: 112,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.7)',
  },
  moodChipUp: {
    borderColor: '#16A34A',
  },
  moodChipDown: {
    borderColor: '#DC2626',
  },
  moodChipTop: {
    color: '#BFDBFE',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  moodChipMain: {
    color: '#F5F7FA',
    fontWeight: '800',
    fontSize: 15,
    marginTop: 1,
  },
  moodChipSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 1,
  },
  pnlBadge: {
    minWidth: 78,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  pnlBadgeUp: {
    borderColor: '#16A34A',
    backgroundColor: 'rgba(22,163,74,0.16)',
  },
  pnlBadgeDown: {
    borderColor: '#DC2626',
    backgroundColor: 'rgba(220,38,38,0.14)',
  },
  pnlBadgeLabel: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  pnlBadgeValue: {
    color: '#F5F7FA',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  heroStatsRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  heroStatCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(15,23,42,0.62)',
  },
  heroStatLabel: { color: '#93C5FD', fontSize: 11, fontWeight: '700' },
  heroStatValue: { color: '#F5F7FA', fontSize: 13, fontWeight: '800', marginTop: 2 },
  detailsToggle: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 8,
    backgroundColor: '#111827',
  },
  detailsToggleText: {
    color: '#E2E8F0',
    fontWeight: '700',
    fontSize: 12,
  },
  detailsPanel: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: 'rgba(15,23,42,0.62)',
    padding: 9,
    gap: 2,
  },
  detailsPanelText: {
    color: '#DBEAFE',
    fontSize: 12,
  },
  card: {
    backgroundColor: '#11161E',
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  heroGradient: {
    shadowColor: '#93C5FD',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  cardUp: {
    borderColor: '#1f6b4a',
  },
  cardDown: {
    borderColor: '#7a1733',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  summaryLeft: {
    flex: 1,
    gap: 2,
  },
  statusRowCompact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  statusBadgeText: {
    fontWeight: '700',
    fontSize: 12,
  },
  input: {
    backgroundColor: '#151C26',
    color: '#E8EDF5',
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  button: {
    backgroundColor: '#233245',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonDisabled: {
    backgroundColor: '#293241',
    opacity: 0.6,
  },
  buttonText: { color: '#5EA9FF', fontWeight: '700' },
  googleButton: {
    borderWidth: 1,
    borderColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 6,
    backgroundColor: '#0B1736',
  },
  googleButtonDisabled: {
    borderColor: '#334155',
    backgroundColor: '#111827',
  },
  googleButtonText: {
    color: '#DBEAFE',
    fontWeight: '700',
  },
  ghostButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  ghostButtonText: { color: '#C6D2E3', fontWeight: '600' },
  metric: { color: '#DCE5F2' },
  muted: { color: '#8D99AA' },
  green: { color: '#34C98A', fontWeight: '600' },
  red: { color: '#F05D6C', fontWeight: '600' },
  holdingCard: {
    backgroundColor: '#151C26',
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
  },
  rowCardMinimal: {
    backgroundColor: '#11161E',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowMainPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  holdingTitle: { color: '#F5F7FA', fontSize: 15, fontWeight: '600' },
  deleteButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#2A1A1F',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  deleteText: { color: '#F29AA5', fontWeight: '600' },
  adBanner: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#11161E',
  },
  adText: { color: '#8D99AA', fontWeight: '600' },
  suggestionWrap: {
    gap: 6,
    marginVertical: 4,
    maxHeight: 220,
  },
  suggestionChip: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#111827',
  },
  suggestionChipActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#2a1452',
  },
  suggestionText: {
    color: '#E2E8F0',
    fontWeight: '700',
  },
  suggestionMeta: {
    color: '#94A3B8',
    marginTop: 1,
    fontSize: 12,
  },
  suggestionFooter: {
    marginTop: 2,
    marginBottom: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  suggestionCount: {
    color: '#8EA1C1',
    fontSize: 11,
    flex: 1,
  },
  suggestionMoreBtn: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#111827',
  },
  suggestionMoreText: {
    color: '#E2E8F0',
    fontWeight: '700',
    fontSize: 12,
  },
  quickChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
    marginBottom: 2,
  },
  quickChip: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: '#0F172A',
  },
  quickChipText: {
    color: '#BFDBFE',
    fontSize: 11,
    fontWeight: '700',
  },
  conditionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
    marginBottom: 2,
  },
  conditionChip: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#111827',
  },
  conditionChipActive: {
    borderColor: '#93C5FD',
    backgroundColor: '#2a1452',
  },
  conditionChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  conditionChipTextActive: {
    color: '#E2E8F0',
  },
  inlineToggle: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#111827',
  },
  inlineToggleActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#0B1736',
  },
  inlineToggleText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  inlineToggleTextActive: {
    color: '#DBEAFE',
  },
  smallActionBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    backgroundColor: '#151C26',
  },
  smallActionText: {
    color: '#C7D2E2',
    fontWeight: '600',
    fontSize: 12,
  },
  activeCoinCard: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: '#111827',
    padding: 10,
    marginTop: 2,
    marginBottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeCoinTitle: {
    color: '#F5F7FA',
    fontWeight: '800',
    fontSize: 14,
  },
  activeCoinSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 1,
  },
  activeCoinId: {
    color: '#7F8EA8',
    fontSize: 11,
    marginTop: 2,
  },
  activeCoinWarn: {
    color: '#F59E0B',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '700',
  },
  activeCoinRight: {
    alignItems: 'flex-end',
  },
  activeCoinPrice: {
    color: '#F5F7FA',
    fontWeight: '800',
  },
  activeCoinChange: {
    marginTop: 1,
    fontSize: 12,
  },
  wojakPackWrap: {
    marginTop: 10,
  },
  wojakCardActive: {
    borderWidth: 1,
    borderColor: '#93C5FD',
    backgroundColor: 'rgba(23,37,84,0.9)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wojakSvgWrap: {
    width: 96,
    height: 96,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0B0F1A',
  },
  wojakLabelActive: {
    color: '#DBEAFE',
    fontWeight: '800',
    fontSize: 17,
  },
  wojakHint: {
    color: '#9FB1D1',
    fontSize: 12,
    marginTop: 2,
  },
  wojakMetaBlock: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(2,6,23,0.55)',
    alignSelf: 'flex-start',
  },
  wojakMetaDate: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  wojakMetaValue: {
    color: '#F5F7FA',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 1,
  },
  allocWrap: {
    marginTop: 8,
    gap: 6,
  },
  allocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  allocLabel: {
    color: '#E2E8F0',
    width: 46,
    fontWeight: '700',
  },
  allocBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#334155',
    overflow: 'hidden',
  },
  allocBarFill: {
    height: '100%',
    backgroundColor: '#3B82F6',
  },
  allocPct: {
    color: '#93C5FD',
    width: 46,
    textAlign: 'right',
    fontWeight: '700',
    fontSize: 12,
  },
  chartWrap: {
    height: 120,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    backgroundColor: '#111827',
    borderRadius: 8,
    padding: 8,
  },
  chartBar: {
    flex: 1,
    borderRadius: 2,
    minWidth: 2,
  },
  chartLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  chartDeltaRow: {
    marginTop: 6,
    gap: 2,
  },
  chartDeltaLabel: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  chartDeltaValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  chartLoading: {
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  rangeTabs: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
    marginBottom: 4,
  },
  rangeTab: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#111827',
  },
  rangeTabActive: {
    borderColor: '#93C5FD',
    backgroundColor: '#2a1452',
  },
  rangeTabText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
  },
  rangeTabTextActive: {
    color: '#E2E8F0',
  },
  rangeTabsCompact: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    marginBottom: 2,
  },
  rangeTabCompact: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: '#151C26',
  },
  rangeTabCompactActive: {
    backgroundColor: '#233245',
  },
  rangeTabCompactText: {
    color: '#8D99AA',
    fontSize: 11,
    fontWeight: '600',
  },
  rangeTabCompactTextActive: {
    color: '#DCE5F2',
  },
  lineChartWrap: {
    marginTop: 4,
    borderRadius: 10,
    backgroundColor: '#151C26',
    overflow: 'hidden',
  },
  chartAxisRow: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chartScrubValue: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
  },
  holdingTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  holdingMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  holdingBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  rowActionWrap: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  holdingSubTitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 1,
  },
  holdingValueWrap: {
    alignItems: 'flex-end',
    minWidth: 104,
  },
  holdingValue: {
    color: '#F5F7FA',
    fontSize: 17,
    fontWeight: '700',
  },
  holdingPnl: {
    fontSize: 12,
    marginTop: 1,
  },
  watchCard: {
    backgroundColor: '#11161E',
    borderColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  watchRight: {
    alignItems: 'flex-end',
  },
  watchPrice: {
    color: '#F5F7FA',
    fontSize: 15,
    fontWeight: '700',
  },
  watchChange: {
    fontSize: 12,
    marginTop: 2,
  },
  assetDetailOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.96)',
    zIndex: 18,
  },
  assetDetailSafe: {
    flex: 1,
  },
  assetDetailHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  assetDetailTitle: {
    color: '#F8FAFC',
    fontWeight: '800',
    fontSize: 24,
  },
  assetDetailSubTitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  assetDetailContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 34,
  },
  assetDetailHero: {
    gap: 8,
  },
  assetMetricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  assetMetricItem: {
    width: '48%',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: '#111827',
  },
  assetMetricLabel: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  assetMetricValue: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  assetActionRow: {
    marginTop: 4,
    gap: 8,
  },
  assetTxnActions: {
    gap: 6,
    alignItems: 'flex-end',
  },
  pressShrink: {
    transform: [{ scale: 0.97 }],
  },
  questCard: {
    backgroundColor: '#1F2937',
    borderColor: '#374151',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    gap: 4,
  },
  questTitle: {
    color: '#DBEAFE',
    fontWeight: '800',
    marginBottom: 2,
  },
  questItem: {
    color: '#E2E8F0',
    fontSize: 13,
  },
  questHint: {
    color: '#64748B',
    marginTop: 2,
    fontSize: 12,
  },
  confettiLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  skeletonCard: {
    backgroundColor: '#1F2937',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  skeletonLineWide: {
    height: 16,
    width: '72%',
    borderRadius: 6,
    backgroundColor: '#1e293b',
  },
  skeletonLineShort: {
    height: 12,
    width: '38%',
    borderRadius: 6,
    backgroundColor: '#1e293b',
  },
});


