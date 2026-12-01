import { timingSafeEqual } from "node:crypto";

/** 沒有登入 cookie 的外部呼叫（iPhone 捷徑、LINE bot）用 Bearer 鑰匙驗證；鑰匙要 ≥16 字元 */
export function bearerOk(req: Request, expected: string | undefined): boolean {
  const key = expected ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(key);
  return key.length >= 16 && a.length === b.length && timingSafeEqual(a, b);
}
