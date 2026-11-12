// Danh mục chỉ số BI: build từ Excel, tra cứu, khớp dữ liệu, đưa định nghĩa vào prompt
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const M = require('../lib/metrics-catalog.js');
const { build } = require('../scripts/build-metrics-catalog.js');

const XLSX_FILE = path.join(__dirname, '..', 'documents', 'Business Intelligence Metrics.xlsx');

test('Danh mục: 8 lĩnh vực, mỗi chỉ số có tên/mô tả/công thức/mức quan trọng, tên không trùng trong lĩnh vực', () => {
  const cat = M.load(); assert.strictEqual(cat.domains.length, 8);
  for (const d of cat.domains) {
    const names = new Set();
    assert.ok(d.categories.length >= 2, d.id);
    for (const c of d.categories) for (const m of c.metrics) {
      assert.ok(m.name && m.description && m.formula, `${d.id}/${m.name}`); assert.match(m.importance, /^(High|Medium|Low)$/);
      assert.ok(!names.has(m.name.toLowerCase()), 'trùng ' + m.name); names.add(m.name.toLowerCase());
    }
  }
  assert.ok(M.all().length >= 250);
});
test('File JSON khớp với file Excel nguồn (chạy scripts/build-metrics-catalog.js khi sửa Excel)', { skip: !fs.existsSync(XLSX_FILE) }, () => {
  const fresh = build(XLSX_FILE), shipped = M.load();
  const flat = (c) => c.domains.flatMap((d) => d.categories.flatMap((x) => x.metrics.map((m) => d.id + '|' + m.name + '|' + m.formula)));
  assert.deepStrictEqual(flat(shipped), flat(fresh), 'knowledge-base/metrics-catalog.json đã cũ so với Excel — chạy: node scripts/build-metrics-catalog.js');
});
test('lookup: không phân biệt hoa/thường, bỏ phần ngoặc, nhận viết tắt', () => {
  assert.strictEqual(M.lookup('total revenue').name, 'Total Revenue');
  assert.strictEqual(M.lookup('Customer Lifetime Value').name, 'Customer Lifetime Value (CLV)');
  assert.strictEqual(M.lookup('NPS').name, 'Net Promoter Score (NPS)');
  assert.strictEqual(M.lookup('Doanh thu ngoài danh mục'), null);
});
test('fit: chỉ số tính được từ cột dữ liệu → high; thiếu cột → none; chưa có dữ liệu → null', () => {
  const prof = { sheets: [{ columns: [{ name: 'Revenue' }, { name: 'COGS' }, { name: 'Order Date' }] }] };
  assert.strictEqual(M.fit(M.lookup('Gross Profit Margin'), prof), 'high');
  assert.strictEqual(M.fit(M.lookup('Cost Per Click (CPC)'), prof), 'none');
  assert.strictEqual(M.fit(M.lookup('Gross Profit Margin'), { sheets: [] }), null);
});
test('domainFor: đoán lĩnh vực từ phòng ban/vị trí', () => {
  assert.strictEqual(M.domainFor('Phòng Kinh doanh'), 'sales'); assert.strictEqual(M.domainFor('Nhân sự'), 'hr'); assert.strictEqual(M.domainFor('Marketing', 'Trưởng nhóm'), 'digital-marketing'); assert.strictEqual(M.domainFor('xyz'), null);
});
test('definitionsMd: chỉ số có trong danh mục được đưa vào prompt với công thức; chỉ số ngoài danh mục bị bỏ qua', () => {
  const md = M.definitionsMd(['Total Revenue', 'Gross Profit Margin', 'Chỉ số tự đặt']);
  assert.match(md, /ĐỊNH NGHĨA CHỈ SỐ TỪ DANH MỤC/); assert.match(md, /Sum of all Sales Revenue/); assert.match(md, /Revenue - COGS/); assert.ok(!/tự đặt/.test(md));
  assert.strictEqual(M.definitionsMd(['Chỉ số tự đặt']), '');
});

// ---------------- tiếng Việt, fitDetail, endpoint kiểm tra ----------------
const cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '..');

test('Định nghĩa tiếng Việt: 100% id của danh mục có bản dịch; description = tiếng Việt, descriptionEn = tiếng Anh gốc', () => {
  const vi = JSON.parse(fs.readFileSync(path.join(ROOT, 'knowledge-base', 'metrics-vi.json'), 'utf8').replace(/^﻿/, '')).definitions;
  const ids = M.all().map((m) => m.id);
  assert.deepStrictEqual(ids.filter((i) => !vi[i]), [], 'chỉ số chưa có bản dịch'); assert.deepStrictEqual(Object.keys(vi).filter((i) => !ids.includes(i)), [], 'bản dịch không có trong danh mục');
  const m = M.lookup('Total Revenue'); assert.match(m.description, /doanh thu/i); assert.match(m.descriptionEn, /Total income/);
  assert.match(M.definitionsMd(['Total Revenue']), /Tổng doanh thu/);   // prompt chặng 2 nhận bản tiếng Việt
});
test('Cache làm mới khi file metrics-vi.json đổi', () => {
  const f = path.join(ROOT, 'knowledge-base', 'metrics-vi.json'), a = M.load(), st = fs.statSync(f);
  try { const t = new Date(st.mtimeMs + 5000); fs.utimesSync(f, t, t); assert.notStrictEqual(M.load(), a, 'phải nạp lại'); } finally { fs.utimesSync(f, st.atime, st.mtime); }
});
test('fitDetail: nêu đúng thành phần công thức còn thiếu; không tách sai từ ghép "On-Time"', () => {
  const only = { sheets: [{ columns: [{ name: 'Revenue' }, { name: 'Order Date' }] }] };
  const gp = M.fitDetail(M.lookup('Gross Profit Margin'), only); assert.strictEqual(gp.level, 'partial'); assert.deepStrictEqual(gp.missing, ['COGS']);
  const ot = M.fitDetail(M.lookup('Supplier On-Time Delivery Rate'), only); assert.strictEqual(ot.level, 'none'); assert.deepStrictEqual(ot.missing.sort(), ['On-Time Deliveries', 'Total Deliveries']);
  const full = { sheets: [{ columns: [{ name: 'Revenue' }, { name: 'COGS' }, { name: 'On-Time Deliveries' }, { name: 'Total Deliveries' }] }] };
  assert.strictEqual(M.fitDetail(M.lookup('Gross Profit Margin'), full).level, 'high'); assert.strictEqual(M.fitDetail(M.lookup('Supplier On-Time Delivery Rate'), full).level, 'high');
  assert.strictEqual(M.fit(M.lookup('Gross Profit Margin'), full), 'high'); assert.strictEqual(M.fitDetail(M.lookup('Gross Profit Margin'), { sheets: [] }).level, null);
});
test('POST /api/runs/:id/metrics-check: lọc theo sheet được tick, chỉ số ngoài danh mục = unknown', { timeout: 60000 }, async () => {
  const port = 6850 + Math.floor(Math.random() * 100);
  const srv = cp.spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), BIE_MOCK: '1', BIE_SKIP_SCHEMA: '1' }, stdio: 'ignore' });
  const call = (u, body) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port, path: u, method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {} }, (r) => { let b = ''; r.on('data', (x) => (b += x)); r.on('end', () => res({ status: r.statusCode, body: b })); }); q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end(); });
  let runId;
  try {
    for (let i = 0; i < 40; i++) { try { await call('/api/meta'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    runId = JSON.parse((await call('/api/runs', {})).body).runId;
    const dir = path.join(ROOT, 'output', runId, '00-input'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'profile.json'), JSON.stringify({ sheets: [{ name: 'A', columns: [{ name: 'Revenue' }] }, { name: 'B', columns: [{ name: 'COGS' }] }] }));
    const names = ['Gross Profit Margin', 'Chỉ số tự đặt'];
    const a = JSON.parse((await call(`/api/runs/${runId}/metrics-check`, { metrics: names, sheets: ['A'] })).body);
    assert.strictEqual(a.hasData, true); assert.deepStrictEqual(a.items.map((x) => x.status), ['partial', 'unknown']); assert.deepStrictEqual(a.items[0].missing, ['COGS']);
    const ab = JSON.parse((await call(`/api/runs/${runId}/metrics-check`, { metrics: names, sheets: ['A', 'B'] })).body);
    assert.strictEqual(ab.items[0].status, 'high');
    const none = JSON.parse((await call(`/api/runs/${runId}/metrics-check`, { metrics: names, sheets: [] })).body); assert.strictEqual(none.hasData, false);
    assert.strictEqual((await call('/api/runs/khong-co-run/metrics-check', { metrics: [] })).status, 404);
  } finally { srv.kill(); if (runId) fs.rmSync(path.join(ROOT, 'output', runId), { recursive: true, force: true }); }
});
