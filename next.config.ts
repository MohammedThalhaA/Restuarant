import type { NextConfig } from "next";

/** Dish photos are served from Unsplash until the restaurant uploads its own.
 *  Keep in sync with `unsplash()` in src/lib/order.ts. */
const UNSPLASH_PARAMS = "?w=800&q=80&auto=format&fit=crop";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // the floating "N" dev badge sits on top of the bottom nav; build errors still show an overlay
  devIndicators: false,
  // Development only: let phones on the same Wi-Fi open the dev server by the computer's IP
  // (e.g. http://192.168.1.20:3000/table/5) so you can test games between real phones.
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*", "10.*.*.*"],
  partialPrefetching: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/photo-*", search: UNSPLASH_PARAMS },
    ],
  },
  turbopack: {
    // keep Turbopack rooted in this project (a stray package-lock.json in the user folder confuses it)
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
