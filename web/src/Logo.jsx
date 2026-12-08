export function Logo({ compact = false, light = false }) {
  return (
    <span className="brand" style={light ? { color: '#fff' } : undefined}>
      <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill="#0E9F6E" />
        <path
          d="M13 29V11h8.2c3.6 0 6 2.2 6 5.4 0 2.4-1.3 4.2-3.5 5l4.3 7.6h-4.4l-3.7-6.8h-2.8V29H13zm4.1-10h3.6c1.5 0 2.4-.8 2.4-2.1s-.9-2.1-2.4-2.1h-3.6V19z"
          fill="#fff"
        />
      </svg>
      {compact ? null : (
        <span>
          Revolt Bank Wallet
          <small>Digital wallet</small>
        </span>
      )}
    </span>
  );
}
