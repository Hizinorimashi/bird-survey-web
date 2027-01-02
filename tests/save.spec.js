// 記録の保存
const { test, expect, openApp, openAppWith, waitReady, stored, button, toast } = require('./support/app');
const { survey, observation } = require('./support/records');

test('調査を作って保存すると、開き直しても残っている', async ({ page }) => {
  await openApp(page);
  await button(page, '＋ 新しい調査を作成').click();
  await page.locator('[name="name"]').fill('河畔林 定点');
  await page.locator('[name="survey_date"]').fill('2026-06-01');
  await page.locator('[name="location_name"]').fill('試験地');
  await button(page, '保存する').click();
  await expect(toast(page)).toHaveText('保存しました');

  await page.reload();
  await waitReady(page);
  await expect(page.locator('#main')).toContainText('河畔林 定点');
  const list = await stored(page, 'surveys');
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ name: '河畔林 定点', survey_date: '2026-06-01', location_name: '試験地', status: '未開始' });
});

test('調査名が空のときは保存しない。書きかけは開き直しても残る', async ({ page }) => {
  await openApp(page);
  await button(page, '＋ 新しい調査を作成').click();
  await page.locator('[name="location_name"]').fill('書きかけの場所');
  await button(page, '保存する').click();
  await expect(toast(page)).toHaveText('調査名を入力してください');
  expect(await stored(page, 'surveys')).toEqual([]);

  await page.reload();
  await waitReady(page);
  await button(page, '＋ 新しい調査を作成').click();
  await expect(page.locator('[name="location_name"]')).toHaveValue('書きかけの場所');
});

test.describe('観察', () => {
  test.use({ geolocation: { latitude: 43.06, longitude: 141.35, accuracy: 8 }, permissions: ['geolocation'] });

  test('地図に位置を置いて保存すると、観察者と鳥の位置が残る', async ({ page }) => {
    await openAppWith(page, { surveys: [survey()] });
    await page.getByText('テスト調査').click();
    await button(page, '観察を追加').first().click();
    // 測位が届いてから保存する（届く前は観察者の位置が空になる仕様）
    await page.waitForFunction(() => !!freshFix());
    await page.locator('#pfP').click();
    await page.locator('#obsPosMap').click({ position: { x: 200, y: 200 } });
    // 位置を置くと入力欄が開く
    await expect(page.locator('#segChips')).toContainText('P1');
    await page.locator('#spInput').fill('アオジ');
    await page.locator('[name="note"]').fill('さえずり、2声');
    await button(page, /^保存する$/).click();
    await expect.poll(async () => (await stored(page, 'observations')).length).toBe(1);

    await page.reload();
    await waitReady(page);
    const [o] = await stored(page, 'observations');
    expect(o).toMatchObject({
      survey_uuid: 'sv-1', species_name_snapshot: 'アオジ', count: 1, note: 'さえずり、2声',
      latitude: '43.060000', longitude: '141.350000', gps_accuracy: 8,
    });
    // 押した場所は観察者のすぐ近く（地図の表示範囲の中）
    expect(Math.abs(Number(o.target_latitude) - 43.06)).toBeLessThan(0.05);
    expect(Math.abs(Number(o.target_longitude) - 141.35)).toBeLessThan(0.05);
    await page.getByText('テスト調査').click();
    await expect(page.locator('#main')).toContainText('アオジ');
  });
});

test('観察を直して保存すると、同じ記録が書き換わり件数は増えない', async ({ page }) => {
  await openAppWith(page, { surveys: [survey()], observations: [observation({ note: '直す前' })] });
  await page.getByText('テスト調査').click();
  await page.locator('#main .card.tap', { hasText: '1個体' }).click();
  await button(page, /入力を開く/).click();   // スマホの大きさでは、地図が先に出て入力欄は畳まれている
  await page.locator('[name="note"]').fill('直した後');
  await button(page, /^保存する$/).click();
  await expect.poll(async () => (await stored(page, 'observations')).map(o => o.note)).toEqual(['直した後']);

  const [o] = await stored(page, 'observations');
  // 触っていない項目は変わらない
  expect(o).toMatchObject({ uuid: 'ob-1', observed_at: '2026-05-31T20:30:00.000Z', latitude: '43.060000', longitude: '141.350000',
    created_at: '2026-06-01T00:00:00.000Z' });
});

test('空き容量が足りないときは警告し、入力中の内容と保存済みの記録を失わない', async ({ page }) => {
  await openAppWith(page, { surveys: [survey()] });
  await button(page, '＋ 新しい調査を作成').click();
  await page.locator('[name="name"]').fill('入りきらない調査');
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'bs_surveys') throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, k, v);
    };
  });
  await button(page, '保存する').click();
  await expect(toast(page)).toContainText('空き容量不足で保存できませんでした');
  await expect(page.locator('[name="name"]')).toHaveValue('入りきらない調査');
  expect((await stored(page, 'surveys')).map(s => s.name)).toEqual(['テスト調査']);
});
