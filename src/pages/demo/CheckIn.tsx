/*
 * Weekly check-in (Dalia, Step 12 Wave 2). Route: /demo/check-in.
 *
 * Data-driven: it renders exactly the questions in content/checkin-questions.json, in order.
 * Drafts live in `checkinAnswers` (private, D25: the coach view never reads that collection).
 * A submission is one `checkinSubmissions` record with id "checkin-<weekOf>", so sending again
 * replaces it instead of duplicating. Demo role is a view only, never authorization.
 * Fictional data only; non-medical copy.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import questionsFile from "../../../content/checkin-questions.json";
import { useDemo } from "../../demo/useDemo.ts";
import { DEMO_CLIENT_ID } from "../../demo/seed.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import type { CheckinSubmission } from "../../domain/types.ts";
import { ActionError, useAsyncAction } from "../../app/demo-helpers.tsx";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";

const questions = questionsFile.questions;

const copy = {
  title: "Weekly check-in",
  intro: "A few quick words about your week. Short is fine. Your coach reads it before your next call.",
  badgeNote: "Sample week: Live (on this device)",
  loading: "Getting your check-in ready...",
  saveDraft: "Save draft",
  draftSaved: "Draft saved on this device. Only you can see it until you send it.",
  submit: "Send to Coach Rowan",
  resend: "Send again",
  submitted: "Sent. Thanks for checking in, Coach Rowan will see it before your call.",
  savedTitle: "Your check-in for this week",
  edit: "Edit and resend",
  cancelEdit: "Keep what I sent",
  pastTitle: "Earlier weeks",
  pastEmpty: "Your earlier check-ins will show up here.",
  needOne: "Add a few words to at least one answer to send it.",
  saveFailed: "That did not save. Your words are still on this screen. Please try again.",
  coachTitle: "Client check-ins",
  coachEmpty: "No check-ins have been sent yet. Drafts stay private until the client sends them.",
  flag: "Flag for call",
  flagged: "Flagged for call",
  flagFailed: "That did not save. Please try again.",
  noAnswer: "(no answer)",
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Monday of the current local week as "YYYY-MM-DD". */
function mondayOf(d: Date): string {
  const copyDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (copyDate.getDay() + 6) % 7;
  copyDate.setDate(copyDate.getDate() - offset);
  return `${copyDate.getFullYear()}-${pad(copyDate.getMonth() + 1)}-${pad(copyDate.getDate())}`;
}

const draftId = (weekOf: string, questionId: string) => `checkin-draft-${weekOf}-${questionId}`;
const flagId = (submissionId: string) => `followup-${submissionId}`;

function promptFor(questionId: string): string {
  return questions.find((q) => q.id === questionId)?.prompt ?? questionId;
}

function SavedAnswers(p: { submission: CheckinSubmission }) {
  return (
    <dl className="stack stack-sm">
      {p.submission.answers.map((a) => (
        <div key={a.questionId} data-testid="checkin-saved-answer">
          <dt className="muted">{promptFor(a.questionId)}</dt>
          <dd>{a.text.trim().length > 0 ? a.text : copy.noAnswer}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CheckIn(p: { store?: DemoStore }) {
  const { state, store } = useDemo(p.store);
  const weekOf = useMemo(() => mondayOf(new Date()), []);
  const submitAction = useAsyncAction();
  const draftAction = useAsyncAction();
  const flagAction = useAsyncAction();
  const [values, setValues] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const seededFor = useRef<number | null>(null);

  const thisWeek = state?.checkinSubmissions.find((s) => s.id === `checkin-${weekOf}`);

  // Fill the form once per store version (first load, or after Reset) from the saved draft.
  useEffect(() => {
    if (!state || seededFor.current === state.version) return;
    seededFor.current = state.version;
    const next: Record<string, string> = {};
    for (const q of questions) {
      const draft = state.checkinAnswers.find((a) => a.id === draftId(weekOf, q.id));
      next[q.id] = draft?.answer ?? "";
    }
    setValues(next);
    setEditing(false);
    setNotice(null);
  }, [state, weekOf]);

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.title}</h1>
        <p role="status">{copy.loading}</p>
      </div>
    );
  }

  const header = (
    <header className="page-head">
      <h1>{copy.title}</h1>
      <p className="cluster page-head__status">
        <StatusBadge label="Live" />
        <span className="muted">{copy.badgeNote}</span>
      </p>
    </header>
  );

  /* ---------------- Coach view: submitted check-ins only ---------------- */
  if (state.role === "coach") {
    const submitted = [...state.checkinSubmissions].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return (
      <div className="page stack">
        {header}
        <Card title={copy.coachTitle} className="stack">
          {submitted.length === 0 ? <p>{copy.coachEmpty}</p> : null}
          {submitted.map((s) => {
            const already = state.followUps.some((f) => f.id === flagId(s.id));
            return (
              <article key={s.id} className="stack stack-sm" data-testid="checkin-submitted">
                <h3>Week of {s.weekOf}</h3>
                <SavedAnswers submission={s} />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={already || flagAction.busy}
                  onClick={() =>
                    void flagAction.run(async () => {
                      await store.addFollowUp({
                        id: flagId(s.id),
                        clientId: s.clientId ?? DEMO_CLIENT_ID,
                        text: `Talk through the check-in from the week of ${s.weekOf}`,
                        owner: "coach",
                      });
                    }, copy.flagFailed)
                  }
                >
                  {already ? copy.flagged : copy.flag}
                </Button>
              </article>
            );
          })}
          <ActionError message={flagAction.error} onRetry={() => void flagAction.retry()} busy={flagAction.busy} />
        </Card>
      </div>
    );
  }

  /* ---------------- Client view ---------------- */
  const past = state.checkinSubmissions
    .filter((s) => s.id !== `checkin-${weekOf}`)
    .sort((a, b) => b.weekOf.localeCompare(a.weekOf));
  const hasAny = questions.some((q) => (values[q.id] ?? "").trim().length > 0);
  const showForm = !thisWeek || editing;

  const answersFromForm = () => questions.map((q) => ({ questionId: q.id, text: (values[q.id] ?? "").trim() }));

  const saveDraft = async () => {
    const now = new Date().toISOString();
    for (const q of questions) {
      const text = (values[q.id] ?? "").trim();
      if (text.length > 0) {
        await store.upsert("checkinAnswers", {
          id: draftId(weekOf, q.id),
          clientId: DEMO_CLIENT_ID,
          questionId: q.id,
          weekOf,
          answer: text,
          answeredAt: now,
        });
      } else {
        await store.remove("checkinAnswers", draftId(weekOf, q.id));
      }
    }
    setNotice(copy.draftSaved);
  };

  const submit = async () => {
    await store.upsert("checkinSubmissions", {
      id: `checkin-${weekOf}`,
      weekOf,
      answers: answersFromForm(),
      submittedAt: new Date().toISOString(),
      clientId: DEMO_CLIENT_ID,
    });
    for (const q of questions) await store.remove("checkinAnswers", draftId(weekOf, q.id));
    setEditing(false);
    setNotice(copy.submitted);
  };

  return (
    <div className="page stack">
      {header}
      <p className="lede">{copy.intro}</p>

      {showForm ? (
        <Card title="This week" className="stack checkin-form">
          {questions.map((q) => {
            const value = values[q.id] ?? "";
            return (
              <div key={q.id} className="stack stack-sm" data-testid="checkin-question">
                <Field label={q.prompt} hint={q.hint}>
                  <textarea
                    name={q.id}
                    rows={3}
                    maxLength={q.maxLength}
                    value={value}
                    onChange={(e) => {
                      setNotice(null);
                      setValues((v) => ({ ...v, [q.id]: e.target.value }));
                    }}
                  />
                </Field>
                <p className="muted" aria-live="off">
                  {value.length} / {q.maxLength} characters
                </p>
              </div>
            );
          })}
          {!hasAny ? <p className="muted">{copy.needOne}</p> : null}
          <div className="cluster">
            <Button
              type="button"
              variant="secondary"
              data-testid="checkin-save"
              disabled={draftAction.busy || !hasAny}
              onClick={() => void draftAction.run(saveDraft, copy.saveFailed)}
            >
              {copy.saveDraft}
            </Button>
            <Button
              type="button"
              variant="primary"
              data-testid="checkin-submit"
              disabled={submitAction.busy || !hasAny}
              onClick={() => void submitAction.run(submit, copy.saveFailed)}
            >
              {thisWeek ? copy.resend : copy.submit}
            </Button>
            {thisWeek ? (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {copy.cancelEdit}
              </Button>
            ) : null}
          </div>
          <ActionError message={draftAction.error} onRetry={() => void draftAction.retry()} busy={draftAction.busy} />
          <ActionError message={submitAction.error} onRetry={() => void submitAction.retry()} busy={submitAction.busy} />
        </Card>
      ) : thisWeek ? (
        <Card title={copy.savedTitle} className="stack">
          <SavedAnswers submission={thisWeek} />
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setValues(Object.fromEntries(questions.map((q) => [q.id, thisWeek.answers.find((a) => a.questionId === q.id)?.text ?? ""])));
              setNotice(null);
              setEditing(true);
            }}
          >
            {copy.edit}
          </Button>
        </Card>
      ) : null}

      {notice ? <p role="status" className="notice">{notice}</p> : null}

      <Card title={copy.pastTitle} className="stack">
        {past.length === 0 ? <p className="state-empty">{copy.pastEmpty}</p> : null}
        {past.map((s) => (
          <article key={s.id} className="stack stack-sm" data-testid="checkin-past">
            <h3>Week of {s.weekOf}</h3>
            <SavedAnswers submission={s} />
          </article>
        ))}
      </Card>
    </div>
  );
}
