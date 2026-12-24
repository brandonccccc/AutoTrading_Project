import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};
export const NOW = new Date(2026, 11, 23, 20, 0, 0);

async function serve() {
  const server = createServer(async (req, res) => {
    if (server.hanging) return; // 연결은 되지만 응답이 없는 약한 신호를 흉내 낸다.
    // GitHub Pages처럼 하위 경로에서 제공한다.
    const newer = server.newer?.[new URL(req.url, 'http://x').pathname.split('/').pop() || 'index.html'];
    const path = new URL(req.url, 'http://x').pathname.replace(/^\/repo\//, '/');
    const file = path === '/' ? 'index.html' : normalize(path);
    try {
      const body = newer ?? (await readFile(join(ROOT, file)));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

export async function openApp({ state, raw, now = NOW } = {}) {
  const server = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'ko-KR' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));
  const text = raw ?? (state && JSON.stringify(state));
  if (text) {
    await page.addInitScript((value) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('workout-app', value);
    }, text);
  }
  await page.clock.install({ time: new Date(now.getTime() - 60000) });
  await page.goto(`http://127.0.0.1:${server.address().port}/repo/`);
  await page.clock.pauseAt(now);
  const close = async () => {
    await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (errors.length) throw errors[0];
  };
  return { page, context, server, close };
}

export const readState = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('workout-app')));

export function withApp(options, run) {
  return async () => {
    const app = await openApp(options);
    try {
      await run(app.page, app.context, app.server);
    } finally {
      await app.close();
    }
  };
}
