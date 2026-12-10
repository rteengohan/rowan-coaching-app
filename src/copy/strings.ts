/*
 * All user-facing copy for the demo slice (Wave 1, owner: Wren).
 * Tone: calm, warm, specific, no shame, non-medical. Fictional demo data only.
 * Also holds the small date/label helpers the demo pages share, so every page formats
 * times the same way (D20: always name the zone).
 */
import type { CaptureKind, IsoDate, IsoUtc } from "../domain/types.ts";

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** "Thu, Dec 10, 10:00 AM EST". Pass `tz` to show it in a specific zone, else the device zone. */
export function formatInstant(iso: IsoUtc, tz?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "time unknown";
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };
  try {
    return new Intl.DateTimeFormat("en-US", tz ? { ...options, timeZone: tz } : options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(date);
  }
}

/** The IANA zone name to print beside a time. Falls back to the device zone. */
export function zoneName(tz?: string): string {
  if (tz) return tz;
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "your device's time zone";
  }
}

/** "Thursday, December 10" in the given zone. */
export function formatDay(now: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(now);
  }
}

/** Calendar date "YYYY-MM-DD" for `now` in the given zone. */
export function dateIn(now: Date, tz: string): IsoDate {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** "morning" | "afternoon" | "evening" in the given zone. */
export function partOfDay(now: Date, tz: string): "morning" | "afternoon" | "evening" {
  let hour = now.getUTCHours();
  try {
    const parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).formatToParts(now);
    const found = parts.find((p) => p.type === "hour");
    if (found) hour = Number(found.value) % 24;
  } catch {
    /* keep the UTC hour */
  }
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

const KIND_WORDS: Record<CaptureKind, string> = {
  video: "video clip",
  photo: "photo",
  voice: "voice note",
  text: "question",
};

/** A short phrase for an item: the question if there is one, else what was attached. */
export function describeItem(kind: CaptureKind, note?: string): string {
  const trimmed = note?.trim();
  if (trimmed) return trimmed;
  return `${KIND_WORDS[kind].charAt(0).toUpperCase()}${KIND_WORDS[kind].slice(1)} (no question added)`;
}

export function kindWord(kind: CaptureKind): string {
  return KIND_WORDS[kind];
}

export const copy = {
  brand: "Just Keep Rowan Fitness",
  skipLink: "Skip to main content",

  nav: {
    primary: "Primary",
    tabBar: "Primary, tab bar",
    home: "Home",
    sampleWeek: "Sample week",
    inbox: "Coach inbox",
    inboxShort: "Inbox",
    agenda: "Agenda",
    howItWorks: "How it works",
    resources: "Resources",
    team: "Team",
  },

  demoBar: {
    region: "Demo controls",
    switchLabel: "Demo view:",
    group: "Demo view: Client / Coach",
    client: "Client",
    coach: "Coach",
    note: "Sample data on this device only. Not a sign-in.",
    reset: "Reset sample week",
    resetTitle: "Reset the sample week?",
    resetBody:
      "This puts the sample week back the way it started and clears anything you added on this device. Nothing else is affected.",
    resetConfirm: "Reset sample week",
    resetting: "Resetting…",
    resetCancel: "Keep my sample week",
    resetDone: "Sample week reset. Fresh start.",
    switchFailed: "Couldn't switch the view just now. Nothing was lost.",
    resetFailed: "Couldn't reset just now. Your sample week is unchanged.",
  },

  footer: {
    label: "Footer",
    howItWorks: "How it works",
    resources: "Resources",
    team: "Team",
    install: "Install",
    guide: "Guide",
    repo: "Source on GitHub",
    repoNewTab: "(opens in a new tab)",
    signIn: "Sign in",
    note: "Sample data is fictional and stays on your device.",
  },

  swUpdate: {
    message: "Update available.",
    reload: "Reload",
    dismiss: "Later",
  },

  errors: {
    generic: "Something didn't go through. Nothing was lost.",
    retry: "Try again",
    loading: "Getting your sample week ready…",
  },

  home: {
    title: "Capture a question between sets. Coach Rowan answers before your call.",
    lede: "One tap to ask, one place for answers, and every open question ready for your weekly call.",
    primary: "Try a sample week",
    secondary: "How it works",
    primaryHint: "No sign-in, no camera, no card. Everything stays on this device.",
    benefitsTitle: "Why it helps",
    benefits: [
      { title: "Ask in seconds", body: "Send a form clip or a question right when it comes up, in three taps or fewer." },
      { title: "Nothing gets lost", body: "Your questions wait safely until Coach Rowan has seen them." },
      { title: "Calls start ready", body: "Open questions and next steps roll into your weekly call on their own." },
    ],
    // PLACEHOLDER (Mira, 2026-12-10) for Jules: new slots for the sample-session preview.
    eyebrow: "Personal coaching with Rowan",
    previewLabel: "Sample session preview",
    previewEyebrow: "Sample session",
    previewSetLabel: (n: number) => `Set ${n}`,
    previewCueLabel: "Coach cue",
    previewClipCaption: "Sample form clip, fictional, plays on this device",
    statusLink: "See what works today",
    honestyTitle: "What is working today",
    honesty: [
      { name: "Sample week", label: "Live" as const, detail: "Works on this device." },
      { name: "Real accounts", label: "Needs account" as const, detail: "Sign-in comes after setup." },
      { name: "Card payments", label: "Sandbox/Test" as const, detail: "Test mode only. No real money moves." },
    ],
  },

  today: {
    loadingTitle: "Today",
    greeting: (part: "morning" | "afternoon" | "evening", firstName: string) => `Good ${part}, ${firstName}`,
    workoutTitle: "Today's workout",
    workoutProgress: "Workout progress",
    challengeProgress: "Challenge progress",
    setsDone: (done: number, total: number) => `${done} of ${total} ${plural(total, "set", "sets")}`,
    setsDoneLabel: (done: number, total: number) => `Workout: ${done} of ${total} sets done`,
    challengeDay: (day: number, total: number) => `Day ${day} of ${total}`,
    challengeLabel: (title: string, day: number, total: number) => `${title}: day ${day} of ${total}`,
    challengeBefore: (start: string) => `Starts ${start}`,
    challengeAfter: "Finished. Nicely done.",
    allDone: "Every set is done. Nice work today.",
    keepGoing: "Log each set as you finish it. Any pace is fine.",
    exerciseSummary: (sets: number, reps: string, load?: string) =>
      `${sets} ${plural(sets, "set", "sets")} of ${reps}${load ? `, ${load}` : ""}`,
    // PLACEHOLDER (Mira, 2026-12-10) for Jules: new slots on the current-exercise card.
    nowEyebrow: (workoutTitle: string) => `Now · ${workoutTitle}`,
    cueLabel: "Coach cue",
    askAbout: (exerciseName: string) => `Your question goes to Coach Rowan with ${exerciseName}.`,
    repliesOnExercise: "Coach Rowan replied",
    restTitle: "Rest of today's session",
    restDone: "Done",
    restNow: "Now",
    coachNextStepsOnly: "Coach Rowan's reply is on your exercise above.",
    /** One short coach cue per sample exercise (general form cues, no medical advice). */
    cues: {
      "Goblet squat": "Hold the bell at your chest, sit down between your heels, and let your knees follow your toes.",
      "Push-up (hands on a bench)": "Keep your body in one line and lower your chest to the bench edge.",
      "One-arm dumbbell row": "Pull your elbow toward your hip, pause, then lower slowly.",
      "Glute bridge": "Press through your heels and pause for a breath at the top.",
      "Front plank": "Ribs down, glutes tight, and keep breathing steadily.",
    } as Record<string, string>,
    logSet: "Log set",
    logSetLabel: (name: string) => `Log set, ${name}`,
    undoSet: "Undo",
    undoSetLabel: (name: string) => `Undo set, ${name}`,
    setCount: (done: number, sets: number) => `${done} of ${sets}`,
    setGroupLabel: (name: string) => `Sets done for ${name}`,
    logFailed: "Couldn't save that set. Your other sets are safe.",
    askRowan: "Ask Rowan",
    askHint: "Stuck on form or have a question? Send a clip or a note. It takes about 10 seconds.",

    coachCardTitle: (coachName: string) => `From ${coachName}`,
    coachEmptyTitle: "Nothing new yet",
    coachEmptyBody: "When Coach Rowan replies or adds a next step, it shows up here. Ask Rowan above to start.",
    replyTag: "Reply",
    followUpTag: "Next step",
    flaggedTag: "On our call list",
    replyAbout: (what: string) => `About: ${what}`,

    draftsTitle: "Your private drafts",
    draftsPrivate: "Only you can see this",
    draftsHelp: "Drafts stay with you until you choose to share them.",
    draftsEmpty: "No drafts. Anything you keep private will wait here. Tap Ask Rowan, then Keep as private draft.",
    draftSendNow: "Send now",
    draftSaveForCall: "Save for our call",
    draftShareLabel: (mode: string, what: string) => `${mode}: ${what}`,
    draftShareFailed: "Couldn't share that draft. It is still private and saved on this device.",

    sharedTitle: "Your questions",
    sharedEmpty: "Questions you share will show their status here. Tap Ask Rowan above to send your first one.",
    statusAnswered: "Answered",
    statusOnCallList: "On our call list",
    statusSavedForCall: "Saved for our call",
    statusSent: "Sent, waiting for Coach Rowan",

    nextCallTitle: "Next call",
    nextCallZone: (zone: string) => `Shown in your time zone: ${zone}`,
    nextCallLength: (minutes: number) => `${minutes} minutes`,
    nextCallAgenda: "See the agenda",

    roleNoteTitle: "You're in Coach view",
    roleNoteBody: "Today is the client's screen. Switch to Client view to try the workout and Ask Rowan.",
    roleNoteButton: "Switch to Client view",
  },

  capture: {
    pickTitle: "Ask Coach Rowan",
    title: "Ready to send?",
    previewTitle: "Your clip",
    noteLabel: "Question for Coach Rowan (optional)",
    noteHint: "Optional. You can send the clip on its own.",
    sendNow: "Send now",
    sendNowHint: "Coach Rowan sees it today.",
    saveForCall: "Save for our call",
    saveForCallHint: "Waits for your weekly call. No ping.",
    saveDraft: "Keep as private draft",
    saveDraftHint: "Only you can see a draft.",
    busy: "Saving…",
    failed: "That didn't go through. Your clip and note are kept on this device, so nothing is lost.",
    sentNotice: "Sent to Coach Rowan.",
    savedForCallNotice: "Saved for our call. Coach Rowan will see it before then.",
    draftNotice: "Kept as a private draft. Only you can see it.",
    sampleNotice: "This is a sample clip, so no camera was used.",
    // PLACEHOLDER (Mira, 2026-12-10) for Jules: caption under the clip wherever it travels.
    clipCaption: "The same clip goes to Coach Rowan's inbox and your call agenda.",
  },

  inbox: {
    title: "Coach inbox",
    lede: "Shared items only. Private drafts never appear here.",
    count: (n: number) => `${n} shared ${plural(n, "item", "items")}`,
    emptyTitle: "No shared items yet",
    emptyBody:
      "To create one, switch to Client view, tap Ask Rowan, use the sample clip, and choose Send now or Save for our call.",
    emptyButton: "Go to the client's Today",
    roleNoteTitle: "You're in Client view",
    roleNoteBody: "The inbox is the coach's screen. Switch to Coach view to see what clients have shared.",
    roleNoteButton: "Switch to Coach view",
    sentNow: "Sent now",
    savedForCall: "Saved for the call",
    sharedAt: (when: string) => `Shared ${when}`,
    questionLabel: "Question",
    noQuestion: "No question added. The clip speaks for itself.",
    replyLabel: (name: string) => `Reply to ${name}`,
    replyHint: "Plain and kind is perfect.",
    replySend: "Send",
    replySending: "Sending…",
    replySent: "Your replies",
    replyFailed: "That reply didn't send. Your text is still here.",
    flag: "Flag for weekly call",
    flagged: "Flagged for weekly call",
    flagFailed: "Couldn't flag that just now.",
    followUpLabel: "Add a follow-up",
    followUpHint: "One clear next step for the client.",
    followUpAdd: "Add",
    followUpAdding: "Adding…",
    followUpFailed: "That follow-up didn't save. Your text is still here.",
    followUpsTitle: "Follow-ups",
    followUpOpen: "Open",
    followUpDone: "Done",
    clientFallback: "Client",
  },

  agenda: {
    title: "Call agenda",
    lede: "Everything shared and still open rolls in here by itself. Private drafts never do.",
    nextCallTitle: "Next call",
    nextCallZone: (zone: string) => `Shown in your time zone: ${zone}`,
    itemsTitle: "To talk about",
    itemsEmptyTitle: "Nothing on the agenda yet",
    itemsEmptyBody: "When a shared question is flagged or answered, it joins the agenda. Try the sample week to create one.",
    itemsEmptyButton: "Go to Today",
    flaggedTag: "Flagged for our call",
    replyTag: "Coach replied",
    followUpTag: "Follow-up",
    followUpsTitle: "Open follow-ups",
    followUpsEmpty: "No open follow-ups. A clear list is a good start. Coach Rowan adds next steps after you share a question.",
    markDone: "Mark done",
    markDoneLabel: (text: string) => `Mark done: ${text}`,
    markingDone: "Saving…",
    markDoneFailed: "Couldn't mark that done. It is still on the list.",
    ownerClient: "For the client",
    ownerCoach: "For the coach",
    // PLACEHOLDER (Mira, 2026-12-10) for Jules.
    clipLabel: "Shared clip",
  },
} as const;
