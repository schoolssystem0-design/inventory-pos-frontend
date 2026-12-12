/**
 * Every shop is reached at the same host under its code, so there are no subdomains:
 * - `/s/<shopcode>/...`  → that shop's app (rewritten to /shop/...)
 * - `/platform/login`, `/platform/...` and the console paths (`/shops`, ...) → the super admin portal
 * - `/login`            → the shop sign-in (staff type their shop code)
 * - `/support/...`       → the shop app in support mode (a platform user inside a shop)
 * - `/`                  → the landing page where a shop code is entered
 */
export type RouteDecision = { kind: "next" } | { kind: "rewrite"; pathname: string } | { kind: "notFound" };

export const SESSION_COOKIE = "POS_SESSION";

const SHOP_PATH = /^\/s\/([a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?)(\/.*)?$/;

/** Console paths that live under `/platform`. */
const PLATFORM_APEX_PATH = /^\/(shops|types|users|settings|audit)(\/.*)?$/;

/** Internal folders that must only be reached through their public paths. */
const INTERNAL = ["/shop", "/landing"];

export function decideRoute(pathname: string): RouteDecision {
  const shop = pathname.match(SHOP_PATH);
  if (shop) return { kind: "rewrite", pathname: `/shop${shop[2] ?? ""}` };
  if (pathname === "/login") return { kind: "rewrite", pathname: "/shop/login" };
  if (pathname === "/platform" || pathname.startsWith("/platform/")) return { kind: "rewrite", pathname };
  if (PLATFORM_APEX_PATH.test(pathname)) return { kind: "rewrite", pathname: `/platform${pathname}` };
  if (pathname === "/support" || pathname.startsWith("/support/")) {
    return { kind: "rewrite", pathname: "/shop" + pathname.slice("/support".length) };
  }
  if (INTERNAL.some((p) => pathname === p || pathname.startsWith(p + "/"))) return { kind: "notFound" };
  return { kind: "rewrite", pathname: "/landing" + (pathname === "/" ? "" : pathname) };
}

/** Shop code of the current page (browser only), or null outside a shop (support mode, platform, landing). */
export function currentShopCode(): string | null {
  if (typeof window === "undefined") return null;
  return window.location.pathname.match(SHOP_PATH)?.[1] ?? null;
}

/** Path prefix for shop links: `/s/<code>` in a shop, "/support" in support mode. */
export function shopBase(): string {
  if (typeof window === "undefined") return "";
  const path = window.location.pathname;
  if (path === "/support" || path.startsWith("/support/")) return "/support";
  const code = currentShopCode();
  return code ? `/s/${code}` : "";
}

/** URL of a shop's app (for links from the landing page and the platform portal). */
export function shopUrl(code: string, path = "/") {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `/s/${code}${normalized}`;
}

/** Real app-route path for a platform console page. */
export function platformPath(path = "/") {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `/platform${normalized === "/" ? "" : normalized}`;
}

export function platformUrl(path = "/") {
  const normalized = path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  return platformPath(normalized);
}

/** Platform console links for {@link Link} / {@link useRouter}: the real `/platform/...` app routes. */
export function consoleHref(path: string): string {
  return platformPath(path);
}

/** App-route path for the platform sign-in page (client navigation must use the real folder). */
export function platformLoginHref(): string {
  return "/platform/login";
}

/** After platform sign-out or session expiry. */
export function navigateToPlatformLogin(): void {
  if (typeof window !== "undefined") window.location.assign("/platform/login");
}
