import { StyleSheet, Text, View } from 'react-native';

import { money, type Wallet } from '../api';
import { colors, radius } from '../theme';

function amountOf(minor: number) {
  return money(minor).replace(/^[A-Z]{3}\s*/, '');
}

export function BalanceCard({ wallet }: { wallet: Wallet }) {
  return (
    <View style={styles.stack}>
      <View style={styles.lightCard}>
        <View style={styles.lightRing} />
        <View style={styles.topRow}>
          <Text style={styles.lightLabel}>Available balance</Text>
          <View style={styles.lightChip}>
            <Text style={styles.lightChipText}>GBP</Text>
          </View>
        </View>
        <Text style={styles.lightAmount}>£{amountOf(wallet.availableMinor)}</Text>
        <Text style={styles.lightMeta}>
          Balance {money(wallet.balanceMinor)} · Reserved {money(wallet.reservedMinor)}
        </Text>
        <View style={styles.footRow}>
          <Text style={styles.lightMetaSmall}>
            Pending {wallet.pending.count} · {money(wallet.pending.totalMinor)}
          </Text>
          <Text style={styles.lightMetaSmall}>{wallet.frozen ? 'Wallet frozen' : 'Wallet active'}</Text>
        </View>
      </View>

      <View style={styles.blueCard}>
        <View style={styles.blueRing} />
        <View style={styles.topRow}>
          <Text style={styles.blueLabel}>AED equivalent</Text>
          <View style={styles.blueChip}>
            <Text style={styles.blueChipText}>AED</Text>
          </View>
        </View>
        <Text style={styles.blueAmount}>{money(wallet.aed.amountMinor, 'AED')}</Text>
        <Text style={styles.blueMeta}>
          {wallet.aed.rate.toFixed(4)} {wallet.aed.quote}/{wallet.aed.base} · updated{' '}
          {new Date(wallet.aed.updatedAt).toLocaleString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 12,
  },
  lightCard: {
    backgroundColor: colors.cardLight,
    borderRadius: radius.lg,
    padding: 20,
    overflow: 'hidden',
  },
  lightRing: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(92, 107, 255, 0.22)',
    top: -70,
    right: -60,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lightLabel: {
    color: colors.cardLightMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  lightChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(92, 107, 255, 0.14)',
  },
  lightChipText: {
    color: '#3F49C7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  lightAmount: {
    color: colors.cardLightText,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 16,
  },
  lightMeta: {
    color: colors.cardLightMuted,
    fontSize: 12,
    marginTop: 6,
  },
  footRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(22, 20, 54, 0.10)',
  },
  lightMetaSmall: {
    color: colors.cardLightMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  blueCard: {
    backgroundColor: colors.cardBlue,
    borderRadius: radius.lg,
    padding: 20,
    overflow: 'hidden',
  },
  blueRing: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    bottom: -90,
    left: -50,
  },
  blueLabel: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  blueChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  blueChipText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  blueAmount: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 14,
  },
  blueMeta: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 12,
    marginTop: 8,
  },
});
