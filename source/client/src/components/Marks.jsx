export function Lantern({ size = 28 }) {
  return (
    <svg className="lantern" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 3.2v3.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <rect x="11" y="6.6" width="10" height="2.5" rx="1" fill="currentColor" />
      <path d="M9.5 10.4h13l-1.7 13.1a5 5 0 0 1-9.6 0z" fill="currentColor" />
      <path d="M13 16.2h6" stroke="#fff8ec" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CategoryMark({ category }) {
  const letter = (category || 'L').slice(0, 1);
  return (
    <div className="mark" aria-hidden="true">
      <span>{letter}</span>
    </div>
  );
}
