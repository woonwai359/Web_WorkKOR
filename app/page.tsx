"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApi } from "./_components/api";
import { useLive } from "./_components/live";
import { Icon, type IconName } from "./_components/icons";
import Mascot from "./_components/Mascot";
import { Sparkle } from "./_components/Scene";
import HeroScene from "./_components/HeroScene";
import { Reveal } from "./_components/Motion";
import LightDemo from "./_components/LightDemo";
import RocketRefresh from "./_components/RocketRefresh";
import { Led, LIGHT, Loading, Notice, type Location } from "./_components/ui";

const LOGIN_ERRORS: Record<string, string> = {
  failed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง",
};

const FAQ = [
  ["ต้องติดตั้งแอปไหม", "ไม่ต้อง ใช้ผ่านเว็บบนมือถือหรือคอมพิวเตอร์ได้เลย"],
  ["ลืม PIN ทำอย่างไร", "เข้าสู่ระบบแล้วสแกนใบหน้า เพื่อตั้ง PIN ใหม่"],
  ["ให้เพื่อนรับของแทนได้ไหม", "ได้ เพื่อนกรอก PIN ของช่อง แล้วเจ้าของกดอนุญาตบนเว็บ"],
  ["ระบบเก็บรูปใบหน้าไว้ไหม", "ไม่เก็บรูปตอนลงทะเบียน เก็บเป็นตัวเลขแบบเข้ารหัส และลบเองได้"],
];

const STEPS: [IconName, string, string][] = [
  ["face", "ลงทะเบียนใบหน้า", "ทำครั้งเดียว ผ่านกล้องของอุปกรณ์"],
  ["box", "จองช่องและตั้ง PIN", "แล้วไปกด PIN ที่ตู้ภายใน 10 นาที"],
  ["shield", "รับของอย่างปลอดภัย", "กด PIN ที่ตู้ แล้วสแกนหน้าบนมือถือ"],
];

export default function Home() {
  const { data, error, reload } = useApi<{ data: Location[] }>("/locations", 5000);
  const live = useLive();
  const [loginError, setLoginError] = useState("");

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("login_error");
    if (code) setLoginError(LOGIN_ERRORS[code] ?? LOGIN_ERRORS.failed);
  }, []);

  return (
    <div className="space-y-8">
      <div className="!mb-0">
        <RocketRefresh onRefresh={reload} />
      </div>
      <Notice text={loginError} />

      <section className="hero relative overflow-hidden rounded-3xl border border-line px-5 pt-8 pb-4 text-center md:px-8">
        <Sparkle className="top-5 left-5 h-5 w-5 text-amber-300" />
        <Sparkle className="top-16 right-6 h-3.5 w-3.5 text-pink-300 [animation-delay:-1s]" />
        <div className="grid items-center gap-4 md:grid-cols-2 md:text-left">
          <div>
            <h1 className="text-3xl leading-tight font-bold md:text-4xl">
              ระบบตู้ฝากของ
              <br />
              <span className="marker text-brand">อัจฉริยะ</span>
            </h1>
            <p className="mt-3 text-muted">ฝากของสำคัญอย่างมั่นใจ เปิดได้เฉพาะคุณ ด้วยรหัส PIN และการจดจำใบหน้า</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
              <Link href="/deposit" className="btn">
                <Icon name="box" />
                ฝากของ
              </Link>
              <Link href="/retrieve" className="btn-soft">
                <Icon name="open" />
                รับของ
              </Link>
            </div>
            {data && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1 text-sm shadow-sm">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" />
                ตอนนี้ว่าง {data.data.reduce((n, l) => n + l.lockers.filter((k) => k.light === "green").length, 0)} ช่อง
              </p>
            )}
          </div>
          <HeroScene lights={data?.data.flatMap((l) => l.lockers.map((k) => k.light)).slice(0, 8) ?? []} />
        </div>
      </section>

      <Reveal>
        <section aria-labelledby="live">
          <h2 id="live" className="heading text-xl font-bold">
            สถานะตู้ปัจจุบัน
          </h2>
          <p className="mb-3 flex flex-wrap items-center gap-x-3 text-sm text-muted">
            กดช่องสีเขียวเพื่อไปฝากของได้เลย
            <span className="inline-flex items-center gap-2 font-bold">
              <Led light={live ? "green" : "off"} className="h-2 w-2" />
              {live ? "เรียลไทม์" : "กำลังเชื่อมต่อเรียลไทม์…"}
            </span>
          </p>
          <Notice text={error} />
          {!data && !error && <Loading />}
          <div className="grid items-start gap-4 md:grid-cols-2">
            {data?.data.map((location) => (
              <div key={location.id} className="card lift">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{location.name}</h3>
                    <p className="flex items-center gap-1 text-sm text-muted">
                      <Icon name="pin" className="h-4 w-4" />
                      {location.address}
                    </p>
                    {location.latitude !== null && location.longitude !== null && (
                      <a className="text-sm text-brand underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`}>
                        ดูแผนที่
                      </a>
                    )}
                  </div>
                  <p className="shrink-0 rounded-lg bg-tint px-3 py-1 text-sm font-bold text-brand">
                    ว่าง {location.lockers.filter((l) => l.light === "green").length}/{location.lockers.length}
                  </p>
                </div>
                {location.latitude !== null && location.longitude !== null && (
                  <iframe
                    title={`แผนที่ ${location.name}`}
                    loading="lazy"
                    className="mt-3 h-40 w-full rounded-lg border border-line"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${location.longitude - 0.003},${location.latitude - 0.002},${location.longitude + 0.003},${location.latitude + 0.002}&layer=mapnik&marker=${location.latitude},${location.longitude}`}
                  />
                )}
                {location.lockers.some((l) => l.online) && (
                  <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 text-xs font-bold text-emerald-800">
                    <Led light="green" className="h-2 w-2" />
                    สถานะสดจากตู้
                  </p>
                )}
                <ul className="mt-3 grid grid-cols-4 gap-2">
                  {location.lockers.map((locker, i) => {
                    const free = locker.light === "green";
                    const box = `block rounded-lg border py-2 text-center ${LIGHT[locker.light].box}`;
                    const content = (
                      <>
                        <Led light={locker.light} />
                        <b className="block">{locker.number}</b>
                        <span className="block text-xs">{LIGHT[locker.light].label}</span>
                        {locker.has_item !== null && <span className="block text-xs opacity-80">{locker.has_item ? "มีของในตู้" : "ตู้เปล่า"}</span>}
                      </>
                    );
                    return (
                      <li key={locker.id} className="pop" style={{ animationDelay: `${i * 40}ms`, gridRow: locker.shelf, gridColumn: locker.slot }}>
                        {free ? (
                          <Link href={`/deposit?locker=${locker.id}`} className={`lift ${box}`} aria-label={`ฝากของ ช่อง ${locker.number} ว่าง`}>
                            {content}
                          </Link>
                        ) : (
                          <span className={box}>{content}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <h2 className="heading mb-4 text-xl font-bold">ขั้นตอนการใช้งาน</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map(([icon, title, text], i) => (
              <li key={title} className="card lift rise relative pt-8 text-center" style={{ animationDelay: `${i * 120}ms` }}>
                <span className="absolute -top-4 left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border-4 border-page bg-brand text-sm font-bold text-white">{i + 1}</span>
                <span className={`mx-auto mb-2 grid h-16 w-16 place-items-center rounded-2xl text-brand ${["bg-sky-100", "bg-amber-100", "bg-emerald-100"][i]}`}>
                  <Icon name={icon} className="h-9 w-9" />
                </span>
                <h3 className="font-bold">{title}</h3>
                <p className="text-sm text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>

      <Reveal>
        <LightDemo />
      </Reveal>

      <Reveal>
        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold">คำถามที่พบบ่อย</h2>
            <Mascot mood="think" className="w-20" />
          </div>
          {FAQ.map(([question, answer]) => (
            <details key={question} className="group border-t border-line py-2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold">
                {question}
                <span className="text-brand transition group-open:rotate-45">+</span>
              </summary>
              <p className="pop pt-1 text-sm text-muted">{answer}</p>
            </details>
          ))}
        </section>
      </Reveal>

      <footer className="border-t border-line pt-4 text-center text-sm text-muted">ค่าบริการ 0 บาท · ฝากได้สูงสุด 24 ชั่วโมง · คนละ 1 ช่อง</footer>
    </div>
  );
}
