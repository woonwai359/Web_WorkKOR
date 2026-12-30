/**
 * API จำลองของโหมดทดลอง: ทำงานในเบราว์เซอร์และเก็บข้อมูลใน localStorage ของเครื่องนั้น
 * ใช้กฎเดียวกับ server/ แต่ไม่ปลอดภัยแบบของจริง ใช้โชว์เท่านั้น
 * ไม่เก็บรหัสผ่านที่ผู้ใช้กรอก รหัสอะไรก็เข้าได้
 */
import { ACCOUNTS, DEMO_KEY, SKIP_FACE } from "./shared.ts";

type Status = "available" | "reserved" | "occupied" | "out_of_service";
type User = { id: number; name: string; email: string; role: string; phone: string | null; avatar: string | null; face: number[] | null; joined: string };
type Place = { id: number; name: string; address: string; latitude: number | null; longitude: number | null; price_per_hour: number; shelves: number; hidden?: boolean };
type Locker = { id: number; shelf: number; slot: number; hidden?: boolean; location_id: number; number: string; status: Status; weight: number | null; verifying_until: number };
type Booking = { id: number; user_id: number; locker_id: number; active: boolean; pin: string; started_at: string; expires_at: string; failed: number; otherFailed?: number; codeFailed?: number; locked_until: number; in: number; out: number | null };
type Approval = { id: number; booking_id: number; requester_id: number; photo: string | null; status: string; at: string };
type Alert = { id: number; locker_id: number; user_id: number | null; level: "urgent" | "warning"; message: string; acknowledged: boolean; resolved: boolean; at: string };
type Event = { id: number; locker_id: number; user_id: number | null; type: string; reason: string | null; at: string };
type State = { next: number; me: number | null; users: User[]; places: Place[]; lockers: Locker[]; bookings: Booking[]; approvals: Approval[]; alerts: Alert[]; events: Event[] };
type Input = Record<string, unknown>;

export const DEMO_OTP = "123456";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const WAITING = "มีคนขอรับของแทน รอเจ้าของอนุญาต";
const WRONG = "ยืนยันตัวตนผิด 3 ครั้ง";
const DENIED = "เจ้าของปฏิเสธคำขอรับของ";
const NEED_EMAIL = "ยืนยันตัวตนผิดครบ 5 ครั้ง ต้องยืนยันทางอีเมล";
const EMAIL_LOCK = "กรอกรหัสอีเมลผิดครบ 5 ครั้ง รอผู้ดูแลเปิดให้";
const IDENTITY = [WAITING, WRONG, DENIED, NEED_EMAIL, EMAIL_LOCK];
const ADMIN_ONLY = "ช่องนี้ถูกล็อกแล้ว ต้องให้ผู้ดูแลเปิดให้เท่านั้น";
const FOREVER = Date.UTC(9999, 0);
const LOCKED = "ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง";

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const fail = (message: string): never => {
  throw new Error(message);
};

const cellAt = (i: number) => ({ shelf: Math.floor(i / 4) + 1, slot: (i % 4) + 1 });

function seed(): State {
  const now = Date.now();
  const user = (id: number, name: string, email: string, role: string, avatar: string): User => ({ id, name, email, role, phone: null, avatar, face: SKIP_FACE, joined: iso(now - 72 * HOUR) });
  const lockers = [...Array(12)].map((_, i): Locker => ({ id: i + 1, location_id: i < 8 ? 1 : 2, number: i < 8 ? `A${i + 1}` : `B${i - 7}`, status: "available", weight: 0, verifying_until: 0, ...cellAt(i < 8 ? i : i - 8) }));
  Object.assign(lockers[1], { status: "occupied", weight: 1250 });
  lockers[6].status = "out_of_service";
  return {
    next: 100,
    me: null,
    users: [user(1, "ผู้ใช้ทดลอง", ACCOUNTS.user, "user", "cute:1"), user(2, "เพื่อนทดลอง", ACCOUNTS.friend, "user", "cute:3"), user(3, "ผู้ดูแลทดลอง", ACCOUNTS.admin, "admin", "cute:5")],
    places: [
      { id: 1, name: "จุดตั้งตู้ตัวอย่าง A", address: "อาคารตัวอย่าง ชั้น 1", latitude: null, longitude: null, price_per_hour: 0, shelves: 2 },
      { id: 2, name: "จุดตั้งตู้ตัวอย่าง B", address: "โรงอาหารตัวอย่าง", latitude: null, longitude: null, price_per_hour: 0, shelves: 1 },
    ],
    lockers,
    bookings: [{ id: 1, user_id: 2, locker_id: 2, active: true, pin: "1234", started_at: iso(now - HOUR), expires_at: iso(now + 23 * HOUR), failed: 0, locked_until: 0, in: 1250, out: null }],
    approvals: [],
    alerts: [{ id: 1, locker_id: 12, user_id: null, level: "warning", message: "ประตูปิดไม่สนิท", acknowledged: false, resolved: false, at: iso(now - 20 * MINUTE) }],
    events: [{ id: 1, locker_id: 2, user_id: 2, type: "deposit", reason: null, at: iso(now - HOUR) }],
  };
}

function load(): State {
  try {
    const saved = localStorage.getItem(DEMO_KEY);
    if (saved) return JSON.parse(saved) as State;
  } catch {
    // ข้อมูลเสียหรืออ่านไม่ได้ เริ่มใหม่
  }
  return seed();
}

const text = (body: Input, key: string, label: string, max = 200) => {
  const value = String(body[key] ?? "").trim();
  if (!value) fail(`กรุณากรอก${label}`);
  if (value.length > max) fail(`${label}ยาวเกิน ${max} ตัวอักษร`);
  return value;
};
const pinOf = (body: Input) => (/^\d{4,6}$/.test(String(body.pin ?? "")) ? String(body.pin) : fail("PIN ต้องเป็นตัวเลข 4–6 หลัก"));

function checkNewPassword(body: Input) {
  const value = String(body.password ?? "");
  if (value !== body.password_confirmation) fail("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
  if (value.length < 8 || !/\p{L}/u.test(value) || !/\p{N}/u.test(value)) fail("รหัสผ่านต้องยาวอย่างน้อย 8 ตัว มีตัวอักษรและตัวเลข");
}

function sameFace(saved: number[] | null, scanned: unknown) {
  if (!saved || !Array.isArray(scanned)) return false;
  if (!saved.length || !scanned.length) return true;
  return Math.sqrt(saved.reduce((sum, v, i) => sum + (v - scanned[i]) ** 2, 0)) < 0.5;
}

/** รับ path แบบเดียวกับ API จริง คืนข้อมูล หรือ throw ข้อความผิดพลาด */
export function demoApi(fullPath: string, method = "GET", input?: unknown): unknown {
  const s = load();
  const url = new URL(fullPath, "http://demo");
  const body = (input ?? {}) as Input;
  const me = s.users.find((u) => u.id === s.me) ?? null;
  const id = Number(/\/(\d+)(?:\/|$)/.exec(url.pathname)?.[1]);
  const route = `${method} ${url.pathname.replace(/\/\d+(?=\/|$)/, "/:id")}`;

  const save = <T,>(result: T): T => {
    s.events = s.events.slice(-300);
    localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    return result;
  };
  const ok = () => save({ ok: true });
  /** บันทึกก่อนแจ้งผิดพลาด ให้จำนวนครั้งที่กรอกผิดไม่หาย */
  const failSaved = (message: string) => fail(save(message));

  const user = () => me ?? fail("กรุณาเข้าสู่ระบบใหม่");
  const locker = (lockerId: number) => s.lockers.find((l) => l.id === lockerId) ?? fail("ไม่พบช่องนี้");
  const place = (placeId: number) => s.places.find((p) => p.id === placeId) ?? fail("ไม่พบจุดตั้งตู้");
  const places = () => s.places.filter((p) => !p.hidden);
  const lockersIn = (placeId: number) => s.lockers.filter((l) => !l.hidden && l.location_id === placeId).sort((a, b) => a.shelf - b.shelf || a.slot - b.slot);
  const freeCell = (p: Place) => {
    const taken = new Set(lockersIn(p.id).map((l) => `${l.shelf}:${l.slot}`));
    const cell = [...Array(24)].map((_, i) => cellAt(i)).find((c) => !taken.has(`${c.shelf}:${c.slot}`)) ?? fail("จุดนี้เต็มแล้ว (6 ชั้น ชั้นละ 4 ช่อง)");
    p.shelves = Math.max(p.shelves, cell.shelf);
    return cell;
  };
  const lockerName = (lockerId: number) => `${place(locker(lockerId).location_id).name} · ${locker(lockerId).number}`;
  const activeOf = (key: "user_id" | "locker_id", value: number) => s.bookings.find((b) => b.active && b[key] === value);
  const record = (lockerId: number, type: string, reason: string | null = null) => void s.events.push({ id: s.next++, locker_id: lockerId, user_id: me?.id ?? null, type, reason, at: iso() });
  const raise = (b: { locker_id: number; user_id: number }, level: Alert["level"], message: string) => {
    if (!s.alerts.some((a) => !a.resolved && a.locker_id === b.locker_id && a.message === message)) s.alerts.push({ id: s.next++, locker_id: b.locker_id, user_id: b.user_id, level, message, acknowledged: false, resolved: false, at: iso() });
  };
  const resolve = (lockerId: number, messages: string[]) => s.alerts.forEach((a) => a.locker_id === lockerId && messages.includes(a.message) && (a.resolved = true));
  const waiting = (a: Approval) => a.status === "pending" && Date.parse(a.at) > Date.now() - 5 * MINUTE;

  const light = (l: Locker) => {
    const open = s.alerts.filter((a) => a.locker_id === l.id && !a.resolved);
    const booking = activeOf("locker_id", l.id);
    if (open.some((a) => a.level === "urgent" && (!IDENTITY.includes(a.message) || (booking && booking.locked_until > Date.now())))) return "alarm";
    if (l.verifying_until > Date.now() || s.approvals.some((a) => a.booking_id === booking?.id && waiting(a))) return "blue";
    if (open.some((a) => a.level === "warning")) return "yellow";
    return l.status === "available" ? "green" : l.status === "out_of_service" ? "off" : "red";
  };

  const finish = (b: Booking) => {
    const l = locker(b.locker_id);
    Object.assign(b, { active: false, out: l.weight });
    Object.assign(l, { status: "available", weight: 0, verifying_until: 0 });
    resolve(l.id, IDENTITY);
    s.approvals.forEach((a) => a.booking_id === b.id && (a.photo = null));
  };
  const lock = (b: Booking) => Object.assign(b, { locked_until: Date.now() + 5 * MINUTE });
  const wrong = (b: Booking, type: "pin_failed" | "face_failed") => {
    record(b.locker_id, type);
    if (++b.failed < 5) return failSaved(`${type === "pin_failed" ? "PIN ไม่ถูกต้อง" : "ใบหน้าไม่ตรงกับที่ลงทะเบียน"} เหลืออีก ${5 - b.failed} ครั้ง`);
    raise(b, "warning", NEED_EMAIL);
    return failSaved("ยืนยันผิดครบ 5 ครั้ง ต้องยืนยันทางอีเมลที่หน้ารับของ");
  };
  const wrongByOther = (b: Booking) => {
    record(b.locker_id, "pin_failed");
    b.otherFailed = ((b.otherFailed ?? 0) + 1) % 3;
    if (b.otherFailed) return failSaved(`PIN ไม่ถูกต้อง เหลืออีก ${3 - b.otherFailed} ครั้ง`);
    lock(b);
    raise(b, "urgent", WRONG);
    return failSaved("ยืนยันผิดครบ 3 ครั้ง ล็อกช่อง 5 นาที");
  };
  const release = (b: Booking, reason: string | null = null) => {
    finish(b);
    record(b.locker_id, "retrieve", reason);
    return save({ locker: locker(b.locker_id).number });
  };
  const usable = (b: Booking) => (b.locked_until > Date.now() ? fail(b.locked_until >= FOREVER ? ADMIN_ONLY : LOCKED) : b);
  const myBooking = () => {
    const b = usable(activeOf("user_id", user().id) ?? fail("คุณไม่มีช่องที่ฝากอยู่"));
    locker(b.locker_id).verifying_until = 0;
    return b;
  };
  const trustedBooking = () => {
    const b = myBooking();
    return b.failed >= 5 ? fail("ยืนยันผิดครบ 5 ครั้ง ต้องยืนยันทางอีเมลที่หน้ารับของ") : b;
  };
  const otherBooking = () => {
    const b = activeOf("locker_id", Number(body.locker_id));
    return usable(!b || b.user_id === user().id ? fail("ไม่พบของฝากของผู้อื่นในช่องนี้") : b);
  };
  const emailOf = () => {
    const email = text(body, "email", "อีเมล").toLowerCase();
    return /^\S+@\S+$/.test(email) ? email : fail("รูปแบบอีเมลไม่ถูกต้อง");
  };

  if (url.pathname.startsWith("/admin") && user().role !== "admin") fail("คุณไม่มีสิทธิ์ใช้งานส่วนนี้");

  switch (route) {
    case "GET /me":
      return { user: me && { name: me.name, email: me.email, role: me.role, phone: me.phone, avatar: me.avatar, verified: true, has_face: me.face !== null, has_password: true } };
    case "GET /locations":
      return { data: places().map((p) => ({ ...p, lockers: lockersIn(p.id).map((l) => ({ id: l.id, location_id: p.id, number: l.number, status: l.status, light: light(l), shelf: l.shelf, slot: l.slot, online: false, has_item: null })) })) };

    case "POST /register": {
      const name = text(body, "name", "ชื่อ", 100);
      const email = emailOf();
      checkNewPassword(body);
      if (!body.consent) fail("กรุณายอมรับเงื่อนไขการใช้งาน");
      if (s.users.some((u) => u.email === email)) fail("อีเมลนี้มีบัญชีแล้ว ให้เข้าสู่ระบบ");
      s.me = s.next++;
      s.users.push({ id: s.me, name, email, role: "user", phone: null, avatar: null, face: null, joined: iso() });
      return ok();
    }
    case "POST /login": {
      const email = emailOf();
      s.me = (s.users.find((u) => u.email === email) ?? fail("ยังไม่มีบัญชีนี้ในเครื่องนี้ ให้สมัครสมาชิก หรือกดปุ่มบัญชีทดลอง")).id;
      return ok();
    }
    case "POST /logout":
      s.me = null;
      return save(null);
    case "POST /password/forgot":
      emailOf();
      return { message: `โหมดทดลองไม่ส่งอีเมลจริง ใช้รหัส ${DEMO_OTP} ได้เลย` };
    case "POST /password/reset":
      if (body.code !== DEMO_OTP) fail("รหัส OTP ไม่ถูกต้องหรือหมดอายุ");
      checkNewPassword(body);
      return ok();
    case "POST /email/resend":
      return ok();
    case "POST /profile": {
      const u = user();
      const phone = String(body.phone ?? "").trim();
      if (phone && !/^0\d{8,9}$/.test(phone)) fail("เบอร์โทรต้องขึ้นต้นด้วย 0 และมี 9–10 หลัก");
      Object.assign(u, { name: text(body, "name", "ชื่อ", 100), phone: phone || null, avatar: body.avatar || u.avatar });
      return ok();
    }
    case "POST /profile/password":
      user();
      checkNewPassword(body);
      return ok();
    case "POST /face":
    case "DELETE /face": {
      const u = user();
      if (activeOf("user_id", u.id)) fail("เปลี่ยนหรือลบใบหน้าไม่ได้ระหว่างที่มีของฝากอยู่");
      u.face = method === "POST" ? (body.descriptor as number[]) : null;
      return ok();
    }

    case "GET /booking": {
      const u = user();
      const b = activeOf("user_id", u.id);
      const last = b ?? s.bookings.findLast((x) => x.user_id === u.id);
      const l = b && locker(b.locker_id);
      const recent = <T extends { user_id: number | null; locker_id: number }>(list: T[]) => list.filter((x) => x.user_id === u.id).slice(-10).reverse();
      return {
        booking: b && l ? { locker: l.number, location: place(l.location_id).name, started_at: b.started_at, expires_at: b.expires_at, door_closed: true, weight: l.weight, locked_until: b.locked_until > Date.now() && b.locked_until < FOREVER ? iso(b.locked_until) : null, admin_only: b.locked_until >= FOREVER, need_email: b.failed >= 5 } : null,
        receipt: last ? { locker: locker(last.locker_id).number, in: last.in, out: last.out, readings: [last.in] } : null,
        approvals: s.approvals.filter((a) => a.booking_id === b?.id && waiting(a)).map((a) => ({ id: a.id, photo: a.photo, at: a.at })),
        alerts: recent(s.alerts).map((a) => ({ id: a.id, locker: locker(a.locker_id).number, message: a.message, at: a.at })),
        events: recent(s.events).map((e) => ({ id: e.id, type: e.type, locker: locker(e.locker_id).number, at: e.at })),
      };
    }
    case "POST /bookings": {
      const u = user();
      const pin = pinOf(body);
      const hours = Number(body.hours);
      if (!Number.isInteger(hours) || hours < 1 || hours > 24) fail("จำนวนชั่วโมงต้องอยู่ระหว่าง 1 ถึง 24");
      if (!u.face) fail("กรุณาลงทะเบียนใบหน้าก่อนฝากของ");
      if (activeOf("user_id", u.id)) fail("คุณมีช่องที่ฝากอยู่แล้ว จองได้คนละ 1 ช่อง");
      const l = locker(Number(body.locker_id));
      if (l.hidden) fail("ไม่พบช่องนี้");
      if (l.status !== "available") fail("ช่องนี้ไม่ว่างแล้ว กรุณาเลือกช่องอื่น");
      // ไม่มีตู้จริงคอยชั่ง จึงสุ่มน้ำหนักให้ใบเสร็จมีตัวเลข
      const weight = 300 + Math.floor(Math.random() * 170) * 10;
      s.bookings.push({ id: s.next++, user_id: u.id, locker_id: l.id, active: true, pin, started_at: iso(), expires_at: iso(Date.now() + hours * HOUR), failed: 0, locked_until: 0, in: weight, out: null });
      Object.assign(l, { status: "occupied", weight });
      record(l.id, "deposit");
      return save({ locker: l.number });
    }
    case "POST /booking/verifying": {
      const b = activeOf("user_id", user().id);
      if (b) locker(b.locker_id).verifying_until = Date.now() + 30_000;
      return ok();
    }
    case "POST /booking/code": {
      const b = myBooking();
      if (b.failed < 5 && pinOf(body) !== b.pin) return wrong(b, "pin_failed");
      return save({ message: `โหมดทดลองไม่ส่งอีเมลจริง ใช้รหัส ${DEMO_OTP} ได้เลย` });
    }
    case "POST /booking/retrieve/code": {
      const b = myBooking();
      if (body.code === DEMO_OTP) return release(b, "ยืนยันทางอีเมล");
      record(b.locker_id, "email_failed");
      b.codeFailed = (b.codeFailed ?? 0) + 1;
      if (b.codeFailed < 5) return failSaved(`รหัสไม่ถูกต้องหรือหมดอายุ เหลืออีก ${5 - b.codeFailed} ครั้ง`);
      b.locked_until = FOREVER;
      raise(b, "urgent", EMAIL_LOCK);
      return failSaved(ADMIN_ONLY);
    }
    case "POST /booking/pin/check": {
      const b = trustedBooking();
      return pinOf(body) === b.pin ? ok() : wrong(b, "pin_failed");
    }
    case "POST /booking/retrieve": {
      const b = trustedBooking();
      if (pinOf(body) !== b.pin) return wrong(b, "pin_failed");
      if (!sameFace(user().face, body.descriptor)) return wrong(b, "face_failed");
      return release(b);
    }
    case "POST /booking/pin": {
      const b = trustedBooking();
      const pin = pinOf(body);
      if (!sameFace(user().face, body.descriptor)) return wrong(b, "face_failed");
      Object.assign(b, { pin, failed: 0 });
      record(b.locker_id, "pin_reset");
      return ok();
    }

    case "POST /approvals/check": {
      const b = otherBooking();
      return pinOf(body) === b.pin ? ok() : wrongByOther(b);
    }
    case "POST /approvals": {
      const b = otherBooking();
      if (pinOf(body) !== b.pin) return wrongByOther(b);
      const u = user();
      s.approvals = s.approvals.filter((a) => a.booking_id !== b.id || a.requester_id !== u.id);
      const approval: Approval = { id: s.next++, booking_id: b.id, requester_id: u.id, photo: String(body.photo ?? ""), status: "pending", at: iso() };
      s.approvals.push(approval);
      raise(b, "warning", WAITING);
      record(b.locker_id, "approval_requested");
      return save({ id: approval.id });
    }
    case "GET /approvals/:id": {
      const a = s.approvals.find((x) => x.id === id && x.requester_id === user().id) ?? fail("ไม่พบคำขอนี้");
      return { status: a.status === "pending" && !waiting(a) ? "expired" : a.status };
    }
    case "POST /booking/approvals/:id": {
      const b = myBooking();
      const a = s.approvals.find((x) => x.id === id && x.booking_id === b.id && waiting(x)) ?? fail("คำขอนี้หมดอายุแล้ว");
      Object.assign(a, { status: body.allow ? "allowed" : "denied", photo: null });
      resolve(b.locker_id, [WAITING]);
      record(b.locker_id, body.allow ? "approval_allowed" : "approval_denied");
      if (body.allow) finish(b);
      else {
        lock(b);
        raise(b, "urgent", DENIED);
      }
      return ok();
    }

    case "GET /admin/overview": {
      const q = Object.fromEntries(url.searchParams);
      const day = (at: string) => at.slice(0, 10);
      const emailById = (userId: number | null) => s.users.find((u) => u.id === userId)?.email ?? null;
      const events = s.events.filter(
        (e) =>
          (!q.locker || e.locker_id === Number(q.locker)) &&
          (!q.location || locker(e.locker_id).location_id === Number(q.location)) &&
          (!q.user || emailById(e.user_id)?.includes(q.user.toLowerCase())) &&
          (!q.from || day(e.at) >= q.from) &&
          (!q.to || day(e.at) <= q.to),
      );
      return {
        device: { seen: null, online: false },
        locations: places(),
        lockers: places().flatMap((p) => lockersIn(p.id)).map((l) => {
          const b = activeOf("locker_id", l.id);
          return { id: l.id, number: l.number, location_id: l.location_id, shelf: l.shelf, slot: l.slot, online: false, has_item: null, name: lockerName(l.id), status: l.status, light: light(l), door_closed: true, weight: l.weight, user: b ? emailById(b.user_id) : null, started_at: b?.started_at ?? null, overdue: !!b && Date.parse(b.expires_at) < Date.now() };
        }),
        alerts: [...s.alerts].reverse().sort((a, b) => Number(a.resolved) - Number(b.resolved)).slice(0, 100).map((a) => ({ id: a.id, locker: lockerName(a.locker_id), message: a.message, level: a.level, acknowledged: a.acknowledged, resolved: a.resolved, at: a.at })),
        events: events.slice(-200).reverse().map((e) => ({ id: e.id, at: e.at, locker: lockerName(e.locker_id), user: emailById(e.user_id), type: e.type, reason: e.reason })),
      };
    }
    case "POST /admin/alerts/:id": {
      const a = s.alerts.find((x) => x.id === id) ?? fail("ไม่พบข้อมูล");
      a[body.action === "resolve" ? "resolved" : "acknowledged"] = true;
      return ok();
    }
    case "POST /admin/lockers/:id/open": {
      const l = locker(id);
      const reason = text(body, "reason", "เหตุผล");
      if (!body.password && !sameFace(user().face, body.descriptor)) fail("ใบหน้าผู้ดูแลไม่ตรง");
      const b = activeOf("locker_id", l.id);
      if (b) {
        finish(b);
        raise(b, "warning", `ผู้ดูแลเปิดช่องของคุณ: ${reason}`);
      }
      record(l.id, "admin_open", reason);
      return ok();
    }
    case "POST /admin/lockers/:id/maintenance": {
      const l = locker(id);
      if (activeOf("locker_id", l.id)) fail("ช่องนี้มีของฝากอยู่");
      l.status = l.status === "out_of_service" ? "available" : "out_of_service";
      record(l.id, "maintenance");
      return ok();
    }
    case "DELETE /admin/lockers/:id":
      if (activeOf("locker_id", id)) fail("ช่องนี้มีของฝากอยู่");
      locker(id).hidden = true;
      return ok();
    case "POST /admin/layout": {
      for (const m of (body.locations ?? []) as { id: number; shelves: number }[]) place(m.id).shelves = m.shelves;
      for (const { id: lockerId, ...cell } of (body.lockers ?? []) as { id: number; location_id: number; shelf: number; slot: number }[]) Object.assign(locker(lockerId), cell);
      const shown = places().flatMap((p) => lockersIn(p.id));
      if (new Set(shown.map((l) => `${l.location_id}:${l.shelf}:${l.slot}`)).size !== shown.length) fail("มีช่องซ้อนกันอยู่ กรุณาลองใหม่");
      if (shown.some((l) => l.shelf > place(l.location_id).shelves)) fail("ย้ายช่องออกจากชั้นนี้ก่อน แล้วค่อยลดชั้น");
      return ok();
    }
    case "POST /admin/locations":
    case "POST /admin/locations/:id": {
      const name = text(body, "name", "ชื่อจุดตั้งตู้", 100);
      if (places().some((p) => p.name === name && p.id !== id)) fail("มีจุดตั้งตู้ชื่อนี้แล้ว");
      const coordinate = (key: string) => (body[key] === undefined || body[key] === null || body[key] === "" ? null : Number(body[key]));
      const data = { name, address: text(body, "address", "ที่อยู่"), latitude: coordinate("latitude"), longitude: coordinate("longitude") };
      if ((data.latitude === null) !== (data.longitude === null)) fail("กรุณากรอกละติจูดและลองจิจูดให้ครบทั้งคู่");
      if (id) Object.assign(place(id), data);
      else s.places.push({ id: s.next++, ...data, price_per_hour: 0, shelves: 1 });
      return ok();
    }
    case "POST /admin/locations/:id/price": {
      const price = Number(body.price_per_hour);
      if (!Number.isInteger(price) || price < 0 || price > 1000) fail("ราคาต้องอยู่ระหว่าง 0 ถึง 1000");
      place(id).price_per_hour = price;
      return ok();
    }
    case "POST /admin/locations/:id/lockers": {
      const number = text(body, "number", "เลขช่อง", 10);
      const old = s.lockers.find((l) => l.number === number);
      if (old && !old.hidden) fail("มีช่องเลขนี้แล้ว");
      const cell = { location_id: place(id).id, ...freeCell(place(id)) };
      if (old) Object.assign(old, cell, { hidden: false, status: "available" });
      else s.lockers.push({ id: s.next++, number, status: "available", weight: 0, verifying_until: 0, ...cell });
      return ok();
    }
    case "DELETE /admin/locations/:id":
      if (lockersIn(id).some((l) => activeOf("locker_id", l.id))) fail("จุดนี้มีของฝากอยู่ ต้องรับของให้หมดก่อน");
      lockersIn(id).forEach((l) => (l.hidden = true));
      place(id).hidden = true;
      return ok();
    case "GET /admin/users":
      return {
        users: s.users.map((u) => {
          const b = activeOf("user_id", u.id);
          return { id: u.id, name: u.name, email: u.email, role: u.role, verified: true, google: false, has_face: u.face !== null, locker: b ? locker(b.locker_id).number : null, joined: u.joined };
        }),
      };
    case "POST /admin/users/:id/role": {
      if (id === user().id) fail("เปลี่ยนสิทธิ์ของตัวเองไม่ได้");
      (s.users.find((u) => u.id === id) ?? fail("ไม่พบข้อมูล")).role = body.role === "admin" ? "admin" : "user";
      return ok();
    }
  }
  return fail("ไม่พบ API นี้");
}
