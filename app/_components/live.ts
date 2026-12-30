"use client";

import { useSyncExternalStore } from "react";

/**
 * ช่องเรียลไทม์ผ่าน WebSocket (MQTT ของ HiveMQ ใช้ฟรี)
 * ส่งแค่สัญญาณว่า "มีอะไรเปลี่ยน" ไม่มีข้อมูลผู้ใช้หรือสถานะตู้ผ่านไปเลย
 * ทุกเครื่องและบอร์ดที่ได้สัญญาณจะไปดึงข้อมูลจริงจากเซิร์ฟเวอร์ของเราเอง
 */
const URL = "wss://broker.hivemq.com:8884/mqtt";
const topic = () => `smart-locker/${window.location.host}`;

const listeners = new Set<() => void>();
const watchers = new Set<() => void>();
let socket: WebSocket | null = null;
let connected = false;
let started = false;
let retry = 1000;
let last = 0;
let queued = 0;

const text = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};
const send = (type: number, body: number[] = []) => socket?.readyState === WebSocket.OPEN && socket.send(new Uint8Array([type, body.length, ...body]));

function setConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  watchers.forEach((f) => f());
}

// สัญญาณมาถี่แค่ไหนก็ดึงไม่เกินครั้งละครึ่งวินาที
function changed() {
  const wait = Math.max(0, last + 500 - Date.now());
  if (queued) return;
  queued = window.setTimeout(() => {
    queued = 0;
    last = Date.now();
    listeners.forEach((f) => f());
  }, wait);
}

function connect() {
  let ping = 0;
  const ws = new WebSocket(URL, "mqtt");
  socket = ws;
  ws.binaryType = "arraybuffer";
  ws.onopen = () => send(0x10, [...text("MQTT"), 4, 2, 0, 60, ...text(`web-${Math.random().toString(36).slice(2, 12)}`)]);
  ws.onmessage = ({ data }) => {
    const type = new Uint8Array(data as ArrayBuffer)[0];
    if (type === 0x20) send(0x82, [0, 1, ...text(topic()), 0]); // ต่อติดแล้ว ขอรับสัญญาณ
    if (type === 0x90) {
      retry = 1000;
      setConnected(true);
      changed(); // เผื่อมีอะไรเปลี่ยนระหว่างที่หลุดไป
      ping = window.setInterval(() => send(0xc0), 30_000);
    }
    if (type >> 4 === 3) changed();
  };
  ws.onclose = () => {
    clearInterval(ping);
    setConnected(false);
    window.setTimeout(connect, retry);
    retry = Math.min(retry * 2, 30_000);
  };
}

/** บอกทุกเครื่องและบอร์ดว่ามีอะไรเปลี่ยน */
export const announce = () => void send(0x30, [...text(topic()), 49]);

export function onLive(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    // ให้หน้าเว็บขึ้นก่อนแล้วค่อยต่อ
    window.setTimeout(connect, 300);
  }
  return () => void listeners.delete(listener);
}

export const isLive = () => connected;

export const useLive = () =>
  useSyncExternalStore(
    (f) => {
      watchers.add(f);
      return () => void watchers.delete(f);
    },
    isLive,
    () => false,
  );
