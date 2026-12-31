"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type Color = "green" | "red" | "blue" | "yellow";
type Step = { t: string; c: Color; keys?: string[]; phone?: string; open?: boolean; item?: boolean };
type Guide = { title: string; tip: string; steps: Step[] };

const COLOR: Record<Color, string> = { green: "#22c58b", red: "#ff4d6d", blue: "#3b82f6", yellow: "#ffc233" };
const KEYS = "123A456B789C*0#D".split("");
const PIN = ["1", "2", "3", "4"];

const GUIDES = {
  home: {
    title: "เริ่มต้นใช้งาน",
    tip: "ดูสีไฟก็รู้สถานะ สีเดียวกันทั้งที่ตู้และบนเว็บ",
    steps: [
      { t: "เขียว: ว่าง พร้อมใช้", c: "green", phone: "เลือกช่องสีเขียว" },
      { t: "น้ำเงิน: กำลังเลือก จองแล้ว หรือกำลังยืนยันตัวตน", c: "blue", phone: "กำลังยืนยัน" },
      { t: "แดง: มีคนใช้อยู่", c: "red", item: true, phone: "ช่องนี้ไม่ว่าง" },
      { t: "เหลือง: ประตูปิดไม่สนิท ลืมของ หรือมีปัญหาเล็กน้อย", c: "yellow", open: true, phone: "ตรวจที่ตู้" },
      { t: "แดงกะพริบและมีเสียง: ถูกงัด หรือยืนยันผิดเกินกำหนด", c: "red", item: true, phone: "แจ้งเตือน" },
    ],
  },
  register: {
    title: "ลงทะเบียนใบหน้า",
    tip: "ถอดหมวก แว่นตา และหน้ากาก แล้วหันหน้าเข้าหาแสง",
    steps: [
      { t: "กดยินยอมให้เก็บข้อมูลใบหน้า (PDPA)", c: "blue", phone: "ยินยอม" },
      { t: "มองตรงที่กล้อง", c: "blue", phone: "มองตรง" },
      { t: "หันซ้าย แล้วหันขวา", c: "blue", phone: "หันซ้าย ขวา" },
      { t: "กะพริบตา เพื่อยืนยันว่าเป็นคนจริง", c: "blue", phone: "กะพริบตา" },
    ],
  },
  deposit: {
    title: "ฝากของ",
    tip: "จองได้คนละ 1 ช่อง ฝากได้สูงสุด 24 ชั่วโมง ถ้าเกินจะเตือน และผู้ดูแลเปิดเคลียร์ได้",
    steps: [
      { t: "เข้าเว็บ หรือสแกน QR ที่ติดหน้าตู้ แล้วล็อกอิน", c: "green", phone: "ล็อกอิน" },
      { t: "เลือกสถานที่ ดูช่องว่าง แล้วเลือกช่องสีเขียว", c: "green", phone: "เลือกช่อง" },
      { t: "เลือกระยะเวลา ดูค่าบริการ (ตอนนี้ 0 บาท) แล้วตั้ง PIN 4–6 หลัก", c: "blue", phone: "ตั้ง PIN" },
      { t: "ภายใน 10 นาที ไปที่ตู้ กด {K} → PIN → #", c: "blue", keys: ["{K}", ...PIN, "#"] },
      { t: "ตู้ปลดล็อก ใส่ของ", c: "blue", keys: [], open: true, item: true },
      { t: "ปิดประตู แล้วกด * ที่ตู้", c: "red", keys: ["*"], item: true },
      { t: "ระบบตรวจประตูและน้ำหนัก ช่องเป็นสีแดง ทั้งที่ตู้และบนเว็บ", c: "red", phone: "ฝากเรียบร้อย", item: true },
      { t: "ถ้าประตูปิดไม่สนิท หรือปิดแล้วไม่มีน้ำหนัก ไฟเป็นสีเหลืองและเว็บแจ้งเตือน", c: "yellow", phone: "แจ้งเตือน", open: true },
    ],
  },
  retrieve: {
    title: "รับของ",
    tip: "ยืนยัน 2 ชั้นด้วย PIN และใบหน้า ยืนยันผิดหลายครั้งช่องจะถูกล็อก",
    steps: [
      { t: "กด PIN ที่แป้นหน้าตู้: {K} → PIN → #", c: "red", keys: ["{K}", ...PIN, "#"], item: true },
      { t: "ไฟเป็นสีน้ำเงิน แล้วสแกนใบหน้าบนมือถือ", c: "blue", phone: "สแกนหน้า", item: true },
      { t: "สแกนไม่ผ่าน ใช้รหัส OTP ทางอีเมลได้", c: "blue", phone: "กรอก OTP", item: true },
      { t: "ผ่านทั้งสองขั้น กลับมากด {K} → # ตู้เปิด", c: "blue", keys: ["{K}", "#"], item: true },
      { t: "หยิบของแล้วปิดประตู กด * ที่ตู้", c: "blue", keys: ["*"], open: true },
      { t: "ถ้ายังมีน้ำหนักเหลือ ไฟเป็นสีเหลือง และเว็บเตือนว่า “ลืมของในตู้”", c: "yellow", phone: "ลืมของในตู้", item: true },
      { t: "ถ้าไม่มีของเหลือ ช่องกลับเป็นสีเขียว ว่าง", c: "green", phone: "ช่องว่าง" },
    ],
  },
  pickup: {
    title: "รับของแทน",
    tip: "เจ้าของต้องกดอนุญาตก่อน ตู้จึงจะเปิดให้",
    steps: [
      { t: "เลือกช่อง แล้วกรอก PIN ที่เจ้าของบอก", c: "red", phone: "กรอก PIN", item: true },
      { t: "สแกนใบหน้า ระบบส่งภาพให้เจ้าของดู", c: "blue", phone: "สแกนหน้า", item: true },
      { t: "รอเจ้าของกดอนุญาต แล้วทำตามข้อความบนหน้าจอ", c: "blue", phone: "รออนุญาต", item: true },
    ],
  },
  forgot: {
    title: "ลืม PIN",
    tip: "คนอื่นตั้ง PIN แทนไม่ได้ เพราะต้องสแกนใบหน้าเจ้าของ",
    steps: [
      { t: "ตั้ง PIN ใหม่ 4–6 หลัก", c: "red", phone: "PIN ใหม่", item: true },
      { t: "สแกนใบหน้าบนมือถือเพื่อยืนยัน", c: "blue", phone: "สแกนหน้า", item: true },
      { t: "ครั้งต่อไปใช้ PIN ใหม่กดที่ตู้: {K} → PIN → #", c: "red", keys: ["{K}", ...PIN, "#"], item: true },
    ],
  },
  my: {
    title: "ตู้ของฉัน",
    tip: "หน้านี้บอกว่าตอนนี้ต้องกดอะไรที่ตู้ และเหลือเวลาเท่าไร",
    steps: [
      { t: "ดูสถานะช่อง เวลาที่เหลือ และใบเสร็จน้ำหนัก", c: "red", phone: "สถานะของฉัน", item: true },
      { t: "มีคนขอรับของแทน จะมีคำขอขึ้นให้ดู", c: "blue", phone: "มีคำขอ", item: true },
      { t: "กดอนุญาต หรือปฏิเสธ", c: "red", phone: "อนุญาต / ปฏิเสธ", item: true },
    ],
  },
} satisfies Record<string, Guide>;

const PATHS: Record<string, keyof typeof GUIDES> = {
  "/register": "register",
  "/deposit": "deposit",
  "/retrieve": "retrieve",
  "/pickup": "pickup",
  "/forgot-pin": "forgot",
  "/my": "my",
};

/** ตู้จำลองคู่กับแป้นกดหรือจอมือถือของขั้นตอนนั้น */
function Demo({ step }: { step: Step }) {
  const [pressed, setPressed] = useState(-1);

  useEffect(() => {
    setPressed(-1);
    const timers = (step.keys ?? []).map((_, i) => setTimeout(() => setPressed(i), 400 + i * 500));
    return () => timers.forEach(clearTimeout);
  }, [step]);

  const keys = step.keys;
  const screen = keys?.slice(0, pressed + 1).map((k) => (/\d/.test(k) ? "•" : k)).join("");

  return (
    <div aria-hidden className="my-3 flex min-h-52 items-center justify-center gap-4 rounded-2xl bg-tint p-3">
      <div className="relative h-36 w-28 [perspective:500px]">
        <div className="absolute inset-0 rounded-xl border-[3px] border-[#3b2f63] bg-[#4a3f75]">
          <span className={`absolute bottom-3 left-1/2 -ml-5 h-9 w-10 rounded-md border-2 border-[#3b2f63] bg-[#ff9fbd] transition-all duration-500 ${step.item ? "" : "translate-x-10 scale-50 opacity-0"}`} />
        </div>
        <div className={`absolute inset-0 origin-left rounded-xl border-[3px] border-[#3b2f63] bg-gradient-to-br from-[#d9ccff] to-[#bcd8ff] transition-transform duration-700 motion-reduce:transition-none ${step.open ? "[transform:rotateY(-112deg)]" : ""}`}>
          <span className="absolute top-3 left-1/2 -ml-2 h-4 w-4 rounded-full" style={{ background: COLOR[step.c], boxShadow: `0 0 12px 3px ${COLOR[step.c]}` }} />
          <span className="absolute top-1/2 right-2.5 h-2.5 w-2.5 rounded-full bg-[#3b2f63]" />
        </div>
      </div>
      {keys ? (
        <div className="grid grid-cols-4 gap-1 text-[#3b2f63]">
          <span className="col-span-4 h-8 rounded-lg bg-[#20304f] text-center leading-8 font-bold tracking-widest text-[#8ff0c8]">{screen}</span>
          {KEYS.map((k) => (
            <span key={k} className={`grid h-8 w-8 place-items-center rounded-lg text-sm font-bold transition ${keys[pressed] === k ? "scale-125 bg-[#8b7cf6] text-white shadow-lg" : "bg-white shadow-[0_3px_0_#d9d2f0]"}`}>
              {k}
            </span>
          ))}
        </div>
      ) : (
        <div className="flex h-40 w-28 items-center justify-center rounded-2xl border-4 border-[#3b2f63] bg-white p-1 text-center text-sm font-bold text-[#3b2f63]">{step.phone}</div>
      )}
    </div>
  );
}

const CABINETS = [
  ["A", "T1"],
  ["B", "T2"],
  ["C", "T3"],
];

function Panel({ guide }: { guide: Guide }) {
  const [at, setAt] = useState(0);
  const [cabinet, setCabinet] = useState("A");
  const fill = (text: string) => text.replaceAll("{K}", cabinet);
  const usesKeypad = guide.steps.some((s) => s.keys?.includes("{K}"));
  // สร้างใหม่เฉพาะตอนเปลี่ยนขั้นหรือเปลี่ยนตู้ ภาพกดปุ่มจะได้ไม่เริ่มใหม่เอง
  const current = useMemo(() => ({ ...guide.steps[at], keys: guide.steps[at].keys?.map((k) => k.replaceAll("{K}", cabinet)) }), [guide, at, cabinet]);
  const move = (d: number) => setAt((n) => (n + d + guide.steps.length) % guide.steps.length);

  return (
    <>
      {usesKeypad && (
        <div className="mt-3 flex items-center gap-2" role="group" aria-label="เลือกตู้ของคุณ">
          <span className="text-sm font-bold">ตู้ของคุณ</span>
          {CABINETS.map(([key, locker]) => (
            <button key={key} type="button" aria-pressed={cabinet === key} onClick={() => setCabinet(key)} className="btn-soft !min-h-9 flex-1 !px-2 text-sm aria-pressed:!bg-brand aria-pressed:!text-white">
              {key} ({locker})
            </button>
          ))}
        </div>
      )}
      <Demo step={current} />
      <ol className="space-y-1">
        {guide.steps.map((s, i) => (
          <li key={s.t}>
            <button type="button" aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)} className="flex w-full cursor-pointer items-start gap-2 rounded-xl px-2 py-1 text-left text-sm aria-[current=step]:bg-tint">
              <b className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${i === at ? "bg-brand text-white" : "bg-tint"}`}>{i + 1}</b>
              {fill(s.t)}
            </button>
          </li>
        ))}
      </ol>
      <p className="my-2 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900">{guide.tip}</p>
      <div className="flex gap-2">
        <button type="button" className="btn-soft flex-1" onClick={() => move(-1)}>
          ย้อน
        </button>
        <button type="button" className="btn flex-1" onClick={() => move(1)}>
          ถัดไป
        </button>
      </div>
    </>
  );
}

/** ปุ่ม ? มุมขวาล่าง เปิดวิธีใช้ของหน้าที่กำลังอยู่ */
export default function HelpButton() {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);

  // เข้าหน้าใหม่ให้บอกว่าวิธีใช้อยู่ตรงไหน แล้วหายเองใน 6 วินาที
  useEffect(() => {
    setHint(true);
    const timer = setTimeout(() => setHint(false), 6000);
    return () => clearTimeout(timer);
  }, [path]);

  useEffect(() => dialog.current?.close(), [path]);

  // แอดมินและหน้าพิมพ์ QR ไม่ต้องมีวิธีใช้ตู้
  if (path.startsWith("/admin") || path.startsWith("/qr")) return null;
  const guide: Guide = GUIDES[PATHS[path] ?? "home"];

  function show() {
    setHint(false);
    setOpen(true);
    dialog.current?.showModal();
  }

  return (
    <>
      {hint && (
        <button
          type="button"
          onClick={show}
          className="pop fixed right-4 bottom-41 z-10 cursor-pointer rounded-2xl border border-line bg-white px-4 py-2 text-sm font-bold whitespace-nowrap shadow-lg lg:bottom-23"
        >
          วิธีใช้หน้านี้อยู่ตรงนี้นะ
          <span aria-hidden className="absolute right-6 -bottom-1.5 h-3 w-3 rotate-45 border-r border-b border-line bg-white" />
        </button>
      )}
      <button
        type="button"
        aria-label="วิธีใช้หน้านี้"
        onClick={show}
        className="fixed right-3 bottom-24 z-10 cursor-pointer rounded-3xl transition hover:scale-110 hover:-rotate-6 active:scale-95 lg:bottom-6"
      >
        {/* น้องแม่กุญแจถือป้ายคำถาม */}
        <svg viewBox="0 0 72 76" aria-hidden className="float h-18 w-17 drop-shadow-lg">
          <path d="M20 36v-9a14 14 0 0 1 28 0v9" fill="none" stroke="#3b2f63" strokeWidth="10" strokeLinecap="round" />
          <path d="M20 36v-9a14 14 0 0 1 28 0v9" fill="none" stroke="#c9b6ff" strokeWidth="5" strokeLinecap="round" />
          <rect x="7" y="32" width="54" height="42" rx="19" fill="#ffc4d8" stroke="#3b2f63" strokeWidth="3" />
          <circle cx="24" cy="50" r="3.6" fill="#3b2f63" />
          <circle cx="44" cy="50" r="3.6" fill="#3b2f63" />
          <circle cx="25.3" cy="48.7" r="1.2" fill="#fff" />
          <circle cx="45.3" cy="48.7" r="1.2" fill="#fff" />
          <ellipse cx="18" cy="59" rx="4.5" ry="2.8" fill="#ff8fb3" />
          <ellipse cx="50" cy="59" rx="4.5" ry="2.8" fill="#ff8fb3" />
          <path d="M28 58q6 7 12 0" fill="none" stroke="#3b2f63" strokeWidth="3" strokeLinecap="round" />
          <circle cx="57" cy="17" r="13" fill="#ffe27a" stroke="#3b2f63" strokeWidth="3" />
          <text x="57" y="24" textAnchor="middle" fontSize="21" fontWeight="700" fill="#3b2f63">
            ?
          </text>
        </svg>
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        aria-label={`วิธีใช้: ${guide.title}`}
        className="m-auto mb-0 max-h-[92vh] w-full max-w-md rounded-t-3xl bg-white p-0 text-ink backdrop:bg-black/40 sm:mb-auto sm:rounded-3xl"
      >
        <div className="p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold">วิธีใช้: {guide.title}</h2>
            <button type="button" className="btn-soft !min-h-9 !px-3" onClick={() => dialog.current?.close()}>
              ปิด
            </button>
          </div>
          {open && <Panel key={path} guide={guide} />}
        </div>
      </dialog>
    </>
  );
}
