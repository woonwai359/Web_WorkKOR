import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

// โหมดทดลองไม่ใช้ฐานข้อมูล จำลองแค่ localStorage
const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) },
});
const { demoApi } = await import("../app/_demo/backend.ts");
const { ACCOUNTS, SKIP_FACE } = await import("../app/_demo/shared.ts");

/* eslint-disable @typescript-eslint/no-explicit-any */
const call = (method: string, path: string, body?: unknown): any => demoApi(path, method, body);
const login = (email: string) => call("POST", "/login", { email, password: "whatever-secret" });
const light = (id: number) => call("GET", "/locations").data.flatMap((p: any) => p.lockers).find((l: any) => l.id === id).light;
const face = Array(128).fill(0.1);
const stranger = Array(128).fill(-0.1);

beforeEach(() => memory.clear());

test("deposit, wrong face, then retrieve", () => {
  assert.throws(() => call("POST", "/bookings", { locker_id: 1, pin: "1234", hours: 2 }), /เข้าสู่ระบบ/);
  login(ACCOUNTS.user);
  call("POST", "/face", { descriptor: face });
  call("POST", "/bookings", { locker_id: 1, pin: "1234", hours: 2 });
  assert.equal(light(1), "red");
  assert.throws(() => call("POST", "/bookings", { locker_id: 4, pin: "1234", hours: 2 }), /คนละ 1 ช่อง/);
  assert.throws(() => call("POST", "/booking/retrieve", { pin: "1234", descriptor: stranger }), /ใบหน้าไม่ตรง/);
  call("POST", "/booking/retrieve", { pin: "1234", descriptor: SKIP_FACE });
  assert.equal(light(1), "green");
  const mine = call("GET", "/booking");
  assert.equal(mine.booking, null);
  assert.equal(mine.receipt.in, mine.receipt.out);
});

test("five wrong pins need email, five wrong codes need the admin", () => {
  login(ACCOUNTS.friend);
  for (const message of [/เหลืออีก 4/, /เหลืออีก 3/, /เหลืออีก 2/, /เหลืออีก 1/, /ทางอีเมล/]) assert.throws(() => call("POST", "/booking/pin/check", { pin: "0000" }), message);
  assert.throws(() => call("POST", "/booking/pin/check", { pin: "1234" }), /ทางอีเมล/);
  assert.equal(call("GET", "/booking").booking.need_email, true);
  call("POST", "/booking/code", {});
  for (let i = 0; i < 5; i++) assert.throws(() => call("POST", "/booking/retrieve/code", { code: "000000" }));
  assert.equal(light(2), "alarm");
  assert.throws(() => call("POST", "/booking/retrieve/code", { code: "123456" }), /ผู้ดูแล/);
  login(ACCOUNTS.admin);
  call("POST", "/admin/lockers/2/open", { reason: "ช่วยเปิด", password: "x" });
  assert.notEqual(light(2), "alarm");
});

test("a failed scan can be replaced by the emailed code", () => {
  login(ACCOUNTS.friend);
  call("POST", "/booking/code", { pin: "1234" });
  call("POST", "/booking/retrieve/code", { code: "123456" });
  assert.equal(light(2), "green");
});

test("someone else collects after the owner allows", () => {
  login(ACCOUNTS.user);
  const { id } = call("POST", "/approvals", { locker_id: 2, pin: "1234", photo: "data:image/jpeg;base64,AAAA" });
  assert.equal(light(2), "blue");
  login(ACCOUNTS.friend);
  assert.equal(call("GET", "/booking").approvals.length, 1);
  call("POST", `/booking/approvals/${id}`, { allow: true });
  assert.equal(light(2), "green");
  login(ACCOUNTS.user);
  assert.equal(call("GET", `/approvals/${id}`).status, "allowed");
});

test("admin pages work and stay closed to users", () => {
  login(ACCOUNTS.user);
  assert.throws(() => call("GET", "/admin/overview"), /ไม่มีสิทธิ์/);
  login(ACCOUNTS.admin);
  call("POST", "/admin/lockers/2/open", { reason: "ทดสอบ", password: "x" });
  const { events, lockers } = call("GET", "/admin/overview?user=admin");
  assert.equal(events[0].reason, "ทดสอบ");
  assert.equal(lockers.length, 12);
  call("POST", "/admin/locations", { name: "หอสมุด", address: "ชั้น 1" });
  const place = call("GET", "/admin/overview").locations.at(-1);
  call("POST", `/admin/locations/${place.id}/lockers`, { number: "Z1" });
  call("POST", `/admin/locations/${place.id}`, { name: "หอสมุดกลาง", address: "ชั้น 2", latitude: "18.9", longitude: "99" });
  const added = call("GET", "/admin/overview").lockers.at(-1);
  assert.deepEqual([added.number, added.shelf, added.slot], ["Z1", 1, 1]);
  call("POST", "/admin/layout", { lockers: [{ id: added.id, location_id: 1, shelf: 1, slot: 1 }, { id: 1, location_id: place.id, shelf: 1, slot: 1 }] });
  assert.equal(call("GET", "/locations").data[0].lockers[0].number, "Z1");
  assert.throws(() => call("POST", "/admin/layout", { lockers: [{ id: added.id, location_id: 1, shelf: 1, slot: 2 }] }), /ซ้อน/);
  call("DELETE", `/admin/locations/${place.id}`);
  assert.equal(call("GET", "/locations").data.length, 2);
  assert.equal(call("GET", "/admin/users").users.length, 3);
});

test("passwords are never stored", () => {
  call("POST", "/register", { name: "ใหม่", email: "new@example.test", password: "my-real-pass1", password_confirmation: "my-real-pass1", consent: true });
  login("new@example.test");
  assert.equal(call("GET", "/me").user.email, "new@example.test");
  assert.ok(![...memory.values()].join().match(/my-real-pass1|whatever-secret/));
});
