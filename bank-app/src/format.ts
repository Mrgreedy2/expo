export function formatAmount(value: number): string {
  const [whole, cents] = Math.abs(value).toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}

export function formatSigned(value: number): string {
  return `${value < 0 ? '\u2212' : '+'}PKR ${formatAmount(value)}`;
}
