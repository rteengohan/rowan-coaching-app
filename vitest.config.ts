import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Unit tests only. E2E (tests/e2e) runs under Playwright, never here.
// The Supabase values are empty in tests: no real project is ever contacted.
export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.SUPABASE_URL": JSON.stringify(""),
    "import.meta.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(""),
  },
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.ts", "tests/unit/**/*.test.tsx"],
    exclude: ["tests/e2e/**", "node_modules/**", "dist/**"],
    globals: false,
  },
});
