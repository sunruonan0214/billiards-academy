/* 画布渲染（俯视 / 立体两种投影）
 *
 * 立体视图 = 透视相机 + 画家算法：
 *  - 球台（台呢、木框、袋洞、远端库边）画进一张离线底图，只有相机 / 球台 / 台呢颜色变化时才重绘；
 *  - 每帧：底图 → 台面上的辅助线与轨迹 → 球与"近端库边"按离相机的远近排序绘制 → 球杆。
 *  近端库边排在球之后，是为了让贴着近端库边的球下半部分被库边挡住（立体感的关键）。
 * 俯视视图沿用同样的代码路径，只是投影退化为正交、竖直面投影成线。
 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, C = BA.CONFIG, T = BA.Table, Cam = BA.Camera;
  const Rd = BA.Render = {};
  const DEG = Math.PI / 180, TAU = Math.PI * 2;
  // 光照方向（世界坐标，指向光源）：近端左上方
  const LIGHT = (() => { const x = -0.3, y = -0.5, z = 0.81, l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; })();

  let canvas, ctx, cw = 800, ch = 600, dpr = 1;
  let staticCv = null, staticDirty = true, nearPieces = [];
  let cloth = '', clothDark = '', clothDeep = '', clothLight = '';
  let noise = null, G = null;

  // ------------------------------------------------------------ 对外基础接口
  Rd.init = function (el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    Rd.resize();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => Rd.resize()).observe(canvas.parentElement);
  };
  Rd.resize = function () {
    if (!canvas) return;
    const wrap = canvas.parentElement;
    if (!wrap) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cs = getComputedStyle(wrap);
    cw = Math.max(1, wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    ch = Math.max(1, wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
    // 手机地址栏收起、旋转时会连续收到 resize，重复赋值会清空正在显示的画面。
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    Cam.update(cw, ch);
    staticDirty = true;
  };
  /** 相机、球台尺寸、台呢颜色变化后调用，下一帧重画底图 */
  Rd.invalidate = () => { staticDirty = true; };
  Rd.toWorld = (sx, sy) => Cam.toWorld(sx, sy);
  Rd.toScreen = (x, y) => Cam.pt(x, y, 0);
  Rd.px = m => m * Cam.pxPerM();               // 台面中心处：米 → 像素
  Rd.ballPx = () => T.R * Cam.pxPerM();
  Rd.context = () => ctx;
  Rd.dpr = () => dpr;
  Rd.width = () => cw;
  Rd.height = () => ch;

  // ------------------------------------------------------------ 几何小工具
  const pt = (x, y, z) => Cam.pt(x, y, z);
  function trace(pts, z) {
    for (let i = 0; i < pts.length; i++) {
      const s = pt(pts[i].x, pts[i].y, z);
      if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
    }
  }
  function circlePts(cx, cy, r, n) {
    n = n || 40;
    const a = [];
    for (let i = 0; i < n; i++) { const t = i / n * TAU; a.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r }); }
    return a;
  }
  function rectPts(x0, y0, x1, y1) { return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]; }
  function roundedPts(x0, y0, x1, y1, r) {
    const a = [], n = 7;
    const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const t = a0 + i / n * Math.PI / 2; a.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r }); } };
    corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
    return a;
  }
  // 形状集合（circle / rect / poly）作为子路径
  function shapesPath(shapes, z) {
    for (const h of shapes) {
      if (h.type === 'circle') trace(circlePts(h.x, h.y, h.r, 40), z);
      else if (h.type === 'rect') trace(rectPts(h.x0, h.y0, h.x1, h.y1), z);
      else trace(h.pts, z);
      ctx.closePath();
    }
  }
  function fillShapes(outer, holes, z, style, rule) {
    ctx.beginPath();
    if (outer) trace(outer, z);
    if (holes) shapesPath(holes, z);
    ctx.fillStyle = style;
    ctx.fill(rule || 'evenodd');
  }
  // 台面上的圆盘（投影后是椭圆）
  function groundDisc(x, y, r, style, z) {
    z = z || 0;
    const c = pt(x, y, z), s0 = pt(x + r, y, z);
    const rad = Math.max(2, Math.hypot(s0.x - c.x, s0.y - c.y) * 1.08);
    ctx.beginPath(); trace(circlePts(x, y, r, 32), z);
    if (typeof style === 'function') style = style(c, rad);
    ctx.fillStyle = style; ctx.fill();
  }
  function groundRing(x, y, r, color, width, dash, z) {
    ctx.save();
    ctx.beginPath(); trace(circlePts(x, y, r, 40), z || 0.004);
    ctx.setLineDash(dash || []); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    ctx.restore();
  }
  function groundLine(x0, y0, x1, y1, color, width, dash, glow, z) {
    const a = pt(x0, y0, z || 0.004), b = pt(x1, y1, z || 0.004);
    ctx.save();
    ctx.setLineDash(dash || []); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 4; }
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  }
  function groundPolyline(points, color, width, dash, glow, z) {
    if (!points || points.length < 2) return;
    ctx.save();
    ctx.setLineDash(dash || []); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 3; }
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) { const s = pt(points[i][0], points[i][1], z || 0.004); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }
    ctx.stroke();
    ctx.restore();
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  // ------------------------------------------------------------ 球台三维几何
  // 六段库边：每段给出库边两端（袋口处）的斜面信息、库边分块、木框内侧开口
  function geom() {
    if (G && G.version === T.version) return G;
    const CW = C.table.cushion, RW = C.table.rail, cs = T.cs, W = T.W, H = T.H;
    // 每段库边：两端鼻线端点、朝台外方向、两端所在的袋口及斜面序号
    const pk = id => T.pocket(id);
    const xe = pk('bl').tips[0].x;            // 角袋处库边末端到角点的距离
    const defs = [
      [[xe, 0], [W / 2 - cs, 0], [0, -1], ['bl', 0], ['bs', 0]],
      [[W / 2 + cs, 0], [W - xe, 0], [0, -1], ['bs', 1], ['br', 0]],
      [[xe, H], [W / 2 - cs, H], [0, 1], ['tl', 0], ['ts', 0]],
      [[W / 2 + cs, H], [W - xe, H], [0, 1], ['ts', 1], ['tr', 0]],
      [[0, xe], [0, H - xe], [-1, 0], ['bl', 1], ['tl', 1]],
      [[W, xe], [W, H - xe], [1, 0], ['br', 1], ['tr', 1]]
    ];
    const runs = defs.map(d => {
      const a = { x: d[0][0], y: d[0][1] }, b = { x: d[1][0], y: d[1][1] }, out = { x: d[2][0], y: d[2][1] };
      const L = Math.hypot(b.x - a.x, b.y - a.y), along = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      const end = (pk, side, nose) => {
        const p = T.pocket(pk);
        const R = p.tips[side], F = p.faces[side];
        const fl = Math.hypot(F.x - R.x, F.y - R.y) || 1, fv = { x: (F.x - R.x) / fl, y: (F.y - R.y) / fl };
        const depthR = (R.x - nose.x) * out.x + (R.y - nose.y) * out.y;
        const tc = (CW - depthR) / (fv.x * out.x + fv.y * out.y);
        return { R, fv, back: { x: R.x + fv.x * tc, y: R.y + fv.y * tc } };
      };
      return { a, b, out, L, along, start: end(d[3][0], d[3][1], a), end: end(d[4][0], d[4][1], b), pkStart: d[3][0], pkEnd: d[4][0] };
    });
    // 库边分块（用于和球一起做远近排序）
    const pieces = [];
    for (let ri = 0; ri < runs.length; ri++) {
      const run = runs[ri], n = Math.max(2, Math.round(run.L / 0.42));
      for (let k = 0; k < n; k++) {
        const na = { x: run.a.x + run.along.x * run.L * k / n, y: run.a.y + run.along.y * run.L * k / n };
        const nb = { x: run.a.x + run.along.x * run.L * (k + 1) / n, y: run.a.y + run.along.y * run.L * (k + 1) / n };
        const backOf = p => ({ x: p.x + run.out.x * CW, y: p.y + run.out.y * CW });
        const ba = k === 0 ? run.start.back : backOf(na), bb = k === n - 1 ? run.end.back : backOf(nb);
        const poly = [na, nb, bb, ba];
        const cen = { x: (na.x + nb.x + bb.x + ba.x) / 4, y: (na.y + nb.y + bb.y + ba.y) / 4 };
        const walls = [{ a: na, b: nb, n: { x: -run.out.x, y: -run.out.y } }];
        const endWall = (p, q) => {
          const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
          let nx = -dy / l, ny = dx / l;
          const mx = (p.x + q.x) / 2 - cen.x, my = (p.y + q.y) / 2 - cen.y;
          if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
          walls.push({ a: p, b: q, n: { x: nx, y: ny } });
        };
        if (k === 0) endWall(na, ba);
        if (k === n - 1) endWall(nb, bb);
        pieces.push({ run: ri, k, poly, walls });
      }
    }
    // 木框内侧开口：沿"下左 → 下右 → 右 → 上右 → 上左 → 左"绕一圈。每段走库边后沿线和末端切面，
    // 到袋口后沿洞口圆的"远离台面"一侧圆弧过渡到下一段——所以木框在袋口处是圆弧形的
    // true 表示这段库边的 a→b 方向与绕行方向相反，要反着走
    const order = [[0, false], [1, false], [5, false], [3, true], [2, true], [4, true]], opening = [];
    for (let i = 0; i < order.length; i++) {
      const run = runs[order[i][0]], rev = order[i][1], next = runs[order[(i + 1) % order.length][0]], nrev = order[(i + 1) % order.length][1];
      const from = rev ? run.end : run.start, to = rev ? run.start : run.end;      // 这一段的起点端 / 终点端
      const toNext = nrev ? next.end : next.start;                                 // 下一段在本袋口的一端
      opening.push(from.back, to.back);
      const pk = T.pocket(rev ? run.pkStart : run.pkEnd), rh = pk.rh;
      // 切面延长线与洞口圆的切点（切面与圆相切，所以这是唯一的交点）
      const exit = e => {
        const dx = e.fv.x, dy = e.fv.y, mx = e.back.x - pk.cx, my = e.back.y - pk.cy;
        const t = -(mx * dx + my * dy);
        return { x: e.back.x + dx * t, y: e.back.y + dy * t };
      };
      const Pi = exit(to), Pj = exit(toNext);
      let ai = Math.atan2(Pi.y - pk.cy, Pi.x - pk.cx), aj = Math.atan2(Pj.y - pk.cy, Pj.x - pk.cx);
      let d = aj - ai; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
      // 两种走法里取"远离台面中心"的那一半圆弧
      const mid = a => ({ x: pk.cx + Math.cos(a) * rh - W / 2, y: pk.cy + Math.sin(a) * rh - H / 2 });
      const m1 = mid(ai + d / 2), m2 = mid(ai + d / 2 + Math.PI);
      if (m1.x * m1.x + m1.y * m1.y < m2.x * m2.x + m2.y * m2.y) d = d - Math.sign(d || 1) * TAU;
      const steps = Math.max(2, Math.ceil(Math.abs(d) / (12 * DEG)));
      for (let s = 1; s < steps; s++) { const a = ai + d * s / steps; opening.push({ x: pk.cx + Math.cos(a) * rh, y: pk.cy + Math.sin(a) * rh }); }
    }
    G = { version: T.version, runs, pieces, opening };
    return G;
  }

  function setCloth(color) {
    if (color === cloth) return;
    cloth = color;
    const n = parseInt(color.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    clothDark = `rgb(${Math.round(r * 0.74)},${Math.round(gg * 0.74)},${Math.round(b * 0.74)})`;
    clothDeep = `rgb(${Math.round(r * 0.5)},${Math.round(gg * 0.5)},${Math.round(b * 0.5)})`;
    clothLight = `rgb(${Math.min(255, Math.round(r * 1.14 + 10))},${Math.min(255, Math.round(gg * 1.14 + 12))},${Math.min(255, Math.round(b * 1.14 + 8))})`;
    staticDirty = true;
  }

  // ------------------------------------------------------------ 底图：球台
  function renderStatic() {
    staticDirty = false;
    if (!staticCv) staticCv = document.createElement('canvas');
    staticCv.width = Math.max(1, Math.round(cw * dpr));
    staticCv.height = Math.max(1, Math.round(ch * dpr));
    const main = ctx;
    ctx = staticCv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    try {
      const g = geom(), flat = Cam.isFlat();
      drawFloorShadow();
      if (!flat) drawApron();
      drawCloth(g);
      drawPockets();
      if (!flat) drawRisers(g);
      drawWood(g);
      // 远端库边进底图；近端库边每帧和球一起排序绘制
      nearPieces = [];
      const cd = pt(T.W / 2, T.H / 2, 0).d;
      for (const p of g.pieces) {
        const q = p.poly, cx = (q[0].x + q[2].x) / 2, cy = (q[0].y + q[2].y) / 2;
        const d = pt(cx, cy, Cam.cushionH()).d;
        if (!flat && d < cd - 0.08) nearPieces.push({ piece: p, d });
        else drawCushion(p);
      }
    } finally { ctx = main; }
  }

  function drawFloorShadow() {
    const m = Cam.margin() + 0.07, z = -Cam.apron;
    const c = pt(T.W / 2, T.H / 2, z);
    const corners = rectPts(-m, -m, T.W + m, T.H + m).map(p => pt(p.x, p.y, z));
    let rad = 0; for (const q of corners) rad = Math.max(rad, Math.hypot(q.x - c.x, q.y - c.y));
    ctx.beginPath(); trace(rectPts(-m, -m, T.W + m, T.H + m), z);
    const g = ctx.createRadialGradient(c.x, c.y, rad * 0.35, c.x, c.y, rad * 1.08);
    g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fill();
  }

  function drawApron() {
    const m = Cam.margin(), HR = Cam.railH(), zb = -Cam.apron;
    const sides = [
      { a: { x: -m, y: -m }, b: { x: T.W + m, y: -m }, n: { x: 0, y: -1 } },
      { a: { x: -m, y: T.H + m }, b: { x: T.W + m, y: T.H + m }, n: { x: 0, y: 1 } },
      { a: { x: -m, y: -m }, b: { x: -m, y: T.H + m }, n: { x: -1, y: 0 } },
      { a: { x: T.W + m, y: -m }, b: { x: T.W + m, y: T.H + m }, n: { x: 1, y: 0 } }
    ];
    for (const s of sides) {
      const toC = { x: Cam.C.x - (s.a.x + s.b.x) / 2, y: Cam.C.y - (s.a.y + s.b.y) / 2 };
      if (s.n.x * toC.x + s.n.y * toC.y <= 0) continue;
      const t0 = pt(s.a.x, s.a.y, HR), t1 = pt(s.b.x, s.b.y, HR), b0 = pt(s.a.x, s.a.y, zb), b1 = pt(s.b.x, s.b.y, zb);
      ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.lineTo(b1.x, b1.y); ctx.lineTo(b0.x, b0.y); ctx.closePath();
      const g = ctx.createLinearGradient(0, Math.min(t0.y, b0.y), 0, Math.max(t0.y, b0.y));
      g.addColorStop(0, '#3d2515'); g.addColorStop(0.45, '#24150a'); g.addColorStop(1, '#0c0704');
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y);
      ctx.strokeStyle = 'rgba(255,220,180,0.28)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  function makeNoise() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const c = cv.getContext('2d'), im = c.createImageData(96, 96);
    let s = 7;
    for (let i = 0; i < im.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = 128 + ((s >>> 24) / 255 - 0.5) * 110;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    return cv;
  }

  function drawCloth(g) {
    const CW = C.table.cushion, flat = Cam.isFlat();
    const outer = rectPts(-CW, -CW, T.W + CW, T.H + CW);
    const holes = [];
    for (const p of T.pockets) holes.push(...p.hole);
    fillShapes(outer, holes, 0, cloth);
    ctx.save();
    ctx.beginPath(); trace(outer, 0); shapesPath(holes, 0); ctx.clip('evenodd');
    // 整体明暗
    const c = pt(T.W / 2, T.H / 2, 0), rad = Math.max(cw, ch) * 0.8;
    const vg = ctx.createRadialGradient(c.x, c.y, rad * 0.12, c.x, c.y, rad);
    vg.addColorStop(0, 'rgba(255,255,255,0.09)'); vg.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
    // 台呢纹理（按远近分条做透视贴图）
    if (!noise) noise = makeNoise();
    const pat = ctx.createPattern(noise, 'repeat'), tile = 0.09, tp = 96;
    ctx.globalAlpha = 0.11; ctx.fillStyle = pat;
    const x0 = -CW, x1 = T.W + CW, y0 = -CW, y1 = T.H + CW;
    if (flat) {
      const s = Cam.s * tile / tp;
      ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
      ctx.fillRect(-1e4, -1e4, 2e4, 2e4);
    } else {
      const N = 40, U = (x1 - x0) / tile * tp;
      for (let i = 0; i < N; i++) {
        const ya = y0 + (y1 - y0) * i / N, yb = y0 + (y1 - y0) * (i + 1) / N;
        const p00 = pt(x0, ya, 0), p10 = pt(x1, ya, 0), p01 = pt(x0, yb, 0), V = (yb - ya) / tile * tp;
        ctx.setTransform(dpr * (p10.x - p00.x) / U, dpr * (p10.y - p00.y) / U, dpr * (p01.x - p00.x) / V, dpr * (p01.y - p00.y) / V, dpr * p00.x, dpr * p00.y);
        ctx.fillRect(0, 0, U, V);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    // 库边在台呢上的投影
    for (const run of g.runs) {
      const w = 0.03, ix = -run.out.x, iy = -run.out.y;
      const q = [run.a, run.b, { x: run.b.x + ix * w, y: run.b.y + iy * w }, { x: run.a.x + ix * w, y: run.a.y + iy * w }];
      const n0 = pt((run.a.x + run.b.x) / 2, (run.a.y + run.b.y) / 2, 0.001), n1 = pt((run.a.x + run.b.x) / 2 + ix * w, (run.a.y + run.b.y) / 2 + iy * w, 0.001);
      const sg = ctx.createLinearGradient(n0.x, n0.y, n1.x, n1.y);
      sg.addColorStop(0, 'rgba(0,0,0,0.30)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.beginPath(); trace(q, 0.001); ctx.fillStyle = sg; ctx.fill();
    }
    // 开球线与置球点
    ctx.beginPath(); ctx.moveTo(pt(T.headString, 0, 0.001).x, pt(T.headString, 0, 0.001).y); ctx.lineTo(pt(T.headString, T.H, 0.001).x, pt(T.headString, T.H, 0.001).y);
    ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    for (const sp of [T.footSpot, T.headSpot]) groundDisc(sp.x, sp.y, 0.007, 'rgba(255,255,255,0.5)', 0.001);
    ctx.restore();
  }

  function drawPockets() {
    const HR = Cam.railH(), zb = -0.075, flat = Cam.isFlat();
    for (const p of T.pockets) {
      const rh = p.rh, rim = [{ type: 'circle', x: p.cx, y: p.cy, r: rh }];
      ctx.save();
      ctx.beginPath(); shapesPath(rim, 0); shapesPath(rim, HR); ctx.clip('nonzero');
      // 洞底
      fillShapes(null, rim, zb, '#050506', 'nonzero');
      // 远侧洞壁（皮口）
      if (!flat) {
        const dir = Cam.camDirH(), af = Math.atan2(-dir.y, -dir.x);
        const top = [], bot = [];
        for (let i = 0; i <= 20; i++) {
          const a = af - 100 * DEG + 200 * DEG * i / 20;
          const qx = p.cx + Math.cos(a) * rh, qy = p.cy + Math.sin(a) * rh;
          top.push(pt(qx, qy, HR)); bot.push(pt(qx, qy, zb));
        }
        ctx.beginPath();
        top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
        for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, Math.min(...top.map(q => q.y)), 0, Math.max(...bot.map(q => q.y)));
        g.addColorStop(0, '#4a2f1c'); g.addColorStop(0.5, '#24150c'); g.addColorStop(1, '#0a0604');
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.restore();
      // 洞口沿
      ctx.beginPath(); trace(circlePts(p.cx, p.cy, rh, 48), flat ? 0 : HR);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  function drawRisers(g) {
    const HR = Cam.railH(), HC = Cam.cushionH();
    for (const run of g.runs) {
      const mx = (run.start.back.x + run.end.back.x) / 2, my = (run.start.back.y + run.end.back.y) / 2;
      const toC = { x: Cam.C.x - mx, y: Cam.C.y - my };
      if (-run.out.x * toC.x - run.out.y * toC.y <= 0) continue;      // 背向相机的竖直面不画
      const a = run.start.back, b = run.end.back;
      const q = [pt(a.x, a.y, HC), pt(b.x, b.y, HC), pt(b.x, b.y, HR), pt(a.x, a.y, HR)];
      ctx.beginPath(); q.forEach((s, i) => i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y)); ctx.closePath();
      ctx.fillStyle = '#1a120c'; ctx.fill();
    }
  }

  function drawWood(g) {
    const m = Cam.margin(), HR = Cam.railH(), CW = C.table.cushion, RW = C.table.rail;
    const outer = roundedPts(-m, -m, T.W + m, T.H + m, 0.05);
    const p0 = pt(-m, T.H + m, HR), p1 = pt(T.W + m, -m, HR);
    const wg = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
    wg.addColorStop(0, '#7a4a28'); wg.addColorStop(0.5, '#57331b'); wg.addColorStop(1, '#3a2010');
    fillShapes(outer, [{ type: 'poly', pts: g.opening }], HR, wg);
    // 外缘高光 / 内缘暗线
    ctx.beginPath(); trace(outer, HR); ctx.strokeStyle = 'rgba(255,225,190,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); trace(g.opening, HR); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.stroke();
    // 钻石点
    const dm = 0.008, pts = [];
    for (let k = 1; k <= 7; k++) if (k !== 4) pts.push({ x: T.W / 8 * k, y: -(CW + RW / 2) }, { x: T.W / 8 * k, y: T.H + CW + RW / 2 });
    for (let k = 1; k <= 3; k++) pts.push({ x: -(CW + RW / 2), y: T.H / 4 * k }, { x: T.W + CW + RW / 2, y: T.H / 4 * k });
    for (const d of pts) {
      const q = [{ x: d.x - dm, y: d.y }, { x: d.x, y: d.y + dm }, { x: d.x + dm, y: d.y }, { x: d.x, y: d.y - dm }];
      fillShapes(q, null, HR + 0.002, '#efe6d2');
    }
  }

  /** 一块库边：先画朝向相机的竖直面，再画顶面 */
  function drawCushion(p) {
    const HC = Cam.cushionH(), q = p.poly, flat = Cam.isFlat();
    if (!flat) {
      for (const w of p.walls) {
        const mx = (w.a.x + w.b.x) / 2, my = (w.a.y + w.b.y) / 2;
        const toC = { x: Cam.C.x - mx, y: Cam.C.y - my };
        if (w.n.x * toC.x + w.n.y * toC.y <= 0.02) continue;
        const s = [pt(w.a.x, w.a.y, HC), pt(w.b.x, w.b.y, HC), pt(w.b.x, w.b.y, 0), pt(w.a.x, w.a.y, 0)];
        ctx.beginPath(); s.forEach((t, i) => i ? ctx.lineTo(t.x, t.y) : ctx.moveTo(t.x, t.y)); ctx.closePath();
        const g = ctx.createLinearGradient(0, Math.min(s[0].y, s[3].y), 0, Math.max(s[0].y, s[3].y) + 1);
        g.addColorStop(0, clothDark); g.addColorStop(1, clothDeep);
        ctx.fillStyle = g; ctx.fill();
      }
    }
    const n0 = pt((q[0].x + q[1].x) / 2, (q[0].y + q[1].y) / 2, HC), n1 = pt((q[2].x + q[3].x) / 2, (q[2].y + q[3].y) / 2, HC);
    const g = ctx.createLinearGradient(n0.x, n0.y, n1.x, n1.y);
    g.addColorStop(0, clothLight); g.addColorStop(0.35, cloth); g.addColorStop(1, clothDark);
    fillShapes(q, null, HC, g);
    // 鼻缘高光
    ctx.beginPath(); ctx.moveTo(n0.x, n0.y); ctx.lineTo(pt(q[1].x, q[1].y, HC).x, pt(q[1].x, q[1].y, HC).y);
    ctx.moveTo(n0.x, n0.y); ctx.lineTo(pt(q[0].x, q[0].y, HC).x, pt(q[0].x, q[0].y, HC).y);
    ctx.strokeStyle = 'rgba(255,255,255,0.26)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
  }

  // ------------------------------------------------------------ 球
  function ballBasis() {
    if (Cam.isFlat()) return { r: { x: 1, y: 0, z: 0 }, u: { x: 0, y: 1, z: 0 }, c: { x: 0, y: 0, z: 1 } };
    return { r: Cam.r, u: Cam.u, c: { x: -Cam.f.x, y: -Cam.f.y, z: -Cam.f.z } };
  }
  function drawBall(b, x, y, lift, scale, alpha) {
    const R = T.R, lk = lift || 0, sc = scale == null ? 1 : scale;
    const s = pt(x, y, R * sc + lk), k = Cam.pxPerM(s.d), rad = Math.max(1.5, R * sc * k);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // 影子（腾空时变淡变大）
    groundDisc(x + R * 0.28, y + R * 0.4, R * sc * (1 + lk * 5), (c, rr) => {
      const g = ctx.createRadialGradient(c.x, c.y, rr * 0.1, c.x, c.y, rr);
      g.addColorStop(0, `rgba(0,0,0,${0.42 / (1 + lk * 30)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      return g;
    }, 0.001);
    surface(ctx,b,s,rad,onTable);
    ctx.restore();
  }
  // 把白底和数字一起印在两个相对的球冠上。每个号码只排版一次。
  const printSize = 256, printRadius = 0.46, printCos = Math.sqrt(1-printRadius*printRadius);
  const prints = new Map();
  function numberPrint(id) {
    if (prints.has(id)) return prints.get(id);
    const cv = document.createElement('canvas');
    cv.width = cv.height = printSize;
    const ink = cv.getContext('2d'), mid = printSize/2;
    ink.fillStyle = '#fff';
    ink.beginPath(); ink.arc(mid, mid, mid-2, 0, TAU); ink.fill();
    ink.fillStyle = '#0c1320';
    ink.font = 'bold 184px Arial, sans-serif';
    ink.textAlign = 'center';
    const label = String(id), metrics = ink.measureText(label);
    const underline = id === 6 || id === 9;
    const baseline = mid + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent)/2 - (underline ? 10 : 0);
    ink.fillText(label, mid, baseline, printSize*0.78);
    if (underline) ink.fillRect(mid-39,baseline+12,78,11);
    const pixels = new Uint32Array(ink.getImageData(0,0,printSize,printSize).data.buffer);
    prints.set(id,pixels);
    return pixels;
  }

  // 预存可见半球的深度。主桌用小图，放大镜用全分辨率，静止时复用上次投影。
  function makeProjection(size) {
    const depth = new Float32Array(size*size);
    for (let j=0; j<size; j++) {
      const y = 1-(2*j+1)/size;
      for (let i=0; i<size; i++) {
        const x = (2*i+1)/size-1;
        depth[j*size+i] = Math.sqrt(Math.max(0,1-x*x-y*y));
      }
    }
    return { size, depth, layers: new Map() };
  }
  const onTable = makeProjection(64), closeUp = makeProjection(256);
  function drawNumber(ctx, id, s, rad, pole, side, axis, projection) {
    const { size, depth, layers } = projection;
    let layer = layers.get(id);
    if (!layer) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const pen = cv.getContext('2d'), frame = pen.createImageData(size,size);
      layer = { cv, pen, frame, pixels: new Uint32Array(frame.data.buffer) };
      layers.set(id,layer);
    }
    const pose = [pole.r,pole.u,pole.c,side.r,side.u,side.c];
    if (!layer.pose || pose.some((v,i) => v !== layer.pose[i])) {
      const ink = numberPrint(id), pixels = layer.pixels;
      const mid = printSize/2, scale = (mid-2)/printRadius;
      pixels.fill(0);
      // 从每个可见点反查球面坐标。两个号码可以同时露出一部分，背面自然被遮住。
      for (let j=0; j<size; j++) {
        const y = 1-(2*j+1)/size;
        for (let i=0; i<size; i++) {
          const p = j*size+i, x = (2*i+1)/size-1, z = depth[p];
          if (!z) continue;
          const facing = x*pole.r + y*pole.u + z*pole.c;
          if (Math.abs(facing) < printCos) continue;
          const u = (x*side.r + y*side.u + z*side.c) * Math.sign(facing);
          const v = x*axis.r + y*axis.u + z*axis.c;
          pixels[p] = ink[Math.floor(mid-v*scale)*printSize + Math.floor(mid+u*scale)];
        }
      }
      layer.pen.putImageData(layer.frame,0,0);
      layer.pose = pose;
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(layer.cv,s.x-rad,s.y-rad,2*rad,2*rad);
  }

  // 主桌与特写共用球面坐标系。号码、花色和练习白球的六个红点随物理角速度转动。
  function surface(ctx, b, s, rad, projection) {
    const info = b.info, B = ballBasis();
    const comp = (x,y,z) => ({
      r: x*B.r.x+y*B.r.y+z*B.r.z, u: x*B.u.x+y*B.u.y+z*B.u.z,
      c: x*B.c.x+y*B.c.y+z*B.c.z
    });
    const pole = comp(b.sx,b.sy,b.sz), side = comp(b.mx,b.my,b.mz);
    const axis = comp(b.sy*b.mz-b.sz*b.my, b.sz*b.mx-b.sx*b.mz, b.sx*b.my-b.sy*b.mx);
    ctx.save();
    ctx.beginPath(); ctx.arc(s.x,s.y,rad,0,TAU); ctx.clip();
    ctx.fillStyle = info.color;
    ctx.fillRect(s.x-rad,s.y-rad,2*rad,2*rad);
    if (info.type === 'stripe') {
      // 白色球冠在球的边缘只露出一部分，沿可见的球面轮廓闭合。
      const cp = 0.58, sn = Math.sqrt(1-cp*cp), d = Math.hypot(axis.r,axis.u);
      for (const k of [1,-1]) {
        const c = k*axis.c;
        if (c <= -sn) continue;
        ctx.save(); ctx.translate(s.x,s.y); ctx.scale(rad,rad);
        ctx.rotate(Math.atan2(-axis.u*k,axis.r*k)); ctx.beginPath();
        if (c >= sn) ctx.ellipse(d*cp,0,sn*c,sn,0,0,TAU);
        else {
          const a = Math.acos(U.clamp(-c*cp/(d*sn),-1,1));
          const rim = Math.acos(U.clamp(cp/d,0,1));
          for (let i=0; i<=24; i++) {
            const t = a*(i/12-1);
            ctx.lineTo(d*cp-c*sn*Math.cos(t),sn*Math.sin(t));
          }
          ctx.arc(0,0,1,rim,-rim,true);
        }
        ctx.fillStyle = '#f6f6f2'; ctx.fill(); ctx.restore();
      }
    }
    // 号码转到边缘时，仍能像看白球红点一样跟着另外两轴的标记看旋转。
    const cue = b.id === 0;
    if (!cue) drawNumber(ctx,b.id,s,rad,pole,side,axis,projection);
    for (const v of cue ? [pole,side,axis] : [side,axis]) {
      const k = v.c < 0 ? -1 : 1, facing = Math.abs(v.c);
      if (facing < 0.05) continue;
      const size = cue ? Math.max(0.95,rad*0.137) : rad*0.105;
      ctx.beginPath();
      ctx.ellipse(s.x+v.r*k*rad,s.y-v.u*k*rad,size*facing,size,Math.atan2(-v.u,v.r),0,TAU);
      ctx.fillStyle = cue ? '#cd1830' : v === axis && info.type === 'stripe' ? info.color : '#f6f6f2';
      ctx.fill();
    }
    // 光照
    const L = comp(LIGHT.x, LIGHT.y, LIGHT.z), ll = Math.hypot(L.r, L.u) || 1;
    const hx = s.x + L.r / ll * rad * 0.4, hy = s.y - L.u / ll * rad * 0.4;
    const grad = ctx.createRadialGradient(hx, hy, rad * 0.05, s.x, s.y, rad * 1.1);
    grad.addColorStop(0, 'rgba(255,255,255,0.62)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.78, 'rgba(0,0,0,0.1)');
    grad.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = grad; ctx.fillRect(s.x - rad, s.y - rad, rad * 2, rad * 2);
    const spec = ctx.createRadialGradient(hx, hy, 0, hx, hy, rad * 0.2);
    spec.addColorStop(0, 'rgba(255,255,255,0.6)'); spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec; ctx.fillRect(s.x - rad, s.y - rad, rad * 2, rad * 2);
    ctx.restore();
    ctx.beginPath(); ctx.arc(s.x,s.y,rad,0,TAU);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.8; ctx.stroke();
  }

  Rd.drawDetail = function (ctx,b,size) {
    surface(ctx,b,{x:size/2,y:size/2},size*0.47,closeUp);
  };

  // ------------------------------------------------------------ 球杆
  function cuePoints(cue, dir, pull, spin, elev) {
    const R = T.R, e = (elev || 0) * DEG, ce = Math.cos(e), se = Math.sin(e);
    const rv = { x: dir.y, y: -dir.x };
    const lat = (spin ? spin.a : 0) * R * 0.5;
    const axis = { x: dir.x * ce, y: dir.y * ce, z: -se };             // 球杆指向前进方向
    const contact = { x: cue.x - axis.x * R + rv.x * lat, y: cue.y - axis.y * R + rv.y * lat, z: R + se * R * 0.92 + (spin ? spin.b : 0) * R * 0.45 };
    const gap = 0.012 + pull, len = 1.3;
    const tip = { x: contact.x - axis.x * gap, y: contact.y - axis.y * gap, z: contact.z - axis.z * gap };
    const butt = { x: tip.x - axis.x * len, y: tip.y - axis.y * len, z: tip.z - axis.z * len };
    return { tip, butt, contact, axis };
  }
  // 用绘制球杆的同一组端点做触控命中测试，兼容旋转视角和抬杆。
  Rd.stickAxis = function (cue, dir, spin, elev) {
    const { contact, butt } = cuePoints(cue, dir, 0, spin, elev);
    const start = pt(contact.x, contact.y, contact.z), end = pt(butt.x, butt.y, butt.z);
    const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx,dy);
    return length > 1 ? { start, length, x: dx/length, y: dy/length } : null;
  };
  function drawCueShadow(cp) {
    const a = pt(cp.tip.x, cp.tip.y, 0.002), b = pt(cp.butt.x, cp.butt.y, 0.002);
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const w0 = 0.006 * Cam.pxPerM(a.d), w1 = 0.016 * Cam.pxPerM(b.d);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w0 + 3, a.y + ny * w0 + 5); ctx.lineTo(b.x + nx * w1 + 3, b.y + ny * w1 + 5);
    ctx.lineTo(b.x - nx * w1 + 3, b.y - ny * w1 + 5); ctx.lineTo(a.x - nx * w0 + 3, a.y - ny * w0 + 5);
    ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.fill();
    ctx.restore();
  }
  function drawCueStick(cp) {
    const N = 8, pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = cp.tip.x + (cp.butt.x - cp.tip.x) * t, y = cp.tip.y + (cp.butt.y - cp.tip.y) * t, z = cp.tip.z + (cp.butt.z - cp.tip.z) * t;
      const s = pt(x, y, z), hw = (0.0055 + 0.0075 * t) * Cam.pxPerM(s.d);
      pts.push({ s, hw });
    }
    const left = [], right = [];
    for (let i = 0; i <= N; i++) {
      const a = pts[Math.max(0, i - 1)].s, b = pts[Math.min(N, i + 1)].s, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L, p = pts[i];
      left.push({ x: p.s.x + nx * p.hw, y: p.s.y + ny * p.hw }); right.push({ x: p.s.x - nx * p.hw, y: p.s.y - ny * p.hw });
    }
    const poly = () => { ctx.beginPath(); left.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); for (let i = N; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y); ctx.closePath(); };
    const t0 = pts[0].s, t1 = pts[N].s;
    poly();
    const g = ctx.createLinearGradient(t0.x, t0.y, t1.x, t1.y);
    g.addColorStop(0, '#efd6ad'); g.addColorStop(0.44, '#d2a877'); g.addColorStop(0.48, '#4a2c1a'); g.addColorStop(0.75, '#2e1a10'); g.addColorStop(1, '#170c07');
    ctx.fillStyle = g; ctx.fill();
    // 横向明暗（圆柱感）
    ctx.save(); poly(); ctx.clip();
    const dx = t1.x - t0.x, dy = t1.y - t0.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, w = pts[Math.floor(N / 2)].hw * 1.1;
    const mx = (t0.x + t1.x) / 2, my = (t0.y + t1.y) / 2;
    const cg = ctx.createLinearGradient(mx + nx * w, my + ny * w, mx - nx * w, my - ny * w);
    cg.addColorStop(0, 'rgba(255,255,255,0.28)'); cg.addColorStop(0.45, 'rgba(255,255,255,0)'); cg.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = cg;
    ctx.fillRect(Math.min(t0.x, t1.x) - w * 2, Math.min(t0.y, t1.y) - w * 2, Math.abs(t1.x - t0.x) + w * 4, Math.abs(t1.y - t0.y) + w * 4);
    ctx.restore();
    // 先角 + 皮头
    const f = pts[0];
    const q1 = { x: cp.tip.x + cp.axis.x * 0.02, y: cp.tip.y + cp.axis.y * 0.02, z: cp.tip.z + cp.axis.z * 0.02 }, s1 = pt(q1.x, q1.y, q1.z);
    ctx.beginPath(); ctx.moveTo(left[0].x, left[0].y); ctx.lineTo(s1.x + (left[0].x - f.s.x) * 0.9, s1.y + (left[0].y - f.s.y) * 0.9);
    ctx.lineTo(s1.x + (right[0].x - f.s.x) * 0.9, s1.y + (right[0].y - f.s.y) * 0.9); ctx.lineTo(right[0].x, right[0].y); ctx.closePath();
    ctx.fillStyle = '#f4f0e6'; ctx.fill();
    ctx.beginPath(); ctx.arc(f.s.x, f.s.y, Math.max(1.5, f.hw * 1.05), 0, TAU); ctx.fillStyle = '#2b5aa6'; ctx.fill();
  }

  // ------------------------------------------------------------ 辅助线 / 区域 / 轨迹
  function drawKitchen() {
    const q = rectPts(0, 0, T.headString, T.H);
    fillShapes(q, null, 0.002, 'rgba(255,255,255,0.07)');
    groundLine(T.headString, 0, T.headString, T.H, 'rgba(255,255,255,0.75)', 2, [7, 6], null, 0.003);
  }
  function drawZones(zones, now) {
    if (!zones) return;
    for (const z of zones) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 500 + (z.phase || 0));
      const color = z.color || '#ffd54a';
      ctx.save();
      if (z.type === 'danger') {
        const a = pt(z.x0, z.y0, 0.003), b = pt(z.x1, z.y1, 0.003);
        const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, 'rgba(255,82,82,0.4)'); grad.addColorStop(1, 'rgba(255,82,82,0.02)');
        ctx.strokeStyle = grad; ctx.lineWidth = Math.max(6, Rd.px(T.R * 1.9)); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore(); continue;
      }
      if (z.type === 'rect') {
        const q = rectPts(z.x0, z.y0, z.x1, z.y1);
        fillShapes(q, null, 0.003, hexA(color, 0.16 + 0.08 * pulse));
        ctx.beginPath(); trace(q, 0.003); ctx.setLineDash([6, 5]); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      } else {
        groundDisc(z.x, z.y, z.r, hexA(color, 0.16 + 0.08 * pulse), 0.003);
        ctx.beginPath(); trace(circlePts(z.x, z.y, z.r, 40), 0.003); ctx.setLineDash([6, 5]); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.restore();
    }
  }
  // 白球实际轨迹：碰球前白色、碰球后琥珀色；下面垫一层深色描边，浅色台呢上也看得清
  function drawTrail(tr) {
    if (tr.objectPath && tr.objectPath.length > 1) {
      groundPolyline(tr.objectPath, 'rgba(0,0,0,0.42)', 4.5, null, null, T.R);
      groundPolyline(tr.objectPath, '#77dfff', 2.1, null, null, T.R);
    }
    const p = tr.path;
    if (!p || p.length < 2) return;
    const ci = tr.contactIndex == null || tr.contactIndex < 0 ? p.length : tr.contactIndex;
    const n1 = Math.min(p.length, Math.max(2, ci + 1));
    const a = p.slice(0, n1), b = ci < p.length - 1 ? p.slice(ci) : null;
    groundPolyline(a, 'rgba(0,0,0,0.38)', 6, null, null, T.R);
    if (b) groundPolyline(b, 'rgba(0,0,0,0.38)', 6.2, null, null, T.R);
    groundPolyline(a, 'rgba(255,255,255,0.95)', 3.2, null, null, T.R);
    if (b) groundPolyline(b, '#ffc43d', 3.4, null, null, T.R);
  }
  function ghostSphere(x, y, stroke, fill, dash) {
    const s = pt(x, y, T.R), rad = T.R * Cam.pxPerM(s.d);
    ctx.save();
    ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, TAU);
    ctx.fillStyle = fill; ctx.fill();
    ctx.setLineDash(dash || [5, 4]); ctx.strokeStyle = stroke; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
  }
  /** 瞄准辅助。guide = { contact, objLine, prediction, assist, dir, illegal } */
  function drawGuide(cue, guide, o) {
    const R = T.R, assist = guide.assist, c = guide.contact, dir = guide.dir;
    if (assist === 'none') {
      groundLine(cue.x + dir.x * (R + 0.005), cue.y + dir.y * (R + 0.005), cue.x + dir.x * (R + 0.22), cue.y + dir.y * (R + 0.22), 'rgba(255,255,255,0.6)', 2, [7, 5], null, R);
      return;
    }
    const end = c ? (c.type === 'ball' ? c.ghost : c.point) : { x: cue.x + dir.x * 3, y: cue.y + dir.y * 3 };
    groundLine(cue.x + dir.x * (R + 0.005), cue.y + dir.y * (R + 0.005), end.x, end.y, 'rgba(255,255,255,0.88)', 2, [7, 5], 'rgba(0,0,0,0.8)', R);
    if (c && c.type === 'ball') {
      const bad = guide.illegal;
      ghostSphere(c.ghost.x, c.ghost.y, bad ? '#ff5252' : 'rgba(255,255,255,0.92)', bad ? 'rgba(255,82,82,0.28)' : 'rgba(255,255,255,0.13)', bad ? [] : [5, 4]);
      const ol = guide.objLine;
      if (ol) {
        groundLine(c.ball.x + c.n.x * R, c.ball.y + c.n.y * R, ol.end.x, ol.end.y, ol.pocket ? '#5be584' : 'rgba(255,255,255,0.78)', 2.2, [7, 4], ol.pocket ? 'rgba(0,0,0,0.7)' : null, R);
        if (ol.pocket) groundRing(ol.pocket.cx, ol.pocket.cy, ol.pocket.r * 0.92, '#5be584', 2.6, [], 0.006);
      }
      const tl = 0.32;
      if (c.cut > 0.05) {
        const tx = c.ghost.x + c.tangent.x * tl, ty = c.ghost.y + c.tangent.y * tl;
        groundLine(c.ghost.x + c.tangent.x * R, c.ghost.y + c.tangent.y * R, tx, ty, '#ffd54a', 2, [6, 4], 'rgba(0,0,0,0.6)', R);
        // 箭头（屏幕方向）
        const a = pt(tx, ty, R), a2 = pt(tx + c.tangent.x * 0.01, ty + c.tangent.y * 0.01, R);
        const ah = Math.atan2(a2.y - a.y, a2.x - a.x);
        ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x - 10 * Math.cos(ah - 0.45), a.y - 10 * Math.sin(ah - 0.45));
        ctx.moveTo(a.x, a.y); ctx.lineTo(a.x - 10 * Math.cos(ah + 0.45), a.y - 10 * Math.sin(ah + 0.45)); ctx.stroke(); ctx.restore();
        // 切角弧（台面上的弧线）
        const a0 = Math.atan2(dir.y, dir.x), a1 = Math.atan2(c.n.y, c.n.x);
        let diff = a1 - a0; while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
        const rr = R * 3.2, arc = [];
        for (let i = 0; i <= 16; i++) { const an = a0 + diff * i / 16; arc.push([c.ghost.x + Math.cos(an) * rr, c.ghost.y + Math.sin(an) * rr]); }
        groundPolyline(arc, '#8ecbff', 1.6, null, null, R);
      }
    }
    const pr = guide.prediction;
    if (pr && assist === 'full') {
      for (const id in pr.objPaths) {
        const b = o.world.ball(+id);
        groundPolyline(pr.objPaths[id], b ? b.info.color : '#fff', 1.8, [5, 4], null, R);
      }
      groundPolyline(pr.cuePath, '#ffffff', 1.8, [6, 5], 'rgba(0,0,0,0.8)', R);
      if (pr.cueFinal) {
        ghostSphere(pr.cueFinal.x, pr.cueFinal.y, o.zoneHit ? '#5be584' : '#fff', 'transparent', [3, 3]);
      } else if (pr.cuePocketed) {
        const pk = pr.pocketed.find(p => p.id === 0);
        if (pk) {
          const p = T.pocket(pk.pocket);
          groundRing(p.cx, p.cy, p.r * 1.18, '#ff6767', 3, [], Cam.railH());
        }
      }
    }
  }
  function drawPocketPicker(selected) {
    for (const p of T.pockets) {
      const on = p.id === selected, z = Cam.isFlat() ? 0.006 : Cam.railH() + 0.01;
      ctx.save();
      ctx.beginPath(); shapesPath(p.hole, z);
      ctx.setLineDash(on ? [] : [6, 5]); ctx.strokeStyle = on ? '#ffd54a' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = on ? 3.5 : 2; ctx.stroke();
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ 每帧
  /**
   * o = { cloth, world, sinking, skipCue, zones, now, zoneHit, kitchen, targets, trail, guide, cue, stopLabel,
   *       stick: { cue, dir, pull, spin, elev } | null, ghost: { x, y, valid } | null, picker }
   */
  Rd.drawScene = function (o) {
    if (!ctx) return;
    setCloth(o.cloth || C.colors.cloth);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (staticDirty) renderStatic();
    ctx.drawImage(staticCv, 0, 0, cw, ch);

    // ---- 台面层 ----
    if (o.kitchen) drawKitchen();
    for (const t of o.targets || []) groundRing(t.x, t.y, T.R * 1.55, t.color, 1.6, [4, 3], 0.004);
    drawZones(o.zones, o.now);
    if (o.trail && !(o.guide && o.guide.prediction)) drawTrail(o.trail);
    if (o.guide && o.cue) drawGuide(o.cue, o.guide, o);
    const cp = o.stick ? cuePoints(o.stick.cue, o.stick.dir, o.stick.pull, o.stick.spin, o.stick.elev) : null;
    if (cp) drawCueShadow(cp);

    // ---- 球与近端库边：远的先画 ----
    const items = [];
    for (const b of o.world.balls) {
      if (!b.active || (o.skipCue && b.id === 0)) continue;
      items.push({ d: pt(b.x, b.y, T.R).d, f: () => drawBall(b, b.x, b.y, b.z) });
    }
    for (const sk of o.sinking || []) {
      const p = T.pocket(sk.pocket), t = sk.t;
      const x = U.lerp(sk.x0, p.cx, t), y = U.lerp(sk.y0, p.cy, t);
      items.push({ d: pt(x, y, T.R).d, f: () => drawBall(sk.ball, x, y, -0.06 * t, 1 - 0.5 * t, 1 - 0.9 * t) });
    }
    for (const np of nearPieces) items.push({ d: np.d, f: () => drawCushion(np.piece) });
    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.f();

    // ---- 球杆 / 摆放虚影 / 指袋 ----
    if (cp) {
      drawCueStick(cp);
    }
    if (o.ghost) {
      ghostSphere(o.ghost.x, o.ghost.y, o.ghost.valid ? '#fff' : '#ff5252', o.ghost.valid ? 'rgba(255,255,255,0.6)' : 'rgba(255,80,80,0.6)');
      groundRing(o.ghost.x, o.ghost.y, T.R * 1.6, o.ghost.valid ? 'rgba(255,255,255,0.7)' : 'rgba(255,82,82,0.8)', 1.5, [4, 3], 0.004);
    }
    // 只在两球实际相切处画一个点，文字和放大图都放到台外。
    const hit = o.guide && o.guide.assist !== 'none' && o.guide.contact;
    if (hit && hit.type === 'ball') {
      const p = pt(hit.ghost.x + T.R * hit.n.x, hit.ghost.y + T.R * hit.n.y, T.R);
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, U.clamp(T.R * Cam.pxPerM(p.d) * 0.32, 1.65, 4), 0, TAU);
      ctx.fillStyle = '#ff405d'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
    if (o.picker != null) drawPocketPicker(o.picker);
  };
})(typeof window !== 'undefined' ? window : globalThis);
