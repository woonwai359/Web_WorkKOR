import Mascot from "./Mascot";
import { DoorShow } from "./Motion";

const COLORS = ["#ff9fbd", "#c9b6ff", "#9fd4ff", "#ffd86b", "#7fe0b8"];

/**
 * หน้าสำเร็จ: วงกลมหมุน → เครื่องหมายถูกเด้ง → วงแหวนและประกายระเบิด → ใบสรุป
 * จังหวะทั้งหมดอยู่ใน globals.css (.ok-*)
 */
export default function Success({
  processing,
  title,
  text,
  rows = [],
  door,
  children,
}: {
  processing: string;
  title: string;
  text?: string;
  rows?: [string, string][];
  door?: "in" | "out";
  children?: React.ReactNode;
}) {
  return (
    <div className="text-center">
      <div className="relative mx-auto mt-6 mb-4 h-28 w-28">
        <svg viewBox="0 0 64 64" aria-hidden className="ok-loader absolute inset-0">
          <circle cx="32" cy="32" r="28" fill="none" stroke="#f1ecff" strokeWidth="5" />
          <circle className="ok-spin" cx="32" cy="32" r="28" fill="none" stroke="#c9b6ff" strokeWidth="5" strokeLinecap="round" pathLength="100" strokeDasharray="30 100" />
        </svg>
        <span aria-hidden className="ok-ring" />
        <span aria-hidden className="ok-ring [--delay:1.45s] [--size:2.3]" />
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} aria-hidden className="ok-tick" style={{ "--angle": `${(i * 360) / 14}deg`, background: COLORS[i % COLORS.length] } as React.CSSProperties} />
        ))}
        <div className="ok-disc absolute inset-0 grid place-items-center rounded-full bg-gradient-to-br from-[#a7efd0] via-[#7fe0b8] to-[#9fd4ff] shadow-[0_14px_30px_-10px_#4fc99a]">
          <svg viewBox="0 0 24 24" aria-hidden className="h-16 w-16">
            <path className="ok-check" pathLength="1" d="M5.5 12.5l4.3 4.3L18.5 8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {/* น้องตู้โผล่มาดีใจด้วย */}
        <div className="ok-up absolute -right-12 -bottom-3 [--delay:1.6s]">
          <Mascot mood="cheer" className="w-16" />
        </div>
      </div>

      <div className="relative min-h-9">
        <p aria-hidden className="ok-before absolute inset-x-0 text-muted">
          {processing}
        </p>
        <h2 role="status" className="ok-up text-2xl font-bold text-emerald-700 [--delay:1.35s]">
          {title}
        </h2>
      </div>
      {text && <p className="ok-up mt-1 text-muted [--delay:1.6s]">{text}</p>}

      {door && (
        <div className="ok-up [--delay:1.7s]">
          <DoorShow mode={door} />
        </div>
      )}

      {rows.length > 0 && (
        <dl className="ok-up mt-4 rounded-2xl border-2 border-dashed border-[#d9ccff] bg-[#faf8ff] px-4 py-2 text-left text-sm [--delay:1.9s]">
          {rows.map(([label, value], i) => (
            <div key={label} className="ok-up flex justify-between gap-4 py-1" style={{ "--delay": `${2 + i * 0.1}s` } as React.CSSProperties}>
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {children && <div className="ok-up mt-5 flex flex-wrap justify-center gap-3 [--delay:2.4s]">{children}</div>}
    </div>
  );
}
