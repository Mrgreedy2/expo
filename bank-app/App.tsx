import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TabBar, type TabKey } from './src/components/TabBar';
import { ActivityScreen } from './src/screens/ActivityScreen';
import { CardsScreen } from './src/screens/CardsScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SendScreen } from './src/screens/SendScreen';
import { SessionProvider, useSession } from './src/session';
import { colors } from './src/theme';

function Root() {
  const { user } = useSession();
  const [tab, setTab] = useState<TabKey>('home');

  return (
    <View style={styles.outer}>
      <View style={styles.frame}>
        <View pointerEvents="none" style={styles.glowTop} />
        <View pointerEvents="none" style={styles.glowBottom} />
        <StatusBar style="light" />
        {user ? (
          <>
            <View style={styles.body}>
              {tab === 'home' ? <HomeScreen onNavigate={setTab} /> : null}
              {tab === 'send' ? <SendScreen onDone={() => setTab('home')} /> : null}
              {tab === 'activity' ? <ActivityScreen /> : null}
              {tab === 'cards' ? <CardsScreen /> : null}
              {tab === 'profile' ? <ProfileScreen /> : null}
            </View>
            <TabBar active={tab} onChange={setTab} />
          </>
        ) : (
          <LoginScreen />
        )}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <Root />
    </SessionProvider>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: '#05050F', alignItems: 'center' },
  frame: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: colors.background, overflow: 'hidden' },
  glowTop: {
    position: 'absolute',
    top: -140,
    right: -110,
    width: 320,
    height: 320,
    borderRadius: 999,
    backgroundColor: colors.glow,
  },
  glowBottom: {
    position: 'absolute',
    bottom: -160,
    left: -130,
    width: 340,
    height: 340,
    borderRadius: 999,
    backgroundColor: colors.glowSoft,
  },
  body: { flex: 1 },
});
