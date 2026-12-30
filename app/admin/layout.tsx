"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api, DEMO, useApi, type User } from "../_components/api";
import Avatar from "../_components/Avatar";
import { Icon, type IconName } from "../_components/icons";
import Logo from "../_components/Logo";
import PasswordInput from "../_components/PasswordInput";
import { Sparkle } from "../_components/Scene";
import ThemeToggle from "../_components/ThemeToggle";
import { Loading, Notice } from "../_components/ui";
import { DemoLogin } from "../_demo/Demo";

const MENU: { href: string; icon: IconName; label: string; color: string }[] = [
  { href: "/admin", icon: "home", label: "ภาพรวม", color: "from-[#ffc4d8] to-[#ff9fbd]" },
  { href: "/admin/lockers", icon: "lock", label: "ช่องตู้", color: "from-[#d9ccff] to-[#b9a4ff]" },
  { href: "/admin/alerts", icon: "bell", label: "แจ้งเตือน", color: "from-[#ffe39a] to-[#ffc857]" },
  { href: "/admin/history", icon: "clock", label: "ประวัติ", color: "from-[#bcd8ff] to-[#8fbcff]" },
  { href: "/admin/locations", icon: "pin", label: "จุดตั้งตู้", color: "from-[#bff0d8] to-[#86dfb8]" },
  { href: "/admin/users", icon: "user", label: "ผู้ใช้", color: "from-[#ffd3bd] to-[#ffb193]" },
];

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/login", "POST", { email, password });
      window.location.reload();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <div className="card rise space-y-3 text-center">
        <Logo className="mx-auto h-20 w-20" />
        <h1 className="text-2xl font-bold">ระบบผู้ดูแล</h1>
        <p className="text-sm text-muted">สำหรับผู้ดูแลตู้เท่านั้น</p>
        <Notice text={error} />
        <form onSubmit={submit} className="space-y-3 text-left">
          <label className="block text-sm font-bold">
            อีเมล
            <input className="field mt-1 font-normal" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-sm font-bold">
            รหัสผ่าน
            <PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn w-full" disabled={busy}>
            เข้าสู่ระบบผู้ดูแล
          </button>
        </form>
        {DEMO ? (
          <DemoLogin admin />
        ) : (
          <a href="/api/auth/google/redirect?next=admin" className="btn-soft w-full">
            เข้าสู่ระบบด้วย Google
          </a>
        )}
        <Link href="/" className="block text-sm font-bold text-brand underline">
          กลับหน้าผู้ใช้
        </Link>
      </div>
    </div>
  );
}

function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  const path = usePathname();
  const { data } = useApi<{ alerts: { resolved: boolean }[] }>("/admin/overview", 10000);
  const waiting = data?.alerts.filter((a) => !a.resolved).length ?? 0;

  async function logout() {
    await api("/logout", "POST");
    window.location.href = "/admin";
  }

  return (
    <div className="min-h-full lg:flex">
      {/* แถบเครื่องมือ: จอคอมอยู่ด้านข้าง จอเล็กอยู่ด้านบน */}
      <aside className="sticky top-0 z-10 p-2 lg:h-screen lg:w-72 lg:shrink-0 lg:p-3">
        <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-[0_14px_36px_-18px_rgb(139_124_246/0.55)]">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#ffb3cb] via-[#c9b6ff] to-[#9fd4ff] px-4 py-3 text-[#2d2352]">
            <Sparkle className="top-3 right-4 h-4 w-4 text-white" />
            <Sparkle className="bottom-3 left-5 hidden h-3 w-3 text-white [animation-delay:-1.4s] lg:block" />
            <div className="flex items-center gap-3">
              <span className="float">
                <Logo className="h-11 w-11 drop-shadow-md" />
              </span>
              <span>
                <b className="block text-lg leading-tight">Smart Locker</b>
                <span className="inline-block rounded-full bg-white/70 px-3 text-xs font-bold">ศูนย์ควบคุมผู้ดูแล</span>
              </span>
              <span className="mr-6 ml-auto lg:hidden">
                <ThemeToggle />
              </span>
            </div>
          </div>

          <nav aria-label="เมนูผู้ดูแล" className="grid grid-cols-6 gap-1 p-2 lg:flex lg:flex-1 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:p-2">
            {MENU.map((m, i) => {
              const active = path === m.href;
              const badge = m.href === "/admin/alerts" && waiting > 0;
              return (
                <Link
                  key={m.href}
                  href={m.href}
                  aria-current={active ? "page" : undefined}
                  style={{ animationDelay: `${i * 60}ms` }}
                  className={`rise group relative flex flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center text-xs font-bold transition lg:flex-row lg:gap-3 lg:px-2 lg:py-1 lg:text-left lg:text-base ${active ? "bg-tint text-brand shadow-sm" : "text-muted hover:bg-tint/60 lg:hover:translate-x-1"}`}
                >
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-[#3b2f63] shadow-sm transition group-hover:-rotate-6 lg:h-8 lg:w-8 ${m.color} ${active ? "scale-110" : ""}`}>
                    <Icon name={m.icon} className={`h-5 w-5 ${badge ? "ring-bell" : ""}`} />
                  </span>
                  <span className="leading-tight">{m.label}</span>
                  {badge && (
                    <span className="pop absolute top-0 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-xs text-white lg:static lg:ml-auto">
                      <span className="sr-only">ค้างอยู่ </span>
                      {waiting}
                    </span>
                  )}
                  {active && !badge && <span aria-hidden className="pop ml-auto hidden h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#ff9fbd] to-[#8b7cf6] lg:block" />}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-line p-2">
            <div className="flex items-center gap-2 lg:mb-1.5 lg:rounded-2xl lg:bg-tint lg:p-1.5">
              <Avatar value={user.avatar} className="h-9 w-9" />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm leading-tight">{user.name}</b>
                <span className="flex items-center gap-1 text-xs text-muted">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  ผู้ดูแลระบบ
                </span>
              </span>
              <span className="hidden lg:block">
                <ThemeToggle />
              </span>
              <Link href="/" className="btn-soft !min-h-9 !px-3 text-xs lg:hidden">
                หน้าผู้ใช้
              </Link>
              <button onClick={logout} className="btn-soft !min-h-9 !px-3 text-xs !text-rose-600 lg:hidden">
                ออก
              </button>
            </div>
            <div className="hidden grid-cols-2 gap-2 lg:grid">
              <Link href="/" className="btn-soft !min-h-9 !px-2 text-sm">
                <Icon name="home" className="h-4 w-4" />
                หน้าผู้ใช้
              </Link>
              <button onClick={logout} className="btn-soft !min-h-9 !px-2 text-sm !text-rose-600">
                <Icon name="open" className="h-4 w-4" />
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main key={path} className="rise min-w-0 flex-1 p-4 lg:p-6">
        {children}
      </main>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data, error } = useApi<{ user: User | null }>("/me");

  return (
    // คลุมทั้งจอ แยกจากหน้าเว็บของผู้ใช้
    <div className="fixed inset-0 z-30 overflow-y-auto bg-page">
      {!data ? (
        <div className="mx-auto max-w-sm p-8">{error ? <Notice text={error} /> : <Loading />}</div>
      ) : !data.user ? (
        <Login />
      ) : data.user.role !== "admin" ? (
        <div className="card mx-auto mt-16 max-w-sm text-center">
          <p className="mb-1 font-bold">บัญชีนี้ไม่ใช่ผู้ดูแล</p>
          <p className="mb-4 text-sm break-all text-muted">{data.user.email}</p>
          <Link href="/" className="btn">
            กลับหน้าผู้ใช้
          </Link>
        </div>
      ) : (
        <Shell user={data.user}>{children}</Shell>
      )}
    </div>
  );
}
