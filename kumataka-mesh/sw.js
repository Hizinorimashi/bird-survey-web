// クマタカ分布メッシュのページ専用。何もキャッシュしない。
// 親フォルダの鳥調査アプリの sw.js がこのページの地図タイルを扱うと、
// アプリの地図キャッシュ（上限あり）を押し出すため、この範囲だけ切り離す。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
