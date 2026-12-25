/* Quả cầu BIE vẽ bằng canvas 2D — bản DỰ PHÒNG khi máy không có WebGL (bản chính: hero3d.js).
   Chỉ lo phần vẽ; biểu cảm, chớp mắt, hướng nhìn do hero.js tính và truyền vào draw(f). */
export function createSphere(canvas, { size }) {
  const ctx = canvas.getContext('2d');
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
  const W = size, R = W * .29, CX = W / 2, CY = W / 2;
  let dpr = 1, scale = 1, tNow = 0;
  const setBuf = () => { const want = scale < .45 ? 1 : Math.min(window.devicePixelRatio || 1, 2); if (want === dpr && canvas.width === Math.round(W * dpr)) return; dpr = want; canvas.width = Math.round(W * dpr); canvas.height = Math.round(W * dpr); };
  const setScale = (s) => { scale = s; setBuf(); };
  setBuf();

  const dark = () => document.documentElement.dataset.theme === 'dark';
  function draw(f) {
    tNow = f.t;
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
    drawFace(D, r, f);
  }

  function drawFace(D, r, f) {
    const m = f.m, blink = f.blink, lookX = f.lookX, lookY = f.lookY;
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
    { const mo = f.mouth;
      const w = m.mw, mlat = -.4, N = 18, up = [], lo = [];
      for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N, s = 1 - t * t, u = mlat - m.mc * s + mo * .05 * Math.pow(s, .7), l = mlat - m.mc * s - mo * .17 * Math.pow(s, .7); up.push(proj(t * w, u)); lo.push(proj(t * w, l)); }
      if (mo < .05) { path(up, false); ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, r * .034); ctx.stroke(); }
      else { path(up.concat(lo.reverse()), true); ctx.fillStyle = inner; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.8, r * .028); ctx.stroke(); } }
    ctx.restore();
  }

  return { setScale, draw };
}
