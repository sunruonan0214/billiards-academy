/* 物理引擎：二维球台 + 三维角速度（前后旋 / 侧旋）
 *
 * 核心思路（也是教学要讲的东西）：
 *  - 球在台呢上要么"滑动"（接触点相对台面有滑动），要么"纯滚动"。
 *  - 滑动时摩擦力方向与接触点滑动方向相反，同时改变球心速度和旋转，直到变成纯滚动。
 *  - 击球点偏上/偏下 = 给球额外的上旋/下旋；球撞到目标球时，旋转不会消失，
 *    所以白球先沿切线走一段，等剩下的旋转"咬住"台呢后才往前跟或往后拉。
 *  - 球碰库：法向按恢复系数反弹，切向摩擦受侧旋影响，所以加塞能改变反弹角。
 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, C = BA.CONFIG, P = C.physics, T = BA.Table;

  /* 力度 → 球速（m/s）。拐点以下 v = powerBase·(p/100)^powerExp，拐点以上更陡，满力到 vMax */
  const vKnee = () => P.powerBase * Math.pow(P.powerKnee / 100, P.powerExp);
  BA.powerToSpeed = p => {
    p = U.clamp(p, 0, 100);
    if (p <= P.powerKnee) return P.powerBase * Math.pow(p / 100, P.powerExp);
    return vKnee() + (P.vMax - vKnee()) * Math.pow((p - P.powerKnee) / (100 - P.powerKnee), P.powerExpTop);
  };
  BA.speedToPower = v => {
    const vk = vKnee();
    if (v <= vk) return 100 * Math.pow(U.clamp(v / P.powerBase, 0, 1), 1 / P.powerExp);
    return P.powerKnee + (100 - P.powerKnee) * Math.pow(U.clamp((v - vk) / (P.vMax - vk), 0, 1), 1 / P.powerExpTop);
  };

  class Ball {
    constructor(id, x, y) {
      this.id = id;
      this.info = C.balls[id] || C.balls[0];
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.wx = 0; this.wy = 0; this.wz = 0;     // 角速度：wx/wy 为前后旋，wz 为侧旋
      this.sx = 0; this.sy = 0; this.sz = 1;     // 球面号码的法线
      this.mx = 1; this.my = 0; this.mz = 0;     // 第二条球面轴，绕第一条轴转动也能看见
      this.z = 0; this.vz = 0;                  // 离台高度（抬杆击球会轻微跳起）
      this.active = true;                        // false = 已落袋
      this.sink = 0;                             // 落袋动画进度
    }
    get speed() { return Math.hypot(this.vx, this.vy); }
    get isCue() { return this.id === 0; }
    moving() {
      return this.vx !== 0 || this.vy !== 0 || this.wx !== 0 || this.wy !== 0 || this.wz !== 0 || this.vz !== 0 || this.z > 0;
    }
    stop() { this.vx = this.vy = this.wx = this.wy = this.wz = this.vz = 0; this.z = 0; }
    setAt(x, y) {
      this.x = x; this.y = y; this.stop();
      this.active = true; this.sink = 0;
    }
    slip(R) { return { x: this.vx - R * this.wy, y: this.vy + R * this.wx }; }
  }

  function rotateAxis(b, x, y, z, kx, ky, kz, cos, sin) {
    const sx = b[x], sy = b[y], sz = b[z];
    const cx = ky * sz - kz * sy, cy = kz * sx - kx * sz, cz = kx * sy - ky * sx;
    const kd = kx * sx + ky * sy + kz * sz;
    const nx = sx * cos + cx * sin + kx * kd * (1 - cos);
    const ny = sy * cos + cy * sin + ky * kd * (1 - cos);
    const nz = sz * cos + cz * sin + kz * kd * (1 - cos);
    const l = Math.hypot(nx, ny, nz) || 1;
    b[x] = nx / l; b[y] = ny / l; b[z] = nz / l;
  }
  class World {
    constructor(opts = {}) {
      this.balls = [];
      this.events = [];
      this.time = 0;
      this.calm = 0;                          // 所有球都接近静止的持续时间（看门狗用）
      this.visual = opts.visual !== false;   // 预测模拟时关闭旋转显示更新以提速
    }
    ball(id) { return this.balls.find(b => b.id === id); }
    cue() { return this.ball(0); }
    addBall(id, x, y) {
      const b = new Ball(id, x, y);
      this.balls.push(b);
      return b;
    }
    clear() { this.balls = []; this.events = []; this.time = 0; this.calm = 0; }
    load(list) {            // [{id,x,y}]，0 号为白球
      this.clear();
      for (const it of list) this.addBall(it.id, it.x, it.y);
      return this;
    }
    activeBalls() { return this.balls.filter(b => b.active); }
    allStopped() { return this.balls.every(b => !b.active || !b.moving()); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    /** 复制一个静止状态的世界（用于预测） */
    clone() {
      const w = new World({ visual: false });
      for (const b of this.balls) {
        const nb = w.addBall(b.id, b.x, b.y);
        nb.active = b.active;
      }
      return w;
    }
    snapshot() {
      return this.balls.map(b => ({
        id: b.id, x: b.x, y: b.y, active: b.active,
        sx: b.sx, sy: b.sy, sz: b.sz, mx: b.mx, my: b.my, mz: b.mz
      }));
    }
    restore(snap) {
      for (const s of snap) {
        const b = this.ball(s.id);
        if (!b) continue;
        b.x = s.x; b.y = s.y; b.stop(); b.active = s.active; b.sink = 0;
        // 保留出杆前、停球后的球面朝向，反复回放不会多转一遍。
        const { sx=0, sy=0, sz=1, mx=1, my=0, mz=0 } = s;
        Object.assign(b, { sx, sy, sz, mx, my, mz });
      }
    }

    /** 击球：dir 单位方向，speed m/s，spin {a: 左右(-1~1), b: 高低(-1~1)}，elev 杆尾抬高的角度（度）
     *  抬杆击球（贴库时必须）：向前的力量 × cos，杆头下压带一点低杆，白球轻微跳起 */
    strike(dirX, dirY, speed, spin, elev) {
      const cue = this.cue();
      if (!cue || !cue.active) return false;
      const R = T.R, sp = spin || { a: 0, b: 0 };
      const r2 = U.clamp(sp.a * sp.a + sp.b * sp.b, 0, 1);
      const e = (elev || 0) * Math.PI / 180;
      const v = speed * Math.sqrt(1 - 0.25 * r2) * Math.cos(e);
      const wTop = (sp.b - 0.34 * Math.sin(e)) * P.spinTop * v / R;
      const wSide = sp.a * P.spinSide * v / R;
      cue.vx = dirX * v; cue.vy = dirY * v;
      cue.wx = -dirY * wTop; cue.wy = dirX * wTop;     // 上旋轴 = ẑ × d
      cue.wz = wSide;
      cue.z = 0; cue.vz = v * Math.tan(e) * 0.12;
      this.events.push({ type: 'strike', speed: v, spin: { ...sp }, elev: elev || 0 });
      return true;
    }

    step(dt) {
      const R = T.R;
      const aS = P.muSlide * P.g, aR = P.muRoll * P.g;
      const kAng = 2.5 * aS / R;
      for (const b of this.balls) {
        if (!b.active || !b.moving()) continue;
        // 腾空：只受重力，不吃台呢摩擦
        let airborne = false;
        if (b.vz !== 0 || b.z > 0) {
          b.z += b.vz * dt; b.vz -= P.g * dt;
          if (b.z <= 0) { b.z = 0; b.vz = b.vz < -0.06 ? -b.vz * 0.3 : 0; }
          airborne = b.z > 0.0003;
        }
        // 接触点滑动速度
        const scx = b.vx - R * b.wy, scy = b.vy + R * b.wx;
        const s = Math.hypot(scx, scy);
        if (airborne) {
          // 腾空：速度和旋转都保持不变
        } else if (s > 1e-9) {
          // 滑动阶段：摩擦沿滑动反方向，同时改变速度和旋转
          // 接触点滑动速度的衰减率是球心速度变化率的 3.5 倍（(1 + 5/2)μmg）
          if (s <= 3.5 * aS * dt) {
            // 滑动会在本步内结束：精确进入纯滚动  v' = v - (2/7)·s
            // （若只"踢一步再标记为滚动"，这一步的踢力会被固化成速度，累积成随机加速）
            b.vx -= (2 / 7) * scx; b.vy -= (2 / 7) * scy;
            b.wy = b.vx / R; b.wx = -b.vy / R;
          } else {
            const ux = scx / s, uy = scy / s;
            b.vx -= aS * ux * dt; b.vy -= aS * uy * dt;
            b.wx -= kAng * uy * dt; b.wy += kAng * ux * dt;
          }
        } else {
          // 纯滚动：只受滚动阻力
          const v = b.speed;
          if (v > 0) { const nv = Math.max(0, v - aR * dt); b.vx *= nv / v; b.vy *= nv / v; }
          b.wy = b.vx / R; b.wx = -b.vy / R;
        }
        // 侧旋自然衰减
        if (b.wz !== 0) {
          const d = P.sideDecay * dt;
          b.wz = Math.abs(b.wz) <= d ? 0 : b.wz - Math.sign(b.wz) * d;
        }
        // 停止判定：速度足够小、接触点不再滑动、且已落回台面
        const sl = b.slip(R);
        if (b.z === 0 && b.vz === 0 && b.speed < P.stopV && Math.hypot(sl.x, sl.y) < 1e-3) b.stop();
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (this.visual) this.rotateSpot(b, dt);
      }
      this.collideBalls(dt);
      this.collideCushions();
      this.checkPockets();
      this.time += dt;
      // 看门狗：所有球都几乎不动却迟迟不静止（例如贴球互相推挤）超过 1 秒，强制停止
      let maxV = 0;
      for (const b of this.balls) if (b.active && b.moving()) maxV = Math.max(maxV, b.speed, Math.abs(b.wz) * R * 0.3);
      this.calm = maxV < 0.02 ? this.calm + dt : 0;
      if (this.calm > 1) { for (const b of this.balls) if (b.active && b.speed < 0.03) b.stop(); this.calm = 0; }
    }

    /** 把球面标记点按角速度旋转（Rodrigues 公式，仅用于显示） */
    rotateSpot(b, dt) {
      const wx = b.wx, wy = b.wy, wz = b.wz;
      const w = Math.hypot(wx, wy, wz);
      if (w < 1e-6) return;
      const th = w * dt, kx = wx / w, ky = wy / w, kz = wz / w;
      const cos = Math.cos(th), sin = Math.sin(th);
      rotateAxis(b, 'sx', 'sy', 'sz', kx, ky, kz, cos, sin);
      rotateAxis(b, 'mx', 'my', 'mz', kx, ky, kz, cos, sin);
    }

    collideBalls(dt) {
      const R = T.R, min = 4 * R * R, balls = this.balls;
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (!a.active) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (!b.active) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= min || d2 === 0) continue;
          const d = Math.sqrt(d2);
          // 碰撞是等两球重叠了一步之后才检测到的，连心线要取"刚接触那一刻"的：
          // 一步能走 1~15 毫米，按重叠后的位置算，切球时目标球的方向会随球速偏出好几度
          let nx = dx / d, ny = dy / d;
          const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rr = rvx * rvx + rvy * rvy;
          if (rr > 1e-12) {
            // 回推时间 t：|p − v·t| = 2R（p、v 为两球的相对位置、相对速度）
            const q = -(dx * rvx + dy * rvy), disc = q * q - rr * (d2 - min);
            if (disc >= 0) {
              const t = (-q + Math.sqrt(disc)) / rr;
              if (t > 0 && t <= dt) { const cx = dx - rvx * t, cy = dy - rvy * t, cl = Math.hypot(cx, cy) || 1; nx = cx / cl; ny = cy / cl; }
            }
          }
          const vrel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (vrel > 0) {
            // 用碰撞瞬间的入射方向和法线算切角，避免轨迹采样恰好落在碰撞帧上。
            const cue = a.id === 0 ? a : b.id === 0 ? b : null;
            const sign = cue === a ? 1 : -1;
            const cut = cue && cue.speed > 0 ? U.deg(U.angleBetween(cue.vx, cue.vy, sign * nx, sign * ny)) : null;
            const jimp = 0.5 * (1 + P.eBall) * vrel;     // 等质量弹性碰撞
            a.vx -= jimp * nx; a.vy -= jimp * ny;
            b.vx += jimp * nx; b.vy += jimp * ny;
            this.events.push({ type: 'hit', a: a.id, b: b.id, speed: vrel, cut });
          }
          const ov = (2 * R - d) / 2;                    // 位置按当前连心线分开
          a.x -= (dx / d) * ov; a.y -= (dy / d) * ov; b.x += (dx / d) * ov; b.y += (dy / d) * ov;
        }
      }
    }

    collideCushions() {
      const R = T.R, R2 = R * R;
      for (const b of this.balls) {
        if (!b.active) continue;
        for (const s of T.segments) {
          const abx = s.bx - s.ax, aby = s.by - s.ay;
          const t = U.clamp(((b.x - s.ax) * abx + (b.y - s.ay) * aby) / (abx * abx + aby * aby), 0, 1);
          const qx = s.ax + abx * t, qy = s.ay + aby * t;
          const dx = b.x - qx, dy = b.y - qy, d2 = dx * dx + dy * dy;
          if (d2 >= R2 || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const tx = -ny, ty = nx;
            const vt = b.vx * tx + b.vy * ty;
            const jn = -(1 + P.eCushion) * vn;
            const slip = vt - b.wz * R;                      // 接触点沿库边的滑动
            const jf = -Math.sign(slip) * Math.min(P.muCushion * jn, (2 / 7) * Math.abs(slip));
          const vn2 = -P.eCushion * vn, vt2 = vt + jf;
          b.vx = nx * vn2 + tx * vt2; b.vy = ny * vn2 + ty * vt2;
          b.wz += -2.5 * jf / R;
          // 竖直方向：滚动的球在库边接触点是向下蹭的，库边摩擦把这部分上旋吃掉
          // （反弹后白球近似不带前后旋，再由台呢重新带成滚动——真实球台就是这样，弹出的球不会"自带倒旋"刹车）
          const sz = R * (b.wy * nx - b.wx * ny);
          const jz = -Math.sign(sz) * Math.min(P.muCushion * jn, 0.4 * Math.abs(sz));
          b.wx += -2.5 * ny * jz / R; b.wy += 2.5 * nx * jz / R;
          // 沿库边方向滚动的那部分前后旋：只打一点折扣
          const along = b.wx * nx + b.wy * ny;
          b.wx += (P.cushionSpinKeep - 1) * along * nx; b.wy += (P.cushionSpinKeep - 1) * along * ny;
            this.events.push({ type: 'cushion', id: b.id, speed: -vn, cushion: !!s.cushion });
          }
          const push = R - d;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }

    checkPockets() {
      for (const b of this.balls) {
        if (!b.active) continue;
        for (const p of T.pockets) {
          if (U.dist(b.x, b.y, p.cx, p.cy) < p.r) {
            this.pocketBall(b, p.id);
            break;
          }
        }
        // 安全兜底：球意外离开球台范围，算进最近的袋
        if (b.active && (b.x < -0.12 || b.x > T.W + 0.12 || b.y < -0.12 || b.y > T.H + 0.12)) {
          let best = T.pockets[0], bd = Infinity;
          for (const p of T.pockets) {
            const d = U.dist(b.x, b.y, p.cx, p.cy);
            if (d < bd) { bd = d; best = p; }
          }
          this.pocketBall(b, best.id);
        }
      }
    }

    pocketBall(b, pocketId) {
      b.active = false;
      b.stop();
      this.events.push({ type: 'pocket', id: b.id, pocket: pocketId, x: b.x, y: b.y });
    }

    /** 一路模拟到所有球停止 */
    runToEnd(maxTime) {
      const limit = maxTime || P.maxShotTime;
      let t = 0;
      while (t < limit && !this.allStopped()) { this.step(P.dt); t += P.dt; }
      return t;
    }

    // 白球落袋后重新摆回台面（规则判罚时使用）
    restoreCue(x, y) {
      let cue = this.cue();
      if (!cue) cue = this.addBall(0, x, y);
      cue.setAt(x, y);
      return cue;
    }
  }

  BA.Ball = Ball;
  BA.World = World;

  /** 判断某点能否放置白球（不压球、不压库） */
  BA.canPlaceCue = function (world, x, y) {
    const R = T.R;
    if (x < R || x > T.W - R || y < R || y > T.H - R) return false;
    for (const b of world.balls) {
      if (!b.active || b.id === 0) continue;
      if (U.dist(x, y, b.x, b.y) < 2 * R + 0.001) return false;
    }
    // 不在袋口里
    for (const p of T.pockets) if (U.dist(x, y, p.cx, p.cy) < p.r + R * 0.5) return false;
    return true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
