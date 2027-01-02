// テスト専用の配信サーバー。リポジトリの中身をそのまま配るだけ（追加の部品は不要）
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.TEST_PORT) || 4173;
// sw.js が種類（Content-Type）を検査するので、正しく付ける
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
};

http.createServer((req, res) => {
  let file;
  try { file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); }
  catch { res.writeHead(400).end(); return; }
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
}).listen(PORT, '127.0.0.1');
