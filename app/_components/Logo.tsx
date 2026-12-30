const INK = "#3b2f63";

/** น้องแม่กุญแจ: โลโก้ของ Smart Locker */
export function Lock() {
  return (
    <g>
      <path d="M22 29v-6a10 10 0 0 1 20 0v6" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M22 29v-6a10 10 0 0 1 20 0v6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <rect x="13" y="27" width="38" height="29" rx="12" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <circle cx="24" cy="40" r="2.8" fill={INK} />
      <circle cx="40" cy="40" r="2.8" fill={INK} />
      <circle cx="25" cy="39" r="1" fill="#fff" />
      <circle cx="41" cy="39" r="1" fill="#fff" />
      <ellipse cx="19.500" cy="45.500" rx="3.2" ry="2" fill="#ff9fbd" />
      <ellipse cx="44.500" cy="45.500" rx="3.2" ry="2" fill="#ff9fbd" />
      <path d="M28.500 45q3.500 4 7 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M51 10c.8 3.6 2.4 5.200 6 6-3.600.8-5.200 2.400-6 6-.8-3.600-2.400-5.200-6-6 3.600-.8 5.200-2.400 6-6z" fill="#ffe27a" />
      <circle cx="12" cy="17" r="2" fill="#fff" />
    </g>
  );
}

export default function Logo({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb3cb" />
          <stop offset="0.55" stopColor="#c9b6ff" />
          <stop offset="1" stopColor="#9fd4ff" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="19" fill="url(#logo-bg)" />
      <Lock />
    </svg>
  );
}
