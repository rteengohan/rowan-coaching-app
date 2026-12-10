# Installable PWA on iPhone and Android, and offline behavior

*Checked 2026-12-10*

## iPhone / iPad

- Install path: Safari → Share (or Page Menu → Share) → **Add to Home Screen** → Add. If the option is missing, use *Edit Actions*. ([Apple Support](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios))
- Since iOS/iPadOS 16.4, third-party browsers can also offer Add to Home Screen ([WebKit 16.4](https://webkit.org/blog/13966/webkit-features-in-safari-16-4/)).
- A manifest with `display: "standalone"` (or `fullscreen`) makes it a **Home Screen web app**. Without that, the icon just opens a bookmark in the default browser ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- **Web Push works only for Home Screen web apps** (iOS 16.4+) and needs no Apple Developer Program membership. Set a manifest `id`. (Same source.)
- Home Screen web apps get **separate cookies and storage from Safari** ([WWDC23 "What's new in web apps"](https://developer.apple.com/videos/play/wwdc2023/10120/)). A demo or sign-in done in Safari doesn't carry over to the installed app, and the in-app UI must tell users this.
- Home Screen web apps are **exempt from WebKit's 7-day cap on script-writable storage** (IndexedDB, Cache, service worker), whereas a plain Safari tab is not ([WebKit tracking prevention](https://webkit.org/tracking-prevention/), [storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)). We should prompt iPhone users to install, so drafts aren't evicted.
- There is no `beforeinstallprompt` on iOS. We show our own "How to install" sheet when we detect iOS Safari that isn't already standalone.

## Android

- Chrome install criteria: HTTPS, a manifest with name/short_name, `icons` including **192 px and 512 px**, `start_url`, `display`, the user engaged with the page (at least 30 s viewing), and a service worker with a `fetch` handler for the prompt heuristics ([web.dev install criteria](https://web.dev/articles/install-criteria), [Chrome blog](https://developer.chrome.com/blog/update-install-criteria)).
- `beforeinstallprompt` lets us show an in-app **Install** button. If it doesn't fire, there's no other way to trigger the prompt ([web.dev](https://web.dev/learn/pwa/installation-prompt)).
- `description` plus `screenshots` in the manifest give a richer install dialog on Android ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)).
- A real WebAPK install comes from Chrome (with Google Mobile Services) or Samsung Internet. Other browsers add a browser-badged shortcut (MDN, same page).

## Offline design

| Need | Approach |
|---|---|
| App shell and Today open offline | Service worker precache of the shell, with stale-while-revalidate for the week's plan |
| Capture drafts survive close and offline | IndexedDB "outbox": item record plus media Blob, keyed by client UUID |
| Retry interrupted uploads | Resumable upload (Supabase TUS) or a signed upload URL, retried on `online`, app open and the user's *Retry* tap |
| No duplicates | Server upsert by client UUID. A repeated upload to an existing path is treated as success. |
| Background Sync | **Chromium only** per the [MDN compat table](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API) (not Safari/iOS). Use it as an enhancement, never a dependency. |
| Food lookup offline | Recently used products cached locally. A new barcode while offline goes in as a pending entry with "lookup when online". |

Device tests on a real iPhone and a real Android phone are required before we claim install or offline behavior works. Emulation alone doesn't count.
