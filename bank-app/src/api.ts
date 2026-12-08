const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

let authToken: string | null = null;

export function setToken(value: string | null) {
  authToken = value;
}

export function getToken() {
  return authToken;
}

export type Wallet = {
  currency: string;
  balanceMinor: number;
  reservedMinor: number;
  availableMinor: number;
  frozen: boolean;
  pending: { count: number; totalMinor: number };
  aed: { amountMinor: number; rate: number; base: string; quote: string; updatedAt: string };
};

export type Transaction = {
  id: string;
  reference: string;
  type: string;
  direction: 'in' | 'out';
  status: string;
  amountMinor: number;
  feeMinor: number;
  totalMinor: number;
  recipient?: { label?: string; bank?: string };
  note?: string;
  createdAt: string;
};

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  wallet?: { id: string };
};

export type Beneficiary = {
  id: string;
  name: string;
  route: 'domestic' | 'international';
  bank_name: string | null;
  sort_code: string | null;
  account_number: string | null;
  country: string | null;
  currency: string;
};

export type Card = {
  id: string;
  kind: string;
  brand: string;
  last4: string;
  expiry: string;
  holder: string;
  status: string;
  creditLimitMinor: number;
  outstandingMinor: number;
  availableCreditMinor: number;
};

export type Quote = {
  route: string;
  amountMinor: number;
  feeMinor: number;
  totalMinor: number;
  fx?: { rate: number; base: string; quote: string; recipientAmountMinor: number; expiresAt: string };
};

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${BASE}/api${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error((data as { error?: string }).error ?? 'Something went wrong.');
  }
  return data as T;
}

export function money(minor: number, currency = 'GBP') {
  const value = (Math.abs(Number(minor ?? 0)) / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${value}`;
}

export function signedMoney(minor: number, currency = 'GBP') {
  return `${Number(minor) < 0 ? '\u2212' : '+'}${money(minor, currency)}`;
}

export function shortDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}
