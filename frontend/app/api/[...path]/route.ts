import { handle } from "../../../server/routes.ts";

// ทุก API อยู่ใน server/routes.ts ที่เดียว
export { handle as GET, handle as POST, handle as DELETE };
