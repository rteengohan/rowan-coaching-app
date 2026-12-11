// Only an acknowledgement, scoped to one browser workspace. No media or diary contents.
// Bump this when the notice changes so clients see the updated explanation.
export const MEDIA_NOTICE_VERSION = 1;
export const DEMO_MEDIA_SCOPE = "sample-week";
const key = (scope: string) => "jkr.media-notice/" + encodeURIComponent(scope);

export function hasMediaAcknowledgement(scope: string): boolean {
  try {
    const entry = JSON.parse(localStorage.getItem(key(scope)) ?? "null");
    if (entry?.version !== MEDIA_NOTICE_VERSION || typeof entry.acceptedAt !== "string") return false;
    const timestamp = new Date(entry.acceptedAt);
    return timestamp.getTime() <= Date.now() && timestamp.toISOString() === entry.acceptedAt;
  } catch { return false; }
}

export function acknowledgeMedia(scope: string): boolean {
  try {
    localStorage.setItem(key(scope), JSON.stringify({
      version: MEDIA_NOTICE_VERSION, acceptedAt: new Date().toISOString(),
    }));
    return hasMediaAcknowledgement(scope);
  } catch { return false; }
}

export function clearMediaAcknowledgement(scope: string): void {
  try { localStorage.removeItem(key(scope)); }
  catch { /* Blocked storage also fails the read check. Keep media removal available. */ }
}
