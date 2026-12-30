"use client";

import { useState } from "react";
import Mascot, { type Mood } from "./Mascot";
import { Led, LIGHT, type Light } from "./ui";

const SHOWN: Light[] = ["green", "red", "blue", "yellow", "alarm"];
const MOOD: Record<Light, Mood> = { green: "cheer", red: "happy", blue: "think", yellow: "think", alarm: "think", off: "sleep" };

// เสียงเตือนตัวอย่าง สร้างในเบราว์เซอร์ ดังเฉพาะตอนผู้ใช้กดฟัง
function beep() {
  const audio = new AudioContext();
  [0, 0.25, 0.5].forEach((at) => {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "square";
    tone.frequency.value = 880;
    volume.gain.value = 0.06;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + at);
    tone.stop(audio.currentTime + at + 0.15);
  });
  setTimeout(() => audio.close(), 1200);
}

/** ความหมายของสีไฟ: กดแต่ละสีเพื่อดูตู้จำลอง */
export default function LightDemo() {
  const [light, setLight] = useState<Light>("green");

  return (
    <section className="card">
      <h2 className="heading text-xl font-bold">ความหมายของสีไฟที่ตู้</h2>
      <p className="mb-4 text-sm text-muted">กดที่สีเพื่อดูว่าตู้จะแสดงอย่างไร</p>
      <div className="grid items-center gap-5 md:grid-cols-[1fr_2fr]">
        <div key={light} className={`pop mx-auto w-44 rounded-2xl border-4 p-3 text-center ${LIGHT[light].box}`}>
          <Led light={light} className="h-5 w-5" />
          <Mascot mood={MOOD[light]} className="mx-auto w-28" />
          <p className="font-bold">{LIGHT[light].label}</p>
          {light === "alarm" && (
            <button type="button" onClick={beep} className="btn-soft mt-2 text-sm">
              ฟังเสียงตัวอย่าง
            </button>
          )}
        </div>
        <ul className="space-y-2">
          {SHOWN.map((key) => (
            <li key={key}>
              <button type="button" aria-pressed={light === key} onClick={() => setLight(key)} className="lift flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-left text-sm aria-pressed:border-brand aria-pressed:bg-tint">
                <Led light={key} className="h-4 w-4" />
                <b className="shrink-0">{LIGHT[key].name}</b>
                <span className="text-muted">{LIGHT[key].meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
