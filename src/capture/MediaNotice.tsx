import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button, Sheet } from "../ui/index.ts";
import { acknowledgeMedia, DEMO_MEDIA_SCOPE, hasMediaAcknowledgement } from "./media-notice.ts";

type Request = { scope: string; run: () => void };

/** Only mount a sheet after a real media action. Bundled examples never request permission. */
export function useMediaNotice(scope: string, active = true) {
  const [pending, setPending] = useState<Request | null>(null);
  const [blocked, setBlocked] = useState(false);
  const current = active && pending?.scope === scope ? pending : null;
  useEffect(() => {
    if (!active || (pending && pending.scope !== scope)) setPending(null);
  }, [active, pending, scope]);

  function request(run: () => void) {
    if (!active) return;
    if (hasMediaAcknowledgement(scope)) { run(); return; }
    setBlocked(false);
    setPending({ scope, run });
  }
  function cancel() { setPending(null); }
  function accept() {
    if (!current) return;
    if (!acknowledgeMedia(scope)) { setBlocked(true); return; }
    // Remove the modal before opening the picker. Keep the original tap on mobile Safari.
    flushSync(cancel);
    current.run();
  }

  const notice = current && createPortal(
    <Sheet open title="Before you add media" onClose={cancel}>
      <p>This app saves media in this browser without encryption or backup. Anyone using this browser profile could see it. Use a private device and keep your originals.</p>
      <p>Video and voice recordings can pick up background conversations. Get permission from anyone in view or within earshot.</p>
      <p>{scope === DEMO_MEDIA_SCOPE
        ? "Sharing here shows your attachment in the sample Coach view on this device. It never goes to a real coach."
        : "Your photos and clips stay here. Saving a question or adding text to a sample agenda never sends your media to Rowan."}</p>
      {blocked && <p role="alert">This browser couldn’t save your choice. Check available storage or continue without media.</p>}
      <Button variant="primary" block onClick={accept}>I understand, continue</Button>
      <Button variant="secondary" block onClick={cancel}>Continue without media</Button>
    </Sheet>, document.body,
  );
  return { request, notice };
}
