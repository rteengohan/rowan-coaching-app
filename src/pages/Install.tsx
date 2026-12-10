import { useEffect, useState } from "react";
import { Button, Card, StatusBadge } from "../ui/index.ts";

// Chrome and Edge fire this before showing their own install UI. It is not in lib.dom.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "ios" | "android" | "desktop";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports as a Mac with touch points.
  const iPadOs = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || iPadOs) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

export function Install() {
  const [platform] = useState<Platform>(detectPlatform);
  const [installed, setInstalled] = useState<boolean>(isStandalone);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [outcome, setOutcome] = useState<string>("");

  useEffect(() => {
    const onPrompt = (e: Event): void => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = (): void => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install(): Promise<void> {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setOutcome(choice.outcome === "accepted" ? "Install started." : "Install dismissed. You can try again any time.");
    setDeferred(null);
  }

  return (
    <div className="page stack">
      <h1>Install Just Keep Rowan Fitness</h1>

      {installed ? (
        <p role="status">You're already using the installed app. Nothing more to do here.</p>
      ) : (
        <p>Install the app to open it from your Home Screen and use it full screen. The sample week stays in this browser's storage on this device.</p>
      )}

      <p>
        Install check on a real phone: <StatusBadge label="Needs device test" />
      </p>

      {!installed && (
        <>
          <Card as="section" title="iPhone or iPad (Safari)" eyebrow={platform === "ios" ? "Your device" : undefined}>
            <ol>
              <li>Open this page in Safari.</li>
              <li>Tap the Share button (the square with an arrow).</li>
              <li>Scroll and tap <strong>Add to Home Screen</strong>. If you don't see it, tap Edit Actions and add it.</li>
              <li>Tap <strong>Add</strong>.</li>
            </ol>
            <p>Other iPhone browsers can add to the Home Screen too (iOS 16.4 or later), using the same Share menu.</p>
          </Card>

          <Card as="section" title="Android (Chrome)" eyebrow={platform === "android" ? "Your device" : undefined}>
            {deferred ? (
              <Button variant="primary" block onClick={() => void install()}>
                Install
              </Button>
            ) : (
              <p>The Install button appears here when Chrome says the app can be installed.</p>
            )}
            <p>No button? Open the Chrome menu (three dots), then tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
            {outcome && <p role="status">{outcome}</p>}
          </Card>

          <Card as="section" title="Desktop (Chrome or Edge)" eyebrow={platform === "desktop" ? "Your device" : undefined}>
            {platform === "desktop" && deferred && (
              <Button variant="secondary" onClick={() => void install()}>
                Install
              </Button>
            )}
            <p>Look for the install icon at the right end of the address bar, or open the browser menu and choose <strong>Install Just Keep Rowan Fitness</strong>.</p>
          </Card>
        </>
      )}

      <Card as="section" title="Offline and storage">
        <h2 className="visually-hidden">Offline and storage notes</h2>
        <ul>
          <li>After one visit online, the app shell and the sample week open without signal.</li>
          <li>In the sample week, nothing is sent anywhere. Drafts and shared items stay in this browser on this device, and nobody else receives them. Sending to a real coach needs accounts, which aren't set up yet.</li>
          <li>On iPhone, the installed app and Safari keep <strong>separate</strong> storage. Anything you did in a Safari tab will not appear in the Home Screen app.</li>
          <li>Safari can clear a website's saved data after 7 days of not using it. An installed Home Screen app is exempt, so install it if you keep drafts.</li>
          <li>Nothing uploads in the background on iPhone. If something doesn't go through, open the app and tap Try again.</li>
        </ul>
      </Card>
    </div>
  );
}
