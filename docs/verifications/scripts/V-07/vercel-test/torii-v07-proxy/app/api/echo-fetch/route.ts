// V-07 : en-têtes réellement envoyés par un fetch serveur (option b), vus par l'écho.
export async function GET() {
  const r = await fetch("https://torii-v07-echo.vercel.app/api/echo?via=route-fetch", {
    headers: { "User-Agent": "Torii-dev/0.1" },
    cache: "no-store",
  });
  return new Response(await r.text(), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
