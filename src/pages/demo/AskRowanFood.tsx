import { useRef, useState } from "react";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { MediaPreview } from "../../capture/MediaPreview.tsx";
import { useMediaNotice } from "../../capture/MediaNotice.tsx";
import { DEMO_MEDIA_SCOPE, hasMediaAcknowledgement } from "../../capture/media-notice.ts";
import { putMedia, deleteMedia } from "../../capture/media-store.ts";
import { ActionError, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import { DEMO_CLIENT_ID } from "../../demo/seed.ts";
import { foodNumbers } from "../../domain/coaching.ts";
import type { FoodShareContext, IsoDate, ShareMode } from "../../domain/types.ts";
import { ItemContext } from "./ItemContext.tsx";

/**
 * "What Would Rowan Do?": a personal question to Coach Rowan about food. The coach answers
 * himself in the inbox. No AI, no calorie estimates from the photo, no diet advice here.
 */

const copy = {
  title: "What Would Rowan Do?",
  lede: "Choosing what to eat? Send Rowan a question, a menu or a photo. You decide whether to include your food totals.",
  describe: "What are you deciding about?",
  describeHint: "For example: dinner out tonight, choosing between the pasta and the grilled fish.",
  photo: "Add a food photo or screenshot (optional)",
  removePhoto: "Remove photo",
  includeNumbers: "Include my numbers for today",
  target: "My daily calorie target (your own number, optional)",
  preview: "Exactly what Coach Rowan will see",
  nothingYet: "Write your question to see the preview.",
  sendNow: "Send now",
  saveForCall: "Save for our call",
  keepDraft: "Keep as private draft",
  sampleNote: "Sample week: this goes to the demo Coach view in this browser on this device. Nobody else receives it.",
  sent: "Sent to the demo Coach view. Look for Rowan’s reply on Today.",
  saved: "Saved for your call. Coach Rowan sees it in the inbox; it joins the agenda if Coach Rowan flags it.",
  drafted: "Kept as a private draft. Only you can see it on this device.",
  failed: "That didn't save. Your question is still here. Try again.",
  photoTooBig: "That image is too large for this demo (15 MB max).",
};

export function AskRowanFood(p: { state: DemoState; store: DemoStore; today: IsoDate; todayOf(iso: string): IsoDate }) {
  const [text, setText] = useState("");
  const [includeNumbers, setIncludeNumbers] = useState(false);
  const [target, setTarget] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [photoError, setPhotoError] = useState("");
  const action = useAsyncAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const privacy = useMediaNotice(DEMO_MEDIA_SCOPE);

  const todays = p.state.foodEntries.filter((e) => e.clientId === DEMO_CLIENT_ID && p.todayOf(e.loggedAt) === p.today);
  const targetNum = target.trim() !== "" && Number.isSafeInteger(Number(target)) && Number(target) > 0 ? Number(target) : null;
  const invalidTarget = includeNumbers && target.trim() !== "" && targetNum === null;
  const context: FoodShareContext | null = text.trim()
    ? { description: text.trim(), ...(includeNumbers ? { numbers: foodNumbers(todays, targetNum) } : {}) }
    : null;

  async function pickPhoto(file: File | undefined) {
    setPhotoError("");
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setPhotoError(copy.photoTooBig);
      return;
    }
    try {
      const next = await putMedia(file);
      if (photo) await deleteMedia(photo);
      setPhoto(next);
    } catch {
      setPhotoError("This browser couldn’t save your photo. Check storage or continue with your question.");
    }
  }

  function submit(mode: ShareMode | "draft") {
    if (!context || invalidTarget) return;
    const id = newId();
    return action.run(async () => {
      await p.store.saveDraft({
        id,
        clientId: DEMO_CLIENT_ID,
        kind: photo ? "photo" : "text",
        ...(photo ? { mediaRef: photo } : {}),
        note: context.description,
        createdAt: new Date().toISOString(),
        context: { food: context },
      });
      if (mode !== "draft") await p.store.shareItem(id, mode);
      setText("");
      setPhoto(null);
      setIncludeNumbers(false);
      setNotice(mode === "send_now" ? copy.sent : mode === "save_for_call" ? copy.saved : copy.drafted);
    }, copy.failed);
  }

  return (
    <Card title={copy.title} className="stack wwrd">
      <p>{copy.lede}</p>
      <p role="status" data-testid="wwrd-notice" className={notice ? "notice" : "visually-hidden"}>
        {notice}
      </p>
      <Field label={copy.describe} hint={copy.describeHint}>
        <textarea rows={3} maxLength={500} data-testid="wwrd-text" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="stack">
        {privacy.notice}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          data-testid="wwrd-photo-input"
          onChange={(e) => {
            const file = hasMediaAcknowledgement(DEMO_MEDIA_SCOPE) ? e.currentTarget.files?.[0] : undefined;
            e.currentTarget.value = "";
            if (file) void pickPhoto(file);
          }}
          aria-label={copy.photo}
        />
        {photo ? (
          <div className="clip">
            <MediaPreview mediaRef={photo} kind="photo" label="Your food photo" />
            <Button type="button" variant="ghost" onClick={() => void deleteMedia(photo).then(() => setPhoto(null))}>
              {copy.removePhoto}
            </Button>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={() => privacy.request(() => fileRef.current?.click())}>
            {copy.photo}
          </Button>
        )}
        {photoError ? <p className="inline-error" role="alert">{photoError}</p> : null}
      </div>
      <label className="cluster check">
        <input type="checkbox" data-testid="wwrd-include-numbers" checked={includeNumbers} onChange={(e) => setIncludeNumbers(e.target.checked)} />
        <span>{copy.includeNumbers}</span>
      </label>
      {includeNumbers ? (
        <Field label={copy.target}>
          <input type="number" inputMode="numeric" min={1} aria-invalid={invalidTarget} data-testid="wwrd-target" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
      ) : null}
      {invalidTarget ? <p role="alert">Enter a positive whole number or leave your target blank.</p> : null}
      <section className="stack wwrd-preview" aria-labelledby="wwrd-preview-title" data-testid="wwrd-preview">
        <h3 id="wwrd-preview-title">{copy.preview}</h3>
        {context ? (
          <>
            <ItemContext context={{ food: context }} showQuestion />
            {photo ? <p className="muted">Plus the photo above.</p> : null}
          </>
        ) : (
          <p className="muted">{copy.nothingYet}</p>
        )}
      </section>
      <p className="muted">
        {copy.sampleNote} <StatusBadge label="Sandbox/Test" />
      </p>
      <div className="stack">
        <Button type="button" variant="primary" block data-testid="wwrd-send" disabled={!context || invalidTarget || action.busy} onClick={() => void submit("send_now")}>
          {copy.sendNow}
        </Button>
        <Button type="button" variant="secondary" block data-testid="wwrd-save-call" disabled={!context || invalidTarget || action.busy} onClick={() => void submit("save_for_call")}>
          {copy.saveForCall}
        </Button>
        <Button type="button" variant="ghost" block data-testid="wwrd-draft" disabled={!context || invalidTarget || action.busy} onClick={() => void submit("draft")}>
          {copy.keepDraft}
        </Button>
      </div>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </Card>
  );
}
