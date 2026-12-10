// @vitest-environment node
// Public rebrand: "Just Keep Rowan Fitness" everywhere a visitor sees the product name, while
// technical identifiers (repo, domain, manifest id, service worker path, storage) stay unchanged.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const NAME = "Just Keep Rowan Fitness";
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
function walk(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(tsx?|html|json|webmanifest|svg|css|js|md|txt)$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
}

describe("public branding", () => {
  it("no user-visible file still shows the old product name", () => {
    const files = [...walk("src"), ...walk("public"), "index.html", "README.md", "docs/demo-guide.md", "docs/README.md"];
    const stale = files.filter((f) => /Rowan Coaching/i.test(read(f)));
    expect(stale).toEqual([]);
  });

  it("shows the new name in the app shell, title, manifest, offline page and guide", () => {
    expect(read("src/copy/strings.ts")).toContain(`brand: "${NAME}"`);
    expect(read("index.html")).toContain(`<title>${NAME}</title>`);
    expect(read("public/offline.html")).toContain(NAME);
    expect(read("public/guide/index.html")).toContain(NAME);
    const m = JSON.parse(read("public/manifest.webmanifest")) as { name: string; short_name: string; id: string; scope: string };
    expect(m.name).toBe(NAME);
    expect(m.short_name).toBe("JKR Fitness");
    expect(m.id).toBe("/"); // install identity unchanged
    expect(m.scope).toBe("/");
  });

  it("keeps technical identifiers unchanged", () => {
    expect(read("src/food/off-client.ts")).toContain("https://github.com/rteengohan/rowan-coaching-app");
    expect(read("netlify/functions/_shared/console-core.mts")).toContain('"https://rowan-coaching-app.netlify.app"');
    expect(read("src/pwa/register.ts")).toContain("/sw.js");
    expect(read("src/demo/store.ts")).toContain('"rowan-demo"');
    expect(read("src/capture/media-store.ts")).toContain("rowan-demo-media");
  });
});
