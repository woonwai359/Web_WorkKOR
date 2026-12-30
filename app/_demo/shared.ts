// ค่าที่หน้าเว็บใช้ร่วมกับ API จำลอง แยกไว้เพื่อไม่ให้โค้ดโหมดโชว์ติดไปกับทุกหน้า
export const DEMO_KEY = "locker-demo-v2";
/** ข้ามการสแกน: ข้อมูลใบหน้าว่าง ถือว่าตรงกับทุกคน */
export const SKIP_FACE: number[] = [];
export const ACCOUNTS = { user: "demo@example.test", friend: "friend@example.test", admin: "admin@example.test" };

export const resetDemo = () => localStorage.removeItem(DEMO_KEY);
