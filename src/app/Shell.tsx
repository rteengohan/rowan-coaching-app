/*
 * App shell. Wave 1, owner: Wren.
 * Skip link, header, desktop top nav (.topnav), mobile tab bar (.tabbar), a demo bar on
 * /demo/* routes, <main id="main"> and a footer. The demo Client/Coach switch is a demo
 * VIEW only, never authorization.
 */
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button, Sheet } from "../ui/index.ts";
import { clearMedia } from "../capture/media-store.ts";
import { useDemo } from "../demo/useDemo.ts";
import type { DemoRole } from "../demo/store-contract.ts";
import { copy } from "../copy/strings.ts";
import { ActionError, useAsyncAction } from "./demo-helpers.tsx";
import { SW_UPDATE_EVENT, type SwUpdateDetail } from "../pwa/register.ts";

const REPO_URL = "https://github.com/rteengohan/rowan-coaching-app";

interface NavItem {
  to: string;
  label: string;
  tabLabel?: string;
  end?: boolean;
  /** Shown in the mobile tab bar (five at most). */
  tab: boolean;
}

const NAV: readonly NavItem[] = [
  { to: "/", label: copy.nav.home, end: true, tab: true },
  { to: "/demo/today", label: copy.nav.sampleWeek, tab: true },
  { to: "/demo/inbox", label: copy.nav.inbox, tabLabel: copy.nav.inboxShort, tab: true },
  { to: "/demo/agenda", label: copy.nav.agenda, tab: true },
  { to: "/how-it-works", label: copy.nav.howItWorks, tab: true },
  { to: "/resources", label: copy.nav.resources, tab: false },
  { to: "/team", label: copy.nav.team, tab: false },
];

/** Every sample-week screen, so the whole demo is reachable from the demo bar. */
const DEMO_SECTIONS: readonly { to: string; label: string }[] = [
  { to: "/demo/calendar", label: "Calendar" },
  { to: "/demo/today", label: "Today" },
  { to: "/demo/check-in", label: "Check-in" },
  { to: "/demo/progress", label: "Progress" },
  { to: "/demo/challenge", label: "Challenge" },
  { to: "/demo/food", label: "Food" },
  { to: "/demo/messages", label: "Messages" },
  { to: "/demo/schedule", label: "Schedule" },
  { to: "/demo/notifications", label: "Notifications" },
  { to: "/demo/sessions", label: "Sessions" },
  { to: "/demo/payments", label: "Payments" },
  { to: "/demo/inbox", label: "Coach inbox" },
  { to: "/demo/routines", label: "Routines (coach)" },
  { to: "/demo/agenda", label: "Agenda" },
];

function navClass({ isActive }: { isActive: boolean }): string {
  return isActive ? "nav-link is-active" : "nav-link";
}

export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { state, store } = useDemo();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const inDemo = location.pathname === "/demo" || location.pathname.startsWith("/demo/");
  const role: DemoRole = state?.role ?? "client";

  const switcher = useAsyncAction();
  const reset = useAsyncAction();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [swUpdate, setSwUpdate] = useState<SwUpdateDetail | null>(null);

  // Kai's register.ts announces a waiting service worker; offer a reload (Wave 1 integration).
  useEffect(() => {
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SwUpdateDetail>).detail;
      if (detail && typeof detail.apply === "function") setSwUpdate(detail);
    };
    window.addEventListener(SW_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(SW_UPDATE_EVENT, onUpdate);
  }, []);

  // Move focus to the page on route change so keyboard and screen-reader users start at the top.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  // The reset confirmation fades after a few seconds.
  useEffect(() => {
    if (!resetNotice) return;
    const timer = window.setTimeout(() => setResetNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [resetNotice]);

  function switchTo(next: DemoRole) {
    return switcher.run(async () => {
      await store.setRole(next);
      navigate(next === "client" ? "/demo/today" : "/demo/inbox");
    }, copy.demoBar.switchFailed);
  }

  function confirmReset() {
    return reset.run(async () => {
      await store.reset();
      await clearMedia();
      setResetOpen(false);
      setResetNotice(copy.demoBar.resetDone);
    }, copy.demoBar.resetFailed);
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {copy.skipLink}
      </a>

      {swUpdate ? (
        <div className="sw-update notice cluster" role="status" data-testid="sw-update">
          <p>{copy.swUpdate.message}</p>
          <Button type="button" variant="primary" data-testid="sw-update-reload" onClick={() => swUpdate.apply()}>
            {copy.swUpdate.reload}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setSwUpdate(null)}>
            {copy.swUpdate.dismiss}
          </Button>
        </div>
      ) : null}

      <header className="app-header">
        <div className="app-header__inner cluster">
          <Link to="/" className="brand">
            {copy.brand}
          </Link>
          <nav className="topnav" aria-label={copy.nav.primary}>
            <ul className="cluster">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end ?? false} className={navClass}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      {inDemo ? (
        <section className="demo-bar" aria-label={copy.demoBar.region}>
          <div className="demo-bar__inner cluster">
            <div className="segmented" role="group" aria-label={copy.demoBar.group}>
              <span className="segmented__label" aria-hidden="true">
                {copy.demoBar.switchLabel}
              </span>
              <Button
                type="button"
                variant={role === "client" ? "primary" : "secondary"}
                aria-pressed={role === "client"}
                data-testid="view-switch-client"
                disabled={switcher.busy}
                onClick={() => void switchTo("client")}
              >
                {copy.demoBar.client}
              </Button>
              <Button
                type="button"
                variant={role === "coach" ? "primary" : "secondary"}
                aria-pressed={role === "coach"}
                data-testid="view-switch-coach"
                disabled={switcher.busy}
                onClick={() => void switchTo("coach")}
              >
                {copy.demoBar.coach}
              </Button>
            </div>
            <p className="demo-bar__note">{copy.demoBar.note}</p>
            <Button type="button" variant="ghost" data-testid="demo-reset"
              onClick={() => {
                reset.clearError();
                setResetOpen(true);
              }}
            >
              {copy.demoBar.reset}
            </Button>
          </div>
          <nav className="demo-sections cluster" aria-label="Sample week sections">
            {DEMO_SECTIONS.map((d) => (
              <NavLink key={d.to} to={d.to} className={navClass}>
                {d.label}
              </NavLink>
            ))}
          </nav>
          <ActionError message={switcher.error} onRetry={() => void switcher.retry()} busy={switcher.busy} />
          <p role="status" className={resetNotice ? "notice" : "visually-hidden"} data-testid="demo-reset-notice">
            {resetNotice}
          </p>
        </section>
      ) : null}

      <main id="main" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="app-footer">
        <nav aria-label={copy.footer.label}>
          <ul className="cluster">
            <li>
              <Link to="/how-it-works">{copy.footer.howItWorks}</Link>
            </li>
            <li>
              <Link to="/resources">{copy.footer.resources}</Link>
            </li>
            <li>
              <Link to="/team">{copy.footer.team}</Link>
            </li>
            <li>
              <Link to="/install">{copy.footer.install}</Link>
            </li>
            <li>
              <a href="/guide/">{copy.footer.guide}</a>
            </li>
            <li>
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                {copy.footer.repo}
                <span className="visually-hidden"> {copy.footer.repoNewTab}</span>
              </a>
            </li>
            <li>
              <Link to="/auth/sign-in">{copy.footer.signIn}</Link>
            </li>
          </ul>
        </nav>
        <p className="muted">{copy.footer.note}</p>
      </footer>

      <nav className="tabbar" aria-label={copy.nav.tabBar}>
        <ul>
          {NAV.filter((item) => item.tab).map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end ?? false} className={navClass}>
                {item.tabLabel ?? item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} title={copy.demoBar.resetTitle}>
        <div className="stack">
          <p>{copy.demoBar.resetBody}</p>
          <Button
            type="button"
            variant="danger"
            block
            data-testid="demo-reset-confirm"
            disabled={reset.busy}
            onClick={() => void confirmReset()}
          >
            {reset.busy ? copy.demoBar.resetting : copy.demoBar.resetConfirm}
          </Button>
          <Button type="button" variant="ghost" block disabled={reset.busy} onClick={() => setResetOpen(false)}>
            {copy.demoBar.resetCancel}
          </Button>
          <ActionError message={reset.error} onRetry={() => void confirmReset()} busy={reset.busy} />
        </div>
      </Sheet>
    </div>
  );
}
