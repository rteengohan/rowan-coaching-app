import { describe, expect, it } from "vitest";
import { makeVerifyUser } from "../../netlify/functions/_shared/auth.mts";

const URL_ = "https://project.example.com";
const KEY = "sb_publishable_FAKEKEY";
const UID = "11111111-2222-3333-4444-555555555555";

type Call = { url: string; headers: Record<string, string> };
function fake(responses: Array<{ status: number; body: unknown } | "throw">) {
  const calls: Call[] = [];
  let i = 0;
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), headers: { ...(init?.headers as Record<string, string>) } });
    const r = responses[i++];
    if (!r || r === "throw") throw new Error("network");
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const req = (auth?: string) => new Request("https://x.example.com/api", { headers: auth ? { authorization: auth } : {} });
const make = (f: typeof fetch, url = URL_, key = KEY) => makeVerifyUser({ fetch: f, supabaseUrl: url, publishableKey: key });

describe("verifyUser", () => {
  it("returns null without a bearer token, and never calls out", async () => {
    const { f, calls } = fake([]);
    expect(await make(f)(req())).toBeNull();
    expect(calls.length).toBe(0);
  });

  it("returns null when unconfigured", async () => {
    const { f } = fake([]);
    expect(await make(f, "", "")(req("Bearer t"))).toBeNull();
  });

  it("returns null on 401 from auth", async () => {
    const { f } = fake([{ status: 401, body: {} }]);
    expect(await make(f)(req("Bearer t"))).toBeNull();
  });

  it("returns null on bad JSON and network errors", async () => {
    expect(await make(fake([{ status: 200, body: "not json" }]).f)(req("Bearer t"))).toBeNull();
    expect(await make(fake(["throw"]).f)(req("Bearer t"))).toBeNull();
  });

  it("is not a super admin when the flag is false, and forwards the token + publishable key", async () => {
    const { f, calls } = fake([
      { status: 200, body: { id: UID, email: "juniper@example.com" } },
      { status: 200, body: [{ is_super_admin: false }] },
    ]);
    const u = await make(f)(req("Bearer tok123"));
    expect(u).toEqual({ userId: UID, email: "juniper@example.com", isSuperAdmin: false });
    expect(calls[0]?.url).toBe(`${URL_}/auth/v1/user`);
    expect(calls[1]?.url).toContain(`/rest/v1/profiles?select=is_super_admin&id=eq.${UID}`);
    for (const c of calls) {
      expect(c.headers["apikey"]).toBe(KEY);
      expect(c.headers["authorization"]).toBe("Bearer tok123");
    }
  });

  it("is a super admin only when the row says true", async () => {
    const { f } = fake([
      { status: 200, body: { id: UID } },
      { status: 200, body: [{ is_super_admin: true }] },
    ]);
    expect((await make(f)(req("Bearer t")))?.isSuperAdmin).toBe(true);
    const truthy = fake([
      { status: 200, body: { id: UID } },
      { status: 200, body: [{ is_super_admin: "true" }] },
    ]);
    expect((await make(truthy.f)(req("Bearer t")))?.isSuperAdmin).toBe(false);
  });

  it("returns null on a profiles error or missing row", async () => {
    const err = fake([{ status: 200, body: { id: UID } }, { status: 403, body: { message: "no" } }]);
    expect(await make(err.f)(req("Bearer t"))).toBeNull();
    const none = fake([{ status: 200, body: { id: UID } }, { status: 200, body: [] }]);
    expect(await make(none.f)(req("Bearer t"))).toBeNull();
  });
});
