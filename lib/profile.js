'use strict';
/**
 * Profile dữ liệu gốc ngay khi người dùng tải file lên (kiểu cột, số trống, distinct, min/max/tổng, 20 dòng mẫu).
 * Kết quả ghi ở 00-input/profile.json, dùng cho giao diện chọn bảng và prompt.
 * Mọi thống kê tính bằng vòng lặp: Math.min(...mảng) làm tràn stack khi bảng có trên ~120 nghìn dòng.
 */
const XLSX = require('xlsx');
const DS = require('./datasrc.js');

// Không dùng cellDates của SheetJS: nó đổi ngày theo múi giờ máy (00:00:00 → 23:59:56 của ngày trước).
// Excel: đổi serial → UTC bằng số học; CSV: đọc chuỗi thô rồi tự nhận số / ngày.
const serialToDate = (n) => new Date(Math.round((n - 25569) * 86400) * 1000);
const DATE_ISO = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const DATE_DMY = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
function strToDate(s) {
  let m = s.match(DATE_ISO); if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  m = s.match(DATE_DMY); if (!m) return null;
  let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return new Date(Date.UTC(+m[3], mo - 1, d, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
}

/** Đọc file CSV/TSV/Excel thành workbook, ô ngày là Date (UTC), ô số là number */
function readForProfile(buf, filename) {
  const csv = DS.isCsv(filename);
  let wb;
  if (csv) { const { text, FS } = DS.csvSource(buf, filename); wb = XLSX.read(text, { type: 'string', raw: true, FS }); }
  else wb = XLSX.read(buf, { type: 'buffer', cellNF: true });
  for (const ws of Object.values(wb.Sheets)) for (const a in ws) {
    const cell = ws[a]; if (a[0] === '!' || !cell) continue;
    if (csv) {
      if (typeof cell.v !== 'string') continue;
      const s = cell.v.trim(), d = strToDate(s);
      if (d) { cell.v = d; cell.t = 'd'; } else if (/^[-+]?\d+(\.\d+)?$/.test(s) && !/^0\d+$/.test(s)) { cell.v = Number(s); cell.t = 'n'; }
    } else if (cell.t === 'n' && typeof cell.v === 'number' && cell.v >= 1 && cell.z && XLSX.SSF.is_date(cell.z)) { cell.v = serialToDate(cell.v); cell.t = 'd'; }
  }
  return wb;
}

const tidyName = (c) => String(c).replace(/\s+/g, ' ').trim();   // cùng cách chuẩn hóa tên cột với chặng ETL

function profileColumn(rows, c) {
  const uniq = new Set();
  let filled = 0, nums = 0, dates = 0, min = Infinity, max = -Infinity, sum = 0, dMin = Infinity, dMax = -Infinity;
  for (const r of rows) {
    const v = r[c]; if (v === null || v === '') continue;
    filled++;
    if (v instanceof Date) { dates++; const t = v.getTime(); uniq.add(v.toISOString()); if (t < dMin) dMin = t; if (t > dMax) dMax = t; continue; }
    uniq.add(String(v));
    if (typeof v === 'number') { nums++; sum += v; if (v < min) min = v; if (v > max) max = v; }
  }
  const type = filled && nums / filled > 0.9 ? 'number' : filled && dates / filled > 0.9 ? 'date' : 'text';
  const info = { name: tidyName(c), type, nulls: rows.length - filled, distinct: uniq.size };
  if (type === 'number') { info.min = min; info.max = max; info.sum = Math.round(sum * 100) / 100; }
  else if (type === 'date') { info.min = new Date(dMin).toISOString().slice(0, 10); info.max = new Date(dMax).toISOString().slice(0, 10); }
  else info.examples = [...uniq].slice(0, 5);
  return info;
}

/** files: [{ name, buf }] — mỗi file CSV là 1 bảng, mỗi sheet / Excel Table của file Excel là 1 bảng */
function profileData(files) {
  const sheets = DS.enumerate(files, (f) => readForProfile(f.buf, f.name)).map((src) => {
    const rows = XLSX.utils.sheet_to_json(src.ws, { defval: null, raw: true });
    const columns = (rows.length ? Object.keys(rows[0]) : []).map((c) => profileColumn(rows, c));
    const sample = rows.slice(0, 20).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [tidyName(k), v instanceof Date ? v.toISOString().slice(0, 10) : v])));
    return { name: src.name, kind: src.kind, file: src.file, sheet: src.sheet, ...(src.ref ? { ref: src.ref } : {}), rowCount: rows.length, columns, sample };
  });
  return { filename: files.map((f) => f.name).join(', '), files: files.map((f) => f.name), sheets };
}

module.exports = { profileData, readForProfile };
