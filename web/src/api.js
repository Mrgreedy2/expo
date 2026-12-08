const BASE = import.meta.env.VITE_API_URL ?? '';

export async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${BASE}/api${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const error = new Error(data.error ?? 'Something went wrong.');
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function money(minor, currency = 'GBP') {
  const value = (Math.abs(Number(minor ?? 0)) / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${value}`;
}

export function signedMoney(minor, currency = 'GBP') {
  return `${Number(minor) < 0 ? '\u2212' : '+'}${money(minor, currency)}`;
}

export function dateTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function dateOnly(value) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayIso(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function statusClass(status) {
  if (status === 'completed') return 'badge badge-ok';
  if (status === 'pending' || status === 'processing') return 'badge badge-warn';
  if (status === 'failed') return 'badge badge-danger';
  if (status === 'reversed') return 'badge badge-muted';
  return 'badge';
}
