/* Just Keep Rowan Fitness service worker. Plain JS, no build step, no inline script needed (CSP script-src 'self').
 *
 * What it does:  precaches the app shell and the sample clip so the demo opens offline.
 * What it never does: cache /api/*, /.netlify/functions/*, /auth/*, cross-origin requests
 * (Supabase, Stripe, Google), requests with an Authorization header, non-GET requests,
 * or user media. Those are left alone (the browser handles them as if there were no worker).
 *
 * Bump CACHE_VERSION when this file's behavior or the precache list changes.
 * Updates never apply silently: the page shows "Update available - Reload" and posts a SKIP_WAITING message.
 */
var CACHE_VERSION = "rowan-v2"; // v2: rebrand refreshes the cached offline page, icons and manifest
var CACHE_PREFIX = "rowan-";
var CACHE_NAME = CACHE_VERSION;

// Must all succeed, or the install fails and the old worker keeps running.
var CORE_URLS = [
  "/",
  "/index.html",
  "/offline.html",
  "/offline.css",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
// Best effort: a missing sample file must not block installing the shell.
var OPTIONAL_URLS = ["/media/sample-form-clip.webm", "/media/sample-form-poster.svg"];

var SENSITIVE_QUERY = /(^|[?&])(access_token|refresh_token|id_token|token|code|state|error_description|type)=/i;

/**
 * Pure routing decision. No side effects, so tests can run it in a vm.
 * req: { method, url, origin, hasAuthorization, mode }
 * Returns one of: "bypass" | "navigate" | "precache" | "asset".
 * "bypass" means: do not call respondWith, do not cache.
 */
function decide(req) {
  if (req.method !== "GET") return "bypass";
  if (req.hasAuthorization) return "bypass";
  var u;
  try {
    u = new URL(req.url);
  } catch (e) {
    return "bypass";
  }
  if (u.origin !== req.origin) return "bypass"; // Supabase, Stripe, Google, anything cross-origin
  var p = u.pathname;
  if (p === "/api" || p.indexOf("/api/") === 0) return "bypass";
  if (p.indexOf("/.netlify/") === 0) return "bypass";
  if (p === "/auth" || p.indexOf("/auth/") === 0) return "bypass"; // callbacks carry tokens
  if (p === "/sw.js") return "bypass";
  if (SENSITIVE_QUERY.test(u.search)) return "bypass";
  if (req.mode === "navigate") return "navigate";
  if (p.indexOf("/assets/") === 0) return "asset";
  if (CORE_URLS.indexOf(p) !== -1 || OPTIONAL_URLS.indexOf(p) !== -1) return "precache";
  return "bypass"; // user media, uploads and anything unknown stay on the network
}

self.__rowanPolicy = { decide: decide, CACHE_NAME: CACHE_NAME, CORE_URLS: CORE_URLS, OPTIONAL_URLS: OPTIONAL_URLS };

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_URLS).then(function () {
        return Promise.all(
          OPTIONAL_URLS.map(function (url) {
            return cache.add(url).catch(function () {});
          })
        );
      });
    })
  );
  // No immediate takeover here on purpose. See the "message" handler.
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) {
              return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME;
            })
            .map(function (k) {
              return caches.delete(k);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// Safari will not play a video unless the worker answers Range requests with 206.
function rangeResponse(request, response) {
  var range = request.headers.get("range");
  if (!range || response.status !== 200) return Promise.resolve(response);
  var m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!m) return Promise.resolve(response);
  return response.blob().then(function (blob) {
    var size = blob.size;
    var start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    var end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    }
    return new Response(blob.slice(start, end + 1), {
      status: 206,
      headers: {
        "Content-Type": response.headers.get("Content-Type") || "application/octet-stream",
        "Content-Range": "bytes " + start + "-" + end + "/" + size,
        "Content-Length": String(end - start + 1),
      },
    });
  });
}

function cacheFirst(request, ignoreSearch) {
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.match(request, { ignoreSearch: !!ignoreSearch }).then(function (hit) {
      if (hit) return rangeResponse(request, hit);
      return fetch(request).then(function (res) {
        if (res.ok && res.status === 200 && res.type === "basic") cache.put(request, res.clone());
        return res;
      });
    });
  });
}

function navigate(request) {
  return fetch(request)
    .then(function (res) {
      var type = res.headers.get("Content-Type") || "";
      if (res.ok && type.indexOf("text/html") !== -1) {
        // Every SPA route returns the same shell, so keep one copy fresh under /index.html.
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (c) {
          return c.put("/index.html", copy);
        });
      }
      return res;
    })
    .catch(function () {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.match("/index.html").then(function (shell) {
          return shell || cache.match("/offline.html");
        });
      });
    })
    .then(function (res) {
      return res || Response.error();
    });
}

self.addEventListener("fetch", function (event) {
  var r = event.request;
  var action = decide({
    method: r.method,
    url: r.url,
    origin: self.location.origin,
    hasAuthorization: r.headers.has("authorization"),
    mode: r.mode,
  });
  if (action === "bypass") return;
  if (action === "navigate") event.respondWith(navigate(r));
  else if (action === "asset") event.respondWith(cacheFirst(r, false));
  else event.respondWith(cacheFirst(r, true));
});
