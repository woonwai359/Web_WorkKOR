"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, useApi, type MyData, type User } from "./api";
import Bell from "./Bell";
import { Icon, type IconName } from "./icons";
import TabBar from "./TabBar";
import Logo from "./Logo";
import Avatar from "./Avatar";
import ThemeToggle from "./ThemeToggle";

const NAV: { href: string; icon: IconName; label: string }[] = [
  { href: "/", icon: "home", label: "หน้าแรก" },
  { href: "/deposit", icon: "box", label: "ฝากของ" },
  { href: "/retrieve", icon: "open", label: "รับของ" },
  { href: "/my", icon: "user", label: "ตู้ของฉัน" },
  { href: "/register", icon: "face", label: "ใบหน้า" },
  { href: "/qr", icon: "qr", label: "QR" },
];

export default function Header() {
  const path = usePathname();
  const { data } = useApi<{ user: User | null }>("/me");
  const user = data?.user;
  const { data: mine } = useApi<MyData>(user?.verified ? "/booking" : null, 5000);

  const [open, setOpen] = useState(false);
  const menu = [...NAV, ...(user?.role === "admin" ? [{ href: "/admin", icon: "shield" as IconName, label: "ผู้ดูแลระบบ" }] : [])];

  // เปลี่ยนหน้าแล้วปิดเมนู และกด Esc เพื่อปิดได้
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  async function logout() {
    await api("/logout", "POST");
    window.location.href = "/";
  }

  // ระบบแอดมินมีเมนูของตัวเอง
  if (path.startsWith("/admin")) return null;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex items-center gap-2 text-base font-bold whitespace-nowrap text-brand sm:text-lg">
            <Logo className="h-9 w-9" />
            {/* จอแคบมากซ่อนชื่อ ให้ปุ่มไม่เบียดกัน */}
            <span className="max-[430px]:sr-only">Smart Locker</span>
          </Link>
          <nav aria-label="เมนูหลัก" className="hidden gap-1 lg:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined} className="rounded-lg px-3 py-1.5 text-sm font-bold hover:bg-tint aria-[current=page]:bg-tint aria-[current=page]:text-brand">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {user && <Bell data={mine} />}
            <ThemeToggle />
            {user ? (
              <div className="hidden items-center gap-2 text-sm lg:flex">
                {user.role === "admin" && (
                  <Link href="/admin" className="font-bold text-brand underline">
                    ผู้ดูแล
                  </Link>
                )}
                <Link href="/me" className="flex items-center gap-2 font-bold">
                  <Avatar value={user.avatar} />
                  <span className="max-w-32 truncate">{user.name}</span>
                </Link>
                <button onClick={logout} className="btn-soft text-sm">
                  ออกจากระบบ
                </button>
              </div>
            ) : (
              <Link href="/login" className="btn !px-3 text-sm whitespace-nowrap">
                เข้าสู่ระบบ
              </Link>
            )}
            <button type="button" className="btn-soft !px-3 lg:hidden" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "ปิดเมนู" : "เปิดเมนู"} onClick={() => setOpen(!open)}>
              {/* สามขีด กดแล้วหมุนเป็นกากบาท */}
              <span aria-hidden className="relative block h-4 w-6">
                <span className={`absolute left-0 h-0.5 w-6 rounded bg-current transition-all duration-300 ${open ? "top-[7px] rotate-45" : "top-0"}`} />
                <span className={`absolute top-[7px] left-0 h-0.5 w-6 rounded bg-current transition-opacity ${open ? "opacity-0" : ""}`} />
                <span className={`absolute left-0 h-0.5 w-6 rounded bg-current transition-all duration-300 ${open ? "top-[7px] -rotate-45" : "top-[14px]"}`} />
              </span>
            </button>
          </div>
        </div>

        {open && (
          <nav id="mobile-menu" aria-label="เมนูทั้งหมด" className="rise max-h-[70vh] overflow-y-auto border-t border-line bg-white px-4 py-2 lg:hidden">
            {user && (
              <Link href="/me" onClick={() => setOpen(false)} className="mb-1 flex items-center gap-3 rounded-lg bg-tint px-3 py-2 font-bold">
                <Avatar value={user.avatar} />
                <span className="truncate">{user.name}</span>
                <span className="ml-auto text-sm text-brand">แก้ไขบัญชี</span>
              </Link>
            )}
            {menu.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={path === n.href ? "page" : undefined} className="flex items-center gap-3 rounded-lg px-3 py-2 font-bold aria-[current=page]:bg-tint aria-[current=page]:text-brand">
                <Icon name={n.icon} />
                {n.label}
              </Link>
            ))}
            {user && (
              <button onClick={logout} className="btn-soft my-2 w-full">
                ออกจากระบบ
              </button>
            )}
          </nav>
        )}
      </header>

      <TabBar tabs={NAV} path={path} />
    </>
  );
}
