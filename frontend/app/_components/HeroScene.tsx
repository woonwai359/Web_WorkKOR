"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Scene from "./Scene";
import type { Light } from "./ui";

// โหลด Three.js เฉพาะตอนใช้จริง หน้าเว็บจึงขึ้นได้ก่อน
const Locker3D = dynamic(() => import("./Locker3D"), { ssr: false, loading: () => <Scene /> });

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
    const canvas = document.createElement("canvas");
    const supported = !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));

    if (!supported || weak || device.connection?.saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setMode(phone ? "still" : "moving");
  }, []);

  return mode === "picture" ? <Scene /> : <Locker3D lights={lights} still={mode === "still"} />;
}
