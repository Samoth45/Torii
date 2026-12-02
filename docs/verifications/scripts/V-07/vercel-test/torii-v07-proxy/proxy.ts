// V-07 : variante (a') rewrite externe depuis le proxy Next.js, en retirant les en-têtes du visiteur.
import { NextRequest, NextResponse } from "next/server";

const DROP = ["x-forwarded-for", "x-real-ip", "x-vercel-forwarded-for", "forwarded", "x-vercel-proxied-for",
  "referer", "cookie", "x-forwarded-host"];

export function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname;
  const headers = new Headers(req.headers);
  for (const h of DROP) headers.delete(h);
  headers.set("user-agent", "Torii-dev/0.1");
  if (p.startsWith("/mw-echo")) {
    return NextResponse.rewrite("https://torii-v07-echo.vercel.app/api/echo?via=proxy-ts", { request: { headers } });
  }
  if (p.startsWith("/mw-cover/")) {
    const rest = p.slice("/mw-cover/".length);
    return NextResponse.rewrite(`https://uploads.mangadex.org/covers/${rest}`, { request: { headers } });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/mw-echo/:path*", "/mw-cover/:path*"] };
