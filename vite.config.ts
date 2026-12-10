import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";

/**
 * Public build stamp: dist/version.json holds the commit this build came from, so anyone can
 * check which commit a deploy is serving (curl <site>/version.json). Netlify sets COMMIT_REF
 * during its build; locally we ask git. It contains no secrets.
 */
function buildStamp() {
  let sha = process.env.COMMIT_REF ?? "";
  if (!sha) {
    try {
      sha = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      sha = "unknown";
    }
  }
  return {
    name: "rowan-build-stamp",
    generateBundle() {
      // @ts-expect-error: Rollup plugin context
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ commit: sha, context: process.env.CONTEXT ?? "local" }) + "\n" });
    },
  };
}

/**
 * D23: the browser gets exactly two values, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY,
 * mapped by an explicit `define`. envPrefix stays the Vite default (VITE_) and no other
 * environment variable reaches the bundle. Both may be empty: the public demo works
 * signed out with no Supabase project (status: Needs account).
 *
 * The build fails if the key looks like a privileged key (sb_secret_… or a legacy JWT
 * whose role is not "anon"), or if the URL is set but not https.
 */
function legacyJwtRole(key: string): string | null {
  const parts = key.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown };
    return typeof payload.role === "string" ? payload.role : "unknown";
  } catch {
    return null;
  }
}

export function browserSupabaseDefines(env: NodeJS.ProcessEnv): Record<string, string> {
  const url = (env.SUPABASE_URL ?? "").trim();
  const key = (env.SUPABASE_PUBLISHABLE_KEY ?? "").trim();

  if (url && !/^https:\/\//.test(url)) {
    throw new Error("build: SUPABASE_URL is set but is not an https URL");
  }
  if (key) {
    if (key.startsWith("sb_secret_")) {
      throw new Error("build: SUPABASE_PUBLISHABLE_KEY holds a secret key; only the publishable key may reach the browser");
    }
    const role = legacyJwtRole(key);
    if (role !== null && role !== "anon") {
      throw new Error("build: SUPABASE_PUBLISHABLE_KEY is a privileged legacy JWT; only the publishable key may reach the browser");
    }
  }

  return {
    "import.meta.env.SUPABASE_URL": JSON.stringify(url),
    "import.meta.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
  };
}

export default defineConfig({
  plugins: [react(), buildStamp()],
  define: browserSupabaseDefines(process.env),
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
