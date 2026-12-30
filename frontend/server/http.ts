import type { Row } from "./db.ts";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Context = {
  request: Request;
  url: URL;
  params: string[];
  body: Record<string, unknown>;
  ip: string;
  /** hash ของ session ปัจจุบัน */
  sessionId: string | null;
  user: Row | null;
  /** Set-Cookie ที่จะส่งกลับ */
  cookies: string[];
};
/** เส้นทางที่ต้องล็อกอิน */
export type AuthContext = Context & { user: Row };

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const fail = (message: string, status: number) => json({ message }, status);
export const noContent = () => new Response(null, { status: 204 });
export const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to } });

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
