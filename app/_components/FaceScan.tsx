"use client";

import { useEffect, useRef, useState } from "react";
import { SKIP_FACE } from "../_demo/shared";
import { DEMO } from "./api";
import InAppNotice from "./InAppNotice";
import { Notice } from "./ui";

type FaceApi = typeof import("@vladmandic/face-api");
type Point = { x: number; y: number };

const SAMPLES = 3;

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: "ยังไม่ได้อนุญาตให้ใช้กล้อง กดไอคอนแม่กุญแจหรือ aA ข้างที่อยู่เว็บ อนุญาตกล้อง แล้วกดลองใหม่",
  NotFoundError: "ไม่พบกล้องในอุปกรณ์นี้",
  NotReadableError: "แอปอื่นกำลังใช้กล้องอยู่ ปิดแอปนั้นแล้วกดลองใหม่",
};

// โหลดครั้งเดียวต่อการเปิดเว็บ สแกนครั้งต่อไปจึงไม่ต้องรอ
let models: Promise<FaceApi> | undefined;

function loadModels() {
  models ??= import("@vladmandic/face-api").then(async (lib) => {
    await Promise.all([
      lib.nets.tinyFaceDetector.loadFromUri("/models"),
      lib.nets.faceLandmark68Net.loadFromUri("/models"),
      lib.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return lib;
  });
  models.catch(() => (models = undefined)); // ไม่สำเร็จให้ลองใหม่ได้
  return models;
}

// อัตราส่วนความเปิดของตา ค่าลดลงเมื่อหลับตา
function eyeRatio(p: Point[]) {
  const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(p[1], p[5]) + d(p[2], p[4])) / (2 * d(p[0], p[3]));
}

/**
 * สแกนใบหน้าในเบราว์เซอร์ ต้องกะพริบตาก่อน แล้วส่งกลับเป็นตัวเลข 128 ค่า
 * ไม่มีการบันทึกหรือส่งรูปออกไป
 */
export default function FaceScan({
  action,
  angles = false,
  onDone,
  onFail,
}: {
  action: string;
  /** ให้หันซ้ายและขวาด้วย ใช้ตอนลงทะเบียน */
  angles?: boolean;
  onDone: (descriptor: number[], photo: () => string) => Promise<void>;
  /** เปิดกล้องไม่ได้ หรือสแกนไม่ผ่าน */
  onFail?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const faceapi = useRef<FaceApi | null>(null);
  const alive = useRef(true);
  const failed = useRef(onFail);
  failed.current = onFail;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("กำลังเปิดกล้อง…");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const total = angles ? 4 : 1;

  useEffect(() => {
    alive.current = true;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());

    async function start() {
      // mediaDevices มีเฉพาะบน HTTPS หรือ localhost
      if (!navigator.mediaDevices) throw new Error("อุปกรณ์นี้เปิดกล้องได้เมื่อเข้าเว็บผ่าน HTTPS เท่านั้น");
      const loading = loadModels(); // โหลดระหว่างรอผู้ใช้อนุญาตกล้อง
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } }).catch((e: Error) => {
        throw new Error(CAMERA_ERRORS[e.name] ?? "เปิดกล้องไม่ได้ ลองปิดแล้วเปิดเบราว์เซอร์ใหม่");
      });
      if (!alive.current || !video.current) return stop();
      video.current.srcObject = stream;
      // iPhone บางรุ่นไม่เล่นเองแม้ตั้ง autoPlay
      await video.current.play().catch(() => {});
      setHint("กำลังโหลดระบบจดจำใบหน้า…");

      const lib = await loading.catch(() => {
        throw new Error("โหลดระบบจดจำใบหน้าไม่สำเร็จ (ประมาณ 7 MB) ตรวจอินเทอร์เน็ตแล้วกดลองใหม่");
      });
      if (!alive.current) return;
      faceapi.current = lib;
      setReady(true);
      setHint("จัดใบหน้าให้อยู่ในกรอบ");
    }

    start().catch((e: Error) => {
      if (!alive.current) return;
      stop();
      failed.current?.();
      setError(e.message);
      setHint("");
    });

    return () => {
      alive.current = false;
      stop();
    };
  }, [attempt]);

  function retry() {
    setError("");
    setHint("กำลังเปิดกล้อง…");
    setAttempt((n) => n + 1);
  }

  // หาใบหน้าในภาพปัจจุบัน ถ้าไม่เจอนานเกิน 2 วินาที จะบอกผู้ใช้
  function detector() {
    const lib = faceapi.current!;
    const options = new lib.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 });
    let lastSeen = Date.now();

    return async () => {
      const face = await lib.detectSingleFace(video.current!, options).withFaceLandmarks();
      if (face) lastSeen = Date.now();
      setWarning(Date.now() - lastSeen > 2000 ? "ยังไม่เห็นใบหน้า ขยับเข้ามาใกล้ ให้หน้าอยู่กลางกรอบ และหันเข้าหาแสง" : "");
      await new Promise((r) => setTimeout(r, 10));
      return face;
    };
  }

  // ตำแหน่งจมูกเทียบกับขอบหน้าซ้ายขวา 0.5 คือมองตรง
  async function turn(text: string, isDone: (r: number) => boolean) {
    const look = detector();
    const deadline = Date.now() + 30000;
    setHint(text);
    while (alive.current && Date.now() < deadline) {
      const face = await look();
      if (face) {
        const p = face.landmarks.positions;
        const ratio = (p[30].x - p[0].x) / (p[16].x - p[0].x);
        if (isDone(ratio)) return ratio;
      }
    }
    throw new Error("ยังตรวจการหันหน้าไม่ได้ ลองหันช้าๆ ประมาณครึ่งทาง ในที่สว่าง");
  }

  function photo() {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = Math.round((320 * video.current!.videoHeight) / video.current!.videoWidth);
    canvas.getContext("2d")!.drawImage(video.current!, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.7);
  }

  // รอให้กะพริบตา (หลับแล้วลืม) เพื่อกันการใช้รูปถ่าย
  async function blink() {
    const look = detector();
    const deadline = Date.now() + 30000;
    const recent: number[] = [];
    let closed = false;

    setHint("มองกล้อง แล้วหลับตาค้างครึ่งวินาที จากนั้นลืมตา");
    while (alive.current && Date.now() < deadline) {
      const face = await look();
      if (!face) continue;
      const ratio = (eyeRatio(face.landmarks.getLeftEye()) + eyeRatio(face.landmarks.getRightEye())) / 2;
      // ค่าตาเปิดอ้างอิงจากเฟรมล่าสุด กันค่าสูงผิดปกติเฟรมเดียวทำให้ค้าง
      const sorted = [...recent].sort((x, y) => x - y);
      const open = sorted[Math.floor(sorted.length * 0.7)] ?? ratio;
      if (recent.length >= 3 && ratio < open * 0.84) closed = true;
      else if (closed && ratio > open * 0.9) return;
      if (!closed) {
        recent.push(ratio);
        if (recent.length > 20) recent.shift();
      }
    }
    throw new Error("ยังจับการกะพริบตาไม่ได้ ถ้าใส่แว่นให้ลองถอด แล้วหลับตาให้นานขึ้นเล็กน้อย");
  }

  async function read() {
    const lib = faceapi.current!;
    const options = new lib.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
    const samples: number[][] = [];
    await blink();

    setHint("ดีมาก มองกล้องนิ่งๆ");
    const deadline = Date.now() + 15000;
    while (alive.current && Date.now() < deadline) {
      const face = await lib.detectSingleFace(video.current!, options).withFaceLandmarks().withFaceDescriptor();
      if (face) {
        samples.push(Array.from(face.descriptor));
        if (samples.length === SAMPLES) {
          return samples[0].map((_, i) => samples.reduce((sum, s) => sum + s[i], 0) / SAMPLES);
        }
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error("สแกนไม่สำเร็จ ลองในที่สว่างขึ้น และให้หน้าอยู่กลางกรอบ");
  }

  async function scan() {
    setBusy(true);
    setStep(0);
    video.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setError("");
    try {
      if (angles) {
        // หันข้างไหนก่อนก็ได้ แล้วค่อยหันอีกข้าง จะได้ไม่สับสนซ้ายขวาจากภาพกระจก
        setStep(0);
        const first = await turn("ขั้นที่ 1/4: หันหน้าไปด้านข้างช้าๆ", (r) => r > 0.58 || r < 0.42);
        setStep(1);
        await turn("ขั้นที่ 2/4: หันไปอีกด้านหนึ่ง", (r) => (first > 0.5 ? r < 0.42 : r > 0.58));
        setStep(2);
        await turn("ขั้นที่ 3/4: หันกลับมามองตรง", (r) => r > 0.43 && r < 0.57);
      }
      setStep(total - 1);
      const descriptor = await read();
      setStep(total);
      setHint("กำลังตรวจสอบ…");
      await onDone(descriptor, photo);
    } catch (e) {
      failed.current?.();
      setError((e as Error).message);
      setHint("จัดใบหน้าให้อยู่ในกรอบ");
    } finally {
      setBusy(false);
      setWarning("");
    }
  }

  // โหมดทดลอง: ไม่มีกล้องก็ลองต่อได้ ใช้รูปวาดแทนภาพถ่าย
  async function skip() {
    setBusy(true);
    setError("");
    const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
    const draw = canvas.getContext("2d")!;
    draw.fillStyle = "#e0ecff";
    draw.fillRect(0, 0, 320, 240);
    draw.font = "120px sans-serif";
    draw.textAlign = "center";
    draw.fillText("🙂", 160, 165);
    try {
      await onDone(SKIP_FACE, () => canvas.toDataURL("image/jpeg", 0.7));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-center">
      {/* คำสั่งอยู่เหนือกล้อง ติดขอบบนจอเวลาเลื่อน จะได้เห็นตลอดตอนสแกน */}
      <div className="sticky top-16 z-10 mb-3">
        <p role="status" className="rounded-xl bg-brand px-3 py-3 text-xl leading-tight font-bold text-white shadow-md">
          {hint || "เปิดกล้องไม่สำเร็จ"}
        </p>
        {busy && (
          <div className="mt-1 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-500 ${i < step ? "bg-emerald-400" : i === step ? "animate-pulse bg-amber-400" : "bg-line"}`} />
            ))}
          </div>
        )}
        {warning && (
          <p role="alert" className="mt-1 rounded-lg bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900">
            {warning}
          </p>
        )}
      </div>
      <div className="mb-3 rounded-xl border-2 border-dashed border-amber-400 bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900">
        <p>ก่อนสแกน กรุณาถอด</p>
        <ul className="mt-1 flex flex-wrap justify-center gap-2">
          {["หมวก", "แว่นตา", "หน้ากากอนามัย"].map((item) => (
            <li key={item} className="rounded-full bg-white px-3">
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-1 font-normal">เปิดหน้าให้เห็นชัด และหันเข้าหาแสง</p>
      </div>
      <div className="relative mx-auto aspect-[4/5] w-full max-w-52 overflow-hidden rounded-[45%] border-4 border-brand bg-tint">
        <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        {busy && <span aria-hidden className="scan-line" />}
      </div>
      <div className="h-3" />
      <InAppNotice />
      <Notice text={error} />
      {error && !ready ? (
        <button type="button" className="btn" onClick={retry}>
          ลองเปิดกล้องใหม่
        </button>
      ) : (
        <button type="button" className="btn" disabled={!ready || busy} onClick={scan}>
          {busy ? "กำลังสแกน…" : action}
        </button>
      )}
      {DEMO && !busy && (
        <button type="button" className="btn-soft mt-3 w-full" onClick={skip}>
          ข้ามการสแกน (โหมดทดลอง)
        </button>
      )}
    </div>
  );
}
