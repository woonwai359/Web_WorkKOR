"use client";

import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group, Mesh } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TIPS } from "./Mascot";
import type { Light } from "./ui";

const INK = "#3b2f63";
const DOORS = ["#bcd8ff", "#ffc4d8", "#ffe6a3", "#bff0d8", "#d9ccff", "#ffd3bd", "#bcd8ff", "#ffc4d8"];
const LED: Record<Light, string> = { green: "#22c58b", red: "#ff4d6d", blue: "#3b82f6", yellow: "#ffc233", alarm: "#ff1744", off: "#9aa3b8" };

function Box({ size, radius = 0.08, color, ...props }: { size: [number, number, number]; radius?: number; color: string } & React.ComponentProps<"mesh">) {
  const [w, h, d] = size;
  const geometry = useMemo(() => new RoundedBoxGeometry(w, h, d, 4, radius), [w, h, d, radius]);
  return (
    <mesh geometry={geometry} {...props}>
      <meshStandardMaterial color={color} roughness={0.45} metalness={0.05} />
    </mesh>
  );
}

function Gift() {
  return (
    <group position={[0, -0.22, 0.12]}>
      <Box size={[0.42, 0.34, 0.3]} radius={0.04} color="#ff9fbd" />
      <Box size={[0.09, 0.36, 0.32]} radius={0.02} color="#ffffff" />
      {[-0.08, 0.08].map((x) => (
        <mesh key={x} position={[x, 0.21, 0]} rotation={[0, 0, x > 0 ? -0.5 : 0.5]}>
          <torusGeometry args={[0.07, 0.026, 12, 24]} />
          <meshStandardMaterial color="#ffd86b" />
        </mesh>
      ))}
    </group>
  );
}

/** ช่องตู้หนึ่งช่อง ประตูติดบานพับด้านซ้าย กดเพื่อเปิดปิด */
function Compartment({ index, open, light, still, onToggle }: { index: number; open: boolean; light: Light; still: boolean; onToggle: () => void }) {
  const door = useRef<Group>(null);
  const led = useRef<Mesh>(null);
  const [hover, setHover] = useState(false);
  const x = (index % 4) * 1.08 - 1.62;
  const y = index < 4 ? 0.62 : -0.62;

  useFrame(({ clock }, delta) => {
    if (still) return;
    const target = open ? -1.95 : hover ? -0.25 : 0;
    if (door.current) door.current.rotation.y += (target - door.current.rotation.y) * Math.min(1, delta * 7);
    if (led.current) led.current.scale.setScalar(light === "alarm" || light === "blue" ? 1 + Math.sin(clock.elapsedTime * 8) * 0.35 : 1);
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHover(true);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    setHover(false);
    document.body.style.cursor = "";
  };

  return (
    <group position={[x, y, 0]}>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[0.94, 1.08]} />
        <meshStandardMaterial color="#4a3f75" />
      </mesh>
      {index % 3 !== 1 && <Gift />}
      <group ref={door} position={[-0.48, 0, 0.36]} rotation={still ? [0, open ? -1.95 : 0, 0] : undefined}>
        <group position={[0.48, 0, 0]} onPointerOver={over} onPointerOut={out} onClick={(e) => (e.stopPropagation(), onToggle())}>
          <Box size={[0.96, 1.1, 0.1]} radius={0.05} color={DOORS[index]} />
          {[0.3, 0.19].map((line) => (
            <mesh key={line} position={[-0.05, line, 0.056]}>
              <planeGeometry args={[0.52, 0.035]} />
              <meshBasicMaterial color={INK} transparent opacity={0.25} />
            </mesh>
          ))}
          <mesh position={[0.3, -0.08, 0.09]}>
            <sphereGeometry args={[0.065, 20, 20]} />
            <meshStandardMaterial color={INK} />
          </mesh>
          <mesh ref={led} position={[-0.28, -0.34, 0.07]}>
            <sphereGeometry args={[0.055, 16, 16]} />
            <meshStandardMaterial color={LED[light]} emissive={LED[light]} emissiveIntensity={1.4} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** น้องแม่กุญแจ 3 มิติ ลอยอยู่หน้าตู้ กดแล้วกระโดดและพูด */
function Buddy({ still, onTalk }: { still: boolean; onTalk: () => void }) {
  const body = useRef<Group>(null);
  const jump = useRef(0);

  useFrame(({ clock, pointer }, delta) => {
    const g = body.current;
    if (!g || still) return;
    jump.current = Math.max(0, jump.current - delta * 1.6);
    g.position.y = -0.85 + Math.sin(clock.elapsedTime * 2) * 0.07 + Math.sin(jump.current * Math.PI) * 0.55;
    g.rotation.y += (pointer.x * 0.5 - 0.15 - g.rotation.y) * Math.min(1, delta * 5);
    g.rotation.z = Math.sin(jump.current * Math.PI * 2) * 0.18;
  });

  return (
    <group
      ref={body}
      position={[1.85, -0.85, 1.25]}
      scale={0.92}
      onClick={(e) => {
        e.stopPropagation();
        jump.current = 1;
        onTalk();
      }}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <mesh position={[0, 0.52, 0]}>
        <torusGeometry args={[0.34, 0.1, 16, 32, Math.PI]} />
        <meshStandardMaterial color="#c9b6ff" metalness={0.35} roughness={0.25} />
      </mesh>
      <Box size={[1.1, 0.92, 0.55]} radius={0.24} color="#ffffff" />
      {[-0.22, 0.22].map((x) => (
        <group key={x} position={[x, 0.06, 0.29]}>
          <mesh>
            <sphereGeometry args={[0.085, 24, 24]} />
            <meshStandardMaterial color={INK} roughness={0.2} />
          </mesh>
          <mesh position={[0.028, 0.03, 0.07]}>
            <sphereGeometry args={[0.026, 12, 12]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
      {[-0.37, 0.37].map((x) => (
        <mesh key={x} position={[x, -0.11, 0.281]} scale={[1.4, 0.85, 1]}>
          <circleGeometry args={[0.075, 24]} />
          <meshBasicMaterial color="#ff9fbd" />
        </mesh>
      ))}
      <mesh position={[0, -0.08, 0.29]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.11, 0.028, 12, 24, Math.PI]} />
        <meshStandardMaterial color={INK} />
      </mesh>
    </group>
  );
}

function Sparkles({ still }: { still: boolean }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (still) return;
    group.current?.children.forEach((child, i) => {
      child.rotation.y = clock.elapsedTime * (0.6 + i * 0.1);
      child.scale.setScalar(0.8 + Math.sin(clock.elapsedTime * 2 + i * 1.7) * 0.3);
    });
  });
  const spots: [number, number, number, string][] = [
    [-2.6, 1.5, 0.6, "#ffd86b"],
    [2.5, 1.55, 0.3, "#ff9fbd"],
    [-2.45, -1.2, 1, "#9fd4ff"],
    [0.3, 1.72, 0.8, "#c9b6ff"],
  ];
  return (
    <group ref={group}>
      {spots.map(([x, y, z, color]) => (
        <mesh key={color} position={[x, y, z]}>
          <octahedronGeometry args={[0.13]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

// กล้องขยับตามเมาส์เบาๆ และถอยออกเมื่อจอแคบ จะได้เห็นตู้ครบ
function CameraRig({ still }: { still: boolean }) {
  useFrame(({ camera, pointer, size }, delta) => {
    const distance = Math.max(6.4, 9.2 / (size.width / size.height + 0.12));
    if (still) {
      camera.position.set(0.5, 0.75, distance);
      camera.lookAt(0, 0, 0);
      return;
    }
    const ease = Math.min(1, delta * 3);
    camera.position.x += (pointer.x * 1.5 - camera.position.x) * ease;
    camera.position.y += (0.45 + pointer.y * 0.8 - camera.position.y) * ease;
    camera.position.z += (distance - camera.position.z) * ease;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function Locker3D({ lights, still = false }: { lights: Light[]; still?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number[]>([3]);
  const [tip, setTip] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // หยุดวาดเมื่อเลื่อนพ้นจอ ประหยัดแบตมือถือ
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      document.body.style.cursor = "";
    };
  }, []);

  const toggle = (i: number) => setOpen((now) => (now.includes(i) ? now.filter((n) => n !== i) : [...now, i]));

  return (
    <div ref={box} className="relative mx-auto w-full max-w-lg">
      <p key={tip} role="status" className="pop absolute top-0 right-2 z-10 rounded-2xl bg-white px-4 py-2 text-sm font-bold shadow-md">
        {TIPS[tip]}
      </p>
      <div className="aspect-[5/4] w-full touch-pan-y [&_canvas]:!touch-pan-y" aria-label="ตู้ล็อกเกอร์ 3 มิติ กดประตูเพื่อเปิดดู" role="img">
        <Canvas frameloop={still ? "demand" : visible ? "always" : "never"} dpr={still ? [1, 1.5] : [1, 1.75]} camera={{ position: [0, 0.45, 7], fov: 38 }}>
          <CameraRig still={still} />
          <ambientLight intensity={1.5} />
          <directionalLight position={[3, 4, 5]} intensity={1.7} />
          <pointLight position={[-3, 1, 3]} intensity={9} color="#ffb3cb" />
          <pointLight position={[3, -1, 3]} intensity={7} color="#9fd4ff" />
          <Box size={[4.62, 2.72, 0.6]} radius={0.16} color="#ffffff" position={[0, 0, -0.32]} />
          {DOORS.map((_, i) => (
            <Compartment key={i} index={i} open={open.includes(i)} light={lights[i] ?? "green"} still={still} onToggle={() => toggle(i)} />
          ))}
          {/* เงาใต้ตู้ */}
          <mesh position={[0, -1.62, 0.2]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.28, 1]}>
            <circleGeometry args={[2.7, 48]} />
            <meshBasicMaterial color={INK} transparent opacity={0.13} />
          </mesh>
          <Buddy still={still} onTalk={() => setTip((t) => (t + 1) % TIPS.length)} />
          <Sparkles still={still} />
        </Canvas>
      </div>
      <p className="text-center text-xs text-muted">กดประตูตู้เพื่อเปิดดู · กดน้องกุญแจเพื่อฟังคำแนะนำ</p>
    </div>
  );
}
