import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { captureMail, Client, createTables, db, face, freeLocker, light, lockerStatus, now, resetData, seed, signIn, stranger, travel, useDatabase } from "./helpers.ts";

useDatabase();
beforeEach(resetData);

const KEY = { "X-Device-Key": "test-device-key" };
const device = new Client();

/** กดแป้นที่ตู้ */
const press = async (number: string, body: { pin?: string; open?: boolean }) => (await device.expect(200, "POST", "/api/device/key", { number, ...body }, KEY)) as { result: string; left?: number };
const board = (...lockers: [string, boolean, boolean?][]) => device.expect(200, "POST", "/api/device/sync", { lockers: lockers.map(([number, item, closed = true]) => ({ number, item, closed })) }, KEY);

/** จองและตั้ง PIN 1234 บนเว็บ ยังไม่ได้ไปที่ตู้ */
async function reserve() {
  const owner = await signIn({ withFace: true });
  const locker = await freeLocker();
  await owner.client.expect(201, "POST", "/api/bookings", { locker_id: locker.id, pin: "1234", hours: 2 });
  return { ...owner, locker };
}
/** กด PIN ที่ตู้ ใส่ของ และปิดตู้แล้ว */
async function deposit() {
  const r = await reserve();
  assert.equal((await press(r.locker.number, { pin: "1234" })).result, "open");
  return r;
}
const stageOf = async (client: Client) => (await client.expect(200, "GET", "/api/booking")).booking?.stage ?? null;
/** หลังยืนยันตัวแล้ว: กดเปิดที่ตู้ หยิบของ ปิดตู้ */
async function takeOut(number: string) {
  assert.equal((await press(number, { open: true })).result, "open");
  await board([number, true, false]);
  await board([number, false, true]);
}

test("the whole journey: reserve, PIN at the locker, store, PIN, face scan, open, close", async () => {
  const { client, locker } = await reserve();
  assert.equal(await light(locker.id), "blue");
  assert.equal(await stageOf(client), "reserved");
  assert.deepEqual((await board([locker.number, false])).open, []); // เว็บเปิดตู้เองไม่ได้
  assert.equal((await press(locker.number, { open: true })).result, "pin");

  assert.equal((await press(locker.number, { pin: "1234" })).result, "open");
  await board([locker.number, false, false]);
  await board([locker.number, true, true]);
  assert.equal(await stageOf(client), "stored");
  assert.equal(await light(locker.id), "red");

  // สแกนหน้าโดยยังไม่ได้กด PIN ที่ตู้ไม่ได้
  await client.expect(409, "POST", "/api/booking/face", { descriptor: face });
  assert.equal((await press(locker.number, { pin: "1234" })).result, "scan");
  assert.equal(await stageOf(client), "requested");
  assert.equal(await light(locker.id), "blue");
  assert.equal((await press(locker.number, { open: true })).result, "scan");

  assert.deepEqual(await client.expect(200, "POST", "/api/booking/face", { descriptor: face }), { next: "open" });
  assert.deepEqual((await board([locker.number, true])).ready, [locker.number]);
  assert.equal(await stageOf(client), "approved");
  await takeOut(locker.number);
  assert.equal(await stageOf(client), null);
  assert.equal(await lockerStatus(locker.id), "available");
  assert.equal(await light(locker.id), "green");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "empty");
});

test("choosing a locker turns it blue and keeps others out", async () => {
  const a = await signIn({ withFace: true });
  const b = await signIn({ withFace: true });
  const { id } = await freeLocker();
  await new Client().expect(401, "POST", "/api/lockers/hold", { locker_id: id });
  await a.client.expect(200, "POST", "/api/lockers/hold", { locker_id: id });
  assert.equal(await light(id), "blue");
  const mine = async (c: Client) => (await c.expect(200, "GET", "/api/locations")).data[0].lockers.find((l: { id: number }) => l.id === id).mine;
  assert.deepEqual([await mine(a.client), await mine(b.client), await mine(new Client())], [true, false, false]);
  await b.client.expect(409, "POST", "/api/lockers/hold", { locker_id: id });
  await b.client.expect(409, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 1 });
  // เปลี่ยนใจไปช่องอื่น ช่องเดิมว่างทันที
  await a.client.expect(200, "POST", "/api/lockers/hold", { locker_id: id + 1 });
  assert.equal(await light(id), "green");
  await a.client.expect(200, "DELETE", "/api/lockers/hold");
  assert.equal(await light(id + 1), "green");
  // ปิดเว็บทิ้งไว้ หลุดเองใน 1 นาที
  await a.client.expect(200, "POST", "/api/lockers/hold", { locker_id: id });
  travel(2);
  assert.equal(await light(id), "green");
  await b.client.expect(201, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 1 });
});

test("a reservation not confirmed at the locker within 10 minutes is cancelled", async () => {
  const { client, locker } = await reserve();
  travel(9);
  assert.equal(await stageOf(client), "reserved");
  travel(2);
  assert.equal((await press(locker.number, { pin: "1234" })).result, "empty");
  assert.equal(await stageOf(client), null);
  assert.equal(await lockerStatus(locker.id), "available");
  await client.expect(201, "POST", "/api/bookings", { locker_id: locker.id, pin: "1234", hours: 1 });
  await client.expect(200, "DELETE", "/api/booking"); // ยกเลิกเอง
  assert.equal(await light(locker.id), "green");
});

test("a scan request and an approval both expire, the item stays stored", async () => {
  const { client, locker } = await deposit();
  await press(locker.number, { pin: "1234" });
  travel(11);
  assert.equal(await stageOf(client), "stored");
  await client.expect(409, "POST", "/api/booking/face", { descriptor: face });
  await press(locker.number, { pin: "1234" });
  await client.expect(200, "POST", "/api/booking/face", { descriptor: face });
  travel(6);
  assert.equal((await press(locker.number, { open: true })).result, "pin");
  assert.equal(await stageOf(client), "stored");
  await client.expect(409, "DELETE", "/api/booking"); // ใส่ของแล้วยกเลิกไม่ได้
});

test("storage time starts when the locker opens, not when it was reserved", async () => {
  const { client, locker } = await reserve();
  travel(8);
  await press(locker.number, { pin: "1234" });
  const { booking } = await client.expect(200, "GET", "/api/booking");
  assert.equal(new Date(booking.expires_at).getTime() - new Date(booking.started_at).getTime(), 2 * 3_600_000);
  assert.ok(Math.abs(new Date(booking.started_at).getTime() - now().getTime()) < 3000);
});

test("two people booking the same locker at once: only one wins", async () => {
  const people = await Promise.all([1, 2, 3].map(() => signIn({ withFace: true })));
  const { id } = await freeLocker();
  const replies = await Promise.all(people.map((p) => p.client.post("/api/bookings", { locker_id: id, pin: "1234", hours: 1 })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409, 409]);
});

test("one booking per person, and face data is locked while storing", async () => {
  const { client } = await deposit();
  await client.expect(409, "POST", "/api/bookings", { locker_id: (await freeLocker()).id, pin: "1234", hours: 2 });
  await client.expect(409, "DELETE", "/api/face");
});

test("only the board can use the keypad", async () => {
  const { client, locker } = await reserve();
  await device.expect(401, "POST", "/api/device/key", { number: locker.number, pin: "1234" });
  await client.expect(401, "POST", "/api/device/key", { number: locker.number, pin: "1234" }, { "X-Device-Key": "wrong" });
  await device.expect(422, "POST", "/api/device/key", { number: locker.number, pin: "12" }, KEY);
  assert.equal((await press("NOPE", { pin: "1234" })).result, "empty");
});

/** ขอรหัส แล้วอ่านจากอีเมลที่ระบบส่ง */
async function askCode(client: Client) {
  const mail = await captureMail(() => client.expect(200, "POST", "/api/booking/code"));
  return /\b\d{6}\b/.exec(mail)![0];
}
const wrongCode = (code: string) => (code === "000000" ? "111111" : "000000");
const checkCode = (client: Client, status: number, code: string) => client.expect(status, "POST", "/api/booking/code/check", { code });

test("rule 1: five wrong attempts leave email as the only way", async () => {
  const { client, locker } = await deposit();
  for (const left of [4, 3, 2]) assert.deepEqual(await press(locker.number, { pin: "0000" }), { result: "wrong", left });
  await press(locker.number, { pin: "1234" });
  await client.expect(422, "POST", "/api/booking/face", { descriptor: stranger });
  assert.equal((await press(locker.number, { pin: "0000" })).result, "email");
  // PIN และใบหน้าที่ถูกก็ใช้ไม่ได้แล้ว และตั้ง PIN ใหม่เพื่อเลี่ยงไม่ได้
  assert.equal((await press(locker.number, { pin: "1234" })).result, "email");
  await client.expect(423, "POST", "/api/booking/face", { descriptor: face });
  await client.expect(423, "POST", "/api/booking/pin", { pin: "5678", descriptor: face });
  const { booking } = await client.expect(200, "GET", "/api/booking");
  assert.deepEqual([booking.need_email, booking.admin_only], [true, false]);
  assert.deepEqual(await checkCode(client, 200, await askCode(client)), { next: "open" });
  await takeOut(locker.number);
  assert.equal(await light(locker.id), "green");
});

test("rule 1 before anything is stored: email only unlocks the keypad again", async () => {
  const { client, locker } = await reserve();
  for (let i = 0; i < 5; i++) await press(locker.number, { pin: "0000" });
  assert.deepEqual(await checkCode(client, 200, await askCode(client)), { next: "pin" });
  assert.equal((await press(locker.number, { open: true })).result, "pin");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "open");
  assert.equal(await stageOf(client), "stored");
});

test("rule 2: a failed scan can use email, but only after the PIN at the locker", async () => {
  const { client, locker, id } = await deposit();
  await client.expect(409, "POST", "/api/booking/code");
  await press(locker.number, { pin: "1234" });
  await checkCode(client, 200, await askCode(client));
  await takeOut(locker.number);
  const types = (await db.query("SELECT type FROM events WHERE user_id = ? ORDER BY id", [id])).map((e) => e.type);
  assert.deepEqual(types, ["reserve", "deposit", "scan_requested", "email_ok", "retrieve"]);
});

test("rule 3: the code lasts 15 minutes and a new one replaces it", async () => {
  const { client, locker } = await deposit();
  await press(locker.number, { pin: "1234" });
  const first = await askCode(client);
  const second = await askCode(client);
  if (first !== second) await checkCode(client, 422, first);
  travel(16);
  await checkCode(client, 422, second);
  await press(locker.number, { pin: "1234" });
  await checkCode(client, 200, await askCode(client));
});

test("rule 5: five wrong codes lock it until the admin opens", async () => {
  const { client, locker, email } = await deposit();
  await press(locker.number, { pin: "1234" });
  let code = await askCode(client);
  for (let i = 0; i < 3; i++) await checkCode(client, 422, wrongCode(code));
  code = await askCode(client); // ขอรหัสใหม่ไม่ทำให้เริ่มนับใหม่
  await checkCode(client, 422, wrongCode(code));
  await checkCode(client, 423, wrongCode(code));
  travel(60 * 24 * 30);
  await client.expect(200, "POST", "/api/login", { email, password: "secret123" }, { "X-Real-IP": "later" });
  await checkCode(client, 423, code);
  await client.expect(423, "POST", "/api/booking/code");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "locked");
  assert.equal((await press(locker.number, { open: true })).result, "locked");
  const { booking } = await client.expect(200, "GET", "/api/booking");
  assert.deepEqual([booking.admin_only, booking.locked_until], [true, null]);
  assert.equal(await light(locker.id), "alarm");

  const { client: admin } = await signIn({ role: "admin" });
  await admin.expect(200, "POST", `/api/admin/lockers/${locker.id}/open`, { reason: "ยืนยันตัวแล้ว", password: "secret123" });
  assert.deepEqual((await board([locker.number, true])).open, [locker.number]);
  assert.equal(await lockerStatus(locker.id), "available");
  assert.notEqual(await light(locker.id), "alarm");
});

test("codes and PINs sent at the same time cannot beat the limit", async () => {
  const { client, locker } = await deposit();
  await press(locker.number, { pin: "1234" });
  const code = await askCode(client);
  const replies = await Promise.all(Array.from({ length: 9 }, () => client.post("/api/booking/code/check", { code: wrongCode(code) })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [422, 422, 422, 422, 423, 423, 423, 423, 423]);

  const { locker: other } = await deposit();
  const pins = await Promise.all(Array.from({ length: 8 }, () => press(other.number, { pin: "0000" })));
  assert.deepEqual(pins.map((r) => r.result).sort(), [...Array(4).fill("email"), ...Array(4).fill("wrong")]);
});

test("another person's code or login cannot approve my locker", async () => {
  const { client: a, locker: la } = await deposit();
  const { client: b, locker: lb } = await deposit();
  await press(la.number, { pin: "1234" });
  await press(lb.number, { pin: "1234" });
  const code = await askCode(a);
  const mine = await askCode(b);
  if (code !== mine) await checkCode(b, 422, code);
  await new Client().expect(401, "POST", "/api/booking/code/check", { code: mine });
  await new Client().expect(401, "POST", "/api/booking/code");
  await a.expect(200, "POST", "/api/booking/face", { descriptor: face });
  assert.equal(await stageOf(b), "requested");
});

test("codes can be requested only 3 times a minute", async () => {
  const { client, locker } = await deposit();
  await press(locker.number, { pin: "1234" });
  for (let i = 0; i < 3; i++) await askCode(client);
  await client.expect(429, "POST", "/api/booking/code");
});

test("someone collecting for a friend still gets 3 tries and does not use up the owner's", async () => {
  const { client: owner, locker } = await deposit();
  const { client: friend } = await signIn();
  const body = { locker_id: locker.id, pin: "0000" };
  await friend.expect(422, "POST", "/api/approvals/check", body);
  await friend.expect(422, "POST", "/api/approvals/check", body);
  await friend.expect(423, "POST", "/api/approvals/check", body);
  assert.equal(await light(locker.id), "alarm");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "wait");
  travel(6);
  assert.equal((await press(locker.number, { pin: "1234" })).result, "scan");
  assert.equal((await owner.expect(200, "GET", "/api/booking")).booking.need_email, false);
});

test("pin can be reset only with the owner face", async () => {
  const { client, locker } = await deposit();
  await client.expect(422, "POST", "/api/booking/pin", { pin: "9999", descriptor: stranger });
  await client.expect(200, "POST", "/api/booking/pin", { pin: "5678", descriptor: face });
  assert.equal((await press(locker.number, { pin: "1234" })).result, "wrong");
  assert.equal((await press(locker.number, { pin: "5678" })).result, "scan");
});

test("the locker is blue during any face scan, then goes back to red", async () => {
  const { client, locker } = await deposit();
  assert.equal(await light(locker.id), "red");
  await client.expect(200, "POST", "/api/booking/verifying"); // กำลังสแกนเพื่อตั้ง PIN ใหม่
  assert.equal(await light(locker.id), "blue");
  await client.expect(200, "POST", "/api/booking/pin", { pin: "5678", descriptor: face });
  assert.equal(await light(locker.id), "red");
  await client.expect(200, "POST", "/api/booking/verifying");
  travel(1); // ปิดหน้าไปเฉยๆ
  assert.equal(await light(locker.id), "red");
  await press(locker.number, { pin: "5678" }); // สแกนเพื่อเอาของออก
  assert.equal(await light(locker.id), "blue");
});

test("deposit needs login and a registered face", async () => {
  const body = { locker_id: (await freeLocker()).id, pin: "1234", hours: 2 };
  await new Client().expect(401, "POST", "/api/bookings", body);
  await (await signIn()).client.expect(409, "POST", "/api/bookings", body);
});

test("user chooses how many hours up to 24", async () => {
  const { client } = await signIn({ withFace: true });
  const { id } = await freeLocker();
  await client.expect(422, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 25 });
  await client.expect(422, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 0 });
  const before = now().getTime();
  await client.expect(201, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 3 });
  const { booking } = await client.expect(200, "GET", "/api/booking");
  const start = new Date(booking.started_at).getTime();
  assert.equal(new Date(booking.expires_at).getTime() - start, 3 * 3_600_000);
  assert.ok(start >= before && start <= now().getTime());
});

test("friend can collect only after the owner allows", async () => {
  const { client: owner, locker } = await deposit();
  const { client: friend } = await signIn();
  await friend.expect(200, "POST", "/api/approvals/check", { locker_id: locker.id, pin: "1234" });
  const { id } = await friend.expect(201, "POST", "/api/approvals", { locker_id: locker.id, pin: "1234", photo: "data:image/jpeg;base64,AAAA" });
  assert.equal((await friend.expect(200, "GET", `/api/approvals/${id}`)).status, "pending");
  await friend.expect(404, "POST", `/api/booking/approvals/${id}`, { allow: true });
  await owner.expect(404, "GET", `/api/approvals/${id}`);

  assert.equal((await owner.expect(200, "GET", "/api/booking")).approvals.length, 1);
  await owner.expect(200, "POST", `/api/booking/approvals/${id}`, { allow: true });
  assert.equal(await lockerStatus(locker.id), "occupied"); // เพื่อนต้องกดเปิดที่ตู้เอง
  await takeOut(locker.number);
  assert.equal(await lockerStatus(locker.id), "available");
  const saved = await db.one("SELECT status, photo FROM approvals WHERE id = ?", [id]);
  assert.deepEqual({ ...saved }, { status: "allowed", photo: null });
});

test("denied or late approval keeps the locker closed", async () => {
  const { client: owner, locker } = await deposit();
  const { client: friend } = await signIn();
  const ask = async () => (await friend.expect(201, "POST", "/api/approvals", { locker_id: locker.id, pin: "1234", photo: "data:image/jpeg;base64,AAAA" })).id;
  const late = await ask();
  travel(6);
  assert.equal((await friend.expect(200, "GET", `/api/approvals/${late}`)).status, "expired");
  await owner.expect(404, "POST", `/api/booking/approvals/${late}`, { allow: true });
  await owner.expect(200, "POST", `/api/booking/approvals/${await ask()}`, { allow: false });
  assert.equal(await lockerStatus(locker.id), "occupied");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "wait");
});

test("only admin can open a locker and device gets the command once", async () => {
  const locker = await freeLocker();
  await (await signIn()).client.expect(403, "GET", "/api/admin/overview");
  const { client: admin } = await signIn({ role: "admin", withFace: true });
  const url = `/api/admin/lockers/${locker.id}/open`;
  await admin.expect(422, "POST", url, { reason: "ทดสอบ", descriptor: stranger });
  await admin.expect(200, "POST", url, { reason: "ทดสอบ", descriptor: face });
  const overview = await admin.expect(200, "GET", "/api/admin/overview?user=example&from=2020-01-01");
  assert.equal(overview.events[0].reason, "ทดสอบ");

  await device.expect(401, "GET", "/api/device/commands");
  assert.deepEqual((await device.expect(200, "GET", "/api/device/commands", undefined, KEY)).open, [locker.number]);
  assert.deepEqual((await device.expect(200, "GET", "/api/device/commands", undefined, KEY)).open, []);
  assert.equal((await admin.expect(200, "GET", "/api/admin/overview")).device.online, true);
});

test("open command expires after a minute", async () => {
  const { client: admin } = await signIn({ role: "admin" });
  await admin.expect(200, "POST", `/api/admin/lockers/${(await freeLocker()).id}/open`, { reason: "ทดสอบ", password: "secret123" });
  travel(2);
  assert.deepEqual((await device.expect(200, "GET", "/api/device/commands", undefined, KEY)).open, []);
});

test("device sensors record weight and raise alerts", async () => {
  const { client, locker } = await deposit();
  const send = (closed: boolean, grams: number) => device.expect(200, "POST", "/api/device/status", { locker: locker.number, door_closed: closed, weight_grams: grams }, KEY);
  await send(true, 1250);
  const { receipt } = await client.expect(200, "GET", "/api/booking");
  assert.equal(receipt.in, 1250);
  assert.deepEqual(receipt.readings, [1250]);
  travel(5);
  await send(true, 100);
  assert.ok(await db.one("SELECT id FROM alerts WHERE message = 'น้ำหนักหายโดยไม่มีการเปิดตู้'"));
  await send(false, 100);
  assert.equal((await device.expect(200, "GET", "/api/device/commands", undefined, KEY)).lights[locker.number], "alarm");
});

test("admin manages locations and lockers without reseeding samples", async () => {
  const { client: admin } = await signIn({ role: "admin" });
  const { location_id: id } = await freeLocker();
  await admin.expect(200, "POST", `/api/admin/locations/${id}`, { name: "หอสมุด", address: "ชั้น 1", latitude: "18.9", longitude: "99.01" });
  await admin.expect(422, "POST", "/api/admin/locations", { name: "หอสมุด", address: "ซ้ำ" });
  await admin.expect(422, "POST", "/api/admin/locations", { name: "ใหม่", address: "x", latitude: 18 });
  await admin.expect(200, "POST", `/api/admin/locations/${id}/price`, { price_per_hour: 10 });
  await admin.expect(201, "POST", `/api/admin/locations/${id}/lockers`, { number: "Z1" });
  await admin.expect(422, "POST", `/api/admin/locations/${id}/lockers`, { number: "Z1" });
  await admin.expect(200, "DELETE", `/api/admin/lockers/${(await db.one("SELECT id FROM lockers WHERE number = 'Z1'"))!.id}`);

  await seed();
  const { data } = await new Client().expect(200, "GET", "/api/locations");
  assert.equal(data.length, 2);
  assert.equal(data[0].name, "หอสมุด");
  assert.equal(data[0].latitude, 18.9);
});

test("admin confirms with password and manages users", async () => {
  const { client: admin, id: adminId } = await signIn({ role: "admin" });
  const other = await signIn();
  const locker = await freeLocker();
  const url = `/api/admin/lockers/${locker.id}/open`;
  await admin.expect(422, "POST", url, { reason: "ทดสอบ", password: "wrong" });
  await admin.expect(200, "POST", url, { reason: "ทดสอบ", password: "secret123" });
  assert.equal((await admin.expect(200, "GET", "/api/admin/users")).users.length, 2);
  await admin.expect(409, "POST", `/api/admin/users/${adminId}/role`, { role: "user" });
  await admin.expect(200, "POST", `/api/admin/users/${other.id}/role`, { role: "admin" });
  await other.client.expect(200, "GET", "/api/admin/overview");
  // ช่องมีประวัติแล้ว ลบได้โดยประวัติไม่หาย
  await admin.expect(200, "DELETE", `/api/admin/lockers/${locker.id}`);
  assert.ok((await admin.expect(200, "GET", "/api/admin/overview")).events.some((e: { type: string }) => e.type === "admin_open"));
});

test("admin toggles maintenance only on an empty locker", async () => {
  const { locker } = await deposit();
  const { client: admin } = await signIn({ role: "admin" });
  await admin.expect(409, "POST", `/api/admin/lockers/${locker.id}/maintenance`);
  const free = await freeLocker();
  await admin.expect(200, "POST", `/api/admin/lockers/${free.id}/maintenance`);
  assert.equal(await light(free.id), "off");
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const all = async () => (await new Client().expect(200, "GET", "/api/locations")).data as any[];
const find = async (number: string) => (await all()).flatMap((p) => p.lockers).find((l: any) => l.number === number);
const openAlerts = async (id: number) => (await db.query("SELECT message FROM alerts WHERE locker_id = ? AND resolved_at IS NULL ORDER BY id", [id])).map((a) => a.message);

test("board creates its own 3 lockers and the web shows what the board reports", async () => {
  await device.expect(401, "POST", "/api/device/sync", { lockers: [{ number: "T1", item: false, closed: true }] });
  const reply = await board(["T1", false], ["T2", false], ["T3", false]);
  assert.deepEqual(reply, { open: [], lights: { T1: "green", T2: "green", T3: "green" }, ready: [] });
  const place = (await all()).find((p) => p.name === "ตู้จาก Wokwi");
  assert.deepEqual(place.lockers.map((l: any) => [l.number, l.shelf, l.slot, l.online, l.has_item]), [["T1", 1, 1, true, false], ["T2", 1, 2, true, false], ["T3", 1, 3, true, false]]);
  await board(["T1", false], ["T2", false], ["T3", false]);
  assert.equal((await all()).length, 3);
  travel(1); // บอร์ดหยุดส่ง
  assert.deepEqual([(await find("T1")).online, (await find("T1")).has_item], [false, null]);
});

test("an item left behind keeps the locker yellow until it is taken", async () => {
  await board(["T1", false]);
  const { client } = await signIn({ withFace: true });
  const { id } = await find("T1");
  await client.expect(201, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 2 });
  await press("T1", { pin: "1234" });
  await board(["T1", false, false]);
  await board(["T1", true]);
  travel(5);
  assert.equal((await board(["T1", true])).lights.T1, "red");
  await press("T1", { pin: "1234" });
  await client.expect(200, "POST", "/api/booking/face", { descriptor: face });
  await press("T1", { open: true });
  await board(["T1", true, false]);
  await board(["T1", true, true]); // ปิดตู้ทั้งที่ยังไม่หยิบ
  travel(1);
  assert.equal((await board(["T1", true])).lights.T1, "yellow");
  assert.deepEqual(await openAlerts(id), ["อาจมีของลืมไว้ในตู้"]);
  assert.equal((await board(["T1", false])).lights.T1, "green");
});

test("sensor catches an empty deposit, a vanished item and a forced door", async () => {
  await board(["T1", false], ["T2", false]);
  const { client } = await signIn({ withFace: true });
  const { id } = await find("T1");
  await client.expect(201, "POST", "/api/bookings", { locker_id: id, pin: "1234", hours: 2 });
  travel(5);
  assert.equal((await board(["T1", false])).lights.T1, "blue"); // แค่จองไว้ ยังไม่เตือน
  await press("T1", { pin: "1234" });
  await board(["T1", false, false]);
  travel(3);
  assert.equal((await board(["T1", false, false])).lights.T1, "yellow"); // เปิดค้าง ไม่ใช่งัด
  assert.deepEqual(await openAlerts(id), ["ประตูปิดไม่สนิท"]);
  assert.equal((await board(["T1", false])).lights.T1, "yellow");
  assert.equal((await board(["T1", true])).lights.T1, "red");
  travel(5);
  assert.equal((await board(["T1", false])).lights.T1, "alarm");
  assert.ok((await openAlerts(id)).includes("ของหายโดยไม่มีการเปิดตู้"));
  assert.equal((await board(["T2", false, false])).lights.T2, "alarm");
});

test("board cannot flood the site and deleted lockers stay deleted", async () => {
  await device.expect(422, "POST", "/api/device/sync", { lockers: [] }, KEY);
  await device.expect(422, "POST", "/api/device/sync", { lockers: Array.from({ length: 13 }, (_, i) => ({ number: `X${i}`, item: false, closed: true })) }, KEY);
  for (const p of ["X", "Y"]) await board(...Array.from({ length: 12 }, (_, i): [string, boolean] => [`${p}${i}`, false]));
  assert.equal((await db.query("SELECT id FROM lockers WHERE seen_at IS NOT NULL")).length, 12);

  const { client: admin } = await signIn({ role: "admin" });
  const { id, location_id } = await find("X0");
  await admin.expect(200, "DELETE", `/api/admin/lockers/${id}`);
  assert.deepEqual(await board(["X0", false]), { open: [], lights: {}, ready: [] });
  assert.equal(await find("X0"), undefined);
  await admin.expect(201, "POST", `/api/admin/locations/${location_id}/lockers`, { number: "X0" });
  assert.equal((await find("X0")).id, id);
});

test("admin arranges lockers across shelves and places", async () => {
  const { client: admin } = await signIn({ role: "admin" });
  await (await signIn()).client.expect(403, "POST", "/api/admin/layout", {});
  const [a, b] = await all();
  const [a1, a2] = a.lockers;
  const layout = (body: object, status = 200) => admin.expect(status, "POST", "/api/admin/layout", body);
  await layout({ lockers: [{ id: a1.id, location_id: a.id, shelf: 1, slot: 2 }, { id: a2.id, location_id: a.id, shelf: 1, slot: 1 }] });
  assert.deepEqual((await all())[0].lockers.slice(0, 2).map((l: any) => l.number), ["A2", "A1"]);
  await layout({ lockers: [{ id: a1.id, location_id: a.id, shelf: 1, slot: 1 }] }, 422); // ทับกัน
  await layout({ lockers: [{ id: a1.id, location_id: b.id, shelf: 2, slot: 1 }] }, 422); // ชั้นยังไม่มี
  await layout({ lockers: [{ id: a1.id, location_id: 999999, shelf: 1, slot: 1 }] }, 422);
  await layout({ lockers: [{ id: a1.id, location_id: a.id, shelf: 1, slot: 9 }] }, 422);
  assert.equal((await find("A1")).slot, 2);
  await layout({ locations: [{ id: b.id, shelves: 2 }] });
  await layout({ lockers: [{ id: a1.id, location_id: b.id, shelf: 2, slot: 4 }] });
  assert.equal((await find("A1")).location_id, b.id);
  await layout({ locations: [{ id: b.id, shelves: 1 }] }, 422); // ชั้นล่างยังมีช่อง
});

test("a place can be deleted with its lockers unless something is stored there", async () => {
  const { client: owner, locker } = await deposit();
  const { client: admin } = await signIn({ role: "admin" });
  const [a] = await all();
  await admin.expect(409, "DELETE", `/api/admin/locations/${a.id}`);
  await admin.expect(409, "DELETE", `/api/admin/lockers/${locker.id}`);
  await press(locker.number, { pin: "1234" });
  await owner.expect(200, "POST", "/api/booking/face", { descriptor: face });
  await takeOut(locker.number);
  await admin.expect(200, "DELETE", `/api/admin/locations/${a.id}`);
  assert.deepEqual((await all()).map((p) => p.name), ["จุดทดสอบ B"]);
  assert.equal((await owner.expect(200, "GET", "/api/booking")).events[0].locker, locker.number); // ประวัติยังอยู่
  await owner.expect(422, "POST", "/api/bookings", { locker_id: locker.id, pin: "1234", hours: 1 });
  await admin.expect(201, "POST", "/api/admin/locations", { name: a.name, address: "ใหม่" });
});

test("an older database is upgraded in place and fake occupied lockers are freed", async () => {
  const { locker } = await deposit();
  for (const c of ["stage", "stage_until"]) await db.query(`ALTER TABLE bookings DROP COLUMN ${c}`);
  for (const c of ["shelf", "slot", "has_item", "seen_at", "hidden", "held_by"]) await db.query(`ALTER TABLE lockers DROP COLUMN ${c}`);
  for (const c of ["shelves", "hidden"]) await db.query(`ALTER TABLE locations DROP COLUMN ${c}`);
  await db.run("UPDATE lockers SET status = 'reserved' WHERE number = 'A3'");
  await createTables();
  await createTables();
  const [a] = await all();
  assert.equal(a.shelves, 2);
  assert.deepEqual(a.lockers.map((l: any) => [l.number, l.shelf, l.slot]).slice(3, 6), [["A4", 1, 4], ["A5", 2, 1], ["A6", 2, 2]]);
  assert.equal((await find("A3")).status, "available");
  assert.equal(await lockerStatus(locker.id), "occupied");
  assert.equal((await press(locker.number, { pin: "1234" })).result, "scan"); // ของที่ฝากไว้ก่อนอัปเดตยังเอาออกได้
});
