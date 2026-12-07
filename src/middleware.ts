import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authToken } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    // 正式環境缺密碼不放行（環境變數被誤刪時不能讓整個 app 公開）；本機開發和 MOCK=1 照舊可用
    const prod = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
    if (prod && process.env.MOCK !== "1") return new NextResponse("APP_PASSWORD 未設定", { status: 503 });
    return NextResponse.next();
  }
  if (req.cookies.get(AUTH_COOKIE)?.value === (await authToken(password))) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!login|api/login|api/health|api/exams|api/calendar|_next/|manifest.webmanifest|sw.js|icon.svg|icon-192.png|icon-512.png|icon-maskable-512.png|apple-touch-icon.png|favicon.ico).*)"],
};
