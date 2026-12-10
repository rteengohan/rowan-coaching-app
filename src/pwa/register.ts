// Service worker registration. A no-op in dev, tests and browsers without service workers.
// The page listens for the 'rowan:sw-update' CustomEvent and shows "Update available - Reload".
// detail.apply() asks the waiting worker to take over, then the page reloads once.

export const SW_UPDATE_EVENT = "rowan:sw-update";

export interface SwUpdateDetail {
  apply(): void;
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

  const announce = (worker: ServiceWorker): void => {
    const detail: SwUpdateDetail = {
      apply: () => worker.postMessage({ type: "SKIP_WAITING" }),
    };
    window.dispatchEvent(new CustomEvent<SwUpdateDetail>(SW_UPDATE_EVENT, { detail }));
  };

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        // A worker already waiting means an update landed while the app was closed.
        // Only announce when there is a controller, so the very first install stays silent.
        if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              announce(installing);
            }
          });
        });
      })
      .catch(() => {
        // Registration failure is not user-facing: the app still works online.
      });
  });
}
