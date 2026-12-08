import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, money, type Card } from '../api';
import { colors, radius } from '../theme';

export function CardsScreen() {
  const [cards, setCards] = useState<Card[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api<{ cards: Card[] }>('/cards');
      setCards(data.cards);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load cards.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (card: Card) => {
    try {
      await api(`/cards/${card.id}/${card.status === 'frozen' ? 'unfreeze' : 'freeze'}`, { method: 'POST' });
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Card action failed.');
    }
  };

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
      <Text style={styles.title}>Cards</Text>
      <Text style={styles.subtitle}>Virtual, debit and credit cards with test details.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {cards.map((card) => (
        <View key={card.id} style={styles.block}>
          <View
            style={[
              styles.card,
              card.kind === 'credit' ? styles.credit : styles.defaultCard,
              card.status === 'frozen' && styles.frozen,
            ]}>
            <View style={[styles.cardRing, card.kind === 'credit' ? styles.cardRingOnBlue : styles.cardRingOnLight]} />
            <View style={styles.cardTop}>
              <Text style={[styles.cardKind, card.kind !== 'credit' && styles.cardKindLight]}>
                {card.kind} card
              </Text>
              <Text style={[styles.cardBrand, card.kind !== 'credit' && styles.cardBrandLight]}>
                {card.brand}
              </Text>
            </View>
            <Text style={[styles.cardNumber, card.kind !== 'credit' && styles.cardNumberLight]}>
              •••• •••• •••• {card.last4}
            </Text>
            <View style={styles.cardFoot}>
              <View>
                <Text style={[styles.cardMeta, card.kind !== 'credit' && styles.cardMetaLight]}>
                  CARD HOLDER
                </Text>
                <Text style={[styles.cardValue, card.kind !== 'credit' && styles.cardValueLight]}>
                  {card.holder}
                </Text>
              </View>
              <View>
                <Text style={[styles.cardMeta, card.kind !== 'credit' && styles.cardMetaLight]}>
                  EXPIRES
                </Text>
                <Text style={[styles.cardValue, card.kind !== 'credit' && styles.cardValueLight]}>
                  {card.expiry}
                </Text>
              </View>
              <View>
                <Text style={[styles.cardMeta, card.kind !== 'credit' && styles.cardMetaLight]}>
                  STATUS
                </Text>
                <Text style={[styles.cardValue, card.kind !== 'credit' && styles.cardValueLight]}>
                  {card.status}
                </Text>
              </View>
            </View>
          </View>

          {card.kind === 'credit' ? (
            <View style={styles.creditRow}>
              <View>
                <Text style={styles.creditLabel}>Limit</Text>
                <Text style={styles.creditValue}>{money(card.creditLimitMinor)}</Text>
              </View>
              <View>
                <Text style={styles.creditLabel}>Available</Text>
                <Text style={styles.creditValue}>{money(card.availableCreditMinor)}</Text>
              </View>
              <View>
                <Text style={styles.creditLabel}>Outstanding</Text>
                <Text style={styles.creditValue}>{money(card.outstandingMinor)}</Text>
              </View>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${card.status === 'frozen' ? 'Unfreeze' : 'Freeze'} card`}
            onPress={() => toggle(card)}
            style={[styles.button, card.status === 'frozen' && styles.buttonActive]}>
            <Text style={[styles.buttonText, card.status === 'frozen' && styles.buttonTextActive]}>
              {card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'}
            </Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 6, marginBottom: 18 },
  block: { marginBottom: 20, gap: 10 },
  card: {
    borderRadius: radius.lg,
    padding: 20,
    minHeight: 190,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  defaultCard: { backgroundColor: colors.cardLight },
  credit: { backgroundColor: colors.cardBlue },
  frozen: { opacity: 0.55 },
  cardRing: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 999,
    borderWidth: 1,
    right: -70,
    top: -60,
  },
  cardRingOnLight: { borderColor: 'rgba(92, 107, 255, 0.22)' },
  cardRingOnBlue: { borderColor: 'rgba(255, 255, 255, 0.22)' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardKind: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  cardKindLight: { color: colors.cardLightMuted },
  cardBrand: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', fontStyle: 'italic' },
  cardBrandLight: { color: colors.cardLightText },
  cardNumber: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', letterSpacing: 2, marginVertical: 22 },
  cardNumberLight: { color: colors.cardLightText },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between' },
  cardMeta: { color: 'rgba(255,255,255,0.65)', fontSize: 9, letterSpacing: 1 },
  cardMetaLight: { color: colors.cardLightMuted },
  cardValue: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', marginTop: 3, textTransform: 'capitalize' },
  cardValueLight: { color: colors.cardLightText },
  creditRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14 },
  creditLabel: { fontSize: 10, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
  creditValue: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 4 },
  button: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonActive: { borderColor: colors.emerald, backgroundColor: colors.emeraldSoft },
  buttonText: { fontSize: 13, fontWeight: '700', color: colors.text },
  buttonTextActive: { color: colors.emerald },
  error: { fontSize: 13, color: colors.negative, marginBottom: 12 },
});
