import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { money } from '../api';
import { useSession } from '../session';
import { colors, radius } from '../theme';

export function ProfileScreen() {
  const { user, wallet, signOut } = useSession();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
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
        <Text style={styles.name}>{user?.fullName}</Text>
        <Text style={styles.email}>{user?.email}</Text>
      </View>

      <View style={styles.group}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Base currency</Text>
          <Text style={styles.rowValue}>GBP</Text>
        </View>
        <View style={styles.separator} />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Wallet status</Text>
          <Text style={styles.rowValue}>{wallet?.frozen ? 'Frozen' : 'Active'}</Text>
        </View>
        <View style={styles.separator} />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Reserved funds</Text>
          <Text style={styles.rowValue}>{wallet ? money(wallet.reservedMinor) : '—'}</Text>
        </View>
        <View style={styles.separator} />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>AED rate</Text>
          <Text style={styles.rowValue}>{wallet ? wallet.aed.rate.toFixed(4) : '—'}</Text>
        </View>
      </View>

      <Text style={styles.note}>
        Sandbox build. Live funding, payouts, FX execution and card issuance stay disabled until
        provider integrations are configured.
      </Text>

      <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={signOut} style={styles.button}>
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 28 },
  header: { alignItems: 'center', paddingVertical: 14 },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: colors.accent },
  name: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 12 },
  email: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  group: {
    marginTop: 18,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 15 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  rowValue: { fontSize: 13, color: colors.textMuted },
  separator: { height: 1, backgroundColor: colors.border },
  note: { fontSize: 12, color: colors.textMuted, marginTop: 18, lineHeight: 18 },
  button: {
    marginTop: 22,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 15,
    alignItems: 'center',
  },
  buttonText: { fontSize: 14, fontWeight: '700', color: colors.negative },
});
