export const AVATAR_COLORS = ["#ffc4d8", "#d9ccff", "#bcd8ff", "#bff0d8", "#ffe6a3", "#ffd3bd"];

/** รูปโปรไฟล์: น้องหน้ายิ้มที่เลือกเอง (cute:1–6) หรือรูปจาก Google ถ้าไม่มีใช้น้องสีแรก */
export default function Avatar({ value, className = "h-9 w-9" }: { value: string | null; className?: string }) {
  if (value?.startsWith("http")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={value} alt="" referrerPolicy="no-referrer" className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  const n = Number(value?.split(":")[1] ?? 1) - 1;

  return (
    <svg viewBox="0 0 48 48" aria-hidden className={`shrink-0 ${className}`}>
      {/* หูต่างกันในแต่ละแบบ */}
      {n % 3 === 0 && <path d="M9 18L11 4l12 8zM39 18L37 4l-12 8z" fill={AVATAR_COLORS[n]} stroke="#3b2f63" strokeWidth="2" strokeLinejoin="round" />}
      {n % 3 === 1 && (
        <g fill={AVATAR_COLORS[n]} stroke="#3b2f63" strokeWidth="2">
          <circle cx="12" cy="12" r="7" />
          <circle cx="36" cy="12" r="7" />
        </g>
      )}
      {n % 3 === 2 && (
        <g fill={AVATAR_COLORS[n]} stroke="#3b2f63" strokeWidth="2">
          <ellipse cx="16" cy="10" rx="5" ry="10" />
          <ellipse cx="32" cy="10" rx="5" ry="10" />
        </g>
      )}
      <circle cx="24" cy="28" r="18" fill={AVATAR_COLORS[n] ?? AVATAR_COLORS[0]} stroke="#3b2f63" strokeWidth="2" />
      <circle cx="17" cy="26" r="2.6" fill="#3b2f63" />
      <circle cx="31" cy="26" r="2.6" fill="#3b2f63" />
      <ellipse cx="13" cy="32" rx="3.5" ry="2" fill="#ff8fb3" />
      <ellipse cx="35" cy="32" rx="3.5" ry="2" fill="#ff8fb3" />
      <path d="M20 32q4 4 8 0" fill="none" stroke="#3b2f63" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
