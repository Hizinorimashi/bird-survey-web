// JSONバックアップの書き出しと復元
const { test, expect, openApp, openAppWith, stored, toast, openDataMenu, exportFiles, importFile } = require('./support/app');
const { survey, observation, flight } = require('./support/records');

const backup = (over = {}) => JSON.stringify({
  app: 'bird_survey', version: 6, exported_at: '2026-06-02T00:00:00.000Z',
  surveys: [], observations: [], notes: [], hypotheses: [], hyp_results: [], flights: [],
  recent: [], myguide: [], tombstones: [], audio: [], media: [], ...over,
});

const photoBytes = page => page.evaluate(async () => {
  const r = await PhotoDB.get('ph-1');
  return r ? Array.from(new Uint8Array(await r.blob.arrayBuffer())) : null;
});

test('バックアップを空の端末へ戻すと、記録・ごみ箱・写真がそのまま戻る', async ({ page, browser }) => {
  const T = '2026-06-01T00:00:00.000Z';
  const data = {
    surveys: [survey()],
    observations: [
      observation({ note: '改行\nと "引用符"', media: [{ id: 'ph-1', kind: 'photo', mime: 'image/png', ext: 'png' }] }),
      observation({ uuid: 'ob-del', deleted_at: '2026-06-01T01:00:00.000Z' }),
    ],
    notes: [{ uuid: 'nt-1', survey_uuid: 'sv-1', text: '現場メモ', recorded_at: T, created_at: T, updated_at: T }],
    hypotheses: [{ uuid: 'hy-1', survey_uuid: 'sv-1', title: '仮説', created_at: T, updated_at: T }],
    hyp_results: [{ uuid: 'hr-1', hypothesis_uuid: 'hy-1', judgment: '支持', verified_at: '2026-06-01', created_at: T, updated_at: T }],
    flights: [flight()],
    tombstones: [{ uuid: 'ob-gone', at: T }],
  };
  await openAppWith(page, data);
  await page.evaluate(() => PhotoDB.put({ id: 'ph-1', blob: new Blob([new Uint8Array([0, 1, 127, 128, 255])], { type: 'image/png' }),
    kind: 'photo', mime: 'image/png', ext: 'png', size: 5, obs_uuid: 'ob-1' }));
  await openDataMenu(page, '⤓ エクスポート');
  const files = await exportFiles(page, /JSONバックアップ/, 1);
  const [name] = Object.keys(files);
  expect(name).toMatch(/^bird_survey_backup_\d{8}\.json$/);

  // 別の端末に見立てた、何も入っていないブラウザで復元する
  const other = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    await other.route(url => url.hostname !== '127.0.0.1', route => route.abort());
    const page2 = await other.newPage();
    page2.on('dialog', d => d.accept());   // 鳴き声AIの取り込み結果の知らせ
    await openApp(page2);
    await importFile(page2, files[name], name);
    await expect(page2.locator('#hTitle')).toHaveText('鳥類調査記録');
    await expect(page2.locator('#main')).toContainText('テスト調査');
    for (const key of Object.keys(data)) expect(await stored(page2, key), key).toEqual(data[key]);
    expect(await photoBytes(page2)).toEqual([0, 1, 127, 128, 255]);
  } finally {
    await other.close();
  }
});

test('復元しても、バックアップに無い記録は消えず、同じ記録はバックアップの内容になる', async ({ page }) => {
  await openAppWith(page, {
    surveys: [survey()],
    observations: [observation({ note: '端末の内容' }), observation({ uuid: 'ob-only-here', note: '端末だけにある' })],
  });
  await importFile(page, backup({
    surveys: [survey()],
    observations: [observation({ note: 'バックアップの内容' }), observation({ uuid: 'ob-new', note: '新しく入る' })],
  }));
  await expect(toast(page)).toHaveText('取り込みました');
  const notes = Object.fromEntries((await stored(page, 'observations')).map(o => [o.uuid, o.note]));
  expect(notes).toEqual({ 'ob-1': 'バックアップの内容', 'ob-only-here': '端末だけにある', 'ob-new': '新しく入る' });
});

test('完全に削除した記録は、古いバックアップを戻しても復活しない', async ({ page }) => {
  const tombstones = [{ uuid: 'ob-1', at: '2026-06-10T00:00:00.000Z' }];
  await openAppWith(page, { surveys: [survey()], tombstones });
  await importFile(page, backup({ observations: [observation(), observation({ uuid: 'ob-2' })] }));
  await expect(toast(page)).toHaveText('取り込みました');
  expect((await stored(page, 'observations')).map(o => o.uuid)).toEqual(['ob-2']);
  expect(await stored(page, 'tombstones')).toEqual(tombstones);
});

for (const [title, text, message] of [
  ['JSONとして読めないファイル', '{"surveys":[', '読み込みに失敗しました'],
  ['日時が壊れた記録を含むファイル', backup({ observations: [observation({ note: '入れない' }), observation({ uuid: 'ob-bad', observed_at: '2026-02-31T00:00' })] }), '形式が不正なため取り込めません'],
  ['緯度だけで経度が無い記録を含むファイル', backup({ observations: [observation({ longitude: '' })] }), '形式が不正なため取り込めません'],
]) {
  test(`${title}は取り込まず、端末の記録を変えない`, async ({ page }) => {
    const data = { surveys: [survey()], observations: [observation({ note: '守る記録' })] };
    await openAppWith(page, data);
    await importFile(page, text);
    await expect(toast(page)).toContainText(message);
    expect(await stored(page, 'surveys')).toEqual(data.surveys);
    expect(await stored(page, 'observations')).toEqual(data.observations);
  });
}

// 既知の不具合（報告済み・未修正）。直すと「失敗するはずが成功した」と出るので、そのとき .fail を外す
test.fail('別のアプリのバックアップを選んだら、取り込めたと言わずに断る', async ({ page }) => {
  await openAppWith(page, { surveys: [survey()] });
  await importFile(page, JSON.stringify({ app: 'fish_survey', version: 'v1', data: { surveys: [] }, tombstones: [], photos: [] }));
  await expect(toast(page)).toHaveClass(/show/);
  await expect(toast(page)).not.toContainText('取り込みました', { timeout: 1000 });
});

test('復元の途中で保存に失敗したら、全部を元の状態に戻す', async ({ page }) => {
  const data = { surveys: [survey()], observations: [observation({ note: '守る記録' })] };
  await openAppWith(page, data);
  // 調査は書けたあと、観察の最初の1回だけ容量不足にする
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'bs_observations' && !failed) { failed = true; throw new DOMException('full', 'QuotaExceededError'); }
      return setItem.call(this, k, v);
    };
  });
  await importFile(page, backup({
    surveys: [survey({ name: '途中まで入る調査' })], observations: [observation({ note: '入らない' })],
    media: [{ id: 'ph-1', kind: 'photo', mime: 'image/png', ext: 'png', b64: 'AAECAw==' }],
  }));
  await expect(toast(page)).toContainText('元の状態に戻しました');
  expect(await stored(page, 'surveys')).toEqual(data.surveys);
  expect(await stored(page, 'observations')).toEqual(data.observations);
  expect(await photoBytes(page)).toBeNull();
});
