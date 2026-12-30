"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Scene from "./Scene";
import type { Light } from "./ui";

// โหลด Three.js เฉพาะตอนใช้จริง หน้าเว็บจึงขึ้นได้ก่อน
const load = () => import("./Locker3D");
const Locker3D = dynamic(load, { ssr: false, loading: () => <Scene /> });

function hasWebGL() {
  const canvas = document.createElement("canvas");
  return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
}

/**
 * เปิดการ์ดจอครั้งแรกอาจนานเกือบวินาทีและทำให้ทั้งหน้าค้าง จึงให้ Worker เปิดให้ก่อน
 * แล้วค่อยตรวจบนหน้าเว็บ ซึ่งจะเสร็จทันที
 */
function checkWebGL(): Promise<boolean> {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return Promise.resolve(hasWebGL());
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob(['try{const c=new OffscreenCanvas(1,1);c.getContext("webgl2")||c.getContext("webgl")}catch{}postMessage(1)'], { type: "text/javascript" }));
    const worker = new Worker(url);
    const finish = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(hasWebGL());
    };
    worker.onmessage = finish;
    worker.onerror = finish;
  });
}

/**
 * เลือกฉากตามเครื่อง
 * - คอม: 3 มิติเคลื่อนไหว
 * - มือถือ: 3 มิติภาพนิ่ง (กดประตูได้ วาดใหม่เฉพาะตอนกด)
 * - เครื่องสเปกต่ำ ประหยัดเน็ต ตั้งลดการเคลื่อนไหว หรือไม่รองรับ 3 มิติ: ภาพวาดเดิม
 */
export default function HeroScene({ lights }: { lights: Light[] }) {
  const [mode, setMode] = useState<"picture" | "moving" | "still">("picture");

  useEffect(() => {
    const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const phone = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
    const weak = phone && ((device.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4);
    if (weak || device.connection?.saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let alive = true;
    checkWebGL().then((supported) => {
      if (!alive || !supported) return;
      load().catch(() => {});
      setMode(phone ? "still" : "moving");
    });
    return () => {
      alive = false;
    };
  }, []);

  return mode === "picture" ? <Scene /> : <Locker3D lights={lights} still={mode === "still"} />;
}
