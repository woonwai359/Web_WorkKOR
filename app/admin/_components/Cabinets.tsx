"use client";

import { useRef, useState } from "react";
import type { Light } from "../../_components/ui";
import type { AdminLocker, Place } from "./shared";

const SLOTS = 4;
export const MAX_SHELVES = 6;
const W = 88;
const H = 84;
const PAD = 14;
const TOP = 46; // พื้นที่ของแผงบอร์ดและสายไฟด้านบน
const COLOR: Record<Light, string> = { green: "#22c58b", red: "#e11d48", blue: "#3b82f6", yellow: "#f5b301", alarm: "#ff1744", off: "#9aa3b8" };

type Cell = { location_id: number; shelf: number; slot: number };
export type Move = Cell & { id: number };
type Drag = { id: number; startX: number; startY: number; x: number; y: number; moved: boolean };

const keyOf = (c: Cell) => `${c.location_id}:${c.shelf}:${c.slot}`;

/** ช่องที่อยู่ใต้นิ้วหรือเมาส์ ข้ามไปจุดอื่นก็ได้ */
function cellAt(x: number, y: number): Cell | null {
  const key = document.elementFromPoint(x, y)?.closest("[data-cell]")?.getAttribute("data-cell");
  if (!key) return null;
  const [location_id, shelf, slot] = key.split(":").map(Number);
  return { location_id, shelf, slot };
}

/**
 * ตู้ของทุกจุดเป็นภาพเส้น ลากช่องไปวางชั้นหรือจุดอื่น วางทับช่องอื่น = สลับกัน
 * หรือกดช่องแล้วกดตำแหน่งปลายทาง (ใช้คีย์บอร์ดได้)
 */
export function useCabinets(lockers: AdminLocker[], save: (moves: Move[]) => Promise<boolean>) {
  const [pending, setPending] = useState<Map<number, Cell>>(new Map());
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const justDragged = useRef(false);

  // ระหว่างรอบันทึก แสดงตำแหน่งใหม่ไปก่อน
  const placed = lockers.map((l) => ({ ...l, ...pending.get(l.id) }));

  async function move(id: number, to: Cell) {
    const from = placed.find((l) => l.id === id);
    setSelected(null);
    if (!from || keyOf(from) === keyOf(to)) return;
    const moves: Move[] = [{ id, location_id: to.location_id, shelf: to.shelf, slot: to.slot }];
    const other = placed.find((l) => keyOf(l) === keyOf(to));
    if (other) moves.push({ id: other.id, location_id: from.location_id, shelf: from.shelf, slot: from.slot });
    setPending(new Map(moves.map(({ id: key, ...cell }) => [key, cell])));
    await save(moves);
    setPending(new Map());
  }

  function press(cell: Cell, locker?: AdminLocker) {
    if (justDragged.current) return void (justDragged.current = false);
    if (selected !== null && selected !== locker?.id) return void move(selected, cell);
    setSelected(locker && selected !== locker.id ? locker.id : null);
  }

  const dragged = drag?.moved ? placed.find((l) => l.id === drag.id) : undefined;
  // เส้นจากที่เดิมไปยังนิ้วหรือเมาส์
  const overlay = drag && dragged && (
    <svg aria-hidden className="pointer-events-none fixed inset-0 z-50 h-screen w-screen">
      <path d={`M${drag.startX} ${drag.startY}Q${(drag.startX + drag.x) / 2} ${Math.min(drag.startY, drag.y) - 40} ${drag.x} ${drag.y}`} fill="none" stroke="var(--color-brand)" strokeWidth="3" strokeDasharray="7 6" />
      <g transform={`translate(${drag.x - 30} ${drag.y - 28})`}>
        <rect width="60" height="56" rx="8" fill="var(--color-tint)" stroke="var(--color-brand)" strokeWidth="2.5" opacity="0.95" />
        <text x="30" y="35" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--color-ink)">
          {dragged.number}
        </text>
      </g>
    </svg>
  );

  function cabinet(place: Place) {
    const width = PAD * 2 + SLOTS * W;
    const height = TOP + place.shelves * H + PAD;
    const mine = placed.filter((l) => l.location_id === place.id);

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto w-full max-w-xl select-none" role="group" aria-label={`ผังตู้ ${place.name}`}>
        {/* บอร์ดและสายไปยังช่องที่ส่งสถานะจริงอยู่ */}
        <rect x={width / 2 - 44} y="4" width="88" height="24" rx="6" fill="var(--color-tint)" stroke="var(--color-brand)" strokeWidth="1.5" />
        <text x={width / 2} y="20" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-brand)">
          {mine.some((l) => l.online) ? "บอร์ดออนไลน์" : "บอร์ดออฟไลน์"}
        </text>
        <path d={`M${width / 2} 28V${TOP - 6}`} stroke="var(--color-brand)" strokeWidth="1.5" />

        {/* โครงตู้ เส้นชั้น และเส้นช่อง */}
        <rect x={PAD} y={TOP} width={SLOTS * W} height={place.shelves * H} rx="6" fill="var(--surface)" stroke="var(--color-ink)" strokeWidth="2.5" />
        {Array.from({ length: place.shelves - 1 }, (_, i) => (
          <path key={i} d={`M${PAD} ${TOP + (i + 1) * H}h${SLOTS * W}`} stroke="var(--color-ink)" strokeWidth="2" />
        ))}
        {[1, 2, 3].map((i) => (
          <path key={i} d={`M${PAD + i * W} ${TOP}v${place.shelves * H}`} stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="5 5" />
        ))}

        {Array.from({ length: place.shelves * SLOTS }, (_, i) => {
          const cell = { location_id: place.id, shelf: Math.floor(i / SLOTS) + 1, slot: (i % SLOTS) + 1 };
          const locker = mine.find((l) => l.shelf === cell.shelf && l.slot === cell.slot);
          const key = keyOf(cell);
          const target = over === key && drag?.id !== locker?.id;
          const picked = locker && selected === locker.id;
          const label = locker ? `ช่อง ${locker.number} ชั้น ${cell.shelf} ตำแหน่ง ${cell.slot}${picked ? " เลือกอยู่" : ""}` : `ตำแหน่งว่าง ชั้น ${cell.shelf} ตำแหน่ง ${cell.slot}`;
          return (
            <g
              key={key}
              data-cell={key}
              transform={`translate(${PAD + (cell.slot - 1) * W} ${TOP + (cell.shelf - 1) * H})`}
              role="button"
              tabIndex={locker || selected !== null ? 0 : -1}
              aria-label={label}
              aria-pressed={locker ? !!picked : undefined}
              className={locker ? "cursor-grab touch-none" : selected !== null ? "cursor-pointer" : ""}
              onClick={() => press(cell, locker)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                press(cell, locker);
              }}
              onPointerDown={(e) => {
                justDragged.current = false;
                if (!locker || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ id: locker.id, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false });
              }}
              onPointerMove={(e) => {
                if (!drag) return;
                const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6;
                setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
                const at = moved ? cellAt(e.clientX, e.clientY) : null;
                setOver(at && keyOf(at));
              }}
              onPointerUp={(e) => {
                const at = drag?.moved ? cellAt(e.clientX, e.clientY) : null;
                justDragged.current = !!drag?.moved;
                if (drag && at) move(drag.id, at);
                setDrag(null);
                setOver(null);
              }}
              onPointerCancel={() => {
                setDrag(null);
                setOver(null);
              }}
            >
              <rect x="1" y="1" width={W - 2} height={H - 2} fill={target ? "var(--color-tint)" : "transparent"} />
              {locker ? (
                <g opacity={drag?.moved && drag.id === locker.id ? 0.3 : 1}>
                  {locker.online && <path d={`M${W / 2} 8V-6`} stroke="var(--color-brand)" strokeWidth="1.5" strokeDasharray="3 3" />}
                  <rect x="8" y="8" width={W - 16} height={H - 16} rx="7" fill="var(--color-page)" stroke={picked || target ? "var(--color-brand)" : COLOR[locker.light]} strokeWidth={picked || target ? 3.5 : 2.5} />
                  <circle cx="20" cy="20" r="5" fill={COLOR[locker.light]} />
                  <path d={`M${W - 20} ${H / 2 - 8}v16`} stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" />
                  <text x={W / 2 - 4} y={H / 2 + 5} textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--color-ink)">
                    {locker.number}
                  </text>
                  <text x={W / 2 - 4} y={H - 16} textAnchor="middle" fontSize="11" fill="var(--color-muted)">
                    {locker.has_item === null ? "" : locker.has_item ? "มีของ" : "ไม่มีของ"}
                  </text>
                </g>
              ) : (
                <text x={W / 2} y={H / 2 + 7} textAnchor="middle" fontSize="22" fill={selected !== null || target ? "var(--color-brand)" : "var(--color-line)"}>
                  +
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  }

  return { cabinet, overlay, selected: placed.find((l) => l.id === selected), clear: () => setSelected(null) };
}
