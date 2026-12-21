// (1) Mọi measure nằm trong Display folder "Measure"; (2) Slicer của template gắn sang cột của người dùng phải có chế độ hợp với kiểu cột
// (template HR có slicer 'Single' + numericStart của tham số what-if → gắn vào cột chữ thì slicer "đứng", không chọn được)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const h = require('./helpers');

const SHEETS = {
  'Don hang': [['Mã đơn', 'Ngày', 'Mã KH', 'Khu vực', 'Doanh thu', 'Chi phí']].concat(
    Array.from({ length: 40 }, (_, i) => [i + 1, new Date(Date.UTC(2024, i % 12, 1 + (i % 27))), 'KH' + (1 + (i % 5)), ['Bắc', 'Trung', 'Nam'][i % 3], 1000 + i * 10, 600 + i * 5])),
  'Khach hang': [['Mã KH', 'Tên', 'Phân khúc'], ['KH1', 'An', 'VIP'], ['KH2', 'Bình', 'Thường'], ['KH3', 'Chi', 'VIP'], ['KH4', 'Dũng', 'Thường'], ['KH5', 'Em', 'Mới']],
};
const SPEC = {
  metrics: [{ id: 'rev', label: 'Doanh thu', kind: 'numerical', table: 'Don hang', column: 'Doanh thu', aggregations: ['SUM'] }, { id: 'cost', label: 'Chi phí', kind: 'numerical', table: 'Don hang', column: 'Chi phí', aggregations: ['SUM'] }],
  derived: [{ id: 'profit', label: 'Lợi nhuận', expression: '{rev.SUM} - {cost.SUM}' }], performance: [], timeApplyTo: ['rev.SUM'],
  dimensions: [{ id: 'date', label: 'Ngày', table: 'Don hang', column: 'Ngày', isDate: true }, { id: 'region', label: 'Khu vực', table: 'Don hang', column: 'Khu vực' }, { id: 'seg', label: 'Phân khúc', table: 'Khach hang', column: 'Phân khúc' }], combos: [],
};
let base;
before(() => {
  base = h.makeRun({ name: 'sf', sheets: SHEETS, form: { metrics: ['Doanh thu'], dimensions: ['Khu vực'], periods: ['YoY'] } });
  const r = h.etl(base); assert.strictEqual(r.post.status, 0, r.pre.out + r.post.out);
  h.fs.writeFileSync(h.path.join(base, '02-key-metrics', 'metrics-spec.json'), JSON.stringify(SPEC));
  assert.strictEqual(h.script('02-key-metrics', 'post', base).status, 0);
});
after(() => h.rm(base));

function build(mode, form = {}) {
  const d = h.fs.mkdtempSync(h.path.join(require('os').tmpdir(), 'bie-test-sf-'));
  h.fs.cpSync(base, d, { recursive: true });
  const run = h.readJson(h.path.join(d, 'run.json')); run.form = { ...run.form, template: mode, colorMode: 'template', ...form };
  h.fs.writeFileSync(h.path.join(d, 'run.json'), JSON.stringify(run));
  const r = h.script('04-dashboard-pbip', 'post', d); assert.strictEqual(r.status, 0, r.out);
  const root = h.path.join(d, '04-dashboard-pbip', 'pbip', h.fs.readdirSync(h.path.join(d, '04-dashboard-pbip', 'pbip'))[0]);
  return { d, root };
}
const tmdls = (root) => { const dir = h.path.join(root, h.fs.readdirSync(root).find((f) => f.endsWith('.SemanticModel')), 'definition', 'tables'); return h.fs.readdirSync(dir).map((f) => h.fs.readFileSync(h.path.join(dir, f), 'utf8')); };

test('Mọi measure nằm trong Display folder "Measure" (mặc định) — kể cả measure Time intelligence / Derived', () => {
  const { d, root } = build('none');
  try {
    const all = tmdls(root).join('\n'); const nMeasure = (all.match(/^\tmeasure /gm) || []).length;
    assert.ok(nMeasure >= 5, 'có measure: ' + nMeasure);
    assert.strictEqual((all.match(/^\t\tdisplayFolder: Measure$/gm) || []).length, nMeasure, 'mỗi measure đều có displayFolder: Measure');
    assert.ok(!/displayFolder: (Base|Derived|Time intelligence|Performance|Top N|Version)/.test(all), 'không còn thư mục con cũ');
  } finally { h.rm(d); }
});

test('Tên thư mục measure đổi được qua run.form.measureFolder', () => {
  const { d, root } = build('none', { measureFolder: 'KPI' });
  try { const all = tmdls(root).join('\n'); assert.ok(/displayFolder: KPI$/m.test(all) && !/displayFolder: Measure$/m.test(all)); } finally { h.rm(d); }
});

function slicers(root) {
  const rep = h.path.join(root, h.fs.readdirSync(root).find((f) => f.endsWith('.Report')), 'definition', 'pages'); const out = [];
  for (const p of h.fs.readdirSync(rep)) { const vd = h.path.join(rep, p, 'visuals'); if (!h.fs.existsSync(vd)) continue; for (const n of h.fs.readdirSync(vd)) { const j = h.readJson(h.path.join(vd, n, 'visual.json')); if (j.visual && j.visual.visualType === 'slicer') out.push(j); } }
  return out;
}
const modeOf = (j) => { const m = j.visual.objects && j.visual.objects.data && j.visual.objects.data[0] && j.visual.objects.data[0].properties.mode; return m ? m.expr.Literal.Value.replace(/'/g, '') : 'Basic'; };

for (const tpl of ['template-1', 'template-3']) {
  test(`Slicer (${tpl}): chế độ hợp kiểu cột (cột chữ → Basic/Dropdown), không còn thuộc tính số của tham số cũ`, () => {
    const { d, root } = build(tpl);
    try {
      const list = slicers(root); assert.ok(list.length >= 1, 'template có slicer thường');
      for (const j of list) {
        const proj = j.visual.query.queryState.Values.projections[0]; const col = proj.field.Column.Property, ent = proj.field.Column.Expression.SourceRef.Entity;
        const isText = ent === 'Khach hang' || col === 'Khu vực' || col === 'Quarter' || col === 'Month' || col === 'YearMonth' || col === 'YearQuarter';
        const mode = modeOf(j);
        if (isText) assert.ok(['Basic', 'Dropdown'].includes(mode), `${ent}.${col} (cột chữ) không được dùng chế độ "${mode}"`);
        const props = (j.visual.objects.data || [{ properties: {} }])[0].properties;
        assert.ok(!('numericStart' in props), 'còn numericStart của tham số what-if cũ');
      }
    } finally { h.rm(d); }
  });
}
