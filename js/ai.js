/* 电脑对手：选球 → 选袋 → 假想球 → 力度（用模拟校验） */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, T = BA.Table, A = BA.Assist;
  const AI = BA.AI = {};
  const rad = U.rad;
  const R2 = () => 2 * T.R;

  function segDist(px, py, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 ? U.clamp(((px - ax) * ex + (py - ay) * ey) / l2, 0, 1) : 0;
    return Math.hypot(px - (ax + ex * t), py - (ay + ey * t));
  }
  function blocked(world, ax, ay, bx, by, radius, skip) {
    for (const b of world.balls) {
      if (!b.active || skip.indexOf(b.id) >= 0) continue;
      if (segDist(b.x, b.y, ax, ay, bx, by) < radius) return true;
    }
    return false;
  }
  function rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; }

  /** 所有"某球进某袋"的候选，按难易排序 */
  AI.candidates = function (world, targets, cue) {
    const R = T.R, out = [];
    for (const id of targets) {
      const ball = world.ball(id);
      if (!ball || !ball.active) continue;
      for (const p of T.pockets) {
        const aims = [p.aim];
        if (p.type === 'side') aims.push({ x: p.aim.x - T.cs * 0.25, y: p.aim.y }, { x: p.aim.x + T.cs * 0.25, y: p.aim.y });
        for (const ap of aims) {
          const toPocket = U.norm(ap.x - ball.x, ap.y - ball.y);
          const ghost = { x: ball.x - toPocket.x * 2 * R, y: ball.y - toPocket.y * 2 * R };
          if (ghost.x < R || ghost.x > T.W - R || ghost.y < R || ghost.y > T.H - R) continue;
          const toGhost = U.norm(ghost.x - cue.x, ghost.y - cue.y);
          const cut = U.angleBetween(toGhost.x, toGhost.y, toPocket.x, toPocket.y);
          if (cut > rad(80)) continue;
          const d1 = U.dist(cue.x, cue.y, ghost.x, ghost.y), d2 = U.dist(ball.x, ball.y, ap.x, ap.y);
          if (blocked(world, cue.x, cue.y, ghost.x, ghost.y, 2 * R - 1e-4, [0])) continue;   // 别把白球自己当成障碍
          if (blocked(world, ball.x, ball.y, ap.x, ap.y, 2 * R, [id])) continue;
          const score = cut * 2.2 + d2 * 0.5 + d1 * 0.25 + (p.type === 'side' ? 0.3 : 0) + (cut > rad(60) ? 0.5 : 0);
          out.push({ id, pocket: p.id, ap, ghost, cut, d1, d2, score });
        }
      }
    }
    out.sort((a, b) => a.score - b.score);
    return out;
  };

  /** 先估一个力度，再用模拟校验（没进加力，白球进袋减力） */
  AI.calibrate = function (world, cue, cand, spin) {
    const aim = U.norm(cand.ghost.x - cue.x, cand.ghost.y - cue.y);
    const vObj = Math.sqrt(cand.d2 / 2.49) * 1.55;                 // 目标球到袋口所需速度
    const vHit = vObj / Math.max(0.3, Math.cos(cand.cut) * 0.99);  // 白球碰撞时速度
    const v0 = Math.sqrt(vHit * vHit + 0.5 * cand.d1) + 0.08;
    let power = U.clamp(BA.speedToPower(v0), 18, 70);
    const elev = A.minElevation(cue, aim.x, aim.y);          // 贴库时杆尾要抬高，向前的力量会打折
    let pred = null, potted = false;
    for (let i = 0; i < 4; i++) {
      pred = A.predict(world, aim.x, aim.y, BA.powerToSpeed(power), spin, { elev });
      potted = pred.pocketed.some(p => p.id === cand.id && p.pocket === cand.pocket);
      if (potted && !pred.cuePocketed) break;
      if (pred.cuePocketed) power *= 0.85; else power *= 1.2;
      if (power > 75) { power = 75; break; }
      if (power < 12) { power = 12; break; }
    }
    return { aim, power, pred, potted, scratch: pred.cuePocketed, elev };
  };

  AI.plan = function (world, rules, level) {
    const idx = rules.turn, targets = rules.legalTargets(world, idx), cue = world.cue();
    const err = rad(level === 'easy' ? 1.1 : 0.4);
    const cands = AI.candidates(world, targets, cue);
    if (!cands.length) {
      const plan = AI.safety(world, targets, err);
      if (rules.opts.callEight && rules.onEight(world)) {
        const ball = world.ball(8);
        const distance = p => U.dist(ball.x, ball.y, p.aim.x, p.aim.y);
        const pocket = T.pockets.reduce((a, b) => distance(a) < distance(b) ? a : b);
        plan.calledPocket = pocket.id;
        plan.desc += '，指定' + pocket.name;
      }
      return plan;
    }
    const top = cands.slice(0, level === 'easy' ? 2 : 5);
    let best = null;
    for (const c of top) {
      const spins = [{ a: 0, b: 0 }, { a: 0, b: 0.55 }, { a: 0, b: -0.55 }];
      let found = null;
      for (const spin of spins) {
        const cal = AI.calibrate(world, cue, c, spin);
        const rank = cal.potted && !cal.scratch ? 3 : (!cal.scratch ? 1 : 0);
        const score = rank * 10 - c.score - Math.abs(spin.b) * 0.4;
        if (!found || score > found.score) found = { ...cal, cand: c, spin, score, rank };
        if (rank === 3) break;
      }
      if (!best || found.score > best.score) best = found;
      if (best.rank === 3 && level !== 'easy') break;
    }
    const aimAng = Math.atan2(best.aim.y, best.aim.x) + (Math.random() * 2 - 1) * err;
    const dir = { x: Math.cos(aimAng), y: Math.sin(aimAng) };
    const noise = 1 + (Math.random() * 2 - 1) * (level === 'easy' ? 0.14 : 0.05);
    const power = U.clamp(best.power * noise, 10, 80);
    return {
      dir, power, spin: best.spin, elev: best.elev || 0,
      calledPocket: best.cand.id === 8 ? best.cand.pocket : null,
      desc: (best.potted ? '尝试把 ' : '没把握，试打 ') + best.cand.id + ' 号球进' + T.pocket(best.cand.pocket).name
    };
  };

  AI.safety = function (world, targets, err) {
    const cue = world.cue();
    let best = null;
    for (const id of targets) {
      const b = world.ball(id);
      if (!b || !b.active) continue;
      if (blocked(world, cue.x, cue.y, b.x, b.y, R2(), [0, id])) continue;
      const d = U.dist(cue.x, cue.y, b.x, b.y);
      if (!best || d < best.d) best = { b, d };
    }
    if (!best) {
      // 全被挡住：朝最近的合法球方向打，至少争取碰库
      let near = null;
      for (const id of targets) {
        const b = world.ball(id);
        if (b && b.active && (!near || U.dist(cue.x, cue.y, b.x, b.y) < U.dist(cue.x, cue.y, near.x, near.y))) near = b;
      }
      if (!near) return { dir: { x: 1, y: 0 }, power: 35, spin: { a: 0, b: 0 }, desc: '防守' };
      const a = U.norm(near.x - cue.x, near.y - cue.y);
      return { dir: rot(a.x, a.y, err * 3), power: 45, spin: { a: 0, b: 0 }, desc: '防守：碰 ' + near.id + ' 号', safety: true };
    }
    const aim = U.norm(best.b.x - cue.x, best.b.y - cue.y);
    // 让目标球至少滚半米去碰库，避免"无球碰库"犯规
    const v = Math.sqrt((best.d + 0.6) / 2.49) + 0.15;
    return {
      dir: rot(aim.x, aim.y, (Math.random() * 2 - 1) * err),
      power: U.clamp(BA.speedToPower(v), 22, 48),
      spin: { a: 0, b: 0 },
      desc: '防守：轻碰 ' + best.b.id + ' 号球', safety: true
    };
  };

  AI.breakShot = function () {
    const cue = { x: T.headString - 0.08, y: T.H / 2 + U.rand(-0.02, 0.02) };
    const apex = T.footSpot;
    const dir = U.norm(apex.x - cue.x, apex.y - cue.y + U.rand(-0.008, 0.008));
    return { pos: cue, dir, power: 100, spin: { a: 0, b: 0.2 }, desc: '开球' };
  };

  /** 自由球摆位：优先摆成直球 */
  AI.placeCue = function (world, rules) {
    const targets = rules.legalTargets(world);
    const R = T.R, spots = [];
    for (const id of targets) {
      const ball = world.ball(id);
      if (!ball || !ball.active) continue;
      for (const p of T.pockets) {
        const d = U.norm(ball.x - p.aim.x, ball.y - p.aim.y);
        const d2 = U.dist(ball.x, ball.y, p.aim.x, p.aim.y);
        if (blocked(world, ball.x, ball.y, p.aim.x, p.aim.y, R2(), [0, id])) continue;
        for (const back of [0.45, 0.3, 0.65, 0.2]) {
          const pos = { x: ball.x + d.x * (2 * R + back), y: ball.y + d.y * (2 * R + back) };
          if (!BA.canPlaceCue(world, pos.x, pos.y)) continue;
          spots.push({ pos, score: d2 * 0.6 + Math.abs(back - 0.4) + (p.type === 'side' ? 0.3 : 0) });
          break;
        }
      }
    }
    if (spots.length) { spots.sort((a, b) => a.score - b.score); return spots[0].pos; }
    // 兜底：台面中央附近找空位
    for (let r = 0; r < 0.6; r += 0.05) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const pos = { x: T.W / 2 + Math.cos(a) * r, y: T.H / 2 + Math.sin(a) * r * 0.5 };
        if (BA.canPlaceCue(world, pos.x, pos.y)) return pos;
      }
    }
    return { x: T.W / 2, y: T.H / 2 };
  };
})(typeof window !== 'undefined' ? window : globalThis);
