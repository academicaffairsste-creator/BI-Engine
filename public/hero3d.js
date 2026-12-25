/* Quả cầu BIE vẽ bằng Three.js (WebGL). Chỉ lo phần vẽ: biểu cảm, chớp mắt, hướng nhìn do hero.js tính và truyền vào draw(f).
   Các lớp: quầng sáng → lõi có dòng plasma → lưới geodesic gợn sóng → hạt sáng → mặt 3D bám theo mặt cầu → vệ tinh (hai đốm sáng có đuôi sao chổi).
   Tương tác: bấm → sóng lan từ đúng chỗ bấm + tia sáng bắn ra; kéo chuột → xoay quả cầu (có quán tính). */
import * as THREE from '/vendor/three/three.module.min.js';

THREE.ColorManagement.enabled = false;   // mọi màu là sRGB, shader ghi thẳng ra màn hình

const TAU = Math.PI * 2;
const NR = 3;   // số gợn sóng đồng thời
const FOV = 32.5, DIST = 6;   // quả cầu bán kính 1 chiếm 0.29 cạnh canvas (chừa chỗ cho quầng sáng và vệ tinh)

// Bảng màu + nhịp theo tâm trạng: hot = màu chính; spin = tốc độ xoay; wave = độ gợn; glow = độ sáng
const TONE = {
  base: { hot: [1, .46, .14], spin: 1, wave: 1, glow: 1 },
  happy: { hot: [1, .5, .16], spin: 1.5, wave: 1.25, glow: 1.18 },
  think: { hot: [1, .62, .3], spin: .7, wave: .8, glow: .95 },
  surprised: { hot: [1, .7, .34], spin: 2.2, wave: 2.3, glow: 1.35 },
  sleepy: { hot: [.86, .42, .22], spin: .35, wave: .55, glow: .62 },
  sad: { hot: [.42, .56, .82], spin: .4, wave: .5, glow: .7 },
  work: { hot: [1, .48, .13], spin: 3, wave: 1.5, glow: 1.25 }
};

// Biến dạng bề mặt dùng chung cho lõi, lưới và hạt (cùng công thức nên các lớp luôn khít nhau)
const DISP = /* glsl */`
uniform float uT, uWave, uTalk;
uniform vec4 uRip[${NR}];
float disp(vec3 p) {
  float d = .0085 * uWave * (sin(p.x * 3.1 + uT * 1.3) + sin(p.y * 4.3 - uT * 1.05 + p.z * 2.) + sin(p.z * 3.7 + uT * .9 + p.x * 1.7));
  d += uTalk * .012 * sin(p.y * 9. - uT * 15.);
  for (int i = 0; i < ${NR}; i++) {
    float age = uRip[i].w; if (age > 2.5) continue;
    float a = acos(clamp(dot(p, uRip[i].xyz), -1., 1.)), x = (a - age * 2.1) * 4.5;
    d += .09 * exp(-x * x) * cos(x * 1.6) * exp(-age * 1.5);
  }
  return d;
}`;

export function createSphere(canvas, { size, lite }) {
  const probe = document.createElement('canvas').getContext('webgl2');   // thử trên canvas khác để canvas chính còn dùng được cho bản 2D
  if (!probe) throw new Error('không có WebGL2');
  const lose = probe.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 20); cam.position.z = DIST;
  const head = new THREE.Group(), globe = new THREE.Group(); scene.add(head); head.add(globe);

  const rip = Array.from({ length: NR }, () => new THREE.Vector4(0, 0, 1, 9));
  const U = { uT: { value: 0 }, uWave: { value: 1 }, uTalk: { value: 0 }, uRip: { value: rip }, uHot: { value: new THREE.Vector3(...TONE.base.hot) }, uGlow: { value: 1 }, uDark: { value: 1 }, uPx: { value: 1 }, uBold: { value: 1 } };
  const themed = [];   // vật liệu phát sáng: nền tối cộng sáng, nền sáng hòa trộn thường
  const mat = (vertexShader, fragmentShader, o = {}) => {
    const { uniforms, glow, ...rest } = o;
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...rest });
    if (glow) themed.push(m); return m;
  };
  const add = (parent, obj, order) => { obj.renderOrder = order; obj.frustumCulled = false; parent.add(obj); return obj; };

  // ---------------- quầng sáng phía sau
  const PLANE = new THREE.PlaneGeometry(2, 2);
  const halo = add(scene, new THREE.Mesh(PLANE, mat('varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', /* glsl */`
    varying vec2 vP; uniform float uT, uGlow, uDark; uniform vec3 uHot;
    void main() {
      float r = length(vP) * 1.7, a = atan(vP.y, vP.x);
      float flare = 1. + .22 * sin(a * 5. + uT * .7) * sin(a * 3. - uT * .45);
      float g = exp(-max(r - .92, 0.) * 4.2 / flare) * smoothstep(1.7, 1.2, r);
      gl_FragColor = vec4(uHot, g * mix(.3, .42, uDark) * uGlow * (.86 + .14 * sin(uT * 1.3)));
    }`, { glow: true, depthTest: false })), 0);
  halo.scale.setScalar(1.7);

  // ---------------- lõi: quả cầu có dòng plasma chảy bên trong, viền phát sáng
  const VS_BODY = DISP + /* glsl */`
    varying vec3 vP, vN, vV;
    void main() { vP = normalize(position); vec4 mv = modelViewMatrix * vec4(vP * (.985 + disp(vP)), 1.); vN = normalize(normalMatrix * vP); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
  add(globe, new THREE.Mesh(new THREE.IcosahedronGeometry(1, lite ? 16 : 28), mat(VS_BODY, /* glsl */`
    varying vec3 vP, vN, vV; uniform float uT, uGlow, uDark; uniform vec3 uHot;
    float flow(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { p += a * 1.6 * sin(p.yzx * 1.9 + uT * (.22 + .07 * float(i))); v += a * sin(p.x + p.y * 1.3 - p.z); p *= 1.55; a *= .55; } return v; }
    void main() {
      float f = 1. - max(dot(normalize(vN), normalize(vV)), 0.), rim = pow(f, 3.2);
      float light = max(dot(normalize(vN), normalize(vec3(-.45, .6, .65))), 0.);
      float fl = smoothstep(.12, .95, flow(vP * 2.1));
      vec3 dk = mix(vec3(.035, .03, .042), vec3(.17, .105, .075), light * .8) + uHot * (fl * .2 + rim * .75) * uGlow;
      vec3 lt = mix(vec3(.9, .82, .74), vec3(1., .99, .965), light) * (1. - fl * .05) + (uHot - .75) * fl * .12;
      lt = mix(lt, uHot * .98, rim * .62);
      gl_FragColor = vec4(mix(lt, dk, uDark), 1.);
    }`, { depthWrite: true })), 1);

  // ---------------- lưới geodesic: mặt trước đậm, mặt sau mờ (nhìn xuyên thấy chiều sâu), các dải năng lượng chạy dọc lưới
  const wire = (detail, back) => {
    const g = new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1, detail));
    return add(globe, new THREE.LineSegments(g, mat(DISP + /* glsl */`
      varying vec3 vP; varying float vF;
      void main() { vP = normalize(position); vec4 mv = modelViewMatrix * vec4(vP * (1.004 + disp(vP)), 1.); vF = dot(normalize(normalMatrix * vP), normalize(-mv.xyz)); gl_Position = projectionMatrix * mv; }`, /* glsl */`
      varying vec3 vP; varying float vF; uniform float uT, uGlow, uDark, uBold; uniform vec3 uHot;
      void main() {
        ${back ? 'if (vF > 0.) discard;' : 'if (vF < 0.) discard;'}
        float rim = 1. - abs(vF);
        float pulse = pow(.5 + .5 * sin(vP.y * 5. + vP.x * 2.2 - uT * 1.7), 14.) + pow(.5 + .5 * sin(vP.z * 4. - vP.x * 3. + uT * 1.15), 18.);
        vec3 cool = mix(vec3(.29, .25, .32), vec3(.88, .9, .95), uDark);
        vec3 c = mix(cool, uHot, clamp(rim * 1.05 + pulse * .9, 0., 1.));
        float a = ${back ? '.05 + .12 * rim' : '.14 + .36 * rim * rim + .4 * pulse'};
        gl_FragColor = vec4(c, min(1., a * uBold) * mix(1.15, uGlow, uDark));
      }`, { glow: true, depthTest: !back })), back ? 2 : 3);
  };
  const fine = [wire(7, false), wire(7, true)], coarse = [wire(3, false)];   // bản thu nhỏ ở góc màn hình dùng lưới thưa cho rõ nét

  // ---------------- hạt sáng: bám mặt cầu + lơ lửng xoáy quanh
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();
  const onSphere = () => { const u = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a)]; };
  const points = (n, fill, vs, order, parent, o) => {
    const pos = new Float32Array(n * 3), aux = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const [p, a] = fill(i, n); pos.set(p, i * 3); aux.set(a, i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4));
    return add(parent, new THREE.Points(g, mat(DISP + 'attribute vec4 aux; uniform float uPx, uBold; varying float vA;' + vs, /* glsl */`
      varying float vA; uniform vec3 uHot; uniform float uDark, uGlow;
      void main() { float d = length(gl_PointCoord - .5) * 2.; float core = smoothstep(1., .1, d); if (vA * core < .01) discard; gl_FragColor = vec4(mix(uHot * .95, mix(uHot, vec3(1., .93, .8), core * core * .7), uDark), min(1., vA) * core * mix(1., uGlow, uDark)); }`, { glow: true, ...o })), order);
  };
  const dust = lite ? .45 : 1;
  // aux = [bán kính, cỡ, pha, nhịp]
  points(Math.round(560 * dust), () => [onSphere(), [1, 1.6 + rnd() * 2.6, rnd() * TAU, 1 + rnd() * 2]], /* glsl */`
    void main() { vec3 p = normalize(position); vec4 mv = modelViewMatrix * vec4(p * (1.012 + disp(p)), 1.); float f = dot(normalize(normalMatrix * p), normalize(-mv.xyz)), rim = 1. - abs(f);
      vA = f < -.1 ? 0. : (.08 + pow(rim, 2.) * 1.1) * (.55 + .45 * sin(uT * aux.w + aux.z)); gl_PointSize = aux.y * (1. + rim) * uPx * uBold; gl_Position = projectionMatrix * mv; }`, 4, globe);
  points(Math.round(260 * dust), () => [onSphere(), [1.06 + Math.pow(rnd(), 2) * .42, 1.4 + rnd() * 3, rnd() * TAU, .5 + rnd() * 1.4]], /* glsl */`
    void main() { vec3 p = normalize(position); float a = uT * .16 * aux.w + sin(uT * .3 + aux.z) * .2, c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; p.y += .04 * sin(uT * aux.w + aux.z);
      vec4 mv = modelViewMatrix * vec4(p * (aux.x + .05 * sin(uT * .8 * aux.w + aux.z)), 1.);
      vA = (.35 + .5 * sin(uT * 1.6 * aux.w + aux.z)) * smoothstep(1.55, 1.1, aux.x); gl_PointSize = aux.y * uPx * uBold * (DISTZ / -mv.z); gl_Position = projectionMatrix * mv; }`.replace('DISTZ', DIST.toFixed(1)), 5, head);

  // ---------------- tia sáng bắn ra khi vui / được bấm
  const uBurst = { value: 9 }, uAmp = { value: 1 };
  points(lite ? 50 : 110, () => [onSphere(), [.35 + rnd() * .65, 2.5 + rnd() * 4, rnd() * TAU, 1 + rnd()]], /* glsl */`
    uniform float uBurst, uAmp;
    void main() { vec3 p = normalize(position); float e = 1. - exp(-uBurst * 3.2); p = p * (1. + aux.x * .62 * e * uAmp) + vec3(0., -.12 * uBurst * uBurst, 0.);
      vec4 mv = modelViewMatrix * vec4(p, 1.); vA = uBurst > 1.8 ? 0. : (1. - uBurst / 1.8) * (.6 + .4 * sin(uBurst * 22. + aux.z)) * smoothstep(1.7, 1.45, length(mv.xy)); gl_PointSize = aux.y * uPx * uBold * (1. - uBurst * .4); gl_Position = projectionMatrix * mv; }`, 6, scene, { uniforms: { uBurst, uAmp } });

  // ---------------- mặt: hình học dựng lại mỗi khung hình trên mặt cầu, nên cong theo quả cầu khi quay đầu
  const face = new THREE.Group(); head.add(face);
  const RF = 1.045;
  const on = (lon, lat, out = [0, 0, 0], r = RF) => { const c = Math.cos(lat); out[0] = r * c * Math.sin(lon); out[1] = r * Math.sin(lat); out[2] = r * c * Math.cos(lon); return out; };
  const flat = (order, frag, uniforms) => mat('varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'varying vec2 vU; uniform vec3 uHot; uniform float uDark, uGlow, uT;' + frag, { uniforms, depthTest: false, side: THREE.DoubleSide });
  const strip = (n, material, order) => {   // dải tam giác nối 2 đường (trên / dưới), n đoạn
    const g = new THREE.BufferGeometry(), pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), ix = [];
    for (let i = 0; i <= n; i++) { uv.set([i / n, 1, i / n, 0], i * 4); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    const mesh = add(face, new THREE.Mesh(g, material), order), v = [0, 0, 0];
    mesh.put = (i, a, b) => { on(a[0], a[1], v); pos.set(v, i * 6); on(b[0], b[1], v); pos.set(v, i * 6 + 3); };
    mesh.done = () => { g.attributes.position.needsUpdate = true; };
    return mesh;
  };
  const inkF = 'void main(){ vec3 d = mix(vec3(1., .74, .46), vec3(1., .93, .8), vU.y), l = mix(vec3(.16, .1, .08), vec3(.27, .18, .15), vU.y); gl_FragColor = vec4(mix(l, d, uDark), 1.); }';
  const blob = (frag, order) => { const uA = { value: 0 }, m = flat(order, 'uniform float uA; ' + frag, { uA }); const me = add(face, new THREE.Mesh(PLANE, m), order); me.uA = uA; me.at = (lon, lat, sx, sy) => { const p = on(lon, lat); me.position.set(...p); me.lookAt(p[0] * 2, p[1] * 2, p[2] * 2); me.scale.set(sx, sy, 1); }; return me; };
  const SOFT = 'float d = length(vU - .5) * 2.; float g = pow(max(0., 1. - d), 2.);';
  const EN = 22, eyes = [-1, 1].map((side) => ({
    side,
    aura: blob(`void main(){ ${SOFT} gl_FragColor = vec4(uHot, g * uA * uDark); }`, 7),
    ink: strip(EN, flat(8, inkF), 8),
    shine: blob('void main(){ float d = length(vU - .5) * 2.; gl_FragColor = vec4(1., 1., 1., smoothstep(1., .75, d) * uA); }', 9),
    cheek: blob(`void main(){ ${SOFT} gl_FragColor = vec4(mix(vec3(.95, .45, .38), vec3(1., .38, .26), uDark), g * uA); }`, 7)
  }));
  const nose = blob('void main(){ float d = length(vU - .5) * 2.; vec3 c = mix(vec3(.2, .13, .11), vec3(1., .85, .68), uDark); gl_FragColor = vec4(c, smoothstep(1., .8, d) * .92); }', 8);
  const MN = 26, mouthAura = blob(`void main(){ ${SOFT} gl_FragColor = vec4(uHot, g * uA * uDark); }`, 7);
  const mouthIn = strip(MN, flat(8, 'void main(){ vec3 d = mix(vec3(.72, .2, .1), vec3(.16, .06, .04), smoothstep(0., .75, vU.y)), l = mix(vec3(.78, .32, .24), vec3(.36, .15, .11), smoothstep(0., .75, vU.y)); gl_FragColor = vec4(mix(l, d, uDark), 1.); }'), 8);
  const lips = [strip(MN, flat(9, inkF), 9), strip(MN, flat(9, inkF), 9)];

  function drawFace(f) {
    const m = f.m, ct = Math.cos(m.tilt), st = Math.sin(m.tilt);
    const P = (x, y) => [x * ct - y * st + f.lookX, x * st + y * ct + f.lookY];
    for (const e of eyes) {
      const ex = e.side * .44, ey = .13, rx = .125, ry = .17, cvp = Math.max(0, m.cv), cvn = Math.max(0, -m.cv), o = Math.max(.05, (e.side < 0 ? m.oL : m.oR) * f.blink);
      const ang = -e.side * cvn * .38, ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i <= EN; i++) {
        const x = -Math.cos(Math.PI * i / EN), s = Math.sqrt(Math.max(0, 1 - x * x)), X = x * rx * (1 + cvp * .12);   // bước cos: hai đầu mắt tròn mịn
        const up = ry * (o * (1 - cvp) + cvp * .8 * (.35 + .65 * f.blink)) * s, lo = (1 - cvp) * (-ry * o * s) + cvp * (up - .055 * Math.sqrt(s));
        e.ink.put(i, P(ex + X * ca - up * sa, ey + X * sa + up * ca), P(ex + X * ca - lo * sa, ey + X * sa + lo * ca));
      }
      e.ink.done();
      const c = P(ex, ey); e.aura.at(c[0], c[1], .34, .38); e.aura.uA.value = .55 * Math.min(1, .35 + o * .6);
      const h = P(ex - rx * .32, ey + ry * o * .38); e.shine.at(h[0], h[1], .03, .036); e.shine.uA.value = o > .5 ? .95 * Math.max(0, 1 - cvp * 2.4) : 0;
      const k = P(ex * 1.32, ey - .27); e.cheek.at(k[0], k[1], .17, .12); e.cheek.uA.value = Math.max(0, cvp * .75);
    }
    const n = P(0, -.075); nose.at(n[0], n[1], .04, .03);
    const mo = f.mouth, w = m.mw, y0 = -.4, open = Math.min(1, mo / .05), th = .017;
    const up = [], lo = [];
    for (let i = 0; i <= MN; i++) { const t = -Math.cos(Math.PI * i / MN), s = Math.max(0, 1 - t * t), q = Math.pow(s, .7), y = y0 - m.mc * s; up.push([t * w, y + mo * .05 * q]); lo.push([t * w, y - mo * .17 * q]); }
    for (let i = 0; i <= MN; i++) mouthIn.put(i, P(...up[i]), P(...lo[i]));
    mouthIn.visible = mo > .03; mouthIn.done();
    [up, lo].forEach((L, k) => {
      for (let i = 0; i <= MN; i++) {
        const a = L[Math.max(0, i - 1)], b = L[Math.min(MN, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = Math.max(0, Math.sin(Math.PI * i / MN)), e = th * Math.min(1, .25 + Math.pow(s, .5)) * (k ? open : 1);
        lips[k].put(i, P(L[i][0] - dy / l * e, L[i][1] + dx / l * e), P(L[i][0] + dy / l * e, L[i][1] - dx / l * e));
      }
      lips[k].visible = !k || mo > .03; lips[k].done();
    });
    const c = P(0, y0 - m.mc * .6); mouthAura.at(c[0], c[1], w * 1.5 + .1, .24); mouthAura.uA.value = .42;
  }

  // ---------------- vệ tinh: 2 quỹ đạo có đuôi sao chổi (vòng ra trước ở dưới cằm để không che mặt, rồi khuất sau quả cầu)
  const orbits = (lite ? [[1.42, .28, .62, .8, 0]] : [[1.42, .28, .62, .8, 0], [1.56, -.38, .74, -.55, 2.4]]).map(([r, tz, tx, speed, ph]) => {
    const g = new THREE.Group(); g.rotation.set(tx, 0, tz); scene.add(g);
    const uHead = { value: ph };
    points(lite ? 320 : 640, (i, n) => { const a = i / n * TAU; return [[Math.cos(a) * r, 0, Math.sin(a) * r], [a, 1, Math.sign(speed), 0]]; }, /* glsl */`
      uniform float uHead;
      void main() { float tail = fract((uHead - aux.x) * aux.z / 6.28318); vec4 mv = modelViewMatrix * vec4(position, 1.); float k = exp(-tail * 7.); vA = .035 + k * .6; gl_PointSize = (1.2 + 4.2 * k) * uPx * uBold * (${DIST.toFixed(1)} / -mv.z); gl_Position = projectionMatrix * mv; }`, 10, g, { uniforms: { uHead } });
    // đầu sao chổi: nhân sáng + quầng mềm (aux = [độ đậm, cỡ, pha, 0])
    const orb = points(2, (i) => [[0, 0, 0], i ? [1, 13, ph, 0] : [.34, 46, ph, 0]], /* glsl */`
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vA = aux.x * (.88 + .12 * sin(uT * 2.4 + aux.z)); gl_PointSize = aux.y * uPx * (uBold * .5 + .5) * (${DIST.toFixed(1)} / -mv.z); gl_Position = projectionMatrix * mv; }`, 11, g);
    return { g, r, speed, uHead, orb };
  });

  // ---------------- tương tác
  let pr = 0, scale = 1, bigDpr = 0, small = null, theme = null, vel = 0, velX = 0, moved = 0, dragging = false, lx = 0, ly = 0, ri = 0, squash = 0, squashV = 0;
  const tone = { hot: TONE.base.hot.slice(), spin: 1, wave: 1, glow: 1 }, ray = new THREE.Raycaster(), ball = new THREE.Sphere(new THREE.Vector3(), 1), hit = new THREE.Vector3();
  const burst = (amp) => { uBurst.value = 0; uAmp.value = amp; squashV -= 2.2 * amp; };
  const poke = (e) => {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
    if (!ray.ray.intersectSphere(ball, hit)) hit.set(0, 0, 1);
    globe.worldToLocal(hit).normalize(); rip[ri].set(hit.x, hit.y, hit.z, 0); ri = (ri + 1) % NR;
  };
  canvas.addEventListener('pointerdown', (e) => { if (e.button || e.pointerType !== 'mouse') { moved = 0; return; } dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!dragging) return; const dx = e.clientX - lx, dy = e.clientY - ly, k = 3 / canvas.getBoundingClientRect().width; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy); globe.rotation.y += dx * k; vel = dx * k * 60; velX = dy * k * 60; });
  const drop = () => { dragging = false; }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

  const setScale = (s) => {
    scale = s; const sm = s < .45, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (sm === small && dpr === bigDpr) return; small = sm; bigDpr = dpr;
    pr = sm ? Math.min(1, .5 * dpr) : lite ? 1 : dpr;   // thu nhỏ ở góc: vẽ ít điểm ảnh hơn hẳn
    renderer.setPixelRatio(pr); renderer.setSize(size, size, false);
    U.uPx.value = pr; U.uBold.value = sm ? 2 : 1;
    fine.forEach((x) => (x.visible = !sm)); coarse.forEach((x) => (x.visible = sm));
  };
  setScale(1);

  function draw(f) {
    const dt = f.dt, D = document.documentElement.dataset.theme === 'dark';
    if (D !== theme) { theme = D; U.uDark.value = D ? 1 : 0; for (const m of themed) m.blending = D ? THREE.AdditiveBlending : THREE.NormalBlending; }
    const T = f.work ? TONE.work : TONE[f.mood] || TONE.base, k = dt ? 1 - Math.exp(-dt * 3) : 1;
    for (let i = 0; i < 3; i++) tone.hot[i] += (T.hot[i] - tone.hot[i]) * k;
    for (const p of ['spin', 'wave', 'glow']) tone[p] += (T[p] - tone[p]) * k;
    U.uHot.value.set(...tone.hot); U.uWave.value = tone.wave; U.uGlow.value = tone.glow; U.uT.value = f.t;
    U.uTalk.value += ((f.talk ? 1 : 0) - U.uTalk.value) * (1 - Math.exp(-dt * 8));
    for (const r of rip) r.w += dt; uBurst.value += dt;

    if (!dragging) { globe.rotation.y += (.16 * tone.spin + vel) * dt; vel *= Math.exp(-dt * 1.8); }
    velX *= Math.exp(-dt * 2.5); globe.rotation.x += (.34 + f.lookY * -.5 + velX * .25 - globe.rotation.x) * (dt ? 1 - Math.exp(-dt * 4) : 1);
    // co giãn đàn hồi (lò xo) + nhịp thở
    squashV += (-squash * 130 - squashV * 9) * dt; squash += squashV * dt;
    const br = 1 + Math.sin(f.t * 1.3) * .012; head.scale.set(br * (1 - squash * .5), br * (1 + squash), br * (1 - squash * .5));

    drawFace(f);
    for (const o of orbits) { const a = o.uHead.value += o.speed * (.6 + .4 * tone.spin) * dt; o.orb.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); }
    renderer.render(scene, cam);
  }
  return { setScale, draw, burst, poke, dragged: () => moved > 6 };
}
