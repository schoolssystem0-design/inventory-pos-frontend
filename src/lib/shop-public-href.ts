"use client";

import { useCallback } from "react";
import { shopBase } from "@/lib/routing";
import { useBrowserValue } from "@/lib/use-browser-value";

/** Prefix for links on the shop sign-in, setup, reset and forgot pages (`/s/<code>`). */
export function useShopPublicHref() {
  const base = useBrowserValue(() => {
    const prefix = shopBase();
    return prefix === "/support" ? "" : prefix;
  }, "");
  return useCallback((path: string) => `${base}${path.startsWith("/") ? path : `/${path}`}`, [base]);
}

/** Build `/s/<code>/login` from an API shop URL. */
export function shopSignInUrl(shopUrl: string): string {
  const u = shopUrl.replace(/\/$/, "");
  if (u.endsWith("/login")) return u;
  return `${u}/login`;
}