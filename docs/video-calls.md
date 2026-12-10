# In-app video for private and group calls

*Checked 2026-12-10*

| Option | How it embeds | Fit | Source |
|---|---|---|---|
| **Daily Prebuilt** | `Daily.createFrame()` then `call.join({ url })`. A full call UI in an iframe. Private rooms plus server-minted meeting tokens. | Fastest to ship, private and group | [Daily Prebuilt](https://docs.daily.co/docs/prebuilt), [createFrame](https://docs.daily.co/reference/daily-js/factory-methods/create-frame) |
| **Jitsi Meet IFrame API** | `new JitsiMeetExternalAPI(domain, { roomName, parentNode })` | Open source. Self-host or a hosted service for production. | [IFrame API](https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/) |
| **Zoom Video SDK (web)** | A custom UI built on Zoom's core (WebAssembly/WebRTC). Iframe use has HTTPS, permission and SharedArrayBuffer requirements. | Most control, most work | [Video SDK web](https://developers.zoom.us/docs/video-sdk/web/), [iframe practices](https://developers.zoom.us/blog/video-sdk-iframe/) |
| **Zoom link (fallback)** | A coach-configured meeting URL opens outside the app | Always available | — |

## Recommendation

Build behind a small `VideoProvider` interface (`createRoom`, `joinToken`, `embed`). Start with **Daily Prebuilt** for private and group rooms, with the **Zoom link** fallback per meeting.

Free-tier limits, pricing, participant caps and recording terms were **not verified**. Check them before choosing, and note that the owner must create the account.

## Rules

- Room names are random and never contain client names. Tokens are minted per participant by a function, after checking that they belong to that meeting.
- No recording by default.
- Demo mode needs no camera: *Join call* opens a simulated call screen plus the fallback link, and attendance and recap work the same.
- Camera and microphone inside an iframe need an `allow="camera; microphone"` permission policy. This needs real-device tests on iPhone (standalone) and Android.
