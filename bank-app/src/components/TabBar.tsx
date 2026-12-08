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
        const color = isActive ? '#FFFFFF' : colors.textMuted;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            onPress={() => onChange(tab.key)}
            style={styles.tab}>
            <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>{tab.icon(color)}</View>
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
    gap: 2,
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#101028',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  iconWrap: {
    width: 40,
    height: 34,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.accent,
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
  },
});
