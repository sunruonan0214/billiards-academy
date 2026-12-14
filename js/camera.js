/* 相机与投影：支持两种视图
 *  - 'top'  俯视：正交投影，和以前的 2D 画法完全一样（适合精确瞄准）
 *  - '3d'   立体：透视相机，从"近端长边"斜上方看整张球台（库边有高度、球杆是立体的）
 *
 * 世界坐标：x ∈ [0,W] 向右，y ∈ [0,H] 向"远处"（俯视时朝上），z 向上（台呢面 z = 0）
 * 球台三维尺寸（库边高度、木框高度）取自 BA.CONFIG.table
 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const C = BA.CONFIG, T = BA.Table;
  const DEG = Math.PI / 180;
  const Cam = BA.Camera = {
    mode: '3d',          // '3d' | 'top'
    az: 0,               // 方位角（度）：0 = 从近端长边正中看向球台；正值相机向右绕
    el: 50,              // 俯仰角（度）：越大越接近俯视
    zoom: 1,             // >1 放大
    panX: 0, panY: 0,    // 相对于画布宽高的偏移
    // —— 下面是由 update() 算出来的 ——
    w: 0, h: 0, s: 1, ox: 0, oy: 0,          // 俯视：比例与原点
    fpx: 1000, cx: 0, cy: 0, dist: 5,        // 立体：焦距(像素)、画面中心、相机距离
    C: { x: 1.27, y: -3, z: 3 },             // 相机位置
    f: { x: 0, y: 1, z: 0 },                 // 相机朝向（前）
    r: { x: 1, y: 0, z: 0 },                 // 相机右方
    u: { x: 0, y: 0, z: 1 },                 // 相机上方
    apron: 0.085,                            // 台身侧面可见高度
    fovY: 34                                // 立体视角（度）
  };
  const margin = () => C.table.cushion + C.table.rail;
  const railH = () => C.table.railH;
  const cushionH = () => C.table.cushionH;

  /** 画布尺寸或相机参数变化后调用：计算投影参数，让整张球台（含木框）正好放进画面 */
  Cam.update = function (w, h) {
    Cam.w = w; Cam.h = h;
    const m = margin(), tw = T.W + 2 * m, th = T.H + 2 * m;
    if (Cam.mode === 'top') {
      Cam.s = Math.min(w / tw, h / th) * Cam.zoom;
      Cam.ox = (w - tw * Cam.s) / 2 + m * Cam.s;
      Cam.oy = (h - th * Cam.s) / 2 + m * Cam.s;
      return applyPan();
    }
    const el = Cam.el * DEG, az = Cam.az * DEG;
    const f = Cam.f = { x: -Math.sin(az) * Math.cos(el), y: Math.cos(az) * Math.cos(el), z: -Math.sin(el) };
    const hl = Math.hypot(f.x, f.y) || 1;
    const r = Cam.r = { x: f.y / hl, y: -f.x / hl, z: 0 };
    Cam.u = { x: r.y * f.z, y: -r.x * f.z, z: r.x * f.y - r.y * f.x };
    Cam.fpx = (h / 2) / Math.tan(Cam.fovY * DEG / 2);
    Cam.cx = w / 2; Cam.cy = h / 2;
    // 迭代求相机距离，直到球台外框占画面约 94% × 90%
    let D = 5;
    for (let i = 0; i < 6; i++) {
      setDist(f, D);
      const bb = Cam.bbox();
      const k = Math.min(w * 0.94 / bb.w, h * 0.9 / bb.h);
      if (Math.abs(k - 1) < 0.004) break;
      D /= k;
    }
    // 先适配全台，再缩放投影。直接改初始距离会被上面的自动适配抵消。
    Cam.fpx *= Cam.zoom;
    const bb = Cam.bbox();
    Cam.cx += w / 2 - (bb.x0 + bb.x1) / 2;
    Cam.cy += h / 2 - (bb.y0 + bb.y1) / 2 + h * 0.015;     // 略微下移，给底部提示留空间
    return applyPan();
  };
  function applyPan() {
    const box = Cam.bbox();
    const dx = Math.max(0, (box.w / Cam.w - 1) / 2 + 0.06);
    const dy = Math.max(0, (box.h / Cam.h - 1) / 2 + 0.06);
    Cam.panX = Cam.zoom <= 1 ? 0 : BA.Util.clamp(Cam.panX, -dx, dx);
    Cam.panY = Cam.zoom <= 1 ? 0 : BA.Util.clamp(Cam.panY, -dy, dy);
    if (Cam.mode === 'top') { Cam.ox += Cam.panX * Cam.w; Cam.oy += Cam.panY * Cam.h; }
    else { Cam.cx += Cam.panX * Cam.w; Cam.cy += Cam.panY * Cam.h; }
    return Cam;
  }
  // 缩放前后的同一个台面点应当留在两指之间。
  Cam.zoomAt = function (zoom, from, to = from) {
    const k = BA.Util.clamp(zoom, 0.6, 5) / Cam.zoom;
    const cy = Cam.mode === 'top' ? 0.5 : 0.515;
    Cam.panX += (to.x - from.x) / Cam.w + (1-k) * (from.x / Cam.w - 0.5 - Cam.panX);
    Cam.panY += (to.y - from.y) / Cam.h + (1-k) * (from.y / Cam.h - cy - Cam.panY);
    Cam.zoom *= k;
  };
  function setDist(f, D) {
    Cam.dist = D;
    Cam.C = { x: T.W / 2 - f.x * D, y: T.H / 2 - f.y * D, z: -f.z * D };
  }
  /** 球台外框（含台身侧面）在屏幕上的包围盒 */
  Cam.bbox = function () {
    const m = margin();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [-m, T.W + m]) for (const y of [-m, T.H + m]) for (const z of [-Cam.apron, railH()]) {
      const p = Cam.pt(x, y, z);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  };

  /** 世界坐标 → 屏幕坐标 {x, y, d}（d：离相机的深度，越大越远） */
  Cam.pt = function (x, y, z) {
    z = z || 0;
    if (Cam.mode === 'top') return { x: Cam.ox + x * Cam.s, y: Cam.oy + (T.H - y) * Cam.s, d: 1 };
    const px = x - Cam.C.x, py = y - Cam.C.y, pz = z - Cam.C.z;
    const f = Cam.f, r = Cam.r, u = Cam.u;
    const d = px * f.x + py * f.y + pz * f.z;
    return { x: Cam.cx + Cam.fpx * (px * r.x + py * r.y + pz * r.z) / d, y: Cam.cy - Cam.fpx * (px * u.x + py * u.y + pz * u.z) / d, d };
  };
  /** 摆球取台面高度，瞄准取球心高度。两者在立体视图下投影不同。 */
  Cam.toWorld = function (sx, sy, z = 0) {
    if (Cam.mode === 'top') return { x: (sx - Cam.ox) / Cam.s, y: T.H - (sy - Cam.oy) / Cam.s };
    const f = Cam.f, r = Cam.r, u = Cam.u, C = Cam.C;
    const ax = (sx - Cam.cx) / Cam.fpx, ay = (Cam.cy - sy) / Cam.fpx;
    const dx = f.x + r.x * ax + u.x * ay, dy = f.y + r.y * ax + u.y * ay, dz = f.z + r.z * ax + u.z * ay;
    const t = (z - C.z) / dz;
    return { x: C.x + dx * t, y: C.y + dy * t };
  };
  /** 某深度处，1 米对应多少像素 */
  Cam.pxPerM = function (d) {
    return Cam.mode === 'top' ? Cam.s : Cam.fpx / (d || Cam.dist);
  };
  /** 半径 1 米的球在某深度处的屏幕半径 */
  Cam.mToPx = Cam.pxPerM;
  /** 相机的水平朝向（从球台中心指向相机），用来判断竖直面是否朝向相机 */
  Cam.camDirH = function () {
    if (Cam.mode === 'top') return { x: 0, y: -1 };
    const hl = Math.hypot(Cam.f.x, Cam.f.y) || 1;
    return { x: -Cam.f.x / hl, y: -Cam.f.y / hl };
  };
  Cam.isFlat = () => Cam.mode === 'top';
  Cam.railH = railH;
  Cam.cushionH = cushionH;
  Cam.margin = margin;
  Cam.reset = function () { Cam.az = 0; Cam.el = 50; Cam.zoom = 1; Cam.panX = Cam.panY = 0; };
  Cam.toggle = function () { Cam.mode = Cam.mode === '3d' ? 'top' : '3d'; return Cam.mode; };
})(typeof window !== 'undefined' ? window : globalThis);
