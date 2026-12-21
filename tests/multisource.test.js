// Nguồn dữ liệu nhiều file: nhiều CSV, Excel nhiều sheet + Excel Table có tên (chọn bảng), qua cả profile (server) và làm sạch (chặng 3)
const { test } = require('node:test');
const assert = require('node:assert');
const XLSX = require('xlsx');
const AdmZip = require('adm-zip');
const h = require('./helpers');
const DS = require('../lib/datasrc.js');

// Excel 2 sheet; sheet "Data" có thêm 1 Table "tblOrders" phủ A1:C4 (không phủ hết vùng dữ liệu A1:C7); sheet "Khach" có Table phủ trọn sheet (không liệt kê lại)
function buildXlsx() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Mã', 'Tên', 'Giá'], [1, 'A', 10], [2, 'B', 20], [3, 'C', 30], [], ['ghi chú', 'x', 'y'], ['tổng', 1, 2]]), 'Data');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Mã KH', 'Tên'], ['K1', 'An'], ['K2', 'Bình']]), 'Khach');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const z = new AdmZip(buf);
  const ct = z.readAsText('[Content_Types].xml').replace('</Types>', '<Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/><Override PartName="/xl/tables/table2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>');
  z.updateFile('[Content_Types].xml', Buffer.from(ct));
  const tbl = (id, name, ref) => `<?xml version="1.0" encoding="UTF-8"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${name}" displayName="${name}" ref="${ref}"><autoFilter ref="${ref}"/></table>`;
  z.addFile('xl/tables/table1.xml', Buffer.from(tbl(1, 'tblOrders', 'A1:C4')));
  z.addFile('xl/tables/table2.xml', Buffer.from(tbl(2, 'tblKhach', 'A1:B3')));
  const rel = (n) => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${n}.xml"/></Relationships>`;
  z.addFile('xl/worksheets/_rels/sheet1.xml.rels', Buffer.from(rel(1)));
  z.addFile('xl/worksheets/_rels/sheet2.xml.rels', Buffer.from(rel(2)));
  return z.toBuffer();
}
const readBasic = (f) => XLSX.read(f.buf, { type: 'buffer' });

test('datasrc: liệt kê Sheet + Excel Table (bỏ Table trùng cả sheet); CSV = 1 bảng theo tên file; tên trùng được thêm tên file', () => {
  const x = buildXlsx();
  const csv = (n, t) => ({ name: n, buf: Buffer.from(t) });
  const src = DS.enumerate([{ name: 'book.xlsx', buf: x }, csv('Khach.csv', 'a,b\n1,2\n'), csv('Orders.csv', 'a,b\n1,2\n')], (f) => (/\.csv$/i.test(f.name) ? XLSX.read(f.buf.toString('utf8'), { type: 'string', raw: true }) : readBasic(f)));
  const by = (k) => src.filter((s) => s.kind === k).map((s) => s.name).sort();
  assert.deepStrictEqual(by('table'), ['tblOrders'], 'Table trùng cả sheet (tblKhach) không được liệt kê');
  assert.ok(by('csv').length === 2 && by('sheet').length === 2);
  assert.ok(new Set(src.map((s) => s.name.toLowerCase())).size === src.length, 'tên duy nhất');
  assert.ok(src.some((s) => /book - Khach/.test(s.name)) && src.some((s) => /Khach\.csv|Khach$/.test(s.name) && s.kind === 'csv'), 'sheet "Khach" trùng CSV "Khach" → phân biệt bằng tên file: ' + src.map((s) => s.name).join('|'));
  const t = src.find((s) => s.kind === 'table'); assert.strictEqual(t.ref, 'A1:C4'); assert.strictEqual(t.ws['!ref'], 'A1:C4');
});

test('Chặng 3: nhiều file CSV → mỗi file 1 bảng, tìm được quan hệ khóa giữa các file', () => {
  const d = h.makeRun({ csv: 'x\n1\n' });
  try {
    h.fs.rmSync(h.path.join(d, '00-input', 'data', 'data.csv'));
    const dir = h.path.join(d, '00-input', 'data');
    h.fs.writeFileSync(h.path.join(dir, 'Don hang.csv'), 'Mã đơn,Mã KH,Doanh thu\n1,K1,100\n2,K2,200\n3,K1,300\n4,K3,50\n', 'utf8');
    h.fs.writeFileSync(h.path.join(dir, 'Khach hang.csv'), 'Mã KH,Tên\nK1,An\nK2,Bình\nK3,Chi\n', 'utf8');
    const run = h.readJson(h.path.join(d, 'run.json')); run.file = 'Don hang.csv + 1 file'; run.form.sheets = ['Don hang', 'Khach hang']; h.fs.writeFileSync(h.path.join(d, 'run.json'), JSON.stringify(run));
    const r = h.etl(d); assert.strictEqual(r.pre.status, 0, r.pre.out); assert.strictEqual(r.post.status, 0, r.post.out);
    const checks = h.readJson(h.path.join(d, '03-data-etl', 'data-checks.json'));
    assert.deepStrictEqual(checks.tables.map((t) => t.name).sort(), ['Don hang', 'Khach hang']);
    assert.match(checks.sourceFile, /Don hang\.csv.*Khach hang\.csv/);
    assert.ok(checks.relationships.candidates.some((c) => /Mã KH/.test(c.from.column)), 'có quan hệ Mã KH: ' + JSON.stringify(checks.relationships.candidates));
  } finally { h.rm(d); }
});

test('Chặng 3: Excel nhiều sheet + Table — chỉ làm sạch đúng nguồn được chọn (Table chỉ lấy vùng của nó)', () => {
  const d = h.makeRun({ csv: 'x\n1\n' });
  try {
    h.fs.rmSync(h.path.join(d, '00-input', 'data', 'data.csv'));
    h.fs.writeFileSync(h.path.join(d, '00-input', 'data', 'book.xlsx'), buildXlsx());
    const set = (sheets) => { const run = h.readJson(h.path.join(d, 'run.json')); run.file = 'book.xlsx'; run.form.sheets = sheets; h.fs.writeFileSync(h.path.join(d, 'run.json'), JSON.stringify(run)); };
    set(['tblOrders', 'Khach']);
    let r = h.etl(d); assert.strictEqual(r.pre.status, 0, r.pre.out);
    let checks = h.readJson(h.path.join(d, '03-data-etl', 'data-checks.json'));
    assert.deepStrictEqual(checks.tables.map((t) => t.name).sort(), ['Khach', 'tblOrders']);
    const ord = checks.tables.find((t) => t.name === 'tblOrders'); assert.strictEqual(ord.rowsAfter, 3, 'Table A1:C4 = 3 dòng dữ liệu (không lấy dòng ghi chú/tổng bên dưới)');
    set([]);   // không chọn gì → CSV + Sheet, không tự thêm Table
    r = h.etl(d); checks = h.readJson(h.path.join(d, '03-data-etl', 'data-checks.json'));
    assert.ok(!checks.tables.some((t) => t.name === 'tblOrders'));
  } finally { h.rm(d); }
});

test('API: tải nhiều file CSV một lần + gộp thêm file + gỡ từng file; Excel trả về Sheet và Table để chọn', { timeout: 60000 }, async () => {
  const cp = require('node:child_process'), http = require('node:http'), fs = h.fs;
  const port = 6950 + Math.floor(Math.random() * 40);
  const srv = cp.spawn(process.execPath, ['server.js'], { cwd: h.ROOT, env: { ...process.env, PORT: String(port), BIE_SKIP_SCHEMA: '1' }, stdio: 'ignore' });
  const call = (method, p, body, headers) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port, path: p, method, headers: headers || (body ? { 'Content-Type': 'application/json' } : {}) }, (r) => { let b = ''; r.on('data', (x) => (b += x)); r.on('end', () => res({ status: r.statusCode, body: b })); }); q.on('error', rej); if (body) q.write(body); q.end(); });
  const multipart = (files) => { const bd = '----bie' + Date.now(); const parts = files.map((f) => Buffer.concat([Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="files"; filename="${f.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), f.buf, Buffer.from('\r\n')])); return { body: Buffer.concat([...parts, Buffer.from(`--${bd}--\r\n`)]), headers: { 'Content-Type': 'multipart/form-data; boundary=' + bd } }; };
  let runId;
  try {
    for (let i = 0; i < 40; i++) { try { await call('GET', '/api/health'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    runId = JSON.parse((await call('POST', '/api/runs')).body).runId;
    const csv = (n, t) => ({ name: n, buf: Buffer.from(t) });
    let m = multipart([csv('a.csv', 'x,y\n1,2\n3,4\n'), csv('b.csv', 'k,v\nK1,5\n')]);
    let r = await call('POST', `/api/runs/${runId}/data`, m.body, { ...m.headers, 'Content-Length': m.body.length });
    assert.strictEqual(r.status, 200, r.body); let j = JSON.parse(r.body);
    assert.deepStrictEqual(j.profile.sheets.map((s) => s.name), ['a', 'b']); assert.strictEqual(j.files.length, 2);
    m = multipart([{ name: 'book.xlsx', buf: buildXlsx() }]);
    r = await call('POST', `/api/runs/${runId}/data`, m.body, { ...m.headers, 'Content-Length': m.body.length });
    j = JSON.parse(r.body); assert.strictEqual(r.status, 200, r.body);
    const kinds = Object.fromEntries(j.profile.sheets.map((s) => [s.name, s.kind]));
    assert.strictEqual(kinds.tblOrders, 'table'); assert.strictEqual(kinds.Data, 'sheet'); assert.strictEqual(kinds.a, 'csv'); assert.strictEqual(j.files.length, 3);
    assert.strictEqual(j.profile.sheets.find((s) => s.name === 'tblOrders').rowCount, 3);
    r = await call('DELETE', `/api/runs/${runId}/data/book.xlsx`); j = JSON.parse(r.body);
    assert.deepStrictEqual(j.data.profile.sheets.map((s) => s.name), ['a', 'b']);
    m = multipart([csv('bad.pdf', 'x')]);
    r = await call('POST', `/api/runs/${runId}/data`, m.body, { ...m.headers, 'Content-Length': m.body.length }); assert.strictEqual(r.status, 400);
  } finally { srv.kill(); if (runId) fs.rmSync(h.path.join(h.ROOT, 'output', runId), { recursive: true, force: true }); }
});
