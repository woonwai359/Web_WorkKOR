"use client";

import { useEffect, useState } from "react";

type Status = "available" | "reserved" | "occupied" | "out_of_service";
type Location = {
  id: number;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  lockers: { id: number; number: string; status: Status }[];
};
type User = { name: string; email: string };

const STATUS: Record<Status, { label: string; box: string }> = {
  available: { label: "ว่าง", box: "bg-emerald-100 border-emerald-500 text-emerald-800" },
  reserved: { label: "จองแล้ว", box: "bg-amber-100 border-amber-500 text-amber-800" },
  occupied: { label: "ใช้งานอยู่", box: "bg-rose-100 border-rose-500 text-rose-800" },
  out_of_service: { label: "ปิดใช้งาน", box: "bg-slate-200 border-slate-400 text-slate-600" },
};

const LOGIN_ERRORS: Record<string, string> = {
  not_configured: "ยังไม่ได้ใส่ Google Client ID/Secret ในไฟล์ backend/.env",
  failed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง",
};

function xsrfToken() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export default function Home() {
  const [locations, setLocations] = useState<Location[] | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [offline, setOffline] = useState(false);
  const [loginError, setLoginError] = useState("");

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("login_error");
    if (code) setLoginError(LOGIN_ERRORS[code] ?? LOGIN_ERRORS.failed);

    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUser(d?.user ?? null))
      .catch(() => {});

    // ชั่วคราว: ถามสถานะทุก 5 วินาที จนกว่าจะเปลี่ยนเป็น Laravel Reverb
    const load = () =>
      fetch("/api/locations")
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        })
        .then((d) => {
          setLocations(d.data);
          setOffline(false);
        })
        .catch(() => setOffline(true));
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  async function logout() {
    const r = await fetch("/api/logout", {
      method: "POST",
      headers: { "X-XSRF-TOKEN": xsrfToken(), Accept: "application/json" },
    });
    if (r.ok) setUser(null);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">ตู้ล็อกเกอร์อัจฉริยะ</h1>
          <p className="text-slate-500">ฝากของได้สูงสุด 24 ชั่วโมง คนละ 1 ช่อง</p>
        </div>
        {user ? (
          <div className="flex items-center gap-3">
            <span className="text-sm">{user.name}</span>
            <button onClick={logout} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">
              ออกจากระบบ
            </button>
          </div>
        ) : (
          <a href="/api/auth/google/redirect" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
            เข้าสู่ระบบด้วย Google
          </a>
        )}
      </header>

      {loginError && <p role="alert" className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">{loginError}</p>}
      {offline && <p role="alert" className="mt-4 rounded-lg bg-rose-100 px-4 py-3 text-sm text-rose-900">ติดต่อเซิร์ฟเวอร์ไม่ได้ กำลังลองใหม่</p>}
      {!locations && !offline && <p className="mt-8 text-slate-500">กำลังโหลด…</p>}

      {locations?.map((location) => {
        const free = location.lockers.filter((l) => l.status === "available").length;
        return (
          <section key={location.id} className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{location.name}</h2>
                <p className="text-sm text-slate-500">{location.address}</p>
                {location.latitude !== null && location.longitude !== null && (
                  <a
                    className="text-sm text-sky-700 underline"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`}
                  >
                    ดูแผนที่
                  </a>
                )}
              </div>
              <p className="text-sm font-medium">ว่าง {free} / {location.lockers.length} ช่อง</p>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {location.lockers.map((locker) => (
                <li key={locker.id} className={`rounded-xl border-2 p-4 text-center ${STATUS[locker.status].box}`}>
                  <div className="text-xl font-bold">{locker.number}</div>
                  <div className="text-sm">{STATUS[locker.status].label}</div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
