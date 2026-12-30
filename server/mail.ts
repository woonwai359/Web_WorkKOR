import nodemailer from "nodemailer";
import { HttpError } from "./http.ts";

type Mail = { to: string; subject: string; lines: string[]; code?: string; action?: { label: string; url: string } };

const configured = () => Boolean(process.env.MAIL_USERNAME && process.env.MAIL_PASSWORD);
/** ในเครื่องถือว่าพร้อมเสมอ เพราะพิมพ์อีเมลใน terminal แทน */
export const mailReady = () => configured() || process.env.NODE_ENV !== "production";

/** ไม่มีอีเมลก็ยืนยันไม่ได้ บอกตรงๆ ดีกว่าปล่อยให้รอรหัสที่ไม่มีวันมา */
export function requireMail(instead: string) {
  if (!mailReady()) throw new HttpError(503, `ระบบส่งอีเมลยังไม่เปิดใช้งาน ${instead}`);
}

/** ส่งผ่าน SMTP (Gmail) ถ้ายังไม่ตั้งค่า ตอนพัฒนาจะพิมพ์เนื้อหาไว้ใน terminal ส่วนบนเว็บจริงถือว่าส่งไม่สำเร็จ */
export async function sendMail({ to, subject, lines, code, action }: Mail) {
  const text = [lines[0], code, action?.url, ...lines.slice(1)].filter(Boolean).join("\n\n");
  if (!configured()) {
    if (process.env.NODE_ENV === "production") throw new Error("ยังไม่ได้ตั้งค่าอีเมล (MAIL_*)");
    console.info(`\n[อีเมล] ถึง ${to}: ${subject}\n${text}\n`);
    return;
  }

  const port = Number(process.env.MAIL_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.MAIL_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: process.env.MAIL_USERNAME, pass: process.env.MAIL_PASSWORD?.replace(/\s/g, "") } /* Google แสดง App Password แบบมีเว้นวรรค */,
  });
  const p = (line: string) => `<p>${line}</p>`;
  await transport.sendMail({
    from: { name: "Smart Locker", address: process.env.MAIL_FROM_ADDRESS || process.env.MAIL_USERNAME || "" },
    to,
    subject,
    text,
    html: [
      p(lines[0]),
      code ? `<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>` : "",
      action ? p(`<a href="${action.url.replaceAll("&", "&amp;")}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1d4ed8;color:#fff;text-decoration:none">${action.label}</a>`) : "",
      ...lines.slice(1).map(p),
    ].join(""),
  });
}
