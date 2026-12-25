'use strict';
/**
 * Nguồn dữ liệu của một run: nhiều file (CSV/TSV/Excel), mỗi file có thể cho ra nhiều "bảng" để người dùng chọn:
 *   - csv   : mỗi file CSV/TSV là 1 bảng (tên = tên file bỏ đuôi)
 *   - sheet : mỗi sheet của file Excel
 *   - table : mỗi Excel Table có tên (Insert → Table) — chỉ liệt kê khi nó KHÁC toàn bộ vùng dữ liệu của sheet chứa nó
 * Dùng chung cho server (profile, giao diện chọn bảng) và chặng 3 (pre.js), để hai bên luôn cùng tên bảng.
 */
const path = require('path');
const AdmZip = require('adm-zip');
const XLSX = require('xlsx');

const CSV_RE = /\.(csv|tsv)$/i, XL_RE = /\.(xlsx|xls|xlsm)$/i, ZIPX_RE = /\.(xlsx|xlsm)$/i;
const DATA_RE = /\.(csv|tsv|xlsx|xls|xlsm)$/i;
const isCsv = (n) => CSV_RE.test(n || ''), isExcel = (n) => XL_RE.test(n || '');
const baseOf = (n) => path.basename(n, path.extname(n));
const attr = (tag, k) => { const m = tag.match(new RegExp('\\b' + k + '="([^"]*)"')); return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'") : null; };
const norm = (p) => String(p).replace(/\\/g, '/');

/** Excel Table có tên trong file .xlsx/.xlsm → [{ name, sheet, ref }] (đọc thẳng từ XML trong file zip) */
function excelTables(buf) {
  let z; try { z = new AdmZip(Buffer.from(buf)); } catch { return []; }
  const text = (n) => { const e = z.getEntry(n); return e ? z.readAsText(e) : ''; };
  const wbXml = text('xl/workbook.xml'); if (!wbXml) return [];
  const rels = {}; for (const m of text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) { const id = attr(m[0], 'Id'), tg = attr(m[0], 'Target'); if (id && tg) rels[id] = tg; }
  const sheetByFile = {};   // 'xl/worksheets/sheet1.xml' → tên sheet
  for (const m of wbXml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name'), rid = attr(m[0], 'r:id') || attr(m[0], 'id'); let tg = rels[rid]; if (!name || !tg) continue;
    tg = norm(tg).replace(/^\/+/, ''); sheetByFile[tg.startsWith('xl/') ? tg : 'xl/' + tg] = name;
  }
  const out = [];
  for (const [sf, sheet] of Object.entries(sheetByFile)) {
    const relXml = text(sf.replace(/([^/]+)$/, '_rels/$1.rels')); if (!relXml) continue;
    for (const m of relXml.matchAll(/<Relationship\b[^>]*>/g)) {
      if (!/\/table$/.test(attr(m[0], 'Type') || '')) continue;
      let tg = norm(attr(m[0], 'Target') || ''); if (!tg) continue;
      tg = tg.startsWith('/') ? tg.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(sf), tg));
      const tx = text(tg); const head = (tx.match(/<table\b[^>]*>/) || [''])[0]; if (!head) continue;
      const name = attr(head, 'displayName') || attr(head, 'name'), ref = attr(head, 'ref');
      if (name && ref) out.push({ name, sheet, ref });
    }
  }
  return out;
}

/** CSV/TSV → { text, FS }: bỏ BOM, tự nhận dấu phân cách từ dòng đầu (server và chặng ETL phải đọc giống nhau) */
function csvSource(buf, name) {
  const text = Buffer.from(buf).toString('utf8').replace(/^\ufeff/, '');
  if (/\.tsv$/i.test(name || '')) return { text, FS: '\t' };
  const first = text.split(/\r?\n/, 1)[0] || '', cnt = (ch) => first.split(ch).length - 1;
  const sc = cnt(';'), cc = cnt(','), tc = cnt('\t');
  return { text, FS: tc > cc && tc > sc ? '\t' : sc > cc ? ';' : ',' };
}

/** bản sao nông của worksheet nhưng chỉ nhìn vùng `ref` (dùng cho Excel Table) */
function subSheet(ws, ref) { const s = { ...ws }; s['!ref'] = ref; return s; }
const sameRange = (a, b) => { try { const x = XLSX.utils.decode_range(a), y = XLSX.utils.decode_range(b); return x.s.r === y.s.r && x.s.c === y.s.c && x.e.r === y.e.r && x.e.c === y.e.c; } catch { return false; } };

/**
 * files: [{ name, buf }]  ·  readWb(file) → workbook (do bên gọi quyết định cách đọc: profile hoặc làm sạch)
 * return [{ name, file, kind:'csv'|'sheet'|'table', sheet, ref?, wb, ws }] — `name` là mã định danh duy nhất, cũng là tên bảng
 */
function enumerate(files, readWb) {
  const src = [];
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    if (!DATA_RE.test(f.name)) continue;
    const wb = readWb(f); const base = baseOf(f.name);
    if (isCsv(f.name)) { const sn = wb.SheetNames[0]; if (sn) src.push({ name: base, file: f.name, kind: 'csv', sheet: sn, wb, ws: wb.Sheets[sn], base }); continue; }
    for (const sn of wb.SheetNames) src.push({ name: sn, file: f.name, kind: 'sheet', sheet: sn, wb, ws: wb.Sheets[sn], base });
    if (ZIPX_RE.test(f.name)) {
      for (const t of excelTables(f.buf)) {
        const ws = wb.Sheets[t.sheet]; if (!ws) continue;
        if (ws['!ref'] && sameRange(ws['!ref'], t.ref)) continue;   // trùng cả sheet → đã có thẻ sheet, không liệt kê lại
        src.push({ name: t.name, file: f.name, kind: 'table', sheet: t.sheet, ref: t.ref, wb, ws: subSheet(ws, t.ref), base });
      }
    }
  }
  // tên phải duy nhất (không phân biệt hoa/thường): trùng → thêm tên file; vẫn trùng → thêm hậu tố
  const count = new Map(); src.forEach((s) => count.set(s.name.toLowerCase(), (count.get(s.name.toLowerCase()) || 0) + 1));
  const used = new Set();
  for (const s of src) {
    let n = s.name;
    if (count.get(n.toLowerCase()) > 1) n = `${s.base} - ${n}`;
    const b = n; let i = 2; while (used.has(n.toLowerCase())) n = `${b} (${i++})`;
    used.add(n.toLowerCase()); s.name = n;
  }
  return src;
}

module.exports = { enumerate, csvSource, excelTables, subSheet, isCsv, isExcel, baseOf, DATA_RE };
