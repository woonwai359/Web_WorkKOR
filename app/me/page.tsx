"use client";

import Link from "next/link";
import { useState } from "react";
import { api, type User } from "../_components/api";
import Avatar from "../_components/Avatar";
import { Icon } from "../_components/icons";
import PasswordInput from "../_components/PasswordInput";
import { Notice, PageTitle, RequireUser } from "../_components/ui";

const CUTE = [1, 2, 3, 4, 5, 6].map((n) => `cute:${n}`);

function Profile({ user }: { user: User }) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [avatar, setAvatar] = useState(user.avatar);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [profile, setProfile] = useState({ error: "", done: "" });
  const [secret, setSecret] = useState({ error: "", done: "" });

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/profile", "POST", { name, phone: phone || null, avatar: avatar?.startsWith("cute:") ? avatar : null });
      setProfile({ error: "", done: "บันทึกแล้ว" });
    } catch (err) {
      setProfile({ error: (err as Error).message, done: "" });
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/profile/password", "POST", { current, password, password_confirmation: again });
      setSecret({ error: "", done: "เปลี่ยนรหัสผ่านแล้ว" });
      setCurrent("");
      setPassword("");
      setAgain("");
    } catch (err) {
      setSecret({ error: (err as Error).message, done: "" });
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={saveProfile} className="card space-y-3">
        <div className="text-center">
          <span key={avatar} className="pop inline-block">
            <Avatar value={avatar} className="mx-auto h-28 w-28" />
          </span>
          <p className="mt-1 text-xl font-bold">{name || "ยังไม่มีชื่อ"}</p>
          <p className="text-sm break-all text-muted">{user.email}</p>
        </div>

        <fieldset>
          <legend className="mb-1 text-sm font-bold">เลือกน้องประจำตัว</legend>
          <div className="flex flex-wrap justify-center gap-2">
            {CUTE.map((value, i) => (
              <button key={value} type="button" aria-pressed={avatar === value} aria-label={`น้องแบบที่ ${i + 1}`} onClick={() => setAvatar(value)} className="lift cursor-pointer rounded-2xl p-1 aria-pressed:bg-tint aria-pressed:ring-3 aria-pressed:ring-brand">
                <Avatar value={value} className="h-12 w-12" />
              </button>
            ))}
          </div>
        </fieldset>

        <Notice text={profile.error} />
        <Notice text={profile.done} tone="success" />
        <label className="block text-sm font-bold">
          ชื่อที่แสดง
          <input className="field mt-1 font-normal" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-sm font-bold">
          เบอร์โทร (ไม่บังคับ)
          <input className="field mt-1 font-normal" inputMode="tel" autoComplete="tel" maxLength={10} placeholder="0812345678" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
        </label>
        <button className="btn w-full">บันทึกข้อมูล</button>
      </form>

      <details className="card">
        <summary className="cursor-pointer font-bold">{user.has_password ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}</summary>
        <form onSubmit={savePassword} className="mt-3 space-y-2">
          <Notice text={secret.error} />
          <Notice text={secret.done} tone="success" />
          {user.has_password && <PasswordInput aria-label="รหัสผ่านเดิม" placeholder="รหัสผ่านเดิม" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />}
          <PasswordInput aria-label="รหัสผ่านใหม่" placeholder="รหัสผ่านใหม่ (8 ตัวขึ้นไป มีตัวอักษรและตัวเลข)" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordInput aria-label="ยืนยันรหัสผ่านใหม่" placeholder="ยืนยันรหัสผ่านใหม่" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
          <button className="btn w-full">บันทึกรหัสผ่าน</button>
        </form>
      </details>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm">
          <Icon name="face" />
          {user.has_face ? "ลงทะเบียนใบหน้าแล้ว" : "ยังไม่ได้ลงทะเบียนใบหน้า"}
        </p>
        <Link href="/register" className={user.has_face ? "btn-soft" : "btn"}>
          {user.has_face ? "สแกนใหม่" : "ลงทะเบียนใบหน้า"}
        </Link>
      </div>

      <div className="flex justify-center gap-3">
        <Link href="/my" className="btn-soft">
          ตู้ของฉัน
        </Link>
        <button
          type="button"
          className="btn-soft"
          onClick={async () => {
            await api("/logout", "POST");
            window.location.href = "/";
          }}
        >
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
}

export default function Me() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="user" title="บัญชีของฉัน" sub="แก้ชื่อ เบอร์โทร รูป และรหัสผ่าน" />
      <RequireUser>{(user) => <Profile user={user} />}</RequireUser>
    </div>
  );
}
