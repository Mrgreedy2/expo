import { StyleSheet, Text, View } from 'react-native';

import { shortDate, signedMoney, type Transaction } from '../api';
import { colors, radius } from '../theme';

export function TransactionRow({ transaction }: { transaction: Transaction }) {
  const incoming = transaction.direction === 'in';
  const label = transaction.recipient?.label ?? transaction.type.replace(/_/g, ' ');

  return (
    <View style={styles.row}>
      <View style={[styles.badge, incoming ? styles.badgeIn : styles.badgeOut]}>
        <Text style={[styles.badgeText, { color: incoming ? colors.positive : colors.text }]}>
          {label.slice(0, 1).toUpperCase()}
        </Text>
      </View>
      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {transaction.type.replace(/_/g, ' ')} · {shortDate(transaction.createdAt)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.amount, { color: incoming ? colors.positive : colors.text }]}>
          {signedMoney(incoming ? transaction.amountMinor : -transaction.totalMinor)}
        </Text>
        <Text style={styles.status}>{transaction.status}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIn: {
    backgroundColor: colors.accentSoft,
  },
  badgeOut: {
    backgroundColor: colors.surfaceAlt,
  },
  badgeText: {
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    textTransform: 'capitalize',
  },
  detail: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  amount: {
    fontSize: 13,
    fontWeight: '700',
  },
  status: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2,
    textTransform: 'capitalize',
  },
});
