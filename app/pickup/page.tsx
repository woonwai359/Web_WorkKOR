"use client";

import { useEffect, useState } from "react";
import { api, useApi } from "../_components/api";
import FaceScan from "../_components/FaceScan";
import { Notice, PageTitle, PinPad, RequireUser, type Location } from "../_components/ui";

const RESULT: Record<string, string> = {
  pending: "ส่งคำขอแล้ว รอเจ้าของอนุญาต (ไม่เกิน 5 นาที)",
  allowed: "เจ้าของอนุญาตแล้ว ไปกดเปิดที่ตู้ได้เลย (ภายใน 5 นาที)",
  denied: "เจ้าของปฏิเสธคำขอ",
  expired: "คำขอหมดอายุ เจ้าของยังไม่ได้ตอบ",
};

function Flow() {
  const { data } = useApi<{ data: Location[] }>("/locations", 5000);
  const [lockerId, setLockerId] = useState("");
  const [pin, setPin] = useState("");
  const [agree, setAgree] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [request, setRequest] = useState<number | null>(null);
  const [status, setStatus] = useState("pending");
  const [error, setError] = useState("");

  async function next() {
    setError("");
    try {
      await api("/approvals/check", "POST", { locker_id: Number(lockerId), pin });
      setScanning(true);
    } catch (e) {
      setError((e as Error).message);
      setPin("");
    }
  }

  useEffect(() => {
    if (!request || status !== "pending") return;
    const timer = setInterval(() => {
      api<{ status: string }>(`/approvals/${request}`)
        .then((d) => setStatus(d.status))
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [request, status]);

  if (request) return <p role="status" className="card text-center text-lg font-bold">{RESULT[status]}</p>;

  return (
    <div className="card text-center">
      {!scanning ? (
        <>
          <select className="field mb-3" aria-label="ช่องของเจ้าของ" value={lockerId} onChange={(e) => setLockerId(e.target.value)}>
            <option value="">เลือกช่องที่จะรับของ</option>
            {data?.data.flatMap((l) =>
              l.lockers
                .filter((k) => k.status === "occupied")
                .map((k) => (
                  <option key={k.id} value={k.id}>
                    {l.name} · {k.number}
                  </option>
                )),
            )}
          </select>
          <p className="mb-2 font-bold">PIN ที่เจ้าของบอก</p>
          <Notice text={error} />
            <PinPad
              value={pin}
              onChange={(v) => {
                setError("");
                setPin(v);
              }}
            />
          <label className="my-3 flex cursor-pointer items-start gap-2 text-left text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            ยินยอมให้ถ่ายภาพใบหน้าส่งให้เจ้าของช่องตรวจสอบ ภาพจะถูกลบเมื่อเจ้าของตัดสินใจ
          </label>
          <button className="btn" disabled={!lockerId || pin.length < 4 || !agree} onClick={next}>
            ถัดไป
          </button>
        </>
      ) : (
        <>
          <FaceScan
            action="สแกนและส่งคำขอ"
            onDone={async (_, photo) => {
              const d = await api<{ id: number }>("/approvals", "POST", { locker_id: Number(lockerId), pin, photo: photo() });
              setRequest(d.id);
            }}
          />
          <button className="btn-soft mt-3" onClick={() => setScanning(false)}>
            ย้อนกลับ
          </button>
        </>
      )}
    </div>
  );
}

export default function Pickup() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle icon="user" title="รับของแทน" sub="ต้องมี PIN และเจ้าของต้องกดอนุญาต" />
      <RequireUser>{() => <Flow />}</RequireUser>
    </div>
  );
}
