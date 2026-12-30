"use client";

import { useState } from "react";
import { api, formatTime, useApi, type User } from "../../_components/api";
import { Loading, Notice } from "../../_components/ui";
import { Title } from "../_components/shared";

type Row = { id: number; name: string; email: string; role: string; verified: boolean; google: boolean; has_face: boolean; locker: string | null; joined: string };

export default function Users() {
  const { data, error, reload } = useApi<{ users: Row[] }>("/admin/users", 10000);
  const { data: me } = useApi<{ user: User }>("/me");
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState("");

  if (!data) return error ? <Notice text={error} /> : <Loading />;

  const list = data.users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase()));

  async function setRole(user: Row, role: "admin" | "user") {
    if (!window.confirm(role === "admin" ? `ให้ ${user.email} เป็นผู้ดูแล?` : `ยกเลิกสิทธิ์ผู้ดูแลของ ${user.email}?`)) return;
    try {
      await api(`/admin/users/${user.id}/role`, "POST", { role });
      setFailed("");
      await reload();
    } catch (e) {
      setFailed((e as Error).message);
    }
  }

  return (
    <>
      <Title text="ผู้ใช้" sub={`${data.users.length} บัญชี`} />
      <Notice text={error || failed} />
      <input className="field mb-3" type="search" aria-label="ค้นหาผู้ใช้" placeholder="ค้นหาชื่อหรืออีเมล" value={search} onChange={(e) => setSearch(e.target.value)} />
      <ul className="space-y-3">
        {list.map((u) => (
          <li key={u.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold">
                {u.name}
                {u.role === "admin" && <span className="ml-2 rounded-full bg-tint px-3 text-sm text-brand">ผู้ดูแล</span>}
              </p>
              <p className="text-sm break-all text-muted">{u.email}</p>
              <p className="text-xs text-muted">
                {u.verified ? "ยืนยันอีเมลแล้ว" : "ยังไม่ยืนยันอีเมล"} · {u.has_face ? "ลงทะเบียนใบหน้าแล้ว" : "ยังไม่ลงทะเบียนใบหน้า"}
                {u.google ? " · Google" : ""} · สมัครเมื่อ {formatTime(u.joined)}
                {u.locker ? ` · กำลังฝากช่อง ${u.locker}` : ""}
              </p>
            </div>
            {me && me.user.email !== u.email && (
              <button type="button" className="btn-soft" onClick={() => setRole(u, u.role === "admin" ? "user" : "admin")}>
                {u.role === "admin" ? "ยกเลิกผู้ดูแล" : "ตั้งเป็นผู้ดูแล"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
