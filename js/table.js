/* 球台几何：袋口、库边线段、置球点、开球线、摆球 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util;

  const T = BA.Table = {
    W: 0, H: 0, R: 0,
    pockets: [],      // {id, name, type, cx, cy, r, mouth:{x,y}, aim:{x,y}}
    segments: [],     // 库边 + 袋口斜面：{ax,ay,bx,by, cushion:true/false}
    headString: 0, footSpot: { x: 0, y: 0 }, headSpot: { x: 0, y: 0 },

    build() {
      const C = BA.CONFIG, tb = C.table;
      const pk = C.pockets[C.pocketLevel] || C.pockets.standard;
      const W = tb.W, H = tb.H, R = tb.R, CW = tb.cushion;
      const c = pk.cornerMouth / Math.SQRT2;   // 角袋口参数：袋角到两条库边延长线交点的距离
      const cs = pk.sideMouth / 2;             // 中袋半口宽
      this.W = W; this.H = H; this.R = R; this.c = c; this.cs = cs;
      this.version = (this.version || 0) + 1;

      const pockets = [], segs = [];
      // 从圆外一点 P 作圆的切线，返回两条切线方向中"朝台外"的那一条
      const tangentFrom = (P, ctr, rad, out) => {
        const vx = ctr.x - P.x, vy = ctr.y - P.y, L = Math.hypot(vx, vy), th = Math.asin(Math.min(1, rad / L));
        let best = null;
        for (const sgn of [1, -1]) {
          const a = sgn * th, ca = Math.cos(a), sa = Math.sin(a);
          const tx = (vx * ca - vy * sa) / L, ty = (vx * sa + vy * ca) / L;
          if (!best || tx * out.x + ty * out.y > best.tx * out.x + best.ty * out.y) best = { tx, ty };
        }
        return best;
      };
      const toDepth = (P, t, out) => ({ x: P.x + t.tx * (CW / (t.tx * out.x + t.ty * out.y)), y: P.y + t.ty * (CW / (t.tx * out.x + t.ty * out.y)) });

      // ---------- 角袋：洞口是一个真正的圆，圆穿过两侧库边末端；库边沿圆的切线方向收口 ----------
      // xe：库边末端到角点的距离；kc：洞心在角点外侧（沿两条库边方向各 kc）
      // rh：洞口圆半径，圆正好穿过两侧库边末端；r：落袋圆半径（球心越过洞沿即落袋）
      const xe = 0.823 * c, kc = 0.08 * c, r = 0.73 * c, rh = 0.747 * c;
      for (const k of [
        { id: 'bl', name: '左下角袋', cx: 0, sx: 1, cy: 0, sy: 1 },
        { id: 'br', name: '右下角袋', cx: W, sx: -1, cy: 0, sy: 1 },
        { id: 'tl', name: '左上角袋', cx: 0, sx: 1, cy: H, sy: -1 },
        { id: 'tr', name: '右上角袋', cx: W, sx: -1, cy: H, sy: -1 }
      ]) {
        const { cx, cy, sx, sy } = k;
        const center = { x: cx - sx * kc, y: cy - sy * kc };
        const tipA = { x: cx + sx * xe, y: cy }, tipB = { x: cx, y: cy + sy * xe };
        // 末端面：从库边末端沿洞口圆的切线、朝台外走到胶皮底部。洞口看起来是圆的，切线不插进洞里
        const outA = { x: 0, y: -sy }, outB = { x: -sx, y: 0 };
        const faceA = toDepth(tipA, tangentFrom(tipA, center, rh, outA), outA);
        const faceB = toDepth(tipB, tangentFrom(tipB, center, rh, outB), outB);
        segs.push({ ax: tipA.x, ay: tipA.y, bx: faceA.x, by: faceA.y, cushion: true });
        segs.push({ ax: tipB.x, ay: tipB.y, bx: faceB.x, by: faceB.y, cushion: true });
        const mouth = { x: cx + sx * 0.58 * c, y: cy + sy * 0.58 * c };
        pockets.push({
          id: k.id, name: k.name, type: 'corner', cx: center.x, cy: center.y, r, rh,
          mouth, aim: { x: U.lerp(mouth.x, center.x, 0.25), y: U.lerp(mouth.y, center.y, 0.25) },
          tips: [tipA, tipB], faces: [faceA, faceB],
          hole: [{ type: 'circle', x: center.x, y: center.y, r: rh }]
        });
      }
      // ---------- 中袋：洞口是圆，两侧斜面与圆相切 ----------
      for (const s of [{ id: 'bs', name: '下中袋', cy: 0, sy: 1 }, { id: 'ts', name: '上中袋', cy: H, sy: -1 }]) {
        const cy = s.cy, sy = s.sy, out = { x: 0, y: -sy };
        const tL = { x: W / 2 - cs, y: cy }, tR = { x: W / 2 + cs, y: cy };
        const center = { x: W / 2, y: cy - sy * 0.45 * cs }, r = 0.72 * cs, rh = 1.08 * r;
        const fL = toDepth(tL, tangentFrom(tL, center, rh, out), out), fR = toDepth(tR, tangentFrom(tR, center, rh, out), out);
        segs.push({ ax: tL.x, ay: tL.y, bx: fL.x, by: fL.y });
        segs.push({ ax: tR.x, ay: tR.y, bx: fR.x, by: fR.y });
        pockets.push({
          id: s.id, name: s.name, type: 'side', cx: center.x, cy: center.y, r, rh,
          mouth: { x: W / 2, y: cy }, aim: { x: W / 2, y: cy - sy * 0.25 * cs },
          tips: [tL, tR], faces: [fL, fR],
          hole: [{ type: 'circle', x: center.x, y: center.y, r: rh }]
        });
      }
      // ---------- 库边胶皮（鼻线） ----------
      const cushions = [
        { ax: xe, ay: 0, bx: W / 2 - cs, by: 0 },
        { ax: W / 2 + cs, ay: 0, bx: W - xe, by: 0 },
        { ax: xe, ay: H, bx: W / 2 - cs, by: H },
        { ax: W / 2 + cs, ay: H, bx: W - xe, by: H },
        { ax: 0, ay: xe, bx: 0, by: H - xe },
        { ax: W, ay: xe, bx: W, by: H - xe }
      ];
      for (const s of cushions) segs.push({ ...s, cushion: true });

      this.pockets = pockets;
      this.segments = segs;
      this.cushions = cushions;
      this.headString = W / 4;
      this.footSpot = { x: 3 * W / 4, y: H / 2 };
      this.headSpot = { x: W / 4, y: H / 2 };
      return this;
    },

    pocket(id) { return this.pockets.find(p => p.id === id); },

    // 台面内的安全放置区域（不碰库边）
    clampInside(x, y) {
      const R = this.R;
      return { x: U.clamp(x, R, this.W - R), y: U.clamp(y, R, this.H - R) };
    },

    // 标准黑八摆球：8 号在第三排中央，两底角一全色一花色
    // 球堆是贴紧的（和真实比赛一样压实），各球之间只留零点几毫米的随机细缝。
    // 球堆太松的话，开球的力量会沿直线一颗一颗传下去，只有最后一两颗球飞得出去，其余的留在原地。
    rackPositions() {
      const R = this.R, f = this.footSpot, mm = 0.001;
      const dx = 2 * R * Math.cos(Math.PI / 6), dy = 2 * R, pos = [];
      for (let row = 0; row < 5; row++) {
        for (let j = 0; j <= row; j++) {
          const ax = row * dx, ay = (j - row / 2) * dy, L = Math.hypot(ax, ay);
          const r = row ? U.rand(0.05, 0.4) * mm : 0;      // 顶点球不动，其余沿远离顶点的方向略微散开
          pos.push({ row, col: j, x: f.x + ax + (L ? ax / L * r : 0), y: f.y + ay + (L ? ay / L * r : 0) });
        }
      }
      // 保证任意两球不重叠（至少留 0.08 毫米）
      const min = 2 * R + 0.08 * mm;
      for (let it = 0; it < 30; it++) {
        let moved = false;
        for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
          const a = pos[i], b = pos[j], ddx = b.x - a.x, ddy = b.y - a.y, d = Math.hypot(ddx, ddy);
          if (d >= min) continue;
          const k = d > 1e-9 ? (min - d) / 2 / d : 0;
          const sx = d > 1e-9 ? ddx * k : min / 2, sy = d > 1e-9 ? ddy * k : 0;
          a.x -= sx; a.y -= sy; b.x += sx; b.y += sy; moved = true;
        }
        if (!moved) break;
      }
      return pos;
    },

    // 返回 [{id, x, y}] 的完整摆球
    rack() {
      const pos = this.rackPositions();
      const solids = U.shuffle([1, 2, 3, 4, 5, 6, 7]);
      const stripes = U.shuffle([9, 10, 11, 12, 13, 14, 15]);
      const assign = {};
      // 第三排中间 = 8 号
      const eight = pos.find(p => p.row === 2 && p.col === 1);
      assign[`${eight.row}-${eight.col}`] = 8;
      // 最后一排两角：一全色一花色
      const leftFirst = Math.random() < 0.5;
      assign['4-0'] = leftFirst ? solids.pop() : stripes.pop();
      assign['4-4'] = leftFirst ? stripes.pop() : solids.pop();
      let si = 0, pi = 0;
      for (const p of pos) {
        const key = `${p.row}-${p.col}`;
        if (assign[key] != null) continue;
        if (Math.random() < 0.5 && si < solids.length) assign[key] = solids[si++];
        else if (pi < stripes.length) assign[key] = stripes[pi++];
        else assign[key] = solids[si++];
      }
      return pos.map(p => ({ id: assign[`${p.row}-${p.col}`], x: p.x, y: p.y }));
    }
  };

  T.build();
})(typeof window !== 'undefined' ? window : globalThis);
