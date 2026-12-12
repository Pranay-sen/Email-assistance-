export function HawkMark() {
  return (
    <svg viewBox="0 0 48 48" width="36" height="36" fill="none" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="12" fill="currentColor" />
      <path d="M8 14h32v2L24 27 8 16zm0 5 16 11 16-11v16H8z" fill="#fff" />
    </svg>
  );
}

export default function Brand({ compact = false }) {
  return <span className="hawk-brand" aria-label="Mail"><HawkMark />{!compact && <span>Mail</span>}</span>;
}
