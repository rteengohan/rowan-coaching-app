# Step 12 Wave 1: interface contracts (shared by all Wave 1 agents)

The scaffold from Wave 0 already exists: `src/domain/types.ts`, `src/demo/store-contract.ts` (`DemoStore`, `DemoState`, `DemoRole`), `src/app/routes.tsx` (stub page bindings) and `netlify/functions/_shared/contracts.ts`. Imports use explicit extensions (`../domain/types.ts`), as the scaffold does. TypeScript is strict with `noUncheckedIndexedAccess`.

Code against these exports exactly, even if the other file is not finished yet. Ines integrates after the wave: she wires routes, CSS imports and SW registration in `src/main.tsx` and `src/app/routes.tsx`, and fixes type errors.

## Dalia: `src/demo/seed.ts`
```ts
export const DEMO_CLIENT_ID: string;            // fictional client "Juniper Vale"
export const seedWeek: SeedWeek;                // static fictional week (not stored in the DB)
export function createInitialState(): DemoState; // role 'client', version 1, empty items,
                                                 // no open follow-ups, a few logs/messages ok
export interface SeedWeek {
  client: { id: string; name: string; tz: string };   // e.g. 'America/New_York'
  coach:  { name: string };                            // "Coach Rowan" (product persona)
  workout: Workout;            // today's assigned workout, 4-6 exercises
  goals: Goal[]; challenge: Challenge; nextCall: Meeting;
  checkinQuestions?: never;    // questions come only from content/checkin-questions.json
}
```
Use the `Workout`, `Goal`, `Challenge` and `Meeting` types from `src/domain/types.ts`.

## Ines: `src/demo/store.ts` and `src/demo/useDemo.ts`
```ts
// store.ts
export function createDemoStore(opts?: { dbName?: string }): DemoStore; // IndexedDB, versioned
export const demoStore: DemoStore;                                        // singleton, dbName 'rowan-demo'
// useDemo.ts
export function useDemo(): { state: DemoState | null; store: DemoStore }; // subscribes, loads once
```
Pure handoff logic, such as Today's "coach actions for this client" and the agenda list, lives in `src/domain/handoff.ts`:
```ts
export function coachVisibleItems(s: DemoState): CaptureItem[];        // shared only (D25)
export function agendaItems(s: DemoState): { item: CaptureItem; action: CoachAction }[];
export function todayActions(s: DemoState): { replies: CoachAction[]; followUps: FollowUp[]; flagged: CaptureItem[] };
```

## Juno: `src/capture/*` and the sample clip
```ts
// src/capture/CaptureSheet.tsx
export interface CaptureAttachment { kind: 'video' | 'photo' | 'voice'; mediaRef: string; mimeType: string; name: string; isSample: boolean }
export function CaptureSheet(p: { open: boolean; onClose(): void; onAttach(a: CaptureAttachment): void }): JSX.Element;
// src/capture/media-store.ts  (IndexedDB 'rowan-demo-media')
export const SAMPLE_CLIP_REF = 'sample:form-clip';      // served from /media/sample-form-clip.(webm|mp4)
export function putMedia(blob: Blob): Promise<string>;  // returns a mediaRef
export function getMediaUrl(ref: string): Promise<string | null>; // object URL, or the static sample URL
export function clearMedia(): Promise<void>;            // called by the demo Reset
// src/capture/MediaPreview.tsx
export function MediaPreview(p: { mediaRef: string; kind: CaptureAttachment['kind']; label: string }): JSX.Element;
```
"Use sample clip" must work with no camera permission and no getUserMedia call.

## Sable: `src/ui/index.ts` and styles
```ts
export function Button(p: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary'|'secondary'|'ghost'|'danger'; block?: boolean }): JSX.Element;
export function Card(p: { title?: string; eyebrow?: string; children: React.ReactNode; className?: string; as?: 'section'|'article'|'div' }): JSX.Element;
export function Sheet(p: { open: boolean; onClose(): void; title: string; children: React.ReactNode }): JSX.Element; // accessible modal dialog, Escape closes, focus trapped and restored
export function ProgressRing(p: { value: number; label: string }): JSX.Element; // value 0..1, labelled for screen readers
export function StatusBadge(p: { label: StatusLabel }): JSX.Element;
export function Field(p: { label: string; hint?: string; children: React.ReactElement }): JSX.Element; // label+control association
```
Styles live in `src/styles/tokens.css` (custom properties, light and dark via `prefers-color-scheme` plus `[data-theme]`) and `src/styles/base.css` (reset, typography, layout utilities: `.stack`, `.cluster`, `.page`, `.visually-hidden`). Sable also writes `public/icons/icon.svg` and `public/icons/icon-maskable.svg`. Kai renders the PNGs from them.

## Wren: shell and demo pages
`src/app/Shell.tsx` (`export function Shell(): JSX.Element` using `<Outlet/>`), `src/pages/Home.tsx`, `src/pages/demo/Today.tsx`, `src/pages/demo/CoachInbox.tsx`, `src/pages/demo/Agenda.tsx`, `src/copy/strings.ts`. Each page has a named export matching the file name. Wren uses only the contracts above. The demo view switch label reads "Demo view: Client / Coach", and the page says plainly that this is not a sign-in. Reset calls `demoStore.reset()` and `clearMedia()`.

Stable `data-testid`s for Quinn: `try-sample-week`, `ask-rowan`, `use-sample-clip`, `capture-note`, `share-send-now`, `share-save-for-call`, `save-draft`, `view-switch-client`, `view-switch-coach`, `inbox-item`, `coach-reply-input`, `coach-reply-send`, `flag-for-call`, `followup-input`, `followup-add`, `today-coach-action`, `agenda-item`, `demo-reset`.

## Kai: PWA
`public/manifest.webmanifest`, `public/sw.js`, `src/pwa/register.ts` (`export function registerServiceWorker(): void`, a no-op in dev and tests), `src/pwa/outbox.ts` (IndexedDB outbox, idempotent by UUID: `enqueue`, `flush(send)`, `pending()`), `src/pages/Install.tsx` (`export function Install()`), and PNG icons rendered from Sable's SVGs into `public/icons/` (192, 512, maskable 512, apple-touch-icon 180).
