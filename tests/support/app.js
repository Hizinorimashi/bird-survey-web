// 各テストで共通に使う部品
const fs = require('fs');
const { test: base, expect } = require('@playwright/test');

const KEYS = {
  surveys: 'bs_surveys', observations: 'bs_observations', notes: 'bs_notes',
  hypotheses: 'bs_hypotheses', hyp_results: 'bs_hyp_results', flights: 'bs_flights',
  tombstones: 'bs_tombstones',
};

const test = base.extend({
  // 外部（地図タイル・Google）へは一切つながない。画面のエラーが出たテストは不合格にする
  page: async ({ page, context }, use) => {
    await context.route(url => url.hostname !== '127.0.0.1', route => route.abort());
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await use(page);
    expect(errors, '画面でJavaScriptのエラーが出た').toEqual([]);
  },
});

// アプリを開き、起動時の確認が終わって保存できる状態になるまで待つ
async function openApp(page) {
  await page.goto('/bird_survey.html');
  await waitReady(page);
}
async function waitReady(page) {
  await page.waitForFunction(() => window.WRITE_OK === true);
  await expect(page.locator('#bootNotice')).toHaveCount(0);
}

// 記録を入れた状態でアプリを開く（画面から1件ずつ入れる代わり）
async function openAppWith(page, data) {
  await page.goto('/manifest.json');   // 同じ置き場所の、アプリではないページで先に入れておく
  await page.evaluate(([keys, d]) => {
    for (const name of Object.keys(d)) localStorage.setItem(keys[name], JSON.stringify(d[name]));
  }, [KEYS, data]);
  await openApp(page);
}

// 端末に保存されている記録をそのまま読む
function stored(page, name) {
  return page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), KEYS[name]);
}

const button = (page, name) => page.getByRole('button', { name });
const toast = page => page.locator('#toast');

async function openDataMenu(page, name) {
  await page.getByText('資料・データの管理').click();
  await button(page, name).click();
}

// ボタンを押し、書き出されたファイルを count 個ぶん受け取る。戻り値は { ファイル名: 中身の文字 }
async function exportFiles(page, buttonName, count) {
  const got = [];
  const onDownload = d => got.push(d);
  page.on('download', onDownload);
  await button(page, buttonName).click();
  await expect.poll(() => got.length).toBe(count);
  // 書き出しの最後に出る案内まで待ち、余分なファイルが出ていないことも確かめる
  await expect(toast(page)).toContainText('書き出しました');
  page.off('download', onDownload);
  expect(got).toHaveLength(count);
  const files = {};
  for (const d of got) files[d.suggestedFilename()] = fs.readFileSync(await d.path(), 'utf8');
  return files;
}

async function importFile(page, text, name = 'bird_survey_backup.json') {
  await openDataMenu(page, '⤒ インポート');
  await page.locator('#impFile').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await button(page, 'このファイルを取り込む').click();
}

module.exports = { test, expect, openApp, openAppWith, waitReady, stored, button, toast, openDataMenu, exportFiles, importFile };
