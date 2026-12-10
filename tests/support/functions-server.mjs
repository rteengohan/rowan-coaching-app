#!/usr/bin/env node
// Zero-dependency local server for Playwright: no netlify-cli, no Netlify site.
//
//   node tests/support/functions-server.mjs            # serves dist/ + functions on PORT (default 8888)
//   node tests/support/functions-server.mjs --selftest # proves a temp .mts function is invoked
//
// TypeScript: functions are .mts and are imported directly using Node's built-in
// type stripping (Node >= 22.18 has it on by default; on 22.6-22.17 run with
// --experimental-strip-types). Vite 8 ships rolldown, not esbuild, so no esbuild
// transform is used. Limits of type stripping: no enums, namespaces or parameter
// properties, and relative imports need explicit extensions (./x.mts or ./x.ts).
//
// Env comes from process.env only. This file never reads .env files or prints values.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

/** Build the route table from a functions directory by importing each module. */
export async function loadFunctions(dir) {
  const routes = []; // { name, paths: string[], methods?, handler }
  if (!fs.existsSync(dir)) return routes;
  for (const f of fs.readdirSync(dir).sort()) {
    if (!/\.(mts|mjs|ts|js)$/.test(f) || f.startsWith('_')) continue;
    const name = f.replace(/\.(mts|mjs|ts|js)$/, '');
    const mod = await import(pathToFileURL(path.join(dir, f)).href);
    if (typeof mod.default !== 'function') continue;
    const cfg = mod.config ?? {};
    const paths = cfg.path ? [].concat(cfg.path) : [];
    routes.push({ name, paths, methods: cfg.method ? [].concat(cfg.method).map((m) => m.toUpperCase()) : null, handler: mod.default });
  }
  return routes;
}

function pathMatches(pattern, pathname) {
  if (pattern.endsWith('/*')) return pathname === pattern.slice(0, -2) || pathname.startsWith(pattern.slice(0, -1));
  return pathname === pattern || pathname === pattern + '/';
}

function findRoute(routes, pathname, method) {
  for (const r of routes) {
    if (r.methods && !r.methods.includes(method)) continue;
    if (r.paths.some((p) => pathMatches(p, pathname))) return r;
  }
  const m = pathname.match(/^\/(?:api|\.netlify\/functions)\/([^/]+)\/?$/);
  if (m) {
    const r = routes.find((x) => x.name === m[1]);
    // A function that declares config.path is reachable only there (as on Netlify) for /api;
    // /.netlify/functions/<name> always works.
    if (r && (pathname.startsWith('/.netlify/') || r.paths.length === 0)) return r;
  }
  return null;
}

async function toRequest(req, port) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, [].concat(v).join(', '));
  const hasBody = body && !['GET', 'HEAD'].includes(req.method);
  return new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers, body: hasBody ? body : undefined });
}

async function sendResponse(res, response) {
  const headers = {};
  response.headers.forEach((v, k) => { if (k !== 'set-cookie') headers[k] = v; });
  const cookies = response.headers.getSetCookie?.() ?? [];
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status, headers);
  if (!response.body) return res.end();
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(value);
  }
  res.end();
}

function serveStatic(distDir, pathname, res, method) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400).end('Bad request'); return; }
  const target = path.normalize(path.join(distDir, rel));
  if (target !== distDir && !target.startsWith(distDir + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  const tryFile = (p) => (fs.existsSync(p) && fs.statSync(p).isFile() ? p : null);
  let file = tryFile(target);
  if (!file && (rel.endsWith('/') || (fs.existsSync(target) && fs.statSync(target).isDirectory()))) file = tryFile(path.join(target, 'index.html'));
  if (!file && rel === '/guide') { res.writeHead(301, { location: '/guide/' }).end(); return; }
  // SPA fallback, but never for /guide/* (static guide), /api/* or function paths, or asset-like paths.
  const noFallback = rel.startsWith('/guide/') || rel.startsWith('/api/') || rel.startsWith('/.netlify/') || path.extname(rel) !== '';
  if (!file && !noFallback) file = tryFile(path.join(distDir, 'index.html'));
  if (!file) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found'); return; }
  const type = MIME[path.extname(file)] ?? 'application/octet-stream';
  const extra = /(^|\/)(sw\.js|manifest\.webmanifest)$/.test(file) ? { 'cache-control': 'no-cache' } : {};
  res.writeHead(200, { 'content-type': type, ...extra });
  if (method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

export async function startServer({ port = Number(process.env.PORT) || 8888, distDir = path.join(ROOT, 'dist'), functionsDir = path.join(ROOT, 'netlify/functions') } = {}) {
  distDir = path.resolve(distDir);
  const routes = await loadFunctions(functionsDir);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = findRoute(routes, url.pathname, req.method);
      if (route) {
        const response = await route.handler(await toRequest(req, server.address().port), { ip: '127.0.0.1', geo: {}, params: {}, site: { id: 'local' } });
        return await sendResponse(res, response);
      }
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/functions/')) {
        res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'no such function' }));
        return;
      }
      serveStatic(distDir, url.pathname, res, req.method);
    } catch (err) {
      console.error('function error:', err?.message ?? err); // message only; never log headers or bodies
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'internal error' }));
    }
  });
  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

async function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fn-selftest-'));
  try {
    const fnDir = path.join(tmp, 'functions');
    const distDir = path.join(tmp, 'dist');
    fs.mkdirSync(fnDir); fs.mkdirSync(path.join(distDir, 'guide'), { recursive: true });
    fs.writeFileSync(path.join(fnDir, 'hello.mts'),
      'type Body = { ok: boolean; echo: string };\n' +
      'export default async (req: Request): Promise<Response> => {\n' +
      '  const b: Body = { ok: true, echo: new URL(req.url).searchParams.get("q") ?? "" };\n' +
      '  return Response.json(b);\n};\n');
    fs.writeFileSync(path.join(fnDir, 'pathed.mts'),
      'export const config = { path: "/api/custom", method: "POST" };\n' +
      'export default async (req: Request) => Response.json({ got: await req.json() });\n');
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>spa</title>');
    fs.writeFileSync(path.join(distDir, 'guide', 'index.html'), '<!doctype html><title>guide</title>');
    const server = await startServer({ port: 0, distDir, functionsDir: fnDir });
    const base = `http://127.0.0.1:${server.address().port}`;
    const checks = [];
    const check = (label, ok, detail) => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' -> ' + detail}`); };
    try {
      let r = await fetch(`${base}/api/hello?q=juniper`);
      let j = await r.json();
      check('/api/hello invokes .mts and returns JSON', r.status === 200 && j.ok === true && j.echo === 'juniper', JSON.stringify(j));
      r = await fetch(`${base}/.netlify/functions/hello?q=x`); j = await r.json();
      check('/.netlify/functions/hello works', j.echo === 'x', JSON.stringify(j));
      r = await fetch(`${base}/api/custom`, { method: 'POST', body: JSON.stringify({ a: 1 }), headers: { 'content-type': 'application/json' } }); j = await r.json();
      check('config.path honoured (POST /api/custom)', j.got?.a === 1, JSON.stringify(j));
      r = await fetch(`${base}/api/custom`); await r.text();
      check('config.method honoured (GET /api/custom is 404)', r.status === 404, String(r.status));
      r = await fetch(`${base}/api/nope`); await r.text();
      check('unknown /api is 404, not SPA html', r.status === 404, String(r.status));
      r = await fetch(`${base}/app/anything`);
      check('SPA fallback serves index.html', r.status === 200 && (await r.text()).includes('spa'), String(r.status));
      r = await fetch(`${base}/guide/`);
      check('/guide/ serves guide/index.html', r.status === 200 && (await r.text()).includes('guide'), String(r.status));
      r = await fetch(`${base}/guide/missing`); await r.text();
      check('/guide/missing is 404 (no SPA fallback)', r.status === 404, String(r.status));
    } finally { await new Promise((res) => server.close(res)); }
    if (checks.every(Boolean)) console.log(`selftest OK (${checks.length}/${checks.length})`);
    else { console.log('selftest FAILED'); process.exitCode = 1; }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--selftest')) await selftest();
  else {
    const server = await startServer();
    console.log(`functions-server listening on http://localhost:${server.address().port}`);
  }
}
