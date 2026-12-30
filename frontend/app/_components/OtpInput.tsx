/** ช่องกรอกรหัส OTP 6 หลัก */
export default function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className="field text-center text-2xl font-bold tracking-[0.5em]"
      aria-label="รหัส OTP 6 หลัก"
      placeholder="------"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      required
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
    />
  );
}
