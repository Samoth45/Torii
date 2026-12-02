// V-07 : projet temporaire. Option (a) : rewrites externes Next.js.
const ECHO = "https://torii-v07-echo.vercel.app/api/echo";
export default {
  async rewrites() {
    return [
      { source: "/rw-echo/:path*", destination: `${ECHO}?via=next-rewrite&p=:path*` },
      { source: "/rw-cover/:path*", destination: "https://uploads.mangadex.org/covers/:path*" },
    ];
  },
};
