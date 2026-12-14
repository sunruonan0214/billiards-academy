/* 击球记录器：一杆球里发生了什么（进球、首碰、碰库、白球停点） */
(function (g) {
  const BA = g.BA = g.BA || {};
  const T = BA.Table, P = BA.CONFIG.physics, U = BA.Util;

  // 球心速度与底部球面的相对滑动速度分别判断，避免把逆旋误标为回拉。
  function phase(b) {
    if (b.z > 0.0003) return '腾空';
    if (b.speed < 0.001) return '旋转';
    const slip = b.slip(T.R);
    if (Math.hypot(slip.x,slip.y) < 1e-4) return '滚动';
    const top = T.R*(b.wy*b.vx-b.wx*b.vy)/b.speed;
    return top < -0.02 ? '下旋' : top > b.speed+0.02 ? '上旋' : '滑动';
  }

  class ShotTracker {
    constructor(world, meta) {
      this.world = world;
      this.meta = meta || {};             // {power, spin}
      const cue = world.cue();
      const dir = cue && cue.speed > 0 ? U.norm(cue.vx, cue.vy) : null;
      this.aimedContact = dir && BA.Assist.firstContact(world, cue.x, cue.y, dir.x, dir.y);
      this.pocketed = [];                 // [{id, pocket}]
      this.cuePocketed = false;
      this.cuePocket = null;
      this.firstHit = null;               // 白球最先碰到的目标球
      this.cut = null;
      this.contactIndex = -1;             // 轨迹中首碰发生在第几个点
      this.contact = null;                // 首碰时白球位置
      this.objCushion = false;            // 被首碰的目标球是否撞库（进了袋就不算）
      this.firstBallPocketed = false;
      this.cueCushionBefore = 0;          // 首碰之前白球碰库次数
      this.cushions = 0;                  // 总碰库次数
      this.maxHit = 0;
      this.cuePath = [];
      this.objectPath = [];
      this.dir = dir;
      this.cueRail = false;
      this.motion = { cue: '', object: '', slid: false, initial: '', drewBack: false };
    }
    // 按物理步长记录阶段，短暂滑动也不会因为手机掉帧而丢失。
    sampleMotion() {
      const m = this.motion, c = this.world.cue(), ob = this.world.ball(this.firstHit);
      if (c && c.active && c.moving()) {
        const d = this.dir;
        if (this.firstHit != null && d && !this.cueRail && this.meta.spin && this.meta.spin.b < 0 &&
            c.vx*d.x + c.vy*d.y < -0.01) m.drewBack = true;
        m.cue = m.drewBack && !this.cueRail ? '回拉' : phase(c);
        if (!m.initial && m.cue !== '腾空') m.initial = m.cue;
      }
      if (ob && ob.active && ob.moving()) {
        m.object = phase(ob);
        if (m.object === '滑动') m.slid = true;
      }
    }
    samplePaths() {
      const c = this.world.cue(), ob = this.world.ball(this.firstHit);
      if (c && c.active) this.cuePath.push([c.x,c.y]);
      if (ob && ob.active && ob.moving()) this.objectPath.push([ob.x,ob.y]);
    }
    onEvent(e) {
      if (e.type === 'hit') {
        this.maxHit = Math.max(this.maxHit, e.speed);
        if (this.firstHit === null && (e.a === 0 || e.b === 0)) {
          this.firstHit = e.a === 0 ? e.b : e.a;
          this.cut = e.cut;
          this.contactIndex = this.cuePath.length;
          const ob = this.world.ball(this.firstHit);
          if (ob && this.world.visual) this.objectPath.push([ob.x,ob.y]);
          this.objStart = ob ? { x: ob.x, y: ob.y } : null;     // 被撞球的起始位置（用来判断是不是力量不够）
          const c = this.world.cue();
          this.contact = { x: c.x, y: c.y };
        }
      } else if (e.type === 'cushion') {
        this.cushions++;
        if (e.id === 0) this.cueRail = true;
        if (e.id === this.firstHit && this.firstHit !== null && !this.firstBallPocketed) this.objCushion = true;
        if (e.id === 0 && this.firstHit === null) this.cueCushionBefore++;
        else if (e.id !== 0) { (this.objCushionIds = this.objCushionIds || new Set()).add(e.id); }
      } else if (e.type === 'pocket') {
        if (this.world.visual && e.id === this.firstHit) this.objectPath.push([e.x,e.y]);
        if (e.id === 0) { this.cuePocketed = true; this.cuePocket = e.pocket; }
        else {
          this.pocketed.push({ id: e.id, pocket: e.pocket });
          if (e.id === this.firstHit) this.firstBallPocketed = true;
        }
      }
    }
    finish() {
      const c = this.world.cue();
      const cueFinal = c && c.active ? { x: c.x, y: c.y } : null;
      return {
        pocketed: this.pocketed.map(p => p.id), pocketList: this.pocketed,
        cuePocketed: this.cuePocketed, cuePocket: this.cuePocket,
        cueFinal, firstHit: this.firstHit, contact: this.contact,
        aimedContact: this.aimedContact,
        objCushion: this.objCushion, cueCushionBefore: this.cueCushionBefore,
        cushions: this.cushions, maxHit: this.maxHit,
        objStart: this.objStart, objTravel: (() => {            // 被撞球直线走了多远（没进袋、没撞库时有意义）
          const ob = this.firstHit != null ? this.world.ball(this.firstHit) : null;
          return ob && ob.active && this.objStart ? U.dist(ob.x, ob.y, this.objStart.x, this.objStart.y) : null;
        })(),
        power: this.meta.power, spin: this.meta.spin, elev: this.meta.elev || 0,
        objCushionIds: this.objCushionIds ? [...this.objCushionIds] : [],     // 碰过库的目标球（开球判定用）
        cut: this.cut,
        cuePath: this.cuePath, contactIndex: this.contactIndex, objectPath: this.objectPath, motion: this.motion
      };
    }
  }

  /** 同步跑完一杆（测试 / 校准 / 示范用），返回 {result, events} */
  BA.simulateShot = function (world, dir, power, spin, onStep, elev) {
    world.drainEvents();
    world.strike(dir.x, dir.y, BA.powerToSpeed(power), spin, elev || 0);
    const tr = new ShotTracker(world, { power, spin, elev: elev || 0 });
    const maxSteps = Math.ceil(P.maxShotTime / P.dt);
    let n = 0;
    while (!world.allStopped() && n < maxSteps) {
      world.step(P.dt); n++;
      for (const e of world.drainEvents()) tr.onEvent(e);
      if (world.visual) tr.sampleMotion();
      if (n % 6 === 0) tr.samplePaths();
      if (onStep) onStep(world);
    }
    return tr.finish();
  };

  BA.ShotTracker = ShotTracker;
})(typeof window !== 'undefined' ? window : globalThis);
