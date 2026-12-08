const paths = {
  home: 'M3 10.5 12 3l9 7.5V21H3z',
  send: 'M4 12h15M13 5l7 7-7 7',
  add: 'M12 5v14M5 12h14',
  withdraw: 'M20 12H5M11 19l-7-7 7-7',
  card: 'M3 7h18v11H3zM3 11h18',
  activity: 'M3 12h4l3 8 4-16 3 8h4',
  users: 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11a3 3 0 1 0 0-6M22 21c0-2.5-1.6-4.6-4-5.4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  shield: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z',
};

export function Icon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true">
      <path d={paths[name] ?? paths.home} />
    </svg>
  );
}
