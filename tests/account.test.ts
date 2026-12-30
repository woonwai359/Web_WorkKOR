import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { captureMail, Client, db, face, resetData, seed, signIn, travel, useDatabase } from "./helpers.ts";

useDatabase();
beforeEach(resetData);

const form = { name: "Test", email: "a@example.test", password: "secret123", password_confirmation: "secret123", consent: true };

test("locations list their lockers and seeding twice adds nothing", async () => {
  await seed();
  const { data } = await new Client().expect(200, "GET", "/api/locations");
  assert.equal(data.length, 2);
  assert.equal(data[0].lockers.length, 8);
});

test("guest has no user and cannot log out", async () => {
  const guest = new Client();
  assert.deepEqual(await guest.expect(200, "GET", "/api/me"), { user: null });
  await guest.expect(401, "POST", "/api/logout");
});

test("register must verify email before using lockers", async () => {
  const client = new Client();
  const mail = await captureMail(() => client.expect(201, "POST", "/api/register", form));
  await client.expect(422, "POST", "/api/register", form);
  await client.expect(403, "GET", "/api/booking");

  const link = /http:\/\/localhost:3000(\/api\/email\/verify\/\S+)/.exec(mail)![1];
  assert.equal((await new Client().get(link.replace(/signature=./, "signature=x"))).status, 403);
  const reply = await new Client().get(link);
  assert.equal(reply.status, 302);
  assert.equal(reply.headers.get("location"), "http://localhost:3000/login?verified=1");
  await client.expect(200, "GET", "/api/booking");
});

test("verification link expires after an hour", async () => {
  const mail = await captureMail(() => new Client().post("/api/register", form));
  travel(61);
  await new Client().expect(403, "GET", /http:\/\/localhost:3000(\/api\/email\/verify\/\S+)/.exec(mail)![1]);
});

test("login and password reset", async () => {
  const { client: old, email } = await signIn();
  const client = new Client();
  await client.expect(422, "POST", "/api/login", { email, password: "wrong" });
  const mail = await captureMail(() => client.expect(200, "POST", "/api/password/forgot", { email }));
  const code = /\b\d{6}\b/.exec(mail)![0];
  const next = { email, password: "newpass123", password_confirmation: "newpass123" };
  await client.expect(422, "POST", "/api/password/reset", { ...next, code: code === "000000" ? "111111" : "000000" });
  await client.expect(200, "POST", "/api/password/reset", { ...next, code });
  await client.expect(422, "POST", "/api/password/reset", { ...next, code });
  // ตั้งรหัสใหม่แล้ว เครื่องเดิมต้องหลุด
  assert.equal((await old.expect(200, "GET", "/api/me")).user, null);
  await client.expect(200, "POST", "/api/login", { email, password: "newpass123" }, { "X-Real-IP": "other" });
  assert.equal((await client.expect(200, "GET", "/api/me")).user.email, email);
});

test("account requests are limited to 6 per minute", async () => {
  const client = new Client();
  for (let i = 0; i < 6; i++) await client.expect(422, "POST", "/api/login", { email: "x@example.test", password: "x" });
  await client.expect(429, "POST", "/api/login", { email: "x@example.test", password: "x" });
  travel(2);
  await client.expect(422, "POST", "/api/login", { email: "x@example.test", password: "x" });
});

test("requests from another site are rejected", async () => {
  const { client } = await signIn();
  await client.expect(403, "POST", "/api/logout", {}, { "Sec-Fetch-Site": "cross-site" });
  await client.expect(403, "POST", "/api/logout", {}, { Origin: "https://evil.test" });
  await client.expect(204, "POST", "/api/logout", {}, { "Sec-Fetch-Site": "same-origin" });
  await client.expect(401, "POST", "/api/logout");
});

test("google login without keys returns to the site", async () => {
  const reply = await new Client().get("/api/auth/google/redirect");
  assert.equal(reply.headers.get("location"), "http://localhost:3000/login?login_error=not_configured");
});

test("google links by email, drops an unverified password and needs a matching state", async (t) => {
  Object.assign(process.env, { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" });
  let email = "a@example.test";
  mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(url.includes("/token") ? { access_token: "t" } : { sub: `g-${email}`, name: "Real", email, email_verified: true }),
  );
  t.after(() => {
    mock.restoreAll();
    Object.assign(process.env, { GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" });
  });

  const squatter = new Client();
  await captureMail(() => squatter.expect(201, "POST", "/api/register", { ...form, password: "squatter1", password_confirmation: "squatter1" }));

  const google = async (query = "") => {
    const client = new Client();
    const start = await client.get(`/api/auth/google/redirect${query}`);
    const state = new URL(start.headers.get("location")!).searchParams.get("state");
    return { client, state };
  };
  const first = await google();
  assert.match((await first.client.get("/api/auth/google/callback?code=c&state=wrong")).headers.get("location")!, /login_error=failed/);

  const second = await google("?next=admin");
  assert.equal((await second.client.get(`/api/auth/google/callback?code=c&state=${second.state}`)).headers.get("location"), "http://localhost:3000/admin");
  const users = await db.query("SELECT * FROM users");
  assert.equal(users.length, 1);
  assert.equal(users[0].google_id, "g-a@example.test");
  assert.equal(users[0].password, null);
  assert.ok(users[0].email_verified_at);
  assert.equal((await squatter.get("/api/me")).body.user, null);

  // บัญชีใหม่ต้องยอมรับเงื่อนไขก่อน
  email = "new@example.test";
  const third = await google();
  assert.match((await third.client.get(`/api/auth/google/callback?code=c&state=${third.state}`)).headers.get("location")!, /need_consent/);
  const fourth = await google("?consent=1");
  assert.equal((await fourth.client.get(`/api/auth/google/callback?code=c&state=${fourth.state}`)).headers.get("location"), "http://localhost:3000/me");
});

test("user edits profile and password", async () => {
  await new Client().expect(401, "POST", "/api/profile", { name: "ใหม่" });
  const { client } = await signIn();
  await client.expect(200, "POST", "/api/profile", { name: "ชื่อใหม่", phone: "0812345678", avatar: "cute:3" });
  const { user } = await client.expect(200, "GET", "/api/me");
  assert.equal(user.name, "ชื่อใหม่");
  assert.equal(user.avatar, "cute:3");
  await client.expect(422, "POST", "/api/profile", { name: "x", avatar: "http://evil.test/a.png" });

  const next = { password: "newpass123", password_confirmation: "newpass123" };
  await client.expect(422, "POST", "/api/profile/password", { current: "wrong", ...next });
  await client.expect(200, "POST", "/api/profile/password", { current: "secret123", ...next });
  await client.expect(200, "GET", "/api/booking");
});

test("face data is stored encrypted and can be deleted", async () => {
  const { client, id } = await signIn();
  await client.expect(422, "POST", "/api/face", { consent: true, descriptor: [1, 2] });
  await client.expect(422, "POST", "/api/face", { descriptor: face });
  await client.expect(200, "POST", "/api/face", { consent: true, descriptor: face });
  const saved = (await db.one("SELECT face_descriptor FROM users WHERE id = ?", [id]))!.face_descriptor;
  assert.ok(!saved.includes("0.1") && !Buffer.from(saved, "base64").toString().includes("0.1,"));
  await client.expect(204, "DELETE", "/api/face");
  assert.equal((await client.get("/api/me")).body.user.has_face, false);
});

test("ADMIN_EMAIL becomes admin on login, nobody else does", async (t) => {
  const boss = await signIn();
  const other = await signIn();
  process.env.ADMIN_EMAIL = boss.email.toUpperCase();
  t.after(() => void (process.env.ADMIN_EMAIL = ""));
  for (const { client, email } of [boss, other]) await client.expect(200, "POST", "/api/login", { email, password: "secret123" });
  await boss.client.expect(200, "GET", "/api/admin/overview");
  await other.client.expect(403, "GET", "/api/admin/overview");
});

test("without mail on the live site, sign-up by email is refused instead of getting stuck", async (t) => {
  const env = process.env as Record<string, string>;
  const before = env.NODE_ENV;
  env.NODE_ENV = "production";
  t.after(() => void (before === undefined ? delete env.NODE_ENV : (env.NODE_ENV = before)));
  await new Client().expect(503, "POST", "/api/register", form);
  await new Client().expect(503, "POST", "/api/password/forgot", { email: "a@example.test" });
  assert.equal((await db.query("SELECT id FROM users")).length, 0);
  assert.equal((await new Client().expect(200, "GET", "/api/health")).mail.ok, false);
});

test("health explains what is missing without leaking values", async (t) => {
  const url = process.env.DATABASE_URL!;
  t.after(async () => {
    await db.closeDb();
    process.env.DATABASE_URL = url;
  });
  assert.equal((await new Client().expect(200, "GET", "/api/health")).database.ok, true);

  const cases: [string, RegExp][] = [
    ["", /ยังไม่ได้ตั้ง DATABASE_URL/],
    [url.replace("root:test", "root:wrong-pass"), /ไม่ถูกต้อง/],
    [url.replace(":3308", ":3999"), /ติดต่อเซิร์ฟเวอร์/],
    [url.replace(/\/[^/]*$/, "/mysql_missing"), /ไม่ถูกต้อง/],
  ];
  for (const [value, message] of cases) {
    await db.closeDb();
    process.env.DATABASE_URL = value;
    const body = await new Client().expect(200, "GET", "/api/health");
    assert.match(body.database.problem, message);
    assert.ok(!JSON.stringify(body).includes("wrong-pass"));
    await new Client().expect(503, "GET", "/api/locations");
  }
});
