# Worked example: VideoProvider interface (TypeScript sketch, NOT RUN: no app or vendor account yet)

```ts
export interface VideoProvider {
  createRoom(meetingId: string, opts: { privacy: "private"; maxParticipants: number }): Promise<{ roomUrl: string }>;
  joinToken(meetingId: string, userId: string, role: "coach" | "client"): Promise<string>; // minted server-side after membership check
  embed(el: HTMLElement, roomUrl: string, token: string): Promise<{ leave(): Promise<void> }>;
}
// DemoProvider: no camera; renders a simulated call + "Open Zoom link (fallback)" button.
// DailyProvider: wraps Daily.createFrame / call.join (docs.daily.co). Requires Rowan's account → status "Needs account".
```
Room names are random. Client names are never used in room IDs. No recording by default.
