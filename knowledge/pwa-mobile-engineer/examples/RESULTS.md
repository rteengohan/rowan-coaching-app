# Example results — pwa-mobile-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/pwa-mobile-engineer/examples && node check-manifest.mjs`: PASS (exit 0)

```
PASS  name or short_name
PASS  icons include 192x192
PASS  icons include 512x512
PASS  start_url set
PASS  display standalone/fullscreen/minimal-ui (iOS needs standalone or fullscreen)
PASS  iOS Home Screen web app: display is standalone or fullscreen
PASS  manifest id set (iOS 16.4+ identity)
PASS  Android rich install: description + screenshots
Not checked here: HTTPS, service worker fetch handler, icon files existing, engagement heuristic, real-device install.
```

## `cd knowledge/pwa-mobile-engineer/examples && node outbox-sim.mjs`: PASS (exit 0)

```
round 1: attempt 1 -> queued (network down)
round 2: attempt 2 -> queued (response lost after write)
round 3: attempt 3 -> sent
server items: 1 (expected 1), upload calls: 3
```
