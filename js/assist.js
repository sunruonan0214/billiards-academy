/* 瞄准辅助：假想球、切角、切线、目标球路线、白球走位预测 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, C = BA.CONFIG, P = C.physics, T = BA.Table;
  const A = BA.Assist = {};
  const R = () => T.R;

  // 射线与圆：返回最小正 t，不相交返回 null
  A.rayCircle = function (cx, cy, dx, dy, ox, oy, r) {
    const mx = cx - ox, my = cy - oy;
    const b = mx * dx + my * dy, c = mx * mx + my * my - r * r;
    if (c < -1e-9) return 0;     // 起点已在圆内才算挡住；恰好贴着（贴库球）不算
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  };

  // 射线与"胶囊"（线段加粗 r）：返回最早 t 或 null
  A.raySegment = function (cx, cy, dx, dy, s, r) {
    const ax = s.ax, ay = s.ay, ex = s.bx - ax, ey = s.by - ay;
    const el = Math.hypot(ex, ey) || 1;
    const nx = -ey / el, ny = ex / el;
    const side = (cx - ax) * nx + (cy - ay) * ny;
    const sgn = side >= 0 ? 1 : -1;
    const ox = ax + nx * sgn * r, oy = ay + ny * sgn * r;
    let best = null;
    // 与平移后的直线求交
    const det = ex * dy - ey * dx;
    if (Math.abs(det) > 1e-9) {
      const t = (-(ox - cx) * ey + ex * (oy - cy)) / det;
      if (t >= 0 && sgn * (dx * nx + dy * ny) < 0) {
        const px = cx + dx * t, py = cy + dy * t;
        const u = ((px - ax) * ex + (py - ay) * ey) / (el * el);
        if (u >= 0 && u <= 1) best = t;
      }
    }
    // 两个端点当作圆
    for (const t of [A.rayCircle(cx, cy, dx, dy, ax, ay, r), A.rayCircle(cx, cy, dx, dy, s.bx, s.by, r)]) {
      if (t != null && t > 0 && (best === null || t < best)) best = t;
    }
    return best;
  };

  /** 白球沿方向 (dx,dy) 前进的第一次接触 */
  A.firstContact = function (world, cx, cy, dx, dy) {
    const rr = R();
    let best = null;
    for (const b of world.balls) {
      if (!b.active || b.id === 0) continue;
      const t = A.rayCircle(cx, cy, dx, dy, b.x, b.y, 2 * rr);
      if (t != null && (!best || t < best.t)) {
        const gx = cx + dx * t, gy = cy + dy * t;
        const n = U.norm(b.x - gx, b.y - gy);        // 连心线方向 = 目标球去向
        const cut = U.angleBetween(dx, dy, n.x, n.y); // 切角
        const dot = dx * n.x + dy * n.y;
        const tan = U.norm(dx - dot * n.x, dy - dot * n.y);  // 切线方向 = 定杆时白球去向
        best = { type: 'ball', t, ball: b, ghost: { x: gx, y: gy }, n, cut, dot, tangent: tan };
      }
    }
    for (const s of T.segments) {
      const t = A.raySegment(cx, cy, dx, dy, s, rr);
      if (t != null && (!best || t < best.t)) {
        const point = { x: cx + dx * t, y: cy + dy * t };
        const ex = s.bx - s.ax, ey = s.by - s.ay;
        const u = U.clamp(((point.x - s.ax) * ex + (point.y - s.ay) * ey) / (ex*ex + ey*ey), 0, 1);
        const n = U.norm(s.ax + u*ex - point.x, s.ay + u*ey - point.y);
        best = { type: 'cushion', t, point, n, seg: s };
      }
    }
    return best;
  };

  /** 目标球沿连心线前进会怎样：进哪个袋 / 撞库 / 撞到别的球 */
  A.objectLine = function (world, ball, nx, ny) {
    const rr = R();
    let tCushion = Infinity, hitBall = null;
    for (const s of T.segments) {
      const t = A.raySegment(ball.x, ball.y, nx, ny, s, rr);
      if (t != null && t < tCushion) tCushion = t;
    }
    for (const b of world.balls) {
      if (!b.active || b.id === ball.id) continue;
      const t = A.rayCircle(ball.x, ball.y, nx, ny, b.x, b.y, 2 * rr);
      if (t != null && t < tCushion) { tCushion = t; hitBall = b; }
    }
    let pocket = null, tPocket = Infinity;
    for (const p of T.pockets) {
      const mx = p.cx - ball.x, my = p.cy - ball.y;
      const along = mx * nx + my * ny;
      if (along > 0) {
        const perp = Math.abs(mx * ny - my * nx);
        if (perp < p.r * 0.85 && along < tPocket) { pocket = p; tPocket = along; }
      }
    }
    if (pocket && tPocket < tCushion) {
      return { pocket, end: { x: ball.x + nx * tPocket, y: ball.y + ny * tPocket }, length: tPocket, hitBall: null };
    }
    const tEnd = tCushion === Infinity ? 1.5 : tCushion;
    return { pocket: null, end: { x: ball.x + nx * tEnd, y: ball.y + ny * tEnd }, length: tEnd, hitBall };
  };

  /** 白球贴库或离库很近时，杆尾至少要抬多高（度）才能让球杆越过库边木框 */
  A.minElevation = function (cue, dx, dy) {
    let best = 0;
    for (const s of T.segments) {
      if (!s.cushion) continue;
      const t = A.raySegment(cue.x, cue.y, -dx, -dy, s, 0);      // 杆身往回扫到库边胶皮的距离
      if (t == null || t <= 0 || t > 1.35) continue;
      const a1 = Math.atan2(C.table.cushionH + 0.006 - T.R, t);                    // 越过库边胶皮顶面
      const a2 = Math.atan2(C.table.railH + 0.006 - T.R, t + C.table.cushion);     // 越过木框顶面
      if (a1 > best) best = a1;
      if (a2 > best) best = a2;
    }
    return Math.min(50, best * 180 / Math.PI);
  };

  /** 把某颗球打进某袋时，白球中心应到达的位置（假想球） */
  A.ghostFor = function (ball, pocketId) {
    const p = T.pocket(pocketId);
    const d = U.norm(ball.x - p.aim.x, ball.y - p.aim.y);
    return { x: ball.x + d.x * 2 * R(), y: ball.y + d.y * 2 * R() };
  };

  /** 切角 → 习惯叫法 */
  A.hitName = function (cos) {
    if (cos >= 0.985) return '直球';
    if (cos >= 0.87) return '厚球';
    if (cos >= 0.63) return '3/4 球';
    if (cos >= 0.38) return '半球';
    if (cos >= 0.15) return '薄球';
    return '极薄球';
  };

  /**
   * 预测整杆球：返回白球轨迹、被白球撞到的球的轨迹、进袋情况等。
   * 与正式击球使用完全相同的物理，所以预测是精确的。
   */
  A.predict = function (world, dx, dy, speed, spin, opts) {
    const w = world.clone();
    const cue0 = w.cue();
    const res = {
      cuePath: cue0 && cue0.active ? [[cue0.x, cue0.y]] : [],
      objPaths: {}, firstHit: null, contact: null,
      pocketed: [], cuePocketed: false, cushionHits: 0,
      cueFinal: null, cueTravel: 0, time: 0, maxCueSpeed: 0, stoppedInPocketArea: false
    };
    if (!cue0 || !cue0.active) return res;
    w.strike(dx, dy, speed, spin, (opts && opts.elev) || 0);
    const hitBalls = new Set();
    let n = 0;
    const maxT = (opts && opts.maxTime) || 12;
    while (!w.allStopped() && w.time < maxT) {
      const x = cue0.x, y = cue0.y;
      w.step(P.dt);
      if (cue0.active) res.cueTravel += Math.hypot(cue0.x-x, cue0.y-y);
      n++;
      const c = w.cue();
      res.maxCueSpeed = Math.max(res.maxCueSpeed, c.speed);
      for (const e of w.drainEvents()) {
        if (e.type === 'hit') {
          if (e.a === 0 || e.b === 0) {
            const other = e.a === 0 ? e.b : e.a;
            hitBalls.add(other);
            if (res.firstHit === null) { res.firstHit = other; res.contact = { x: c.x, y: c.y }; }
          }
        } else if (e.type === 'pocket') {
          res.pocketed.push({ id: e.id, pocket: e.pocket });
          if (e.id === 0) res.cuePocketed = true;
        } else if (e.type === 'cushion' && e.id === 0) {
          res.cushionHits++;
        }
      }
      if (n % 4 === 0) {
        if (c.active) res.cuePath.push([c.x, c.y]);
        for (const id of hitBalls) {
          const b = w.ball(id);
          if (b && b.active) (res.objPaths[id] = res.objPaths[id] || []).push([b.x, b.y]);
        }
      }
    }
    const c = w.cue();
    res.cueFinal = c.active ? { x: c.x, y: c.y } : null;
    res.time = w.time;
    res.stoppedInPocketArea = !!(c.active && T.pockets.some(p => U.dist(c.x, c.y, p.cx, p.cy) < p.r + T.R * 1.5));
    return res;
  };

  /** 白球停点离目标区域中心多远 */
  A.distanceToZone = function (pred, zone) {
    if (!pred.cueFinal) return Infinity;
    return U.dist(pred.cueFinal.x, pred.cueFinal.y, zone.x, zone.y);
  };
})(typeof window !== 'undefined' ? window : globalThis);
