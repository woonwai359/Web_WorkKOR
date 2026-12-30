import * as account from "./account.ts";
import * as admin from "./admin.ts";
import * as booking from "./booking.ts";
import { throttle } from "./cache.ts";
import * as device from "./device.ts";
import * as google from "./google.ts";
import { databaseProblem, health } from "./health.ts";
import { fail, HttpError, json, type AuthContext, type Context } from "./http.ts";
import { saveLayout } from "./layout.ts";
import { loadSession } from "./session.ts";

type Result = object | Promise<object>;
type Route = {
  method: string;
  pattern: RegExp;
  access: "public" | "user" | "verified" | "admin";
  /** [ชื่อกลุ่ม, จำนวนครั้งต่อนาที] */
  limit?: [string, number];
  handler: (ctx: AuthContext) => Result;
};

const routes: Route[] = [];

function group(access: Route["access"], limit: Route["limit"], list: Record<string, (ctx: AuthContext) => Result>) {
  for (const [name, handler] of Object.entries(list)) {
    const [method, path] = name.split(" ");
    const pattern = new RegExp(`^/api${path.replaceAll(":id", "(\\d{1,18})").replaceAll(":hash", "([0-9a-f]{40})")}$`);
    routes.push({ method, pattern, access, limit, handler });
  }
}

group("public", undefined, {
  "GET /locations": admin.publicLocations,
  "GET /me": account.me,
  "GET /health": health,
  "GET /auth/google/redirect": google.start,
  "GET /auth/google/callback": google.callback,
  "GET /email/verify/:id/:hash": account.verify,
  "GET /device/commands": device.commands,
  "POST /device/status": device.status,
  "POST /device/sync": device.sync,
  "POST /device/key": device.key,
});
group("user", undefined, { "POST /logout": account.logout });
group("user", ["profile", 10], {
  "POST /profile": account.updateProfile,
  "POST /profile/password": account.updatePassword,
});
group("public", ["account", 6], {
  "POST /register": account.register,
  "POST /login": account.login,
  "POST /password/forgot": account.forgot,
  "POST /password/reset": account.reset,
});
group("user", ["account", 6], { "POST /email/resend": account.resendVerification });

// ใช้ตู้ได้เมื่อยืนยันอีเมลแล้วเท่านั้น
group("verified", ["locker", 30], {
  "POST /face": account.saveFace,
  "DELETE /face": account.deleteFace,
  "POST /bookings": booking.store,
  "POST /booking/face": booking.verifyFace,
  "POST /booking/code/check": booking.verifyCode,
  "DELETE /booking": booking.cancel,
  "POST /booking/pin": booking.resetPin,
  "POST /booking/verifying": booking.verifying,
  "POST /approvals/check": booking.checkOtherPin,
  "POST /approvals": booking.requestApproval,
  "POST /booking/approvals/:id": booking.decide,
});
group("verified", ["hold", 60], { "POST /lockers/hold": booking.hold, "DELETE /lockers/hold": booking.releaseHold });
group("verified", ["code", 3], { "POST /booking/code": booking.sendCode });
// หน้าจอถามสถานะซ้ำๆ จึงไม่จำกัดความถี่แบบเดียวกับการกรอก PIN
group("verified", undefined, {
  "GET /booking": booking.show,
  "GET /approvals/:id": booking.approvalStatus,
});

group("admin", undefined, {
  "GET /admin/overview": admin.overview,
  "POST /admin/alerts/:id": admin.updateAlert,
  "POST /admin/locations": admin.createLocation,
  "POST /admin/locations/:id": admin.updateLocation,
  "DELETE /admin/locations/:id": admin.deleteLocation,
  "POST /admin/locations/:id/price": admin.updatePrice,
  "POST /admin/locations/:id/lockers": admin.addLocker,
  "DELETE /admin/lockers/:id": admin.deleteLocker,
  "POST /admin/lockers/:id/open": admin.openLocker,
  "POST /admin/lockers/:id/maintenance": admin.maintenance,
  "POST /admin/layout": saveLayout,
  "GET /admin/users": admin.users,
  "POST /admin/users/:id/role": admin.updateRole,
});

/** เบราว์เซอร์บอกที่มาของคำขอเสมอ คำขอจากเว็บอื่นจึงถูกปฏิเสธ (ตู้ ESP32 ไม่ใช่เบราว์เซอร์ จึงไม่มี header เหล่านี้) */
function fromOtherSite(request: Request, url: URL): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return !URL.canParse(origin) || new URL(origin).host !== (request.headers.get("host") ?? url.host);
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (request.method === "GET") return {};
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? body : {};
}

async function dispatch(ctx: Context): Promise<Response> {
  const { request, url } = ctx;
  const found = routes.filter((r) => r.pattern.test(url.pathname));
  const route = found.find((r) => r.method === request.method);
  if (!route) return found.length ? fail("ใช้วิธีเรียกนี้ไม่ได้", 405) : fail("ไม่พบ API นี้", 404);
  if (request.method !== "GET" && fromOtherSite(request, url)) return fail("คำขอมาจากเว็บอื่น", 403);

  await loadSession(ctx);
  const { user } = ctx;
  if (route.access !== "public" && !user) return fail("กรุณาเข้าสู่ระบบ", 401);
  if (route.limit) await throttle(`${route.limit[0]}|${user ? `user:${user.id}` : `ip:${ctx.ip}`}`, route.limit[1]);
  if (route.access === "verified" && !user?.email_verified_at) return fail("กรุณายืนยันอีเมลก่อน", 403);
  if (route.access === "admin" && !(user?.role === "admin" && user.email_verified_at)) return fail("คุณไม่มีสิทธิ์ใช้งานส่วนนี้", 403);

  ctx.params = route.pattern.exec(url.pathname)!.slice(1);
  ctx.body = await readBody(request);
  const result = await route.handler(ctx as AuthContext);
  return result instanceof Response ? result : json(result);
}

export async function handle(request: Request): Promise<Response> {
  const ctx: Context = {
    request,
    url: new URL(request.url),
    params: [],
    body: {},
    // Vercel เขียนทับ header นี้เสมอ ผู้ใช้ปลอมเองไม่ได้
    ip: request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local",
    sessionId: null,
    user: null,
    cookies: [],
  };
  let response: Response;
  try {
    response = await dispatch(ctx);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(request.method, ctx.url.pathname, e);
    if (e instanceof HttpError) response = fail(e.message, e.status);
    else if (databaseProblem(e)) response = fail("ระบบเชื่อมต่อฐานข้อมูลไม่ได้ กรุณาแจ้งผู้ดูแล", 503);
    else response = fail("เกิดข้อผิดพลาด กรุณาลองใหม่", 500);
  }
  response.headers.set("Cache-Control", "private, no-store");
  for (const value of ctx.cookies) response.headers.append("Set-Cookie", value);
  return response;
}
