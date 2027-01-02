// テスト用の架空の記録。場所は札幌市中心部の公園付近の適当な座標で、実際の確認記録ではない
const T = '2026-06-01T00:00:00.000Z';

const survey = (over = {}) => ({
  uuid: 'sv-1', name: 'テスト調査', survey_date: '2026-06-01', location_name: '試験地', survey_method: '定点調査',
  investigator_name: '試験者', weather: '晴', wind: '弱い', wind_direction: '不定', visibility: '良好',
  season: '繁殖期', round_no: '2', temperature: '', purpose: '', pre_survey_notes: '', pre_hypothesis: '',
  status: '未開始', created_at: T, updated_at: T, ...over,
});

const observation = (over = {}) => ({
  uuid: 'ob-1', survey_uuid: 'sv-1', observed_at: '2026-05-31T20:30:00.000Z',
  latitude: '43.060000', longitude: '141.350000', gps_accuracy: 5,
  species_id: '', species_name_snapshot: 'アオジ', count: 1, detection_method: '目視', behavior: '', habitat: '',
  age_class: '成鳥', sex: '不明', distance_band: '', direction: '', target_latitude: '', target_longitude: '',
  nest_latitude: '', nest_longitude: '', nest_tree_species: '', nest_tree_height: '', nest_state: '',
  note: '', identification_status: '確定', confidence: '中', needs_review: false, external_photo_reference: '',
  env_note: '', nest_note: '', audio: [], media: [], env_media: [], nest_media: [],
  created_at: T, updated_at: T, ...over,
});

const flight = (over = {}) => ({
  uuid: 'fl-1', survey_uuid: 'sv-1', species_name_snapshot: 'トビ', count: 1, age_class: '成鳥',
  start_time: '2026-06-01T06:00', end_time: '2026-06-01T06:05', height_class: '', behavior: '', memo: '',
  path: [[43.06, 141.35], [43.061, 141.352], [43.063, 141.353]], audio: [], media: [],
  created_at: T, updated_at: T, ...over,
});

module.exports = { survey, observation, flight };
