// V-07 : option (b) route qui relaie la couverture, mise en cache au CDN Vercel.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ALLOWED = new RegExp(`^${UUID}/${UUID}\\.(jpg|jpeg|png|gif|webp)\\.(256|512)\\.jpg$`);

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.test(path)) return new Response("not found", { status: 404 });
  const upstream = await fetch(`https://uploads.mangadex.org/covers/${path}`, {
    headers: { "User-Agent": "Torii-dev/0.1" },
    cache: "no-store",
  });
  if (!upstream.ok || upstream.headers.get("content-type") !== "image/jpeg") {
    return new Response("upstream error", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "CDN-Cache-Control": "public, max-age=2592000",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
