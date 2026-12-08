import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, type Transaction } from '../api';
import { TransactionRow } from '../components/TransactionRow';
import { colors, radius } from '../theme';

export function ActivityScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api<{ transactions: Transaction[] }>('/transactions?limit=50');
      setTransactions(data.transactions);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load activity.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={colors.emerald}
        />
      }>
      <Text style={styles.title}>Activity</Text>
      <Text style={styles.subtitle}>Every movement with its reference and status.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.list}>
        {transactions.length === 0 ? <Text style={styles.empty}>No activity yet.</Text> : null}
        {transactions.map((transaction, index) => (
          <View key={transaction.id}>
            {index > 0 ? <View style={styles.separator} /> : null}
            <TransactionRow transaction={transaction} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 6, marginBottom: 18 },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
  },
  separator: { height: 1, backgroundColor: colors.border },
  empty: { fontSize: 13, color: colors.textMuted, paddingVertical: 18, textAlign: 'center' },
  error: { fontSize: 13, color: colors.negative, marginBottom: 12 },
});
