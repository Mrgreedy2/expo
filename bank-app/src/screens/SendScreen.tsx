import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, money, type Beneficiary, type Quote, type Transaction } from '../api';
import { useSession } from '../session';
import { colors, radius } from '../theme';

const routes = [
  { id: 'internal', label: 'Revolt customer' },
  { id: 'domestic', label: 'UK bank' },
  { id: 'international', label: 'International' },
];

export function SendScreen({ onDone }: { onDone: () => void }) {
  const { refreshWallet } = useSession();
  const [route, setRoute] = useState('internal');
  const [email, setEmail] = useState('');
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Transaction | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `m-${Date.now()}`);

  useEffect(() => {
    api<{ beneficiaries: Beneficiary[] }>('/beneficiaries')
      .then((data) => setBeneficiaries(data.beneficiaries))
      .catch(() => {});
  }, []);

  const options = useMemo(
    () => beneficiaries.filter((item) => item.route === (route === 'domestic' ? 'domestic' : 'international')),
    [beneficiaries, route]
  );

  useEffect(() => {
    if (route !== 'internal' && options.length && !options.some((item) => item.id === beneficiaryId)) {
      setBeneficiaryId(options[0].id);
    }
  }, [options, route, beneficiaryId]);

  useEffect(() => {
    const numeric = Number(amount);
    if (!numeric || numeric <= 0 || (route !== 'internal' && !beneficiaryId)) {
      setQuote(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      api<{ quote: Quote }>(`/quote?route=${route}&amount=${amount}`)
        .then((data) => active && setQuote(data.quote))
        .catch(() => active && setQuote(null));
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [route, amount, beneficiaryId]);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const body: Record<string, unknown> = { route, amount, note, idempotencyKey };
      if (route === 'internal') {
        body.recipientEmail = email.trim();
      } else {
        body.beneficiaryId = beneficiaryId;
      }
      if (route === 'international' && quote?.fx) {
        body.quotedRate = quote.fx.rate;
        body.quoteExpiresAt = quote.fx.expiresAt;
      }
      const data = await api<{ transaction: Transaction }>('/transfers', { method: 'POST', body });
      setResult(data.transaction);
      await refreshWallet();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Transfer failed.');
      setIdempotencyKey(`m-${Date.now()}`);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <View style={[styles.screen, styles.resultScreen]}>
        <View style={styles.successBadge}>
          <Text style={styles.successMark}>✓</Text>
        </View>
        <Text style={styles.resultTitle}>Transfer submitted</Text>
        <Text style={styles.resultText}>
          {money(result.amountMinor)} to {result.recipient?.label ?? 'wallet'} · {result.status}
        </Text>
        <Text style={styles.resultRef}>Reference {result.reference}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          onPress={() => {
            setResult(null);
            setAmount('');
            setNote('');
            onDone();
          }}
          style={styles.button}>
          <Text style={styles.buttonText}>Done</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Send money</Text>
      <Text style={styles.subtitle}>Fees and FX quotes are locked when you confirm.</Text>

      <View style={styles.chips}>
        {routes.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={() => {
              setRoute(item.id);
              setQuote(null);
              setError('');
            }}
            style={[styles.chip, route === item.id && styles.chipSelected]}>
            <Text style={[styles.chipText, route === item.id && styles.chipTextSelected]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {route === 'internal' ? (
        <View style={styles.field}>
          <Text style={styles.label}>Recipient email</Text>
          <TextInput
            accessibilityLabel="Recipient email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="customer@example.com"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>
      ) : (
        <View style={styles.field}>
          <Text style={styles.label}>Beneficiary</Text>
          <View style={styles.chips}>
            {options.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.name}
                onPress={() => setBeneficiaryId(item.id)}
                style={[styles.chip, beneficiaryId === item.id && styles.chipSelected]}>
                <Text style={[styles.chipText, beneficiaryId === item.id && styles.chipTextSelected]}>
                  {item.name}
                </Text>
              </Pressable>
            ))}
            {options.length === 0 ? (
              <Text style={styles.hint}>Add a beneficiary on the website first.</Text>
            ) : null}
          </View>
        </View>
      )}

      <View style={styles.field}>
        <Text style={styles.label}>Amount (GBP)</Text>
        <TextInput
          accessibilityLabel="Transfer amount"
          value={amount}
          onChangeText={(text) => setAmount(text.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Note</Text>
        <TextInput
          accessibilityLabel="Transfer note"
          value={note}
          onChangeText={setNote}
          placeholder="What is this for?"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
      </View>

      {quote ? (
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Send</Text>
            <Text style={styles.summaryValue}>{money(quote.amountMinor)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Fee</Text>
            <Text style={styles.summaryValue}>{money(quote.feeMinor)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total debit</Text>
            <Text style={styles.summaryValue}>{money(quote.totalMinor)}</Text>
          </View>
          {quote.fx ? (
            <>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Recipient gets</Text>
                <Text style={styles.summaryValue}>{money(quote.fx.recipientAmountMinor, quote.fx.quote)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Rate</Text>
                <Text style={styles.summaryValue}>{quote.fx.rate.toFixed(4)}</Text>
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      <Text style={styles.error}>{error}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Confirm transfer"
        onPress={submit}
        disabled={busy || !quote}
        style={[styles.button, (busy || !quote) && styles.buttonDisabled]}>
        <Text style={styles.buttonText}>{busy ? 'Sending…' : 'Confirm transfer'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 6, marginBottom: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.emerald, backgroundColor: colors.emeraldSoft },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipTextSelected: { color: colors.emerald },
  field: { marginTop: 16 },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textMuted,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.text,
  },
  hint: { fontSize: 12, color: colors.textMuted },
  summary: {
    marginTop: 18,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 13, color: colors.textMuted },
  summaryValue: { fontSize: 13, fontWeight: '700', color: colors.text },
  error: { fontSize: 13, color: colors.negative, minHeight: 18, marginTop: 12 },
  button: {
    backgroundColor: colors.emerald,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  resultScreen: { alignItems: 'center', justifyContent: 'center', padding: 32 },
  successBadge: {
    width: 64,
    height: 64,
    borderRadius: 999,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successMark: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  resultTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 18 },
  resultText: { fontSize: 14, color: colors.textMuted, marginTop: 8, textAlign: 'center' },
  resultRef: { fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: 24 },
});
