// CSVとGeoJSONの書き出し
const { test, expect, openAppWith, toast, button, openDataMenu, exportFiles } = require('./support/app');
const { survey, observation, flight } = require('./support/records');

// アプリとは別に書いた、CSVの読み取り（引用符の中のカンマ・改行・"" を解く）
function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\r' && text[i + 1] === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); i++; }
    else cell += c;
  }
  rows.at(-1).push(cell);
  const [head, ...body] = rows;
  for (const r of body) expect(r, '列の数が見出しと同じ').toHaveLength(head.length);
  return { head, rows: body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]]))) };
}

async function exportAll(page, data, name, count) {
  await openAppWith(page, data);
  await openDataMenu(page, '⤓ エクスポート');
  return exportFiles(page, name, count);
}

test('観察CSV: Excelで読める形で、値が正しい列に入る', async ({ page }) => {
  const files = await exportAll(page, {
    surveys: [survey()],
    observations: [observation({ count: 3, sex: 'オス', note: 'カンマ, "引用符"\n2行目', target_latitude: '43.061', target_longitude: '141.351' })],
  }, '観察CSV', 1);
  const text = files['BirdSurvey_all_observations.csv'];
  expect(text.charCodeAt(0), '先頭にBOMがある（Excelの文字化け防止）').toBe(0xFEFF);
  const { head, rows } = parseCsv(text.slice(1));
  expect(new Set(head).size, '列名が重複していない').toBe(head.length);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    survey_id: 'sv-1', survey_name: 'テスト調査', survey_date: '2026-06-01', survey_method: '定点調査', survey_round: '2',
    observation_id: 'ob-1', species_name: 'アオジ', count: '3', age_class: '成鳥', sex: 'オス',
    observed_at: '2026-06-01T05:30:00.000+09:00',   // 世界標準時 5/31 20:30 は日本時間 6/1 5:30
    latitude: '43.060000', longitude: '141.350000', target_latitude: '43.061', target_longitude: '141.351',
    gps_accuracy_m: '5', needs_review: '0', note: 'カンマ, "引用符"\n2行目',
  });
});

test('観察CSV: 数式に見える文字は無害にし、負の数の座標はそのまま出す', async ({ page }) => {
  const files = await exportAll(page, {
    surveys: [survey()],
    observations: [observation({ note: '=1+1', latitude: '-33.9', longitude: '-73.98' })],
  }, '観察CSV', 1);
  const { rows } = parseCsv(files['BirdSurvey_all_observations.csv'].slice(1));
  expect(rows[0]).toMatchObject({ note: "'=1+1", latitude: '-33.9', longitude: '-73.98' });
});

test('観察CSV: ごみ箱の記録は出さない。範囲外の座標は空にする', async ({ page }) => {
  const files = await exportAll(page, {
    surveys: [survey(), survey({ uuid: 'sv-del', name: '消した調査', deleted_at: '2026-06-02T00:00:00.000Z' })],
    observations: [
      observation({ latitude: '91', longitude: '141' }),
      observation({ uuid: 'ob-del', deleted_at: '2026-06-02T00:00:00.000Z' }),
      observation({ uuid: 'ob-in-deleted-survey', survey_uuid: 'sv-del' }),
    ],
  }, '観察CSV', 1);
  const { rows } = parseCsv(files['BirdSurvey_all_observations.csv'].slice(1));
  expect(rows.map(r => [r.observation_id, r.latitude, r.longitude])).toEqual([['ob-1', '', '']]);
});

test('調査ごとの書き出しは、その調査の記録だけになる', async ({ page }) => {
  await openAppWith(page, {
    surveys: [survey(), survey({ uuid: 'sv-2', name: '別の調査' })],
    observations: [observation(), observation({ uuid: 'ob-2', survey_uuid: 'sv-2' })],
  });
  await openDataMenu(page, '⤓ エクスポート');
  await page.locator('.card.tap', { hasText: '別の調査' }).click();
  const files = await exportFiles(page, '観察CSV', 1);
  const { rows } = parseCsv(files['BirdSurvey_20260601_別の調査_observations.csv'].slice(1));
  expect(rows.map(r => r.observation_id)).toEqual(['ob-2']);
});

test('書き出す観察が無いときは知らせるだけで、ファイルを作らない', async ({ page }) => {
  await openAppWith(page, { surveys: [survey()] });
  await openDataMenu(page, '⤓ エクスポート');
  let downloads = 0;
  page.on('download', () => downloads++);
  await button(page, '観察CSV').click();
  await expect(toast(page)).toHaveText('書き出す観察記録がありません');
  expect(downloads).toBe(0);
});

test('位置GeoJSON: 観察者・鳥・巣を別ファイルに、経度・緯度の順で出す', async ({ page }) => {
  const nest = { nest_id: 'nest-1', nest_latitude: '43.07', nest_longitude: '141.37', nest_state: '抱卵' };
  const files = await exportAll(page, {
    surveys: [survey()],
    observations: [
      observation({ target_latitude: '43.061', target_longitude: '141.351', ...nest }),
      observation({ uuid: 'ob-no-gps', latitude: '', longitude: '', target_latitude: '43.062', target_longitude: '141.352', ...nest }),
      observation({ uuid: 'ob-bad', latitude: '91', longitude: '141' }),
    ],
  }, /^位置GeoJSON/, 3);
  const fc = name => JSON.parse(files[`BirdSurvey_all_${name}.geojson`]);
  const points = name => fc(name).features.map(f => [f.properties.observation_id, f.geometry.type, f.geometry.coordinates]);
  expect(fc('observations').type).toBe('FeatureCollection');
  expect(points('observations')).toEqual([['ob-1', 'Point', [141.35, 43.06]]]);
  // 測位できなかった記録も、鳥の位置は落とさない
  expect(points('bird_positions')).toEqual([['ob-1', 'Point', [141.351, 43.061]], ['ob-no-gps', 'Point', [141.352, 43.062]]]);
  // 同じ巣は1件にまとめる
  expect(fc('nests').features).toHaveLength(1);
  expect(fc('nests').features[0]).toMatchObject({
    geometry: { type: 'Point', coordinates: [141.37, 43.07] }, properties: { nest_id: 'nest-1', nest_state: '抱卵' } });
  expect(fc('observations').features[0].properties).toMatchObject({ species_name: 'アオジ', count: 1, observed_at: '2026-06-01T05:30:00.000+09:00' });
});

test('飛翔GeoJSON: 線は生データと曲線、面は閉じた輪で出す', async ({ page }) => {
  const area = [[43.06, 141.35], [43.06, 141.36], [43.07, 141.36]];
  const files = await exportAll(page, {
    surveys: [survey()],
    flights: [
      flight(),
      flight({ uuid: 'fl-area', shape: '面', area_type: '概略行動範囲', path: area }),
      flight({ uuid: 'fl-one-point', path: [[43.06, 141.35]] }),   // 線にならないので出さない
    ],
  }, /飛翔経路・範囲GeoJSON/, 3);
  const features = name => JSON.parse(files[`BirdSurvey_all_${name}.geojson`]).features;

  const raw = features('flights');
  expect(raw.map(f => f.properties.flight_id)).toEqual(['fl-1']);
  expect(raw[0].geometry).toEqual({ type: 'LineString', coordinates: [[141.35, 43.06], [141.352, 43.061], [141.353, 43.063]] });
  expect(raw[0].properties).toMatchObject({ species_name: 'トビ', shape: '線', start_time: '2026-06-01T06:00:00.000+09:00' });

  const [smooth] = features('flights_smooth');
  const line = smooth.geometry.coordinates;
  expect(line.length).toBeGreaterThan(3);
  expect([line[0], line.at(-1)]).toEqual([[141.35, 43.06], [141.353, 43.063]]);   // 両端は動かさない

  const [poly] = features('areas');
  const ring = [[141.35, 43.06], [141.36, 43.06], [141.36, 43.07], [141.35, 43.06]];
  expect(poly.geometry).toEqual({ type: 'Polygon', coordinates: [ring] });
  expect(poly.properties).toMatchObject({ flight_id: 'fl-area', shape: '面', area_type: '概略行動範囲' });
  expect(poly.properties.area_m2).toBeGreaterThan(0);
});
