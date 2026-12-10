// Agents console: thin wrapper (owner: Arlo). Logic and every recheck live in _shared/console-core.mts.
import type { Config } from "@netlify/functions";
import { handleList } from "./_shared/console-core.mts";
import { realDeps } from "./_shared/console-adapters.mts";

export default async (req: Request): Promise<Response> => handleList(req, await realDeps());

export const config: Config = { path: "/api/agents/list", method: "GET" };
