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
