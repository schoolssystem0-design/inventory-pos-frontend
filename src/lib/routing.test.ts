import { describe, expect, it } from "vitest";
import { consoleHref, decideRoute, platformUrl, shopUrl } from "./routing";

describe("decideRoute", () => {
  it("serves every shop under /s/<code> on the same host", () => {
    expect(decideRoute("/s/demo-mart/login")).toEqual({ kind: "rewrite", pathname: "/shop/login" });
    expect(decideRoute("/s/ali")).toEqual({ kind: "rewrite", pathname: "/shop" });
    expect(decideRoute("/s/ali/products/7")).toEqual({ kind: "rewrite", pathname: "/shop/products/7" });
  });

  it("serves the platform portal on the same host", () => {
    expect(decideRoute("/platform/login")).toEqual({ kind: "rewrite", pathname: "/platform/login" });
    expect(decideRoute("/platform/shops")).toEqual({ kind: "rewrite", pathname: "/platform/shops" });
    expect(decideRoute("/shops/3")).toEqual({ kind: "rewrite", pathname: "/platform/shops/3" });
  });

  it("serves the shop sign-in at /login, apart from the super admin one", () => {
    expect(decideRoute("/login")).toEqual({ kind: "rewrite", pathname: "/shop/login" });
  });

  it("opens a shop in support mode and the landing page at the root", () => {
    expect(decideRoute("/support")).toEqual({ kind: "rewrite", pathname: "/shop" });
    expect(decideRoute("/support/pos")).toEqual({ kind: "rewrite", pathname: "/shop/pos" });
    expect(decideRoute("/")).toEqual({ kind: "rewrite", pathname: "/landing" });
  });

  it("never serves internal folders directly", () => {
    expect(decideRoute("/shop/products")).toEqual({ kind: "notFound" });
    expect(decideRoute("/landing")).toEqual({ kind: "notFound" });
  });
});

describe("links", () => {
  it("builds shop and console links without subdomains", () => {
    expect(shopUrl("demo-mart", "/login")).toBe("/s/demo-mart/login");
    expect(consoleHref("/shops/3")).toBe("/platform/shops/3");
    expect(platformUrl("/login")).toBe("/platform/login");
    expect(platformUrl("/")).toBe("/platform");
  });
});
