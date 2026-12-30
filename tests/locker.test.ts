import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { captureMail, Client, db, face, freeLocker, light, lockerStatus, now, resetData, seed, signIn, stranger, travel, useDatabase } from "./helpers.ts";

useDatabase();
beforeEach(resetData);

const KEY = { "X-Device-Key": "test-device-key" };
const device = new Client();

/** ผู้ใช้ที่ลงทะเบียนใบหน้าและฝากของแล้ว PIN 1234 */
async function deposit() {
  const owner = await signIn({ withFace: true });
  const locker = await freeLocker();
  await owner.client.expect(201, "POST", "/api/bookings", { locker_id: locker.id, pin: "1234", hours: 2 });
  return { ...owner, locker };
}

test("deposit then retrieve with pin and face", async () => {
  const { client, locker } = await deposit();
  assert.equal(await lockerStatus(locker.id), "occupied");
  await client.expect(409, "POST", "/api/bookings", { locker_id: (await freeLocker()).id, pin: "1234", hours: 2 });
  await client.expect(409, "DELETE", "/api/face");
  await client.expect(200, "POST", "/api/booking/retrieve", { pin: "1234", descriptor: face });
  assert.equal(await lockerStatus(locker.id), "available");
});

test("two people booking the same locker at once: only one wins", async () => {
  const people = await Promise.all([1, 2, 3].map(() => signIn({ withFace: true })));
  const { id } = await freeLocker();
  const replies = await Promise.all(people.map((p) => p.client.post("/api/bookings", { locker_id: id, pin: "1234", hours: 1 })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409, 409]);
});

/** ขอรหัส แล้วอ่านจากอีเมลที่ระบบส่ง */
async function askCode(client: Client, body: object = { pin: "1234" }) {
  const mail = await captureMail(() => client.expect(200, "POST", "/api/booking/code", body));
  return /\b\d{6}\b/.exec(mail)![0];
}
const wrongCode = (code: string) => (code === "000000" ? "111111" : "000000");

test("rule 1: five wrong attempts leave email as the only way", async () => {
  const { client, locker } = await deposit();
  for (let i = 0; i < 3; i++) await client.expect(422, "POST", "/api/booking/pin/check", { pin: "0000" });
  await client.expect(422, "POST", "/api/booking/retrieve", { pin: "1234", descriptor: stranger });
  await client.expect(423, "POST", "/api/booking/pin/check", { pin: "0000" });
  // PIN และใบหน้าที่ถูกก็ใช้ไม่ได้แล้ว และตั้ง PIN ใหม่เพื่อเลี่ยงไม่ได้
  await client.expect(423, "POST", "/api/booking/retrieve", { pin: "1234", descriptor: face });
  await client.expect(423, "POST", "/api/booking/pin", { pin: "5678", descriptor: face });
  const { booking } = await client.expect(200, "GET", "/api/booking");
  assert.equal(booking.need_email, true);
  assert.equal(booking.admin_only, false);
  assert.equal(await light(locker.id), "yellow");
  await client.expect(200, "POST", "/api/booking/retrieve/code", { code: await askCode(client, {}) });
  assert.equal(await lockerStatus(locker.id), "available");
  assert.equal(await light(locker.id), "green");
});

test("rule 2: a failed scan can use email, but only with the right pin", async () => {
  const { client, locker, id } = await deposit();
  await client.expect(422, "POST", "/api/booking/code", { pin: "0000" });
  await client.expect(422, "POST", "/api/booking/code", {});
  const { locker: number } = await client.expect(200, "POST", "/api/booking/retrieve/code", { code: await askCode(client) });
  assert.equal(number, locker.number);
  const event = await db.one("SELECT data FROM events WHERE type = 'retrieve' AND user_id = ?", [id]);
  assert.equal(event!.data.reason, "ยืนยันทางอีเมล");
  assert.deepEqual((await device.expect(200, "GET", "/api/device/commands", undefined, KEY)).open, [locker.number]);
});

test("rule 3: the code lasts 15 minutes and a new one replaces it", async () => {
  const { client } = await deposit();
  const first = await askCode(client);
  const second = await askCode(client);
  if (first !== second) await client.expect(422, "POST", "/api/booking/retrieve/code", { code: first });
  travel(16);
  await client.expect(422, "POST", "/api/booking/retrieve/code", { code: second });
  const third = await askCode(client);
  travel(14);
  await client.expect(200, "POST", "/api/booking/retrieve/code", { code: third });
});

test("rule 5: five wrong codes lock it until the admin opens", async () => {
  const { client, locker } = await deposit();
  let code = await askCode(client);
  for (let i = 0; i < 3; i++) await client.expect(422, "POST", "/api/booking/retrieve/code", { code: wrongCode(code) });
  code = await askCode(client); // ขอรหัสใหม่ไม่ทำให้เริ่มนับใหม่
  await client.expect(422, "POST", "/api/booking/retrieve/code", { code: wrongCode(code) });
  await client.expect(423, "POST", "/api/booking/retrieve/code", { code: wrongCode(code) });
  travel(60 * 24 * 30);
  await client.expect(200, "POST", "/api/login", { email: (await db.one("SELECT email FROM users LIMIT 1"))!.email, password: "secret123" }, { "X-Real-IP": "later" });
  await client.expect(423, "POST", "/api/booking/retrieve/code", { code });
  await client.expect(423, "POST", "/api/booking/code", { pin: "1234" });
  await client.expect(423, "POST", "/api/booking/retrieve", { pin: "1234", descriptor: face });
  const { booking } = await client.expect(200, "GET", "/api/booking");
  assert.equal(booking.admin_only, true);
  assert.equal(booking.locked_until, null);
  assert.equal(await light(locker.id), "alarm");

  const { client: admin } = await signIn({ role: "admin" });
  await admin.expect(200, "POST", `/api/admin/lockers/${locker.id}/open`, { reason: "ยืนยันตัวแล้ว", password: "secret123" });
  assert.equal(await lockerStatus(locker.id), "available");
  assert.notEqual(await light(locker.id), "alarm");
});

test("codes sent at the same time cannot beat the limit, and one code opens once", async () => {
  const { client } = await deposit();
  const code = await askCode(client);
  const replies = await Promise.all(Array.from({ length: 9 }, () => client.post("/api/booking/retrieve/code", { code: wrongCode(code) })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [422, 422, 422, 422, 423, 423, 423, 423, 423]);

  const { client: other } = await deposit();
  const good = await askCode(other);
  const both = await Promise.all([1, 2].map(() => other.post("/api/booking/retrieve/code", { code: good })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 404]);
});

test("another person's code or login cannot open my locker", async () => {
  const { client: a } = await deposit();
  const { client: b, locker } = await deposit();
  const code = await askCode(a);
  const mine = await askCode(b);
  if (code !== mine) await b.expect(422, "POST", "/api/booking/retrieve/code", { code });
  await new Client().expect(401, "POST", "/api/booking/retrieve/code", { code: mine });
  await new Client().expect(401, "POST", "/api/booking/code", { pin: "1234" });
  assert.equal(await lockerStatus(locker.id), "occupied");
});

test("codes can be requested only 3 times a minute", async () => {
  const { client } = await deposit();
  for (let i = 0; i < 3; i++) await askCode(client);
  await client.expect(429, "POST", "/api/booking/code", { pin: "1234" });
});

test("someone collecting for a friend still gets 3 tries and does not use up the owner's", async () => {
  const { client: owner, locker } = await deposit();
  const { client: friend } = await signIn();
  const body = { locker_id: locker.id, pin: "0000" };
  await friend.expect(422, "POST", "/api/approvals/check", body);
  await friend.expect(422, "POST", "/api/approvals/check", body);
  await friend.expect(423, "POST", "/api/approvals/check", body);
  assert.equal(await light(locker.id), "alarm");
  await owner.expect(423, "POST", "/api/booking/pin/check", { pin: "1234" });
  travel(6);
  await owner.expect(200, "POST", "/api/booking/pin/check", { pin: "1234" });
  assert.equal((await owner.expect(200, "GET", "/api/booking")).booking.need_email, false);
});

test("wrong pins sent at the same time still stop after five", async () => {
  const { client } = await deposit();
  const replies = await Promise.all(Array.from({ length: 8 }, () => client.post("/api/booking/pin/check", { pin: "0000" })));
  assert.deepEqual(replies.map((r) => r.status).sort(), [422, 422, 422, 422, 423, 423, 423, 423]);
});

test("pin can be reset only with the owner face", async () => {
  const { client } = await deposit();
  await client.expect(422, "POST", "/api/booking/pin", { pin: "9999", descriptor: stranger });
  await client.expect(200, "POST", "/api/booking/pin", { pin: "5678", descriptor: face });
  await client.expect(200, "POST", "/api/booking/retrieve", { pin: "5678", descriptor: face });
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
  await owner.expect(423, "POST", "/api/booking/pin/check", { pin: "1234" });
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
  await deposit();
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

test("web and locker show the same light", async () => {
  const locker = await freeLocker();
  assert.equal(await light(locker.id), "green");
  const { client } = await deposit();
  assert.equal(await light(locker.id), "red");
  await client.expect(200, "POST", "/api/booking/verifying");
  assert.equal(await light(locker.id), "blue");
  for (let i = 0; i < 5; i++) await client.post("/api/booking/pin/check", { pin: "0000" });
  assert.equal(await light(locker.id), "yellow");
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
  await admin.expect(409, "DELETE", `/api/admin/locations/${locker.location_id}`);
  await admin.expect(409, "DELETE", `/api/admin/lockers/${locker.id}`);
});

test("admin toggles maintenance only on an empty locker", async () => {
  const { locker } = await deposit();
  const { client: admin } = await signIn({ role: "admin" });
  await admin.expect(409, "POST", `/api/admin/lockers/${locker.id}/maintenance`);
  const free = await freeLocker();
  await admin.expect(200, "POST", `/api/admin/lockers/${free.id}/maintenance`);
  assert.equal(await light(free.id), "off");
});
