import { StyleSheet, Text, View } from 'react-native';

import { money, type Wallet } from '../api';
import { colors, radius } from '../theme';

export function BalanceCard({ wallet }: { wallet: Wallet }) {
  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <View style={styles.glow} />
        <Text style={styles.label}>GBP Available Balance</Text>
        <Text style={styles.amount}>{money(wallet.availableMinor)}</Text>
        <Text style={styles.meta}>
          Balance {money(wallet.balanceMinor)} · Reserved {money(wallet.reservedMinor)}
        </Text>
        <View style={styles.foot}>
          <Text style={styles.footText}>
            Pending {wallet.pending.count} · {money(wallet.pending.totalMinor)}
          </Text>
          <Text style={styles.footText}>{wallet.frozen ? 'Wallet frozen' : 'Wallet active'}</Text>
        </View>
      </View>

      <View style={[styles.card, styles.aedCard]}>
        <Text style={styles.label}>AED Equivalent</Text>
        <Text style={styles.amount}>{money(wallet.aed.amountMinor, 'AED')}</Text>
        <Text style={styles.meta}>
          Conversion of the same balance at {wallet.aed.rate.toFixed(4)} {wallet.aed.quote}/{wallet.aed.base}
        </Text>
        <Text style={styles.footText}>
          Rate updated {new Date(wallet.aed.updatedAt).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 12,
  },
  card: {
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    padding: 20,
    overflow: 'hidden',
  },
  aedCard: {
    backgroundColor: colors.emerald,
  },
  glow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    top: -80,
    right: -50,
  },
  label: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  amount: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 8,
  },
  meta: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 12,
    marginTop: 6,
  },
  foot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  footText: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 12,
    marginTop: 6,
  },
});
