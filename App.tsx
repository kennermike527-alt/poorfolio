import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Screen = 'portfolio' | 'watchlist' | 'alerts';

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
};

type PriceMap = Record<string, number>; // key: coinId
type ChangeMap = Record<string, number>; // key: coinId

const DEFAULT_COINS: CoinRef[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
];

export default function App() {
  const [screen, setScreen] = useState<Screen>('portfolio');

  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [symbolInput, setSymbolInput] = useState('BTC');
  const [amountInput, setAmountInput] = useState('');
  const [buyPriceInput, setBuyPriceInput] = useState('');

  const [coinCatalog, setCoinCatalog] = useState<CoinRef[]>(DEFAULT_COINS);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [coinQuery, setCoinQuery] = useState('');
  const [selectedCoin, setSelectedCoin] = useState<CoinRef | null>(DEFAULT_COINS[0]);

  const [prices, setPrices] = useState<PriceMap>({});
  const [changes, setChanges] = useState<ChangeMap>({});
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<string>('never');

  useEffect(() => {
    void loadCoinCatalog();
  }, []);

  useEffect(() => {
    void refreshPrices();
  }, [holdings]);

  const trackedCoins = useMemo(() => {
    const map = new Map<string, CoinRef>();
    for (const c of DEFAULT_COINS) map.set(c.id, c);
    for (const h of holdings) map.set(h.coinId, { id: h.coinId, symbol: h.symbol, name: h.name });
    return Array.from(map.values());
  }, [holdings]);

  const filteredCoins = useMemo(() => {
    const q = coinQuery.trim().toLowerCase();
    if (!q) return [];
    return coinCatalog
      .filter((c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
      .slice(0, 12);
  }, [coinCatalog, coinQuery]);

  const loadCoinCatalog = async () => {
    setCatalogLoading(true);
    try {
      // CoinGecko list is used as open catalog fallback to emulate "any-coin" support without API keys.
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

    // Exact symbol first
    const exactSym = coinCatalog.find((c) => c.symbol.toLowerCase() === s);
    if (exactSym) return exactSym;

    // Exact id / name
    const exactId = coinCatalog.find((c) => c.id.toLowerCase() === s || c.name.toLowerCase() === s);
    if (exactId) return exactId;

    // Starts-with fallback
    const prefix = coinCatalog.find((c) => c.symbol.toLowerCase().startsWith(s) || c.name.toLowerCase().startsWith(s));
    return prefix ?? null;
  };

  const refreshPrices = async () => {
    setLoading(true);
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
      setLastRefresh(new Date().toLocaleTimeString());
    } catch (err) {
      console.warn(err);
      Alert.alert('Price fetch failed', 'Using last known values (or zero if none).');
    } finally {
      setLoading(false);
    }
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

    const coin = selectedCoin ?? resolveCoin(symbolInput);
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
    };

    setHoldings((prev) => [next, ...prev]);
    setAmountInput('');
    setBuyPriceInput('');
    setCoinQuery('');
  };

  const removeHolding = (id: string) => {
    setHoldings((prev) => prev.filter((h) => h.id !== id));
  };

  const summary = useMemo(() => {
    let costBasis = 0;
    let currentValue = 0;

    for (const h of holdings) {
      const px = prices[h.coinId] ?? 0;
      costBasis += h.amount * h.buyPrice;
      currentValue += h.amount * px;
    }

    const pnl = currentValue - costBasis;
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;

    return { costBasis, currentValue, pnl, pnlPct };
  }, [holdings, prices]);

  const sharePortfolio = async () => {
    try {
      const lines: string[] = [];
      lines.push('Poorfolio Snapshot');
      lines.push(`Value: $${summary.currentValue.toFixed(2)}`);
      lines.push(`PnL: $${summary.pnl.toFixed(2)} (${summary.pnlPct.toFixed(2)}%)`);
      lines.push('Holdings:');

      if (holdings.length === 0) {
        lines.push('- none');
      } else {
        for (const h of holdings.slice(0, 12)) {
          const px = prices[h.coinId] ?? 0;
          const val = h.amount * px;
          lines.push(`- ${h.symbol}: ${h.amount} | now $${px.toFixed(2)} | value $${val.toFixed(2)}`);
        }
        if (holdings.length > 12) lines.push(`- +${holdings.length - 12} more`);
      }

      await Share.share({ message: lines.join('\n') });
    } catch (err) {
      console.warn(err);
      Alert.alert('Share failed', 'Could not open share sheet.');
    }
  };

  const renderPortfolio = () => (
    <>
      <Text style={styles.sectionTitle}>Add position (any coin)</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>
          Search coins (CoinMarketCap-style universe via CoinGecko catalog).
        </Text>

        <TextInput
          value={coinQuery}
          onChangeText={setCoinQuery}
          placeholder="Search coin (e.g. pepe, sui, doge)"
          style={styles.input}
        />

        {catalogLoading && <Text style={styles.muted}>Loading coin catalog...</Text>}

        {filteredCoins.length > 0 && (
          <View style={styles.suggestionWrap}>
            {filteredCoins.map((coin) => (
              <Pressable
                key={coin.id}
                style={[styles.suggestionChip, selectedCoin?.id === coin.id && styles.suggestionChipActive]}
                onPress={() => {
                  setSelectedCoin(coin);
                  setSymbolInput(coin.symbol);
                  setCoinQuery(`${coin.name} (${coin.symbol})`);
                }}
              >
                <Text style={styles.suggestionText}>{coin.name}</Text>
                <Text style={styles.muted}>{coin.symbol}</Text>
              </Pressable>
            ))}
          </View>
        )}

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
        <Pressable style={styles.button} onPress={addHolding}>
          <Text style={styles.buttonText}>Add position</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Portfolio</Text>
      <View style={styles.card}>
        <Text style={styles.metric}>Current value: ${summary.currentValue.toFixed(2)}</Text>
        <Text style={styles.metric}>Cost basis: ${summary.costBasis.toFixed(2)}</Text>
        <Text style={[styles.metric, summary.pnl >= 0 ? styles.green : styles.red]}>
          PnL: ${summary.pnl.toFixed(2)} ({summary.pnlPct.toFixed(2)}%)
        </Text>

        <Pressable style={[styles.button, { marginTop: 10 }]} onPress={sharePortfolio}>
          <Text style={styles.buttonText}>Share portfolio snapshot</Text>
        </Pressable>
      </View>

      {holdings.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No holdings yet. Add your first position above.</Text>
        </View>
      ) : (
        holdings.map((h) => {
          const px = prices[h.coinId] ?? 0;
          const val = h.amount * px;
          const cost = h.amount * h.buyPrice;
          const pnl = val - cost;
          return (
            <View key={h.id} style={styles.holdingCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.holdingTitle}>
                  {h.name} ({h.symbol})
                </Text>
                <Text style={styles.muted}>Amount: {h.amount}</Text>
                <Text style={styles.muted}>Buy: ${h.buyPrice.toFixed(4)}</Text>
                <Text style={styles.muted}>Now: ${px.toFixed(4)}</Text>
                <Text style={pnl >= 0 ? styles.green : styles.red}>PnL: ${pnl.toFixed(2)}</Text>
              </View>
              <Pressable onPress={() => removeHolding(h.id)} style={styles.deleteButton}>
                <Text style={styles.deleteText}>Remove</Text>
              </Pressable>
            </View>
          );
        })
      )}

      <View style={styles.adBanner}>
        <Text style={styles.adText}>Banner Ad Placeholder</Text>
      </View>
    </>
  );

  const renderWatchlist = () => (
    <>
      <Text style={styles.sectionTitle}>Watchlist</Text>
      {trackedCoins.map((coin) => {
        const px = prices[coin.id] ?? 0;
        const ch = changes[coin.id] ?? 0;
        return (
          <View key={coin.id} style={styles.card}>
            <Text style={styles.holdingTitle}>
              {coin.name} ({coin.symbol})
            </Text>
            <Text style={styles.metric}>Price: ${px.toFixed(4)}</Text>
            <Text style={[styles.metric, ch >= 0 ? styles.green : styles.red]}>
              24h: {ch.toFixed(2)}%
            </Text>
          </View>
        );
      })}

      <Pressable
        style={[styles.button, { marginTop: 8 }]}
        onPress={() => Alert.alert('Interstitial', 'Interstitial ad placeholder trigger')}
      >
        <Text style={styles.buttonText}>Show Interstitial Placeholder</Text>
      </Pressable>

      <View style={styles.adBanner}>
        <Text style={styles.adText}>Banner Ad Placeholder</Text>
      </View>
    </>
  );

  const renderAlerts = () => (
    <>
      <Text style={styles.sectionTitle}>Price Alerts (MVP placeholder)</Text>
      <View style={styles.card}>
        <Text style={styles.muted}>
          In v1 this is a UI placeholder. Next: store alert rules + local push notifications.
        </Text>
        <Text style={styles.muted}>Example rule: “Alert me if BTC is above $120,000”.</Text>
      </View>
      <View style={styles.adBanner}>
        <Text style={styles.adText}>Banner Ad Placeholder</Text>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Poorfolio</Text>
        <Pressable style={styles.refresh} onPress={refreshPrices}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.refreshText}>Refresh</Text>}
        </Pressable>
      </View>

      <Text style={styles.subhead}>Last refresh: {lastRefresh}</Text>

      <View style={styles.tabs}>
        {(['portfolio', 'watchlist', 'alerts'] as Screen[]).map((tab) => (
          <Pressable
            key={tab}
            onPress={() => setScreen(tab)}
            style={[styles.tab, screen === tab && styles.tabActive]}
          >
            <Text style={[styles.tabText, screen === tab && styles.tabTextActive]}>{tab.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {screen === 'portfolio' && renderPortfolio()}
        {screen === 'watchlist' && renderWatchlist()}
        {screen === 'alerts' && renderAlerts()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0b1020' },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: '#fff', fontSize: 28, fontWeight: '800' },
  subhead: { color: '#94a3b8', paddingHorizontal: 16, marginBottom: 8 },
  refresh: {
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minWidth: 84,
    alignItems: 'center',
  },
  refreshText: { color: '#fff', fontWeight: '700' },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, gap: 8 },
  tab: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: '#1e293b', borderColor: '#3b82f6' },
  tabText: { color: '#94a3b8', fontWeight: '700', fontSize: 12 },
  tabTextActive: { color: '#e2e8f0' },
  content: { padding: 16, gap: 10, paddingBottom: 28 },
  sectionTitle: { color: '#e2e8f0', fontSize: 18, fontWeight: '700', marginTop: 6 },
  card: {
    backgroundColor: '#111827',
    borderColor: '#1f2937',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  input: {
    backgroundColor: '#0f172a',
    color: '#e2e8f0',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  button: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  metric: { color: '#e2e8f0' },
  muted: { color: '#94a3b8' },
  green: { color: '#22c55e', fontWeight: '700' },
  red: { color: '#ef4444', fontWeight: '700' },
  holdingCard: {
    backgroundColor: '#111827',
    borderColor: '#1f2937',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
  },
  holdingTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  deleteButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#3f1d2e',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  deleteText: { color: '#fda4af', fontWeight: '700' },
  adBanner: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#475569',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#0f172a',
  },
  adText: { color: '#93c5fd', fontWeight: '700' },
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
    backgroundColor: '#0f172a',
  },
  suggestionChipActive: {
    borderColor: '#3b82f6',
    backgroundColor: '#172554',
  },
  suggestionText: {
    color: '#e2e8f0',
    fontWeight: '700',
  },
});
