// Bảng lớn (>120 nghìn dòng) không được làm tràn stack ở bước đọc profile và làm sạch dữ liệu
const { test } = require('node:test');
const assert = require('node:assert');
const h = require('./helpers.js');
const { profileData } = require('../lib/profile.js');

test('CSV 150.000 dòng: profile + ETL chạy được, min/max/tổng đúng', () => {
  const N = 150000, L = ['Mã đơn,Doanh thu'];
  for (let i = 1; i <= N; i++) L.push(`${i},${i % 1000}`);
  const csv = L.join('\n');
  const rev = profileData([{ name: 'big.csv', buf: Buffer.from(csv) }]).sheets[0].columns[1];
  assert.deepStrictEqual([rev.type, rev.min, rev.max, rev.sum], ['number', 0, 999, 150 * 499500]);
  const d = h.makeRun({ name: 'big', csv, fileName: 'big.csv' });
  try {
    const r = h.script('03-data-etl', 'pre', d); assert.strictEqual(r.status, 0, r.out.slice(-400));
    const t = h.readJson(h.path.join(d, '03-data-etl', 'data-checks.json')).tables[0], c = t.columns[1];
    assert.deepStrictEqual([t.rowsAfter, c.min, c.max, c.sum], [N, 0, 999, 150 * 499500]);
  } finally { h.rm(d); }
});
