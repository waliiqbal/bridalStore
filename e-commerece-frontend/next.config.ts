import type { NextConfig } from "next";

// Safety headers sent with every page. (A Content-Security-Policy is deliberately not set yet:
// the Square, Stripe, PayPal, Google and Meta scripts each need their own allowances, so it must
// be written and tested against the real providers once their keys are in.)
const securityHeaders = [
  // Browsers must not guess file types
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Nobody else may show this shop inside their own page (stops "click-jacking")
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Links to other sites don't get the full address of the page the visitor was on
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The shop never uses the camera, microphone or location
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Always use HTTPS (only takes effect on the real https:// site)
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Temporary set-up for a site on *.vercel.app with the API on another domain: browsers can't keep
// the API's sign-in and bag cookies there, so the API is reached through this site instead
// (NEXT_PUBLIC_API_URL="/api", API_URL = the real API address). Not needed once the site and
// the API share one domain (see docs/DEPLOY.md). Our own /api/revalidate route still wins.
const apiProxyTarget = process.env.NEXT_PUBLIC_API_URL?.startsWith("/")
  ? process.env.API_URL?.replace(/\/+$/, "")
  : undefined;

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return apiProxyTarget ? [{ source: "/api/:path*", destination: `${apiProxyTarget}/:path*` }] : [];
  },
  images: {
    // Where uploaded pictures can come from: Cloudinary (testing site), the API's own /uploads
    // folder (STORAGE_DRIVER=local), and Cloudflare R2 (live site): the shop's own image domain,
    // plus the temporary r2.dev address until every link has moved to that domain.
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "api.malikahbridalstudio.com", pathname: "/uploads/**" },
      { protocol: "https", hostname: "images.malikahbridalstudio.com" },
      { protocol: "https", hostname: "**.r2.dev" },
    ],
    // Smaller files for browsers that support them (AVIF, then WebP), original format otherwise.
    // Measured: a few percent smaller than WebP on our flat sample art, usually far more on photos.
    formats: ["image/avif", "image/webp"],
    // Every uploaded picture gets a new address when it changes, so a resized copy can be kept
    // for 31 days instead of being re-made (the default is 60 seconds)
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  // Tried and left out: `experimental.inlineCss`. Over repeated Lighthouse runs it gave no
  // faster first paint and added about 25 KB to every page (the CSS is re-sent inside each page).
};

export default nextConfig;
