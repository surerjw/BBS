/** 로컬 dist로 beta647LiveQa.mjs를 먼저 예행 실행(배포 전 스크립트 검증용). 실행: node scripts/beta647LiveLocal.mjs */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.LOCAL_PORT ?? 5280);
const DIST = join(process.cwd(), 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const server = createServer((req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, `http://127.0.0.1:${PORT}`).pathname);
    if (p.startsWith('/BBS/')) p = p.slice(5);
    if (p === '' || p === '/') p = 'index.html';
    const file = normalize(join(DIST, p));
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const child = spawn('node', ['scripts/beta647LiveQa.mjs'], {
  env: { ...process.env, QA_SITE: 'pages', QA_URL: `http://127.0.0.1:${PORT}/BBS/`, QA_OUT: 'docs/data/beta-647/live/local' },
  stdio: 'inherit',
});
const code = await new Promise((resolve) => child.on('close', resolve));
server.close();
process.exit(code ?? 1);
