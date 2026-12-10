import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";

type Action = "bypass" | "navigate" | "precache" | "asset";
interface Req {
  method: string;
  url: string;
  origin: string;
  hasAuthorization: boolean;
  mode: string;
}
interface Policy {
  decide(r: Req): Action;
  CACHE_NAME: string;
  CORE_URLS: string[];
  OPTIONAL_URLS: string[];
}

const ORIGIN = "https://app.example.com";
const src = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
const self_: Record<string, unknown> = {
  addEventListener: () => undefined,
  location: { origin: ORIGIN },
};
runInContext(src, createContext({ self: self_, URL, Promise, console }));
const policy = self_["__rowanPolicy"] as Policy;

const decide = (path: string, over: Partial<Req> = {}): Action =>
  policy.decide({ method: "GET", url: ORIGIN + path, origin: ORIGIN, hasAuthorization: false, mode: "no-cors", ...over });

describe("service worker policy", () => {
  it("exposes the policy to tests", () => {
    expect(policy.CACHE_NAME).toMatch(/^rowan-v\d+/);
    expect(policy.CORE_URLS).toContain("/offline.html");
    expect(policy.OPTIONAL_URLS).toContain("/media/sample-form-clip.webm");
  });

  it("never touches API and function calls", () => {
    expect(decide("/api/food")).toBe("bypass");
    expect(decide("/api/")).toBe("bypass");
    expect(decide("/.netlify/functions/checkout")).toBe("bypass");
  });

  it("never touches cross-origin requests", () => {
    for (const u of ["https://abc.supabase.co/rest/v1/items", "https://js.stripe.com/v3", "https://accounts.google.com/o/oauth2"]) {
      expect(decide("", { url: u })).toBe("bypass");
    }
  });

  it("never touches requests with an Authorization header", () => {
    expect(decide("/assets/app-abc123.js", { hasAuthorization: true })).toBe("bypass");
  });

  it("never touches non-GET requests", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
      expect(decide("/assets/app-abc123.js", { method })).toBe("bypass");
    }
  });

  it("never touches auth callbacks or token-bearing URLs, even navigations", () => {
    expect(decide("/auth/callback?code=abc", { mode: "navigate" })).toBe("bypass");
    expect(decide("/auth/callback", { mode: "navigate" })).toBe("bypass");
    expect(decide("/demo/today?access_token=x", { mode: "navigate" })).toBe("bypass");
  });

  it("does not cache user media or unknown same-origin files", () => {
    expect(decide("/media/user-upload-123.webm")).toBe("bypass");
    expect(decide("/uploads/clip.mp4")).toBe("bypass");
  });

  it("does not intercept the worker script itself", () => {
    expect(decide("/sw.js")).toBe("bypass");
  });

  it("caches hashed assets, the shell, the sample clip, and navigations", () => {
    expect(decide("/assets/index-abc123.js")).toBe("asset");
    expect(decide("/icons/icon-192.png")).toBe("precache");
    expect(decide("/media/sample-form-clip.webm")).toBe("precache");
    expect(decide("/media/sample-form-poster.png")).toBe("precache");
    expect(decide("/demo/today?source=pwa", { mode: "navigate" })).toBe("navigate");
  });

  it("source never calls skipWaiting outside the message handler", () => {
    const outside = src.replace(/addEventListener\("message"[\s\S]*?\n\}\);/, "");
    expect(outside).not.toMatch(/skipWaiting\s*\(/);
    expect(src).toMatch(/SKIP_WAITING/);
  });
});
