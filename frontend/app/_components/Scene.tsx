import { Icon, type IconName } from "./icons";
import { TalkingMascot } from "./Mascot";

const INK = "#1f2a3d";

// สีประตูตู้ในฉาก: ฟ้า ชมพู เหลือง มิ้นต์
const DOORS = ["#cfe0f5", "#fbd5e0", "#fdebb3", "#cdeedd", "#fdebb3", "#cfe0f5", "#cdeedd", "#fbd5e0"];

function LockerWall() {
  return (
    <svg viewBox="0 0 360 250" className="w-full" aria-hidden>
      <rect x="18" y="20" width="324" height="208" rx="18" fill="#fff" stroke={INK} strokeWidth="3" />
      {DOORS.map((color, i) => {
        const x = 30 + (i % 4) * 77;
        const y = 32 + Math.floor(i / 4) * 94;
        return (
          <g key={i}>
            <rect x={x} y={y} width="69" height="86" rx="9" fill={color} stroke={INK} strokeWidth="2" />
            <path d={`M${x + 14} ${y + 14}h41M${x + 14} ${y + 21}h41`} stroke={INK} strokeWidth="2" strokeLinecap="round" opacity="0.35" />
            <circle cx={x + 57} cy={y + 46} r="4" fill={INK} />
          </g>
        );
      })}
      {/* ช่องที่เปิดอยู่ มีกล่องของขวัญ */}
      <rect x="261" y="32" width="69" height="86" rx="9" fill="#33415c" stroke={INK} strokeWidth="2" />
      <rect x="276" y="84" width="40" height="30" rx="4" fill="#f9a8c0" stroke={INK} strokeWidth="2" />
      <path d="M296 84v30M276 95h40" stroke="#fff" strokeWidth="4" />
      <path d="M296 84c-14-16-24 0 0 0c14-16 24 0 0 0" fill="#fcd34d" stroke={INK} strokeWidth="2" />
      {/* ต้นไม้ */}
      <path d="M20 205c-22-8-22-34-4-38c-2 16 6 22 8 34c2-24 14-30 24-30c0 22-10 34-24 36" fill="#86d3a8" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 205h32l-5 27H13z" fill="#e9a77d" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M0 233h360" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity="0.25" />
    </svg>
  );
}

function Chip({ icon, text, className }: { icon: IconName; text: string; className: string }) {
  return (
    <span className={`float absolute flex items-center whitespace-nowrap gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-brand shadow-md ${className}`}>
      <Icon name={icon} className="h-4 w-4" />
      {text}
    </span>
  );
}

export default function Scene() {
  return (
    <div className="relative mx-auto w-full max-w-sm pt-16 pb-6">
      <LockerWall />
      {/* คำพูดอยู่บนสุด น้องตู้ยืนมุมขวาล่าง จะได้ไม่บังภาพ */}
      <TalkingMascot className="w-28" layout="absolute inset-0 items-end" />
      <Chip icon="keypad" text="PIN 4–6 หลัก" className="bottom-0 left-2" />
      <Chip icon="face" text="สแกนใบหน้า" className="bottom-0 left-36 [animation-delay:-1.6s]" />
    </div>
  );
}

export function Sparkle({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`twinkle pointer-events-none absolute ${className}`} aria-hidden>
      <path d="M12 0c1.5 7 5 10.500 12 12c-7 1.5-10.500 5-12 12c-1.500-7-5-10.500-12-12c7-1.500 10.500-5 12-12z" fill="currentColor" />
    </svg>
  );
}
