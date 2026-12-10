/*
 * Video call boundary (working-branch prototype). The app talks to a provider only through
 * this interface. No provider is configured, so `unconfiguredProvider` answers honestly and
 * starts nothing. A future provider adapter (needs an account and Rowan's approval; Ellis has
 * the cost model) must create private rooms that only the invited people can join.
 */
import type { Uuid } from "../domain/types.ts";

export type CallKind = "one_to_one" | "group";

export interface CallRequest {
  kind: CallKind;
  hostId: Uuid;
  /** Invitation-only: exactly the people who may join (besides the host). */
  invitees: Uuid[];
}

export type CallResult =
  | { status: "needs_account"; message: string }
  | { status: "created"; roomId: string; privateRoom: true; allowed: Uuid[] }
  | { status: "refused"; message: string };

export interface VideoProvider {
  readonly configured: boolean;
  createRoom(req: CallRequest): Promise<CallResult>;
}

/** Validate before any provider is called: 1:1 has exactly one invitee, groups 2 to 8, no duplicates, host not invited. */
export function checkCallRequest(req: CallRequest, knownClients: ReadonlyArray<Uuid>): string | null {
  const unique = new Set(req.invitees);
  if (unique.size !== req.invitees.length) return "Each person can be invited once.";
  if (unique.has(req.hostId)) return "The host is already in the call.";
  if (req.invitees.some((id) => !knownClients.includes(id))) return "Only your own clients can be invited.";
  if (req.kind === "one_to_one" && req.invitees.length !== 1) return "A private call has exactly one client.";
  if (req.kind === "group" && (req.invitees.length < 2 || req.invitees.length > 8)) return "A group call invites 2 to 8 clients.";
  return null;
}

export async function requestCall(provider: VideoProvider, req: CallRequest, knownClients: ReadonlyArray<Uuid>): Promise<CallResult> {
  const problem = checkCallRequest(req, knownClients);
  if (problem) return { status: "refused", message: problem };
  return provider.createRoom(req);
}

/** The only provider in this build. It never pretends to connect. */
export const unconfiguredProvider: VideoProvider = {
  configured: false,
  async createRoom() {
    return {
      status: "needs_account",
      message: "In-app video needs a video provider account and Rowan's approval. No call was started.",
    };
  },
};
