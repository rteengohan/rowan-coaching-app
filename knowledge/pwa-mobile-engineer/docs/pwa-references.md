# PWA references

All retrieved **2026-12-10**.

| Fact | Source |
|---|---|
| iPhone: Safari → Share → Add to Home Screen. Use *Edit Actions* if it's missing. | https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios |
| A manifest with `display: standalone` makes a Home Screen web app. Web Push works there only (iOS 16.4+). Set a manifest `id`. | https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ |
| Home Screen web apps have separate cookies and storage from Safari | https://developer.apple.com/videos/play/wwdc2023/10120/ |
| Home Screen web apps are exempt from the 7-day script-writable storage cap | https://webkit.org/tracking-prevention/ |
| Chrome install criteria: HTTPS, manifest with name, 192 px and 512 px icons, start_url, display, about 30 s engagement | https://web.dev/articles/install-criteria |
| The prompt still needs a SW `fetch` handler. Use `beforeinstallprompt` for a custom button. | https://developer.chrome.com/blog/update-install-criteria · https://web.dev/learn/pwa/installation-prompt |
| WebAPK only from Chrome with GMS or Samsung Internet. `description` and `screenshots` give a richer Android dialog. | https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable |
| Background Sync is not on Safari | https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API |
