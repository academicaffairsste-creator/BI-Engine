// Cảnh báo khi tải template: custom visual / bookmark / drillthrough sẽ không được mang theo
const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../lib/pbix-template.js');

test('Template có sẵn: không có phần nào bị bỏ ngầm (báo cáo tương thích đủ trường)', () => {
  for (const x of T.listTemplates()) { assert.ok(x.compat && Array.isArray(x.compat.warnings) && Array.isArray(x.compat.customVisuals), x.id); assert.deepStrictEqual(x.compat.warnings, [], x.id + ' có cảnh báo'); }
});

test('Visual lạ (custom visual) được liệt kê kèm số lượng + trang; loại có sẵn thì không', () => {
  const real = T.loadTemplate('template-1');
  const fake = { ...real, manifest: { ...real.manifest, pages: real.manifest.pages.map((p, i) => (i === 0 ? { ...p, visuals: [...p.visuals, { type: 'sankey1234567890ABCDEF', kind: 'data' }, { type: 'sankey1234567890ABCDEF', kind: 'data' }, { type: 'barChart', kind: 'data' }] } : p)) } };
  const c = T.describe(fake).compat;
  assert.strictEqual(c.customVisuals.length, 1);
  assert.deepStrictEqual([c.customVisuals[0].type, c.customVisuals[0].count], ['sankey1234567890ABCDEF', 2]);
  assert.match(c.warnings.find((w) => w.code === 'custom-visual').text, /sankey1234567890ABCDEF.*2 biểu đồ/);
});

test('Visual con của group: manifest dùng tọa độ tuyệt đối; group bị bỏ thì con không dồn về góc trang', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const t = T.loadTemplate('template-3');
  let checked = 0;
  for (const pg of t.manifest.pages) {
    for (const g of pg.visuals.filter((m) => m.kind === 'group')) {
      for (const k of pg.visuals.filter((m) => m.parent === g.name)) {
        assert.ok(k.x >= g.x - 1 && k.y >= g.y - 1, `${k.key} phải nằm trong group (tọa độ tuyệt đối)`);
        checked++;
      }
    }
  }
  assert.ok(checked > 0, 'template-3 phải có visual con trong group');
  // bỏ hết group → con còn lại giữ nguyên vị trí tuyệt đối
  const pg = t.manifest.pages.find((p) => p.visuals.some((m) => m.kind === 'group'));
  const groups = pg.visuals.filter((m) => m.kind === 'group' && !m.parent);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bie-grp-'));
  try {
    T.applyTemplate({ template: t, spec: { pages: { keep: [pg.id] }, drop: groups.map((g) => g.key), cleanup: false }, model: T.makeModel([], []), outReportDir: out, warn() {} });
    const vd = path.join(out, 'definition', 'pages', pg.id, 'visuals');
    for (const n of fs.existsSync(vd) ? fs.readdirSync(vd) : []) {
      const v = JSON.parse(fs.readFileSync(path.join(vd, n, 'visual.json'), 'utf8'));
      const m = pg.visuals.find((x) => x.name === v.name);
      if (m && !v.parentGroupName) { assert.strictEqual(Math.round(v.position.x), m.x, v.name); assert.strictEqual(Math.round(v.position.y), m.y, v.name); }
    }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('Trang Home (bìa) luôn giữ và đứng đầu dù spec của model quên liệt kê trong keep/order', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  for (const id of ['template-2', 'template-3']) {
    const t = T.loadTemplate(id);
    const data = t.manifest.pages.find((p) => p.visuals.some((v) => v.kind === 'data'));
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bie-cov-'));
    try {
      T.applyTemplate({ template: t, spec: { pages: { keep: [String(data.no)], clones: [{ id: 'c1', from: String(data.no), name: 'Bản 2' }], order: ['c1', String(data.no)] } }, model: T.makeModel([], []), outReportDir: out, warn() {} });
      const po = JSON.parse(fs.readFileSync(path.join(out, 'definition', 'pages', 'pages.json'), 'utf8')).pageOrder;
      const first = JSON.parse(fs.readFileSync(path.join(out, 'definition', 'pages', po[0], 'page.json'), 'utf8'));
      assert.strictEqual(first.displayName, 'Home', id + ': trang đầu phải là Home');
      assert.strictEqual(po.length, 3, id);
    } finally { fs.rmSync(out, { recursive: true, force: true }); }
  }
});
