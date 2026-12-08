import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, type Transaction } from '../api';
import { BalanceCard } from '../components/BalanceCard';
import type { TabKey } from '../components/TabBar';
import { TransactionRow } from '../components/TransactionRow';
import { useSession } from '../session';
import { colors, radius } from '../theme';

export function HomeScreen({ onNavigate }: { onNavigate: (tab: TabKey) => void }) {
  const { user, wallet, refreshWallet } = useSession();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api<{ transactions: Transaction[] }>('/transactions?limit=6');
      setTransactions(data.transactions);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load activity.');
    }
  }, []);

  useEffect(() => {
    refreshWallet();
    load();
  }, [load, refreshWallet]);

  const firstName = (user?.fullName ?? '').split(' ')[0];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([refreshWallet(), load()]);
            setRefreshing(false);
          }}
          tintColor={colors.emerald}
        />
      }>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Welcome back</Text>
          <Text style={styles.name}>{firstName}</Text>
        </View>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(user?.fullName ?? 'RB')
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </Text>
        </View>
      </View>

      {wallet ? <BalanceCard wallet={wallet} /> : <Text style={styles.empty}>Loading wallet…</Text>}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send money"
          onPress={() => onNavigate('send')}
          style={styles.action}>
          <View style={styles.actionIconWrap}>
            <Text style={styles.actionIcon}>→</Text>
          </View>
          <Text style={styles.actionLabel}>Send money</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My cards"
          onPress={() => onNavigate('cards')}
          style={styles.action}>
          <View style={styles.actionIconWrap}>
            <Text style={styles.actionIcon}>▭</Text>
          </View>
          <Text style={styles.actionLabel}>My cards</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Activity"
          onPress={() => onNavigate('activity')}
          style={styles.action}>
          <View style={styles.actionIconWrap}>
            <Text style={styles.actionIcon}>≡</Text>
          </View>
          <Text style={styles.actionLabel}>Activity</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Recent activity</Text>
        <Pressable accessibilityRole="button" onPress={() => onNavigate('activity')}>
          <Text style={styles.sectionLink}>See all</Text>
        </Pressable>
      </View>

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
  content: { padding: 18, paddingBottom: 28, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greeting: { fontSize: 13, color: colors.textMuted },
  name: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 2 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIcon: { fontSize: 16, color: colors.accent, fontWeight: '800' },
  actionLabel: { fontSize: 12, fontWeight: '600', color: colors.text },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  sectionLink: { fontSize: 12, fontWeight: '700', color: colors.accent },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
  },
  separator: { height: 1, backgroundColor: colors.border },
  empty: { fontSize: 13, color: colors.textMuted, paddingVertical: 18, textAlign: 'center' },
  error: { fontSize: 13, color: colors.negative },
});
