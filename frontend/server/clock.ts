/** เวลาปัจจุบันตัดเศษวินาที (คอลัมน์ในฐานข้อมูลเก็บแค่วินาที) เทสต์เลื่อนเวลาด้วย offset */
export const clock = { offset: 0 };
export const now = () => new Date(Math.floor((Date.now() + clock.offset) / 1000) * 1000);
export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const fromNow = (ms: number) => new Date(now().getTime() + ms);
export const isFuture = (d: Date | null | undefined) => !!d && d > now();
