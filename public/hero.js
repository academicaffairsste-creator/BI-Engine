/* Trợ lý BIE: quả cầu lưới đa giác (geodesic) phát sáng cam, có mắt – mũi – miệng biểu cảm + bong bóng thoại (tiếng Anh).
   - Một quả cầu DUY NHẤT sống ngoài các màn hình (phần tử cố định trên trang):
       · Trang chủ: to, đứng đúng vị trí ô .sph của banner;
       · Các màn hình khác (đặc biệt Analysis): tự thu nhỏ và bay xuống góc phải dưới, đi cùng người dùng qua các bước điền, gợi ý nên điền gì (heroHint).
   - Biểu cảm: gắn với trạng thái lần chạy (heroRunUpdate): bắt đầu chặng → ngạc nhiên rồi "làm việc", xong → vui, lỗi → buồn; lúc rảnh tự đổi biểu cảm và chớp mắt.
   - Vẽ bằng canvas 2D (không dùng ảnh); màu tự đổi sáng/tối theo data-theme. */

const ORB_SIZE = 480;   // cạnh canvas (px CSS, trước khi thu phóng bằng transform)

// Tham số biểu cảm: o* = độ mở mắt trái/phải (0 = nhắm, >1 = mở to); cv = dạng mắt (+1 cười ^, -1 buồn xệ); mw/mc/mo = độ rộng / độ cong (+ cười) / độ há của miệng;
// lx,ly = hướng nhìn (quay đầu); tilt = nghiêng đầu (rad)
const HERO_MOODS = {
  idle: { oL: 1, oR: 1, cv: 0, mw: .2, mc: .05, mo: 0, lx: 0, ly: 0, tilt: 0 },
  happy: { oL: .5, oR: .5, cv: 1, mw: .3, mc: .12, mo: .45, lx: 0, ly: .05, tilt: .04 },
  wink: { oL: .04, oR: 1, cv: 0, mw: .26, mc: .1, mo: .15, lx: .1, ly: .04, tilt: -.06 },
  think: { oL: .85, oR: .85, cv: 0, mw: .09, mc: -.01, mo: 0, lx: .5, ly: .55, tilt: -.07 },
  surprised: { oL: 1.3, oR: 1.3, cv: 0, mw: .075, mc: 0, mo: 1, lx: 0, ly: .08, tilt: 0 },
  sleepy: { oL: .2, oR: .2, cv: 0, mw: .13, mc: .02, mo: 0, lx: 0, ly: -.35, tilt: .07 },
  sad: { oL: .8, oR: .8, cv: -1, mw: .2, mc: -.11, mo: 0, lx: 0, ly: -.3, tilt: .03 },
  work: { oL: .95, oR: .95, cv: 0, mw: .13, mc: 0, mo: .2, lx: 0, ly: .05, tilt: 0 },
  look: { oL: 1, oR: 1, cv: 0, mw: .16, mc: .07, mo: 0, lx: -.8, ly: .12, tilt: .05 }   // nhìn sang trái (về phía biểu mẫu)
};
const HERO_IDLE_CYCLE = ['happy', 'wink', 'think', 'idle', 'surprised', 'happy', 'sleepy', 'idle'];

// ---------- gợi ý theo bước / ô đang điền (Analysis) ----------
const HERO_EXAMPLES = {
  ctx: 'Mid-size fashion retailer with 20 stores nationwide, about $2M revenue per year. We sell menswear and accessories and want to understand which stores and products drive profit.',
  req: 'Track revenue and profit by region and store, compare to last year, and spot products that are growing slowly so we can act early.'
};
const HERO_HINTS = {
  step0: ['Step 1 · Business Context. Tell me about your company and what you want to learn — short and specific works best.', 'happy'],
  ctx: ['Describe your business in 2–3 lines: industry, size, what you sell. The more real it is, the better the KPIs I pick.', 'think', 'ctx'],
  req: ['What decision should this dashboard help with? Name the numbers you care about and who needs them.', 'think', 'req'],
  step1: ['Step 2 · Key Metrics. Tell me who will read the dashboard, then pick KPIs and dimensions.', 'happy'],
  'sec2.1': ['Who reads this? A CFO wants a few high-level KPIs; an analyst wants detail. I adjust depth to their level and tenure.', 'look'],
  'sec2.2': ['Optional: people who see the report but do not decide from it. I note their needs without adding more KPI cards.', 'idle'],
  'sec2.3': ['Pick 4–6 KPIs — more than 6 makes a page crowded. I will flag any metric your data cannot support.', 'think'],
  'sec2.4': ['Want comparisons? YoY and Budget vs Actual are popular. Budget/Target need extra data in step 3.', 'wink'],
  'sec2.5': ['Dimensions slice your KPIs — Region, Product, Time. Choose what your audience asks about first.', 'think'],
  step2: ['Step 3 · Import Data. Upload a CSV or Excel file — I will clean column names, types and duplicates for you.', 'happy'],
  upload: ['Drop your file here. Clean headers help, but I fix the small mess: spaces, odd types, duplicates.', 'look'],
  step3: ['Step 4 · Dashboard. Pick a template, language and layout, then run!', 'happy'],
  'sec4.1': ['Pick a template: the dashboard keeps its look and I rebind your data into it.', 'think'],
  'sec4.2': ['Dashboard language sets titles and labels. English or Vietnamese — your call.', 'wink'],
  'sec4.3': ['Ask for a layout proposal and review each page before approving. I keep 4–6 KPI cards per page.', 'think'],
  'sec4.4': ['Keep the template colours, or paste 5 hex codes for your own palette.', 'wink'],
  run: ['Ready? Run this stage only, or all four. Tip: run one stage first to check the output.', 'happy']
};
const HERO_CHATTER = [
  ['Hi! Drop in a CSV or Excel file and I will turn it into a Power BI dashboard.', 'happy'],
  ['Four stages: Business Context → Key Metrics → Data → Dashboard. I will walk you through each one.', 'think'],
  ['Tip: the clearer your business question, the sharper the dashboard.', 'wink'],
  ['Click New analysis whenever you are ready. I will be right here.', 'idle'],
  ['Fun fact: I keep each page to 4–6 KPI cards so nothing feels crowded.', 'happy'],
  ['Psst… you can switch light and dark themes at the top right. I look good in both.', 'wink']
];
const HERO_TIPS = ['Need a hand? Tell me about your business first — I tailor KPIs to it.', 'Tip: 4–6 KPI cards per page keeps a dashboard readable.', 'You can run one stage at a time to check each output.', 'Clean column names make everything downstream smoother.', 'Stuck? Open Stages & SKILLs to see what each stage does.'];

let __sph = null, ORB = null;

// ============================================================ quả cầu (renderer)
function heroSphere(canvas, onReady) {
  const ctx = canvas.getContext('2d'), reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const tt = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, tt, 0], [1, tt, 0], [-1, -tt, 0], [1, -tt, 0], [0, -1, tt], [0, 1, tt], [0, -1, -tt], [0, 1, -tt], [tt, 0, -1], [tt, 0, 1], [-tt, 0, -1], [-tt, 0, 1]].map(norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < 3; s++) {
    const mid = new Map(), nf = [];
    const m = (a, b) => { const k = a < b ? a * 100000 + b : b * 100000 + a; if (!mid.has(k)) { mid.set(k, V.length); V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2])); } return mid.get(k); };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = nf;
  }
  const edgeSet = new Set(), E = [];
  for (const [a, b, c] of F) for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * 100000 + q : q * 100000 + p; if (!edgeSet.has(k)) { edgeSet.add(k); E.push([p, q]); } }
  const NV = V.length, vx = new Float32Array(NV), vy = new Float32Array(NV), vz = new Float32Array(NV);
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();
  const PART = [];
  for (let i = 0; i < 520; i++) { const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u); PART.push({ v: [r * Math.cos(a), u, r * Math.sin(a)], r: 1, s: .6 + rnd() * 1.1, ph: rnd() * 6.28, tw: 1 + rnd() * 2, halo: false }); }
  for (let i = 0; i < 170; i++) { const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u); PART.push({ v: [r * Math.cos(a), u, r * Math.sin(a)], r: 1.03 + rnd() * .2, s: .5 + rnd() * 1.3, ph: rnd() * 6.28, tw: .6 + rnd() * 1.6, halo: true }); }

  // kích thước cố định ORB_SIZE; vầng sáng nằm gọn trong canvas (bán kính 1.7R ≈ 0.49W) nên không bị cắt
  const W = ORB_SIZE, R = W * .29, CX = W / 2, CY = W / 2;
  let dpr = 1, scale = 1;
  const setBuf = () => { const want = scale < .45 ? 1 : Math.min(window.devicePixelRatio || 1, 2); if (want === dpr && canvas.width === Math.round(W * dpr)) return; dpr = want; canvas.width = Math.round(W * dpr); canvas.height = Math.round(W * dpr); };
  const setScale = (s) => { scale = s; setBuf(); };
  setBuf();

  const cur = { ...HERO_MOODS.idle }, tgt = { ...HERO_MOODS.idle };
  let ext = null, moodName = 'idle', nextMood = 3, blinkAt = 2.5, blinkT = -1, tNow = 0, tmp = false, tmpTimer = 0, talk = 0;
  const lerpTo = (dt) => { const k = 1 - Math.exp(-dt * 7); for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k; };
  const pick = () => { let n; do { n = HERO_IDLE_CYCLE[Math.floor(Math.random() * HERO_IDLE_CYCLE.length)]; } while (n === moodName); return n; };
  const applyBase = () => { if (ext) { moodName = ext; Object.assign(tgt, HERO_MOODS[ext]); } else { moodName = 'idle'; Object.assign(tgt, HERO_MOODS.idle); nextMood = tNow + 1.5; } if (reduce) { Object.assign(cur, tgt); draw(0); } };
  const setMood = (name) => { ext = name && HERO_MOODS[name] ? name : null; if (!tmp) applyBase(); };
  const react = (name, ms) => { if (!HERO_MOODS[name]) return; tmp = true; moodName = name; Object.assign(tgt, HERO_MOODS[name]); if (reduce) { Object.assign(cur, tgt); draw(0); } clearTimeout(tmpTimer); tmpTimer = setTimeout(() => { tmp = false; applyBase(); }, ms || 2500); };
  const speak = (on) => { talk = on ? 1 : 0; };   // đang gõ chữ → miệng mấp máy

  const dark = () => document.documentElement.dataset.theme === 'dark';
  function draw(dt) {
    tNow += dt;
    const D = dark();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, W);
    const r = R * (1 + Math.sin(tNow * 1.3) * .012), px1 = Math.max(1, .7 / scale);
    const ay = tNow * .16, ax = .38, cyA = Math.cos(ay), syA = Math.sin(ay), cxA = Math.cos(ax), sxA = Math.sin(ax);
    for (let i = 0; i < NV; i++) { const x = V[i][0], y = V[i][1], z = V[i][2]; const x1 = x * cyA + z * syA, z1 = -x * syA + z * cyA; vx[i] = x1; vy[i] = y * cxA - z1 * sxA; vz[i] = y * sxA + z1 * cxA; }
    const add = D ? 'lighter' : 'source-over';
    // quầng sáng lớn phía sau: tắt dần về 0 trước khi chạm mép canvas
    const hr = W * .495, halo = ctx.createRadialGradient(CX, CY, r * .9, CX, CY, hr);
    halo.addColorStop(0, D ? 'rgba(255,120,40,.26)' : 'rgba(255,140,60,.24)'); halo.addColorStop(.55, D ? 'rgba(255,110,40,.09)' : 'rgba(255,130,50,.09)'); halo.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalCompositeOperation = add; ctx.globalAlpha = .78 + .22 * Math.sin(tNow * 1.3); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(CX, CY, hr, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const body = ctx.createRadialGradient(CX - r * .32, CY - r * .38, r * .1, CX, CY, r);
    if (D) { body.addColorStop(0, '#2a1d16'); body.addColorStop(1, '#09080a'); } else { body.addColorStop(0, '#fffdf8'); body.addColorStop(1, '#ecdcc9'); }
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(CX, CY, r, 0, 6.2832); ctx.fill();
    const nc = D ? [226, 230, 242] : [74, 64, 82], oc = D ? [255, 128, 44] : [238, 110, 30];
    const mix = (t) => `${Math.round(nc[0] + (oc[0] - nc[0]) * t)},${Math.round(nc[1] + (oc[1] - nc[1]) * t)},${Math.round(nc[2] + (oc[2] - nc[2]) * t)}`;
    const boost = scale < .5 ? 1.5 : 1;   // thu nhỏ → nét lưới mảnh nên tăng độ đậm
    const sty = D ? [[mix(0), .17], [mix(.3), .27], [mix(.62), .42], [mix(1), .75], [mix(0), .05], [mix(1), .17]] : [[mix(0), .2], [mix(.3), .3], [mix(.62), .45], [mix(1), .7], [mix(0), .06], [mix(1), .16]];
    const B = [[], [], [], [], [], []];
    for (let i = 0; i < E.length; i++) { const a = E[i][0], b = E[i][1], z = (vz[a] + vz[b]) / 2, rim = 1 - Math.abs(z); if (z >= 0) B[Math.min(3, Math.floor(rim * 4.2))].push(i); else B[rim > .55 ? 5 : 4].push(i); }
    ctx.lineWidth = Math.max(.8, .9 / scale); ctx.lineCap = 'round';
    for (let g = 0; g < 6; g++) {
      if (!B[g].length) continue; ctx.beginPath();
      for (const i of B[g]) { const a = E[i][0], b = E[i][1]; ctx.moveTo(CX + vx[a] * r, CY - vy[a] * r); ctx.lineTo(CX + vx[b] * r, CY - vy[b] * r); }
      ctx.strokeStyle = `rgba(${sty[g][0]},${Math.min(1, sty[g][1] * boost)})`; ctx.stroke();
    }
    const rg = ctx.createRadialGradient(CX, CY, r * .78, CX, CY, r * 1.1);
    rg.addColorStop(0, 'rgba(255,120,40,0)'); rg.addColorStop(.62, 'rgba(255,120,40,.0)'); rg.addColorStop(.86, D ? 'rgba(255,132,48,.5)' : 'rgba(255,130,50,.38)'); rg.addColorStop(1, 'rgba(255,100,40,0)');
    ctx.globalCompositeOperation = add; ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(CX, CY, r * 1.1, 0, 6.2832); ctx.fill();
    for (let i = 0; i < PART.length; i++) {
      const p = PART[i], rr = p.halo ? p.r + Math.sin(tNow * .8 * p.tw + p.ph) * .035 : 1, x = p.v[0], y = p.v[1], z = p.v[2];
      const x1 = x * cyA + z * syA, z1 = -x * syA + z * cyA, y2 = y * cxA - z1 * sxA, z2 = y * sxA + z1 * cxA;
      const rim = 1 - Math.abs(z2), br = Math.pow(rim, p.halo ? 1.2 : 2.4) * (z2 < 0 ? .55 : 1) * (.65 + .35 * Math.sin(tNow * p.tw + p.ph));
      if (br < .04) continue;
      ctx.globalAlpha = Math.min(1, br * 1.15); ctx.fillStyle = D ? '#FF9A4A' : '#F07A22';
      ctx.beginPath(); ctx.arc(CX + x1 * r * rr, CY - y2 * r * rr, p.s * (.8 + rim * .8) * px1, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    drawFace(D, r);
  }

  function drawFace(D, r) {
    const m = cur, work = ext === 'work' && !tmp;
    let lookX = m.lx * .32 + Math.sin(tNow * .7) * .035, lookY = m.ly * .24 + Math.sin(tNow * .9 + 1) * .025;
    if (work) { lookX = Math.sin(tNow * 1.9) * .2; lookY = Math.sin(tNow * 1.1) * .03; }
    let blink = 1; if (blinkT >= 0) { const q = blinkT / .16; blink = q < 1 ? Math.abs(1 - 2 * q) * .95 + .05 : 1; }
    const ct = Math.cos(m.tilt), st = Math.sin(m.tilt);
    const proj = (lon, lat) => { const a = lon * ct - lat * st + lookX, b = lon * st + lat * ct + lookY; const c = Math.cos(b); return [CX + r * .985 * c * Math.sin(a), CY - r * .985 * Math.sin(b), c * Math.cos(a)]; };
    const ink = D ? '#FFD9AE' : '#33241E', inner = D ? '#2a130a' : '#7a3b22';
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (D) { ctx.shadowColor = 'rgba(255,140,50,.95)'; ctx.shadowBlur = 14; }
    const path = (pts, close) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); };
    const eye = (side, open) => {
      const ex = side * .44, ey = .13, rx = .125, ry = .17, cvp = Math.max(0, m.cv), cvn = Math.max(0, -m.cv), o = Math.max(.04, open * blink), N = 16;
      const ang = -side * cvn * .38, ca = Math.cos(ang), sa = Math.sin(ang), up = [], lo = [];
      for (let i = 0; i <= N; i++) {
        const x = -1 + 2 * i / N, s = Math.sqrt(Math.max(0, 1 - x * x)), U = ry * (o * (1 - cvp) + cvp * .8) * s + (cvp ? cvp * .02 : 0), L = (1 - cvp) * (-ry * o * s) + cvp * (U - .045);
        const X = x * rx, pu = [X * ca - U * sa, X * sa + U * ca], pl = [X * ca - L * sa, X * sa + L * ca];
        up.push(proj(ex + pu[0], ey + pu[1])); lo.push(proj(ex + pl[0], ey + pl[1]));
      }
      path(up.concat(lo.reverse()), true); ctx.fillStyle = ink; ctx.fill();
      if (o > .5 && cvp < .4) { const h = proj(ex - rx * .32, ey + ry * o * .35); ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(h[0], h[1], r * .02, 0, 6.2832); ctx.fill(); if (D) ctx.shadowBlur = 14; }
    };
    eye(-1, m.oL); eye(1, m.oR);
    { const pts = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; pts.push(proj(Math.cos(a) * .04, -.075 + Math.sin(a) * .03)); } path(pts, true); ctx.fillStyle = ink; ctx.globalAlpha = .9; ctx.fill(); ctx.globalAlpha = 1; }
    { let mo = m.mo; if (work) mo = .12 + .16 * Math.abs(Math.sin(tNow * 7.5)) * (Math.sin(tNow * 1.3) > -.2 ? 1 : .15);
      if (talk && !work) mo = Math.max(mo, .1 + .22 * Math.abs(Math.sin(tNow * 9)));   // đang "nói" (gõ chữ trong bong bóng)
      const w = m.mw, mlat = -.4, N = 18, up = [], lo = [];
      for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N, s = 1 - t * t, u = mlat - m.mc * s + mo * .05 * Math.pow(s, .7), l = mlat - m.mc * s - mo * .17 * Math.pow(s, .7); up.push(proj(t * w, u)); lo.push(proj(t * w, l)); }
      if (mo < .05) { path(up, false); ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, r * .034); ctx.stroke(); }
      else { path(up.concat(lo.reverse()), true); ctx.fillStyle = inner; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.8, r * .028); ctx.stroke(); } }
    ctx.restore();
  }

  let last = 0, raf = 0;
  const step = (ts) => {
    if (!canvas.isConnected) return;
    const dt = Math.min(.05, last ? (ts - last) / 1000 : .016); last = ts;
    if (!document.hidden) {
      if (!ext && !tmp && tNow >= nextMood) { moodName = pick(); Object.assign(tgt, HERO_MOODS[moodName]); nextMood = tNow + 3.2 + Math.random() * 3.2; }
      if (tNow >= blinkAt && blinkT < 0) { blinkT = 0; blinkAt = tNow + 2.2 + Math.random() * 3; }
      if (blinkT >= 0) { blinkT += dt; if (blinkT > .16) blinkT = -1; }
      lerpTo(dt); draw(dt);
    }
    raf = requestAnimationFrame(step);
  };
  if (reduce) { Object.assign(cur, HERO_MOODS.happy); Object.assign(tgt, HERO_MOODS.happy); draw(0); } else raf = requestAnimationFrame(step);
  return { setMood, react, setScale, speak };
}

// ============================================================ trợ lý: vị trí, bong bóng, sự kiện
function orbEnsure() {
  if (ORB) return ORB;
  const el = document.createElement('div'); el.className = 'orb'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'BIE assistant');
  const cv = document.createElement('canvas'); cv.className = 'orb-cv'; el.appendChild(cv); document.body.appendChild(el);
  const bub = document.createElement('div'); bub.className = 'orb-bubble'; bub.hidden = true; bub.setAttribute('role', 'status'); bub.setAttribute('aria-live', 'polite');
  bub.innerHTML = '<button type="button" class="ob-x" aria-label="Hide tip" title="Hide">×</button><div class="ob-t"></div><button type="button" class="ob-fill" hidden>Use this example</button>';
  document.body.appendChild(bub);
  ORB = { el, cv, bub, txt: bub.querySelector('.ob-t'), fill: bub.querySelector('.ob-fill'), mode: 'dock', slot: null, x: -600, y: window.innerHeight, s: .2, size: 104, hop: 1, dismissed: false, view: 'home', run: null, lastSay: 0, chat: 0, typing: 0, said: '', praised: {}, lastKey: '', lastKeyAt: 0, reduce: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  __sph = heroSphere(cv);
  const reduce = ORB.reduce;
  cv.addEventListener('click', () => { if (ORB.mode === 'home' && !ORB.slot) return; __sph.react('surprised', 900); setTimeout(() => heroSay(HERO_TIPS[Math.floor(Math.random() * HERO_TIPS.length)], 'happy'), 450); ORB.hop = 0; });
  bub.querySelector('.ob-x').onclick = () => { ORB.dismissed = true; bub.hidden = true; };
  let lt = 0;
  const tick = (ts) => {
    const dt = Math.min(.05, lt ? (ts - lt) / 1000 : .016); lt = ts;
    orbLayout(dt); orbChatter(ts);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return ORB;
}

function orbLayout(dt) {
  const O = ORB; if (!O) return;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  let tx, ty, size, home = false;
  if (O.mode === 'home' && O.slot && O.slot.isConnected) { const r = O.slot.getBoundingClientRect(); size = Math.min(r.width, ORB_SIZE); tx = r.left + (r.width - size) / 2; ty = r.top; home = true; }
  else { size = vw < 820 ? 76 : 104; tx = vw - 18 - size; ty = vh - 18 - size; }
  const k = O.reduce ? 1 : 1 - Math.exp(-dt * (home ? 14 : 8));
  O.x += (tx - O.x) * k; O.y += (ty - O.y) * k; O.size += (size - O.size) * k;
  const s = O.size / ORB_SIZE; if (Math.abs(s - O.s) > .004) { O.s = s; __sph.setScale(s); }
  if (O.hop < 1) O.hop = Math.min(1, O.hop + dt * 2.2);
  const hopY = O.reduce ? 0 : -Math.sin(O.hop * Math.PI) * (home ? 10 : 22);
  O.el.style.transform = `translate3d(${O.x.toFixed(1)}px,${(O.y + hopY).toFixed(1)}px,0) scale(${O.s.toFixed(4)})`;
  // bong bóng thoại
  const b = O.bub; if (b.hidden) return;
  const bw = b.offsetWidth, bh = b.offsetHeight;
  b.classList.toggle('home', home); b.classList.toggle('dock', !home);
  let bx, by;
  if (home) { bx = O.x + O.size * .02; by = O.y + O.size * .02; }
  else { bx = Math.max(10, O.x - bw - 6); by = O.y + O.size - bh - 10 + hopY; }
  b.style.transform = `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0)`;
  document.body.classList.toggle('orb-dock', !home);
}

/** Gõ chữ vào bong bóng (hiệu ứng đang nói chuyện). opts.fill = {sel, text} → hiện nút "Use this example". */
function heroSay(text, mood, opts) {
  const O = orbEnsure(); if (!text) return;
  opts = opts || {}; O.lastSay = performance.now(); O.said = text; O.bub.hidden = false;
  clearInterval(O.typing);
  const fill = opts.fill && document.querySelector(opts.fill.sel) && !document.querySelector(opts.fill.sel).value.trim() ? opts.fill : null;
  O.fill.hidden = true; O.fill.onclick = null;
  const done = () => { __sph.speak(false); if (fill) { O.fill.hidden = false; O.fill.onclick = () => { const t = document.querySelector(fill.sel); if (!t) return; t.value = fill.text; t.dispatchEvent(new Event('input', { bubbles: true })); O.fill.hidden = true; __sph.react('happy', 2200); heroSay('Nice — edit it to match your real situation. The more specific, the better.', 'happy'); }; } };
  if (mood) __sph.react(mood, Math.min(6000, 1800 + text.length * 28));
  if (O.reduce) { O.txt.textContent = text; done(); return; }
  let n = 0; O.txt.textContent = ''; __sph.speak(true);
  O.typing = setInterval(() => { n += 2; O.txt.textContent = text.slice(0, n); if (n >= text.length) { clearInterval(O.typing); done(); } }, 24);
}

/** Biểu cảm nền theo trạng thái ('work' | 'sad' | 'happy' | null). */
function heroMood(name) { orbEnsure(); __sph.setMood(name); }

/** Màn hình Home gọi khi dựng xong: quả cầu bay tới ô .sph của banner. */
function heroScene() { return '<div class="sph" aria-hidden="true"></div>'; }
function heroMount(root) {
  const O = orbEnsure(); O.slot = root && root.querySelector('.sph'); O.mode = O.slot ? 'home' : 'dock'; O.hop = 0; O.dismissed = false;
  document.body.classList.toggle('orb-dock', !O.slot);
}

/** Router gọi mỗi lần đổi màn hình. */
function orbRoute(v) {
  const O = orbEnsure(); O.view = v; O.dismissed = false;
  if (v !== 'home') { O.slot = null; O.mode = 'dock'; O.hop = 0; if (v !== 'analysis') { O.bub.hidden = true; } }
  else O.mode = 'home';
}

/** Gợi ý theo bước/ô đang điền ở Analysis. key: 'step0'..'step3', 'ctx', 'req', 'sec2.1', 'upload', 'run'... */
function heroHint(key) {
  const O = orbEnsure(), h = HERO_HINTS[key]; if (!h || O.view !== 'analysis') return;
  const now = performance.now(); if (key === O.lastKey && now - O.lastKeyAt < 20000) return; O.lastKey = key; O.lastKeyAt = now;
  O.dismissed = false; O.hop = 0;
  heroSay(h[0], h[1], h[2] && HERO_EXAMPLES[h[2]] ? { fill: { sel: '#' + h[2], text: HERO_EXAMPLES[h[2]] } } : null);
}

/** Theo dõi các chặng của lần chạy: bắt đầu → ngạc nhiên rồi làm việc; xong → vui; lỗi → buồn. */
function heroRunUpdate(r) {
  const O = orbEnsure();
  if (!r) { O.run = null; heroMood(null); return; }
  const names = (typeof META !== 'undefined' && META.stages) ? META.stages.map((s) => s.name) : ['Business Context', 'Key Metrics', 'Data (ETL)', 'Dashboard (PBIP)'];
  const verb = ['reading your context and requirements', 'choosing KPIs that fit your data', 'cleaning and modelling your data', 'building your dashboard pages'];
  const st = r.stages.map((s) => s.status);
  heroMood(r.running ? 'work' : r.status === 'error' ? 'sad' : r.status === 'done' ? 'happy' : null);
  const first = !O.run || O.run.id !== r.id, prev = first ? null : O.run.st; O.run = { id: r.id, st };
  const say = (t, m) => { O.dismissed = false; heroSay(t, m); };
  if (first) {
    const i = st.indexOf('running'), e = st.indexOf('error');
    if (i >= 0) say(`Stage ${i + 1} · ${names[i]} — ${verb[i]}…`, 'work');
    else if (e >= 0) say(`Stage ${e + 1} hit a snag. Click the failed step for details, then retry.`, 'sad');
    else if (r.status === 'done') say('That run finished — all 4 stages done. Open Results to see the output.', 'happy');
    return;
  }
  for (let i = 0; i < st.length; i++) {
    if (st[i] === prev[i]) continue;
    if (st[i] === 'running') { __sph.react('surprised', 900); setTimeout(() => say(`Stage ${i + 1} · ${names[i]} — ${verb[i]}…`, null), 500); }
    else if (st[i] === 'done') say(i === 3 ? 'All done! Your Power BI project is ready — open Results to grab it.' : `${names[i]} done ✓ ${st[i + 1] === 'pending' ? 'Ready for the next stage whenever you are.' : 'Moving on…'}`, 'happy');
    else if (st[i] === 'error') say(`Stage ${i + 1} hit a snag. Click the failed step for details, then retry.`, 'sad');
  }
}

/** Trang chủ rảnh: thỉnh thoảng nói chuyện. */
function orbChatter(ts) {
  const O = ORB; if (!O) return;
  if (O.mode !== 'home' || !O.slot || document.hidden) return;
  const running = O.run && O.run.st.includes('running'); if (running) return;
  const quiet = ts - O.lastSay;
  if ((O.lastSay === 0 && ts > 1800) || quiet > 13000) {
    if (O.dismissed && O.lastSay !== 0) return;
    let n = '';
    try { n = (localStorage.getItem('bie-user') || '').split(' ')[0]; } catch (e) {}
    const c = O.chat++ === 0 ? [`Hi${n ? ' ' + n : ''}! I am BIE. Drop in a CSV or Excel file and I will turn it into a Power BI dashboard.`, 'happy'] : HERO_CHATTER[(O.chat - 1) % HERO_CHATTER.length];
    heroSay(c[0], c[1]);
  }
}

// ---------- gợi ý theo ô người dùng đang chạm tới (Analysis) ----------
document.addEventListener('focusin', (e) => {
  if (!ORB || ORB.view !== 'analysis') return;
  const t = e.target; if (!t.closest || !t.closest('#view')) return;
  if (t.id === 'ctx') return heroHint('ctx');
  if (t.id === 'req') return heroHint('req');
  if (t.closest('#runbar')) return heroHint('run');
  const sec = t.closest('.sec'), n = sec && sec.querySelector('.sec-n');
  if (n && HERO_HINTS['sec' + n.textContent.trim()]) return heroHint('sec' + n.textContent.trim());
  if (t.closest('.drop') && typeof A !== 'undefined' && A.step === 2) return heroHint('upload');
});
document.addEventListener('click', (e) => {
  if (!ORB || ORB.view !== 'analysis') return;
  const sec = e.target.closest && e.target.closest('.sec'), n = sec && sec.querySelector('.sec-n');
  if (n && HERO_HINTS['sec' + n.textContent.trim()]) heroHint('sec' + n.textContent.trim());
  else if (e.target.closest && e.target.closest('.drop') && typeof A !== 'undefined' && A.step === 2) heroHint('upload');
});
document.addEventListener('input', (e) => {
  if (!ORB || ORB.view !== 'analysis') return;
  const t = e.target; if (t.id !== 'ctx' && t.id !== 'req') return;
  clearTimeout(ORB['pt' + t.id]);
  ORB['pt' + t.id] = setTimeout(() => { if (t.value.trim().length > 70 && !ORB.praised[t.id]) { ORB.praised[t.id] = 1; ORB.dismissed = false; heroSay(t.id === 'ctx' ? 'Great detail — that helps me pick KPIs that fit your business.' : 'Clear goal! Next, tell me who will read the dashboard.', 'happy'); } }, 1600);
});
