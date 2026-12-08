import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '../theme';
import { ActivityIcon, CardIcon, HomeIcon, ProfileIcon, TransferIcon } from './Icons';

export type TabKey = 'home' | 'send' | 'activity' | 'cards' | 'profile';

const tabs: { key: TabKey; label: string; icon: (color: string) => ReactElement }[] = [
  { key: 'home', label: 'Home', icon: (color) => <HomeIcon color={color} /> },
  { key: 'send', label: 'Send', icon: (color) => <TransferIcon color={color} /> },
  { key: 'activity', label: 'Activity', icon: (color) => <ActivityIcon color={color} /> },
  { key: 'cards', label: 'Cards', icon: (color) => <CardIcon color={color} /> },
  { key: 'profile', label: 'Profile', icon: (color) => <ProfileIcon color={color} /> },
];

type Props = {
  active: TabKey;
  onChange: (tab: TabKey) => void;
};

export function TabBar({ active, onChange }: Props) {
  return (
    <View style={styles.bar}>
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        const color = isActive ? colors.accent : colors.textMuted;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, isActive && styles.tabActive]}>
            {tab.icon(color)}
            <Text style={[styles.label, { color }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  tabActive: {
    backgroundColor: colors.accentSoft,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
});
