import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type Screen = 'portfolio' | 'watchlist' | 'alerts';

type Holding = {
  id: string;
  symbol: string;
  amount: number;
  buyPrice: number;
};

type PriceMap = Record<string, number>;
type ChangeMap = Record<string, number>;

const ASSETS = [
  { symbol: 'BTC', coingeckoId: 'bitcoin' },
  { symbol: 'ETH', coingeckoId: 'ethereum' },
  { symbol: 'SOL', coingeckoId: 'solana' },
];

const symbolToId = Object.fromEntries(ASSETS.map((a) => [a.symbol, a.coingeckoId]));

export default function App() {
  const [screen, setScreen] = useState<Screen>('portfolio');

  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [symbolInput, setSymbolInput] = useState('BTC');
  const [amountInput, setAmountInput] = useState('');
  const [buyPriceInput, setBuyPriceInput] = useState('');

  const [prices, setPrices] = useState<PriceMap>({});
  const [changes, setChanges] = useState<ChangeMap>({});
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<string>('never');

  useEffect(() => {
    void refreshPrices();
  }, []);

  const refreshPrices = async () => {
    setLoading(true);
    try {
      const ids = ASSETS.map((a) => a.coingeckoId).join(',');
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
      const res = await fetch(url);
      const data = await res.json();

      const nextPrices: PriceMap = {};
      const nextChanges: ChangeMap = {};

      for (const asset of ASSETS) {
        nextPrices[asset.symbol] = Number(data?.[asset.coingeckoId]?.usd ?? 0);
        nextChanges[asset.symbol] = Number(data?.[asset.coingeckoId]?.usd_24h_change ?? 0);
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
    const symbol = symbolInput.trim().toUpperCase();
    const amount = Number(amountInput);
    const buyPrice = Number(buyPriceInput);

    if (!symbol) {
      Alert.alert('Missing symbol', 'Add a symbol like BTC, ETH, or SOL.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Invalid amount', 'Amount must be a number > 0.');
      return;
    }
    if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
      Alert.alert('Invalid buy price', 'Buy price must be a number > 0.');
      return;
    }

    const next: Holding = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      symbol,
      amount,
      buyPrice,
    };

    setHoldings((prev) => [next, ...prev]);
    setAmountInput('');
    setBuyPriceInput('');
  };

  const removeHolding = (id: string) => {
    setHoldings((prev) => prev.filter((h) => h.id !== id));
  };

  const summary = useMemo(() => {
    let costBasis = 0;
    let currentValue = 0;

    for (const h of holdings) {
      const px = prices[h.symbol] ?? 0;
      costBasis += h.amount * h.buyPrice;
      currentValue += h.amount * px;
    }

    const pnl = currentValue - costBasis;
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;

    return { costBasis, currentValue, pnl, pnlPct };
  }, [holdings, prices]);

  const renderPortfolio = () => (
    <>
      <Text style={styles.sectionTitle}>Add position</Text>
      <View style={styles.card}>
        <TextInput
          value={symbolInput}
          onChangeText={setSymbolInput}
          placeholder="Symbol (BTC)"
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
          <Text style={styles.buttonText}>Add</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Portfolio</Text>
      <View style={styles.card}>
        <Text style={styles.metric}>Current value: ${summary.currentValue.toFixed(2)}</Text>
        <Text style={styles.metric}>Cost basis: ${summary.costBasis.toFixed(2)}</Text>
        <Text style={[styles.metric, summary.pnl >= 0 ? styles.green : styles.red]}>
          PnL: ${summary.pnl.toFixed(2)} ({summary.pnlPct.toFixed(2)}%)
        </Text>
      </View>

      {holdings.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No holdings yet. Add your first position above.</Text>
        </View>
      ) : (
        holdings.map((h) => {
          const px = prices[h.symbol] ?? 0;
          const val = h.amount * px;
          const cost = h.amount * h.buyPrice;
          const pnl = val - cost;
          return (
            <View key={h.id} style={styles.holdingCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.holdingTitle}>{h.symbol}</Text>
                <Text style={styles.muted}>Amount: {h.amount}</Text>
                <Text style={styles.muted}>Buy: ${h.buyPrice.toFixed(2)}</Text>
                <Text style={styles.muted}>Now: ${px.toFixed(2)}</Text>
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
      {ASSETS.map((a) => {
        const px = prices[a.symbol] ?? 0;
        const ch = changes[a.symbol] ?? 0;
        return (
          <View key={a.symbol} style={styles.card}>
            <Text style={styles.holdingTitle}>{a.symbol}</Text>
            <Text style={styles.metric}>Price: ${px.toFixed(2)}</Text>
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
});
