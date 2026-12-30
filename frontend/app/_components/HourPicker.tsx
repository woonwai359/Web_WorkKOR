import { formatTime } from "./api";
import Mascot, { type Mood } from "./Mascot";
import { Sparkle } from "./Scene";

const CHOICES = [
  { hours: 1, label: "แป๊บเดียว", color: "bg-[#ffd6e5]" },
  { hours: 3, label: "สั้นๆ", color: "bg-[#ffe7c2]" },
  { hours: 6, label: "ครึ่งวัน", color: "bg-[#d5f4e4]" },
  { hours: 12, label: "ยาวๆ", color: "bg-[#d6e8ff]" },
  { hours: 24, label: "ข้ามคืน", color: "bg-[#e6dcff]" },
];

// น้องตู้เปลี่ยนท่าตามเวลาที่เลือก
function reaction(hours: number | null): [Mood, string] {
  if (hours === null) return ["think", "เลือกระยะเวลาก่อนนะครับ"];
  if (hours <= 3) return ["cheer", "แป๊บเดียว เดี๋ยวเจอกันนะ"];
  if (hours <= 12) return ["happy", "ได้เลย น้องตู้เฝ้าให้"];
  return ["sleep", "ฝากยาว น้องตู้ขอเฝ้าแบบง่วงๆ"];
}

/** เลือกจำนวนชั่วโมงฝาก 1–24 */
export default function HourPicker({ hours, price, onChange }: { hours: number | null; price: number | null; onChange: (hours: number) => void }) {
  const [mood, words] = reaction(hours);
  const fill = hours === null ? 0 : ((hours - 1) / 23) * 100;

  return (
    <fieldset className="hero relative mb-4 rounded-3xl border-2 border-dashed border-[#d9ccff] px-3 pt-3 pb-4">
      <legend className="sr-only">จะฝากกี่ชั่วโมง</legend>
      <Sparkle className="top-3 left-4 h-4 w-4 text-amber-300" />
      <Sparkle className="top-10 right-5 h-3 w-3 text-pink-300 [animation-delay:-1.2s]" />
      <p className="font-bold">จะฝากกี่ชั่วโมงดี</p>

      <div className="flex items-center justify-center gap-3">
        <span key={mood} className="pop">
          <Mascot mood={mood} className="w-20" />
        </span>
        <div key={hours} className="pop grid h-24 w-24 place-content-center rounded-full border-4 border-[#c9b6ff] bg-white shadow-[0_8px_18px_-8px_#8b7cf6]">
          <span className="text-4xl leading-none font-bold text-brand">{hours ?? "?"}</span>
          <span className="text-xs text-muted">ชั่วโมง</span>
        </div>
      </div>
      <p role="status" className="mb-2 text-sm text-muted">
        {words}
      </p>

      <input
        type="range"
        min={1}
        max={24}
        value={hours ?? 1}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label="จำนวนชั่วโมง"
        aria-valuetext={hours === null ? "ยังไม่ได้เลือก" : `${hours} ชั่วโมง`}
        className="cute-range"
        style={{ "--fill": `${fill}%` } as React.CSSProperties}
      />
      <div aria-hidden className="mb-3 flex justify-between px-2 text-xs text-muted">
        <span>1</span>
        <span>12</span>
        <span>24</span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {CHOICES.map((c) => (
          <button
            key={c.hours}
            type="button"
            aria-pressed={hours === c.hours}
            onClick={() => onChange(c.hours)}
            className={`lift flex cursor-pointer flex-col items-center rounded-2xl border-2 border-white py-1.5 text-[#3b2f63] shadow-sm active:scale-90 aria-pressed:-translate-y-1 aria-pressed:border-[#8b7cf6] aria-pressed:shadow-md ${c.color}`}
          >
            <b className="text-xl leading-none">{c.hours}</b>
            <span className="text-[11px] leading-4">{c.label}</span>
          </button>
        ))}
      </div>

      <p className="mt-3 inline-block rounded-full bg-white px-4 py-1 text-sm shadow-sm">
        {hours === null ? (
          "ยังไม่ได้เลือกระยะเวลา"
        ) : (
          <>
            ครบกำหนด <b>{formatTime(new Date(Date.now() + hours * 3600 * 1000).toISOString())}</b>
            {price === null ? "" : ` · ${price * hours} บาท`}
          </>
        )}
      </p>
    </fieldset>
  );
}
