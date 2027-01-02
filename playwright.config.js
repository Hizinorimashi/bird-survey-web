const { defineConfig } = require('@playwright/test');

const PORT = Number(process.env.TEST_PORT) || 4173;

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    browserName: 'chromium',
    baseURL: `http://127.0.0.1:${PORT}`,
    // 調査地と同じ条件に固定する（動かす機械の時差・言語で結果が変わらないように）
    timezoneId: 'Asia/Tokyo',
    locale: 'ja-JP',
    // 文字の設定が無い機械だと、日本語のファイル名が「download」に置き換わるため
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' } },
    viewport: { width: 412, height: 915 },
    trace: 'retain-on-failure',
  },
  // file:// で開くとアプリが閲覧専用になり保存できないため、手元のサーバーで配る
  webServer: {
    command: 'node tests/support/server.js',
    env: { TEST_PORT: String(PORT) },
    url: `http://127.0.0.1:${PORT}/manifest.json`,
    reuseExistingServer: !process.env.CI,
  },
});
