// Reminder dispatcher, scheduled shape (owner: Tess). PREVIEW ONLY.
// There is no database yet, so this reads no real data, logs no personal data and sends nothing.
// The decision logic lives in src/reminders/dispatcher.ts (pure, unit-tested).
// Scheduled functions have a 30 s limit, run only on published deploys and can't be called by URL.
// Schedule is exported here; netlify.toml is owned by Nell and is not edited.
import type { Config } from "@netlify/functions";

export default async (): Promise<Response> => {
  console.log("reminders-dispatch preview run: no data read, nothing sent");
  return new Response(JSON.stringify({ label: "Sandbox/Test", sent: 0 }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

export const config: Config = { schedule: "*/15 * * * *" };
