/* 主程序：状态机、游戏循环、输入、课程流程、对局流程 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, C = BA.CONFIG, T = BA.Table, P = C.physics, A = BA.Assist, L = BA.Lessons, Cam = BA.Camera;
  let UI, Rd, S;

  const app = BA.app = {
    mode: 'lessons',
    state: 'idle',                 // idle | aim | strike | moving | place | ai | over
    world: new BA.World(),
    rules: null,
    lesson: { index: -1, stage: 0, st: null, snapshot: null, feedback: null, theoryCollapsed: false, hintOpen: false },
    progress: {},
    settings: {},
    assistOverride: null,
    aim: { angle: 0, power: 35, spin: { a: 0, b: 0 } },
    elev: { auto: true, deg: 0 },          // 杆尾抬高：自动 = 刚好越过库边
    playback: 1,                           // 击球播放速度（慢速看得清白球轨迹）
    mouse: { sx: 0, sy: 0, inside: false },
    pulling: false,
    orbit: null,                           // 右键拖动旋转视角
    guide: null, dirty: true, lastGuide: 0,
    strike: null, tracker: null, sinking: [], accum: 0, stepCount: 0,
    trail: null,                           // 上一杆白球实际轨迹 {path, contactIndex}
    lastShot: null,                        // 上一杆（用于慢放回放）{before, after, dir, power, spin, elev}
    replay: false, replayState: 'idle',    // 正在回放
    advance: null,                         // 课程里"空格 = 继续/重试"要执行的函数
    placeKitchen: false, placePos: null,
    demoActive: false, demoSnapshot: null, demoInfo: null,
    aiTimer: null, pendingTimer: null,
    log: []
  };

  const STAGES_TOTAL = () => L.list[app.lesson.index].stages.length;

  // ------------------------------------------------------------ 设置
  function loadSettings() {
    app.settings = Object.assign({ pocketLevel: 'standard', cloth: 'green', sound: 'on', callEight: 'on', aiLevel: 'hard', assistGame: 'full',
      viewMode: '3d', playback: 1, trail: true, elevAuto: true, elevDeg: 0 }, U.storage.get('ba-settings', {}));
    applyPocketLevel();
    applySettings();
    app.progress = U.storage.get('ba-progress', {});
    Cam.mode = app.settings.viewMode === 'top' ? 'top' : '3d';
    app.playback = +app.settings.playback || 1;
    app.elev.auto = app.settings.elevAuto !== false;
    app.elev.deg = +app.settings.elevDeg || 0;
  }
  function applyPocketLevel() {
    if (C.pocketLevel === app.settings.pocketLevel) return;
    C.pocketLevel = app.settings.pocketLevel;
    T.build();
    Rd.invalidate();
  }
  function applySettings() {
    S.enabled = app.settings.sound !== 'off';
    U.storage.set('ba-settings', app.settings);
    if (BA.Render) BA.Render.invalidate();       // 球台尺寸变了，重画底图
  }
  function saveSettings() { U.storage.set('ba-settings', app.settings); }
  function clothColor() { return app.settings.cloth === 'blue' ? '#1f5fa6' : C.colors.cloth; }

  app.effectiveAssist = function () {
    if (app.mode === 'lessons') {
      if (app.assistOverride) return app.assistOverride;
      return app.lesson.st ? app.lesson.st.assist : 'full';
    }
    return app.assistOverride || app.settings.assistGame;
  };
  app.isAiTurn = function () { return app.mode === 'ai' && !!app.rules && !app.rules.over && app.rules.turn === 1; };

  // ------------------------------------------------------------ 抬杆与视角
  function aimDir() { return { x: Math.cos(app.aim.angle), y: Math.sin(app.aim.angle) }; }
  app.aimLocked = () => app.state !== 'aim' || app.isAiTurn() || app.demoActive || UI.isModalOpen() ||
    !!(app.lesson.st && app.lesson.st.aimLock);
  app.fineAim = function (degrees) {
    if (app.aimLocked()) return;
    app.aim.angle += U.rad(degrees);
    app.dirty = true;
    UI.updateElev();
  };
  /** 贴库 / 近库时，杆尾至少要抬多高（度）才能越过库边 */
  app.minElevation = function (dir) {
    const cue = app.world.cue();
    return cue && cue.active ? A.minElevation(cue, (dir || aimDir()).x, (dir || aimDir()).y) : 0;
  };
  /** 本杆实际使用的抬杆角度：自动取最低值；手动时不能低于最低值 */
  app.elevation = function (dir) {
    const m = app.minElevation(dir);
    return app.elev.auto ? m : Math.min(50, Math.max(app.elev.deg, m));
  };
  app.setSpin = function (a, b) {
    app.aim.spin = { a: Math.round(a * 100) / 100, b: Math.round(b * 100) / 100 };
    app.dirty = true;
    UI.drawSpin(app.aim.spin);
    UI.updateControls();
  };
  app.setPower = function (p) {
    app.aim.power = U.clamp(Math.round(p), 5, 100);
    app.dirty = true;
    UI.updateControls();
  };
  app.setElev = function (deg, auto) {
    if (auto != null) app.elev.auto = !!auto;
    app.elev.deg = U.clamp(Math.round(deg), 0, 50);
    app.settings.elevAuto = app.elev.auto; app.settings.elevDeg = app.elev.deg;
    saveSettings();
    app.dirty = true;
    UI.updateElev();
  };
  // 只在用户放大后、球将要出画时跟随。手动移动视角后让用户接管。
  let autoPan = null;
  function followBall() {
    if (Cam.zoom <= 1 || !app.tracker || app.tracker.manualView) return;
    const b = app.world.ball(app.tracker.firstHit || 0);
    if (!b || !b.active) return;
    const p = Cam.pt(b.x,b.y,T.R);
    const inset = Math.min(Cam.w/4,Cam.h/4, 14 + T.R*Cam.pxPerM(p.d));
    const x = U.clamp(p.x,inset,Cam.w-inset), y = U.clamp(p.y,inset,Cam.h-inset);
    if (x === p.x && y === p.y) return;
    if (!autoPan) autoPan = { x:Cam.panX, y:Cam.panY };
    Cam.zoomAt(Cam.zoom,p,{x,y});
    Cam.update(Rd.width(),Rd.height());
    Rd.invalidate();
  }
  function restoreView() {
    if (!autoPan) return;
    Cam.panX = autoPan.x; Cam.panY = autoPan.y; autoPan = null;
    Cam.update(Rd.width(),Rd.height());
    Rd.invalidate();
  }
  function applyCam() {
    autoPan = null;
    if (app.tracker) app.tracker.manualView = true;
    Cam.update(Rd.width(), Rd.height());
    Rd.invalidate();
    app.dirty = true;
    UI.refreshViewbar();
  }
  function zoomTable(up) {
    const hit = app.guide && app.guide.assist !== 'none' && app.guide.contact;
    const focus = hit && hit.type === 'ball' ? hit.ball : app.world.cue();
    const point = app.state === 'aim' && focus && focus.active
      ? Cam.pt(focus.x, focus.y, T.R) : { x: Cam.w/2, y: Cam.h/2 };
    Cam.zoomAt(Cam.zoom * (up ? 1.4 : 1/1.4), point);
    applyCam();
  }

  // ------------------------------------------------------------ 动作分发
  app.action = function (act, d) {
    d = d || {};
    S.init(); S.resume();
    switch (act) {
      case 'nav': switchMode(d.mode); break;
      case 'assist': app.assistOverride = d.level; app.settings.assistGame = d.level; saveSettings(); app.dirty = true; UI.refreshNav(); break;
      case 'toggle-sound': app.settings.sound = app.settings.sound === 'on' ? 'off' : 'on'; applySettings(); updateSoundBtn(); break;
      case 'set':
        app.settings[d.key] = d.val;
        applySettings(); updateSoundBtn(); UI.settingsModal();
        break;
      case 'close-modal': UI.closeModal(); break;
      case 'reset-progress':
        if (window.confirm('清除所有课程的通关记录？此操作无法撤销。')) {
          app.progress = {}; U.storage.set('ba-progress', app.progress); UI.settingsModal(); UI.render();
        }
        break;
      case 'open-lesson': loadLesson(+d.i); break;
      case 'lesson-list': closeLesson(); break;
      case 'stage': clearTimeout(app.pendingTimer); app.advance = null; loadStage(+d.i); break;
      case 'demo': runDemo(); break;
      case 'reset': app.action('stage', { i: app.lesson.stage }); break;
      case 'retry': if (app.state === 'idle') lessonIdleKey(); break;
      case 'toggle-theory': app.lesson.theoryCollapsed = !app.lesson.theoryCollapsed; UI.render(); break;
      case 'toggle-hint': app.lesson.hintOpen = !app.lesson.hintOpen; UI.render(); break;
      case 'next-lesson': loadLesson(app.lesson.index + 1); break;
      case 'shoot': shoot(d.pulled); break;
      case 'replay': startReplay(); break;
      case 'new-game': startGame(); break;
      case 'ai-level': app.settings.aiLevel = app.settings.aiLevel === 'easy' ? 'hard' : 'easy'; applySettings(); UI.render(); break;
      case 'cam-toggle': Cam.mode = d.view === 'top' ? 'top' : d.view === '3d' ? '3d' : (Cam.mode === '3d' ? 'top' : '3d'); app.settings.viewMode = Cam.mode; saveSettings(); applyCam(); break;
      case 'cam-reset': Cam.reset(); applyCam(); break;
      case 'cam-zoom': zoomTable(+d.k > 0); break;
      case 'speed': app.playback = +d.v || 1; app.settings.playback = app.playback; saveSettings(); UI.refreshViewbar(); break;
      case 'trail': app.settings.trail = !app.settings.trail; saveSettings(); UI.refreshViewbar(); break;
    }
  };
  function updateSoundBtn() { document.getElementById('btn-sound').textContent = app.settings.sound === 'on' ? '🔊' : '🔇'; }

  function switchMode(mode) {
    if (mode === app.mode) return;
    clearTimeout(app.pendingTimer); clearTimeout(app.aiTimer); app.advance = null;
    UI.closeModal();
    app.mode = mode;
    app.assistOverride = null;
    app.demoActive = false; app.strike = null; app.tracker = null; app.sinking = []; app.guide = null;
    app.trail = null; app.lastShot = null; app.replay = false;
    if (mode === 'lessons') {
      app.rules = null;
      if (app.lesson.index >= 0) loadStage(app.lesson.stage); else showLobby();
    } else startGame();
    UI.render(); UI.updateControls(); UI.refreshNav();
  }

  // ------------------------------------------------------------ 课程流程
  function fitNewTable() {
    if (Cam.zoom > 1) { Cam.zoom = 1; applyCam(); }
  }
  // 课程大厅：台面摆一副标准球堆做展示
  function showLobby() {
    fitNewTable();
    app.demoActive = false; app.replay = false;
    app.world.load(T.rack().concat([{ id: 0, x: T.headString - 0.12, y: T.H / 2 }]));
    app.sinking = []; app.strike = null; app.tracker = null; app.guide = null; app.trail = null; app.lastShot = null;
    app.state = 'idle';
  }
  function loadLesson(i) {
    if (i < 0 || i >= L.list.length) return;
    clearTimeout(app.pendingTimer); app.advance = null;
    app.mode = 'lessons';
    app.assistOverride = null;
    app.lesson.index = i; app.lesson.feedback = null; app.lesson.theoryCollapsed = window.innerWidth <= 980; app.lesson.hintOpen = false;
    app.lesson.starts = [];
    loadStage(0);
  }
  function closeLesson() {
    clearTimeout(app.pendingTimer); app.advance = null;
    app.lesson.index = -1; app.lesson.st = null; app.rules = null;
    showLobby();
    UI.render(); UI.refreshNav(); UI.updateControls();
  }
  function loadStage(i) {
    fitNewTable();
    app.pinAim = false;
    applyPocketLevel();
    const les = app.lesson;
    les.st = L.setupStage(les.index, i, app.world, les.starts[i]);
    const cuePos = app.world.cue();
    les.starts[i] = { x: cuePos.x, y: cuePos.y };
    les.stage = i;
    app.guide = null;
    // 自由球阶段：白球先由玩家摆放（球台上先不显示白球）
    if (les.st.ballInHand) app.world.cue().active = false;
    app.placeKitchen = !!les.st.kitchen; app.placePos = null;
    les.snapshot = app.world.snapshot();
    les.feedback = null;
    app.aim.spin = { a: 0, b: 0 };
    const aimed = les.st.ballInHand && les.st.demo.place ? les.st.demo.place : cuePos;
    if (les.st.aimLock) app.aim.angle = Math.atan2(les.st.aimLock.y - aimed.y, les.st.aimLock.x - aimed.x);
    else {
      const first = app.world.balls.find(b => b.id !== 0);
      app.aim.angle = first ? Math.atan2(first.y - aimed.y, first.x - aimed.x) : 0;
    }
    app.aim.power = les.st.goal.minPower >= 80 ? 95 : 35;
    // 加塞课三杆共用示范力度，只改变打点，方便比较反弹方向。
    if (L.list[les.index].id === 'english') app.aim.power = les.st.demo.power;
    app.sinking = []; app.strike = null; app.tracker = null; app.demoActive = false; app.accum = 0;
    app.trail = null; app.lastShot = null; app.replay = false;
    app.state = les.st.ballInHand ? 'place' : 'aim'; app.dirty = true;
    resetLessonRules();
    UI.drawSpin(app.aim.spin);
    UI.render(); UI.refreshNav(); UI.updateControls();
  }
  function resetLessonRules() {
    if (app.lesson.st.rules) {
      app.rules = new BA.Rules8({ callEight: true });
      app.rules.reset(['你', '你']);
      app.rules.isBreak = false; app.rules.open = false;
      app.rules.players[0].group = 'stripe'; app.rules.players[1].group = 'solid'; app.rules.turn = 0;
    } else app.rules = null;
  }
  function resetStage() {
    app.pinAim = false;
    clearTimeout(app.pendingTimer); app.advance = null;
    const les = app.lesson;
    if (!les.st) return;
    app.world.restore(les.snapshot);
    app.sinking = []; app.strike = null; app.tracker = null; app.demoActive = false; app.accum = 0; app.guide = null;
    app.trail = null; app.lastShot = null; app.replay = false;
    resetLessonRules();
    les.feedback = null;
    app.placeKitchen = !!les.st.kitchen; app.placePos = null;
    app.state = les.st.ballInHand ? 'place' : 'aim'; app.dirty = true;
    autoCallPocket();
    UI.render(); UI.updateControls();
  }
  /** 暂停在 idle，稍后执行 fn；期间按空格可立即执行 */
  function schedule(fn, ms) {
    clearTimeout(app.pendingTimer);
    app.state = 'idle'; app.advance = fn;
    UI.updateControls(); UI.renderHud();
    app.pendingTimer = setTimeout(() => {
      if (app.advance !== fn) return;
      app.advance = null; fn();
    }, ms);
  }
  /** 课程里停在 idle（打完了）：空格 = 有待继续的就继续，否则重打本阶段 */
  function lessonIdleKey() {
    if (app.advance) { const fn = app.advance; clearTimeout(app.pendingTimer); app.advance = null; fn(); return; }
    resetStage();
  }
  function markPassed(li, si) {
    const id = L.list[li].id;
    const arr = app.progress[id] || (app.progress[id] = []);
    if (!arr.includes(si)) arr.push(si);
    U.storage.set('ba-progress', app.progress);
  }

  function runDemo() {
    if (app.state !== 'aim' && app.state !== 'idle' && app.state !== 'place') return;
    if (app.mode !== 'lessons' || app.lesson.index < 0) return;
    clearTimeout(app.pendingTimer); app.advance = null;
    resetStage();
    const st = app.lesson.st, shot = st.demo;
    if (shot.place) app.world.restoreCue(shot.place.x, shot.place.y);   // 自由球阶段：示范杆先把白球摆到示范位置
    app.demoSnapshot = app.world.snapshot();
    app.demoInfo = { spin: shot.spin, power: shot.power };
    app.demoActive = true;
    app.aim.angle = Math.atan2(shot.dir.y, shot.dir.x);
    app.aim.power = shot.power; app.aim.spin = { ...shot.spin };
    UI.drawSpin(app.aim.spin);
    app.strike = { t: -1.1, dir: shot.dir, power: shot.power, spin: shot.spin, elev: shot.elev || 0 };
    app.state = 'strike'; app.dirty = true;
    UI.updateControls(); UI.renderHud();
  }
  function finishDemo(r) {
    app.demoActive = false;
    app.world.restore(app.demoSnapshot);
    app.sinking = []; app.strike = null; app.tracker = null;
    app.aim.spin = { a: 0, b: 0 };
    app.trail = null; app.lastShot = null;
    if (app.lesson.st.rules) { app.rules.shot = null; app.rules.calledPocket = null; }
    const st = app.lesson.st;
    if (st.ballInHand) { app.world.cue().active = false; app.placeKitchen = !!st.kitchen; app.placePos = null; }   // 示范后回到"待摆放"
    const potted = r.pocketed.length ? '目标球进袋，' : '';
    const placed = st.demo.place ? `先把白球摆在 ${fmtPos(st.demo.place)}，` : '';
    app.lesson.feedback = { ok: true, msgs: [`示范：${placed}${L.spinName(app.demoInfo.spin)}、力度 ${Math.round(app.demoInfo.power)}%。${potted}白球停在 ${fmtPos(r.cueFinal)}。轮到你了。`] };
    app.state = st.ballInHand ? 'place' : 'aim'; app.dirty = true;
    UI.drawSpin(app.aim.spin);
    UI.render(); UI.updateControls();
  }
  const fmtPos = p => p ? `(${p.x.toFixed(2)}m, ${p.y.toFixed(2)}m)` : '袋里';

  function handleLessonShot(r) {
    const les = app.lesson, st = les.st;
    if (st.rules) { handleClearRun(r); return; }
    const ev = L.evaluate(st, r, app.world);
    if (!ev.ok) {
      const describe = shot => L.spinName(shot.spin) + ' ' + Math.round(shot.power) + '%';
      ev.comparison = '本杆 ' + describe(r) + '　·　示范 ' + describe(st.demo);
    }
    les.feedback = ev;
    S[ev.ok ? 'good' : 'bad']();
    if (ev.ok) {
      markPassed(les.index, les.stage);
      les.starts.length = les.stage + 1;
      les.starts[les.stage + 1] = r.cueFinal;
      schedule(() => {
        if (les.stage < STAGES_TOTAL() - 1) loadStage(les.stage + 1);
        else finishLesson();
      }, 1600);
      UI.render();
    } else {
      // 没打好：停在原地，保留白球轨迹，可以慢放回放，按空格重试
      app.state = 'idle'; app.advance = null;
      UI.render(); UI.updateControls(); UI.renderHud();
    }
  }
  function finishLesson() {
    const les = app.lesson, done = app.progress[L.list[les.index].id] || [];
    const missing = L.list[les.index].stages.findIndex((_, i) => !done.includes(i));
    les.feedback = { ok: true, msgs: [missing < 0
      ? '🎉 本课全部完成！可以重练，或返回课程列表。'
      : '本阶段完成。第 ' + (missing + 1) + ' 阶段还没通过，点击编号即可练习。'] };
    app.state = 'idle';
    UI.render(); UI.updateControls();
  }
  function handleClearRun(r) {
    const les = app.lesson, rules = app.rules;
    const res = rules.endShot(app.world);
    rules.turn = 0; rules.ballInHand = false;
    if (res.special === 'over') {
      const win = res.winner === 0;
      les.feedback = { ok: win, msgs: res.messages.concat([res.reason]) };
      if (win) {
        // 赢了：和其他课程一样，稍等片刻进入下一阶段（已是最后阶段则直接提示本课完成）
        markPassed(les.index, les.stage); S.good();
        if (les.stage < STAGES_TOTAL() - 1) schedule(() => loadStage(les.stage + 1), 1600);
        else finishLesson();
        UI.render(); UI.updateControls(); UI.renderHud();
      } else { S.bad(); app.state = 'idle'; app.advance = null; UI.render(); UI.updateControls(); }
      return;
    }
    if (res.foul) {
      les.feedback = { ok: false, msgs: res.messages.concat(['点「再练一次」重试。']) };
      S.bad(); app.state = 'idle'; app.advance = null;
      UI.render(); UI.updateControls(); return;
    }
    // 清台顺序练习：必须按 goal.order 指定的顺序进球
    const ord = les.st.goal.order;
    if (ord) {
      const potted = r.pocketed.filter(id => ord.includes(id));
      const seq = ord.filter(id => potted.includes(id) || (app.world.ball(id) && app.world.ball(id).active));
      const wrong = potted.some((id, k) => seq[k] !== id);
      if (wrong) {
        les.feedback = { ok: false, msgs: [`顺序不对：这一杆进了 ${potted.join('、')} 号球，但应该先打 ${seq[0]} 号球。难打的球要趁早处理——点「再练一次」重试。`] };
        S.bad(); app.state = 'idle'; app.advance = null;
        UI.render(); UI.updateControls(); return;
      }
    }
    les.feedback = { ok: true, msgs: res.messages.length ? res.messages : ['继续，下一杆。'] };
    app.state = 'aim'; app.dirty = true;
    autoCallPocket();
    UI.render(); UI.updateControls();
  }

  // ------------------------------------------------------------ 对局流程
  function log(m) { app.log.push(m); if (app.log.length > 30) app.log.shift(); }
  app.logMsg = log;

  function startGame() {
    fitNewTable();
    app.pinAim = false;
    app.aim = { angle: 0, power: 100, spin: { a: 0, b: 0 } };
    UI.drawSpin();
    applyPocketLevel();
    UI.closeModal();
    clearTimeout(app.pendingTimer); clearTimeout(app.aiTimer); app.advance = null;
    app.rules = new BA.Rules8({ callEight: app.settings.callEight === 'on' });
    app.rules.reset(app.mode === 'ai' ? ['你', '电脑'] : ['玩家一', '玩家二']);
    app.lesson.index = -1; app.lesson.st = null;
    app.world.load(T.rack().concat([{ id: 0, x: T.headString - 0.12, y: T.H / 2 }]));
    app.log = []; app.sinking = []; app.strike = null; app.tracker = null; app.demoActive = false; app.guide = null;
    app.trail = null; app.lastShot = null; app.replay = false;
    app.state = 'place'; app.placeKitchen = true; app.placePos = { x: T.headString - 0.12, y: T.H / 2 };
    log(app.mode === 'ai' ? '新局开始：把白球放在开球线后，点击确认后开球。' : '新局开始：白球放在开球线后开球。');
    UI.render(); UI.updateControls(); UI.refreshNav();
  }
  function rerack() {
    applyPocketLevel();
    app.world.load(T.rack().concat([{ id: 0, x: T.headString - 0.12, y: T.H / 2 }]));
    app.sinking = []; app.guide = null; app.trail = null; app.lastShot = null;
    if (app.isAiTurn()) { aiPlaceAndShoot(true); }
    else { app.state = 'place'; app.placeKitchen = true; app.placePos = { x: T.headString - 0.12, y: T.H / 2 }; }
  }

  function handleGameShot(r) {
    const rules = app.rules;
    const res = rules.endShot(app.world);
    for (const m of res.messages) log(m);
    if (res.special === 'rerack') { rerack(); UI.render(); UI.updateControls(); return; }
    if (res.special === 'over') {
      app.state = 'over';
      UI.render(); UI.updateControls();
      const youWon = res.winner === 0;
      UI.gameOverModal(app.mode === 'ai' ? (youWon ? '🎉 你赢了！' : '电脑获胜') : (res.winner === 0 ? '玩家一获胜' : '玩家二获胜'),
        [res.reason, `本局共 ${rules.shotCount} 杆`]);
      return;
    }
    afterTurn();
  }
  function afterTurn() {
    const cue = app.world.cue();
    if (app.rules.ballInHand || !cue || !cue.active) {
      if (app.isAiTurn()) aiPlaceAndShoot(false);
      else {
        if (!cue || !cue.active) app.world.restoreCue(T.W / 2, T.H / 2);
        app.world.cue().active = false;            // 摆放期间不画真实白球，只画跟随鼠标的虚影
        app.state = 'place'; app.placeKitchen = false; app.placePos = null;
        log('自由球：点击台面任意空位放置白球。');
      }
    } else if (app.isAiTurn()) aiShoot();
    else { app.state = 'aim'; app.dirty = true; autoCallPocket(); }
    UI.render(); UI.updateControls(); UI.refreshNav();
  }

  function needPocketPick() {
    const r = app.rules;
    return !!(r && r.opts.callEight && !r.over && r.onEight(app.world) && !app.isAiTurn());
  }
  function autoCallPocket() {
    if (!needPocketPick() || app.rules.calledPocket) return;
    try {
      const cands = BA.AI.candidates(app.world, [8], app.world.cue());
      if (cands.length) app.rules.calledPocket = cands[0].pocket;
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------ AI
  function aiShoot() {
    app.state = 'ai'; app.guide = null;
    UI.render(); UI.updateControls();
    clearTimeout(app.aiTimer);
    app.aiTimer = setTimeout(() => {
      if (app.mode !== 'ai' || !app.isAiTurn()) return;
      let plan;
      try { plan = BA.AI.plan(app.world, app.rules, app.settings.aiLevel); }
      catch (e) { plan = { dir: { x: 1, y: 0 }, power: 40, spin: { a: 0, b: 0 }, desc: '防守' }; }
      firePlan(plan);
    }, 450);
  }
  function aiPlaceAndShoot(isBreak) {
    app.state = 'ai'; UI.render();
    clearTimeout(app.aiTimer);
    app.aiTimer = setTimeout(() => {
      if (app.mode !== 'ai' || !app.isAiTurn()) return;
      let plan;
      if (isBreak || app.rules.isBreak) {
        const b = BA.AI.breakShot();
        app.world.restoreCue(b.pos.x, b.pos.y);
        plan = { dir: b.dir, power: 100, spin: b.spin, desc: '开球', calledPocket: null };
      } else {
        const pos = BA.AI.placeCue(app.world, app.rules);
        app.world.restoreCue(pos.x, pos.y);
        app.rules.ballInHand = false;
        try { plan = BA.AI.plan(app.world, app.rules, app.settings.aiLevel); }
        catch (e) { plan = { dir: { x: 1, y: 0 }, power: 40, spin: { a: 0, b: 0 }, desc: '防守' }; }
      }
      firePlan(plan);
    }, 500);
  }
  function firePlan(plan) {
    const cue = app.world.cue();
    app.rules.calledPocket = plan.calledPocket || null;
    log('电脑：' + (plan.desc || '击球'));
    app.aim.angle = Math.atan2(plan.dir.y, plan.dir.x);
    app.aim.power = plan.power; app.aim.spin = { ...plan.spin };
    UI.drawSpin(app.aim.spin);
    app.trail = null; app.lastShot = null;
    app.strike = { t: -0.9, dir: plan.dir, power: plan.power, spin: plan.spin, elev: cue ? A.minElevation(cue, plan.dir.x, plan.dir.y) : 0 };
    app.state = 'strike'; app.dirty = true;
    UI.render();
  }

  // ------------------------------------------------------------ 击球
  function shoot(pulled = false) {
    if (app.state !== 'aim' || app.demoActive || app.isAiTurn() || UI.isModalOpen()) return;
    if (needPocketPick() && !app.rules.calledPocket) { UI.toast('请先点击袋口，指定 8 号球要进的袋。'); return; }
    app.pinAim = false;
    const dir = aimDir();
    app.strike = { t: pulled ? 0.3 : 0, dir, power: app.aim.power, spin: { ...app.aim.spin }, elev: app.elevation(dir) };
    app.state = 'strike';
    UI.updateControls();
  }
  function fire() {
    const s = app.strike, cue = app.world.cue(), elev = s.elev || 0;
    app.world.drainEvents();
    if (!app.replay && !app.demoActive) app.lastShot = { before: app.world.snapshot(), dir: { ...s.dir }, power: s.power, spin: { ...s.spin }, elev };
    app.world.strike(s.dir.x, s.dir.y, BA.powerToSpeed(s.power), s.spin, elev);
    if (app.rules && !app.replay) app.rules.beginShot(app.world);
    app.tracker = new BA.ShotTracker(app.world, { power: s.power, spin: s.spin, elev });
    if (cue && cue.active) app.tracker.cuePath.push([cue.x, cue.y]);
    app.trail = null;
    app.strike = null; app.guide = null; app.state = 'moving'; app.accum = 0; app.stepCount = 0;
    if (!app.replay) S.strike(s.power);
    UI.updateControls(); UI.renderHud();
  }
  function onEvent(e) {
    if (e.type === 'hit') S.hit(e.speed);
    else if (e.type === 'cushion') S.cushion(e.speed);
    else if (e.type === 'pocket') {
      S.pocket();
      const b = app.world.ball(e.id);
      if (b) app.sinking.push({ ball: b, x0: b.x, y0: b.y, pocket: e.pocket, t: 0 });
    }
    if (app.tracker) app.tracker.onEvent(e);
    if (app.rules && !app.replay) app.rules.onEvent(e);
  }
  function endShot() {
    const r = app.tracker ? app.tracker.finish() : null;
    app.tracker = null; app.accum = 0;
    if (r) app.trail = {
      path: r.cuePath, objectPath: r.objectPath, contactIndex: r.contactIndex,
      firstHit: r.firstHit, motion: r.motion
    };
    if (app.replay) { finishReplay(); return; }
    if (app.lastShot) {
      app.lastShot.after = app.world.snapshot();
      app.lastShot.firstHit = r && r.firstHit;
    }
    app.state = 'idle';
    if (app.demoActive) { finishDemo(r); return; }
    if (app.mode === 'lessons') { if (r) handleLessonShot(r); else resetStage(); }
    else if (r) handleGameShot(r);
    UI.renderHud();
  }

  // ------------------------------------------------------------ 慢放回放
  app.canReplay = () => !!(app.lastShot && app.lastShot.after && !app.demoActive && !app.replay &&
    (app.state === 'aim' || app.state === 'idle' || app.state === 'place') && !app.isAiTurn());
  /** 用 0.25 倍速重打上一杆：恢复击球前的球位 → 出杆 → 结束后恢复击球后的球位 */
  function startReplay() {
    if (!app.canReplay()) return;
    const ls = app.lastShot, adv = app.advance;
    clearTimeout(app.pendingTimer); app.advance = null;
    app.replay = true; app.replayState = app.state; app.replayAdvance = adv;
    restoreView();
    app.world.restore(ls.before);
    app.sinking = []; app.trail = null; app.accum = 0;
    app.strike = { t: 0, dir: ls.dir, power: ls.power, spin: ls.spin, elev: ls.elev };
    app.state = 'strike'; app.guide = null;
    UI.updateControls(); UI.renderHud();
  }
  function finishReplay() {
    const st = app.replayState;
    app.replay = false;
    app.world.restore(app.lastShot.after);
    app.sinking = [];
    app.state = st;
    if (st === 'place') { const c = app.world.cue(); if (c) c.active = false; }
    app.guide = null; app.dirty = true;
    UI.render(); UI.updateControls(); UI.renderHud();
    if (app.replayAdvance && st === 'idle') schedule(app.replayAdvance, 900);
    app.replayAdvance = null;
  }

  // ------------------------------------------------------------ 瞄准辅助
  function computeGuide() {
    const cue = app.world.cue();
    if (!cue || !cue.active) { app.guide = null; return; }
    const striking = app.state === 'strike' && app.strike;
    const dir = striking ? app.strike.dir : aimDir();
    const power = striking ? app.strike.power : app.aim.power;
    const spin = striking ? app.strike.spin : app.aim.spin;
    const elev = striking ? (app.strike.elev || 0) : app.elevation(dir);
    const assist = app.effectiveAssist();
    const contact = A.firstContact(app.world, cue.x, cue.y, dir.x, dir.y);
    let objLine = null;
    if (contact && contact.type === 'ball') objLine = A.objectLine(app.world, contact.ball, contact.n.x, contact.n.y);
    let prediction = null;
    if (assist === 'full') prediction = A.predict(app.world, dir.x, dir.y, BA.powerToSpeed(power), spin, { elev });
    const illegal = !!(app.rules && !app.rules.over && contact && contact.type === 'ball' && !app.rules.isLegalFirst(app.world, contact.ball.id));
    app.guide = { dir, contact, objLine, prediction, assist, illegal };
  }

  // ------------------------------------------------------------ 主循环
  let last = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    update(dt, now);
    render(now);
    requestAnimationFrame(frame);
  }
  function update(dt, now) {
    const rate = app.replay ? Math.min(0.25, app.playback) : app.playback;     // 慢速播放：球和落袋动画一起放慢
    for (const sk of app.sinking) sk.t += dt * rate / 0.4;
    app.sinking = app.sinking.filter(sk => sk.t < 1);
    if (app.state === 'strike' && app.strike) {
      app.strike.t += dt;
      if (app.strike.t >= 0.42) fire();
    }
    if (app.state === 'moving') {
      app.accum += dt * rate;
      let steps = 0;
      while (app.accum >= P.dt && steps < 48) {
        app.world.step(P.dt); app.accum -= P.dt; steps++; app.stepCount++;
        for (const e of app.world.drainEvents()) onEvent(e);
        if (app.tracker) {
          app.tracker.sampleMotion();
          if (app.stepCount % 6 === 0) app.tracker.samplePaths();
        }
      }
      followBall();
      if (app.world.allStopped() && app.sinking.length === 0) endShot();
    }
    if (autoPan && (app.state === 'aim' || app.state === 'place' || app.state === 'ai')) restoreView();
    const aiming = app.state === 'aim' || (app.state === 'strike' && app.strike && app.strike.t < 0);
    if (aiming && app.dirty && now - app.lastGuide > 40) { computeGuide(); app.dirty = false; app.lastGuide = now; }
  }
  function strikePullback() {
    const s = app.strike, p = s.power / 100;
    if (s.t < 0) return 0.03 + p * 0.1;
    const base = 0.03 + p * 0.1, max = 0.06 + p * 0.22;
    if (s.t < 0.3) return U.lerp(base, max, s.t / 0.3);
    return U.lerp(max, -0.004, Math.min(1, (s.t - 0.3) / 0.12));
  }
  function render(now) {
    const st = app.lesson.st;
    const cue = app.world.cue();
    const aiming = app.state === 'aim' || (app.state === 'strike' && app.strike && app.strike.t < 0);
    let zoneHit = false;
    if (app.mode === 'lessons' && st) {
      const pr = app.guide && app.guide.prediction;
      if (pr && pr.cueFinal) zoneHit = st.zones.some(z => z.type !== 'danger' && L.inZonePub(z, pr.cueFinal));
    }
    let stick = null;
    if (cue && cue.active && app.state === 'aim' && !app.isAiTurn() && !app.demoActive) {
      stick = { cue, dir: aimDir(), pull: app.pulling ? 0.06 + app.aim.power * 0.0022 : 0.03 + app.aim.power * 0.001, spin: app.aim.spin, elev: app.elevation() };
    } else if (cue && cue.active && app.state === 'strike' && app.strike) {
      stick = { cue, dir: app.strike.dir, pull: strikePullback(), spin: app.strike.spin, elev: app.strike.elev || 0 };
    }
    let ghost = null;
    if (app.state === 'place' && app.mouse.inside && !app.isAiTurn()) {
      const w = Rd.toWorld(app.mouse.sx, app.mouse.sy);
      const valid = BA.canPlaceCue(app.world, w.x, w.y) && (!app.placeKitchen || w.x <= T.headString);
      app.placePos = valid ? w : null;
      ghost = { x: w.x, y: w.y, valid };
    }
    const pick = needPocketPick() && app.state === 'aim';
    let trail = null;
    if (app.settings.trail !== false && app.state !== 'place') {
      trail = app.tracker
        ? { path: app.tracker.cuePath, objectPath: app.tracker.objectPath, contactIndex: app.tracker.contactIndex < 0 ? app.tracker.cuePath.length : app.tracker.contactIndex }
        : app.trail;
    }
    let targets = null;
    if (app.rules && app.mode !== 'lessons' && (app.state === 'aim' || app.state === 'ai')) {
      targets = app.rules.legalTargets(app.world).map(id => {
        const b = app.world.ball(id);
        return b && b.active ? { x: b.x, y: b.y, color: id === 8 ? 'rgba(255,213,74,0.9)' : 'rgba(255,255,255,0.6)' } : null;
      }).filter(Boolean);
    }
    const guide = cue && cue.active && aiming ? app.guide : null;
    if (BA.AimPanel) BA.AimPanel.update(app, guide, zoneHit);
    Rd.drawScene({
      cloth: clothColor(), world: app.world, sinking: app.sinking, skipCue: app.state === 'place',
      zones: app.mode === 'lessons' && st ? st.zones : null, now, zoneHit,
      kitchen: app.state === 'place' && app.placeKitchen,
      targets, trail,
      guide, cue,
      stick, ghost,
      picker: pick ? (app.rules.calledPocket || '') : null
    });
  }

  // ------------------------------------------------------------ 输入
  function tryPlace() {
    // 以点击瞬间的鼠标位置为准（不依赖上一帧的渲染结果）
    const w = Rd.toWorld(app.mouse.sx, app.mouse.sy);
    if (!BA.canPlaceCue(app.world, w.x, w.y) || (app.placeKitchen && w.x > T.headString)) { UI.toast('这里不能放白球'); return; }
    app.placePos = w;
    app.world.restoreCue(w.x, w.y);
    const first = app.world.balls.find(b => b.id && b.active);
    const opening = (app.rules && app.rules.isBreak) || (app.lesson.st && app.lesson.st.kitchen);
    const target = opening ? T.footSpot : first;
    if (target) app.aim.angle = Math.atan2(target.y - w.y, target.x - w.x);
    if (app.rules) {
      app.rules.ballInHand = false;
      // 开球：力度默认拉满。35% 开球没有球碰库，必然被判"开球无效"
      if (app.rules.isBreak) { log('开球！'); app.setPower(100); }
    }
    app.lastShot = null;                 // 白球被挪动了，上一杆不能再回放
    app.state = 'aim'; app.dirty = true;
    autoCallPocket();
    UI.render(); UI.updateControls(); UI.renderHud();
  }
  // 鼠标移动 → 瞄准角度（瞄准锁定 / 示范 / 电脑回合时不动）
  function aimAt(sx, sy) {
    if (app.aimLocked()) return;
    const w = Cam.toWorld(sx, sy, T.R), cue = app.world.cue();
    if (cue && U.dist(w.x, w.y, cue.x, cue.y) > T.R * 1.2) {
      app.aim.angle = Math.atan2(w.y - cue.y, w.x - cue.x);
      app.dirty = true;
      if (UI.updateElev) UI.updateElev();      // 抬杆角度随方向变
    }
  }

  function bindInput() {
    const canvas = document.getElementById('table');
    const pos = e => { const rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; };
    function pocketAt(p) {
      if (app.state !== 'aim' || !needPocketPick()) return;
      return T.pockets.find(pocket => {
        const center = Cam.pt(pocket.cx, pocket.cy, Cam.isFlat() ? 0 : Cam.railH() + 0.01);
        const radius = Math.max(16, pocket.r * Cam.pxPerM(center.d) * 1.6);
        return U.dist(p.x, p.y, center.x, center.y) <= radius;
      });
    }
    function selectAt(p, touch = false) {
      S.init(); S.resume();
      if (UI.isModalOpen() || app.isAiTurn()) return;
      app.mouse.sx = p.x; app.mouse.sy = p.y;
      if (app.state === 'idle' && app.mode === 'lessons' && !app.demoActive && !app.replay) {
        if (app.lesson.index < 0) loadLesson(0);
        else lessonIdleKey();
        return;
      }
      if (app.state === 'place') { tryPlace(); return; }
      const pocket = pocketAt(p);
      if (pocket) {
        app.rules.calledPocket = pocket.id;
        UI.toast('指定袋口：' + pocket.name); UI.render();
      } else if (!touch && !app.aimLocked()) {
        app.pinAim = !app.pinAim;
        UI.renderHud();
      }
    }
    document.getElementById('quick-play').addEventListener('click', () => {
      if (app.state === 'place' && app.placeKitchen) {
        selectAt(Cam.pt(T.headString-0.12,T.H/2,0),true);
      } else if (app.state === 'idle') selectAt({ x:0, y:0 },true);
    });
    canvas.addEventListener('mousemove', e => {
      const p = pos(e); app.mouse.sx = p.x; app.mouse.sy = p.y; app.mouse.inside = true;
      if (app.orbit || app.pinAim) return;
      aimAt(p.x, p.y);
    });
    canvas.addEventListener('mouseleave', () => { app.mouse.inside = false; app.placePos = null; });
    // 立体视图：右键（或 Ctrl+左键）拖动旋转视角
    canvas.addEventListener('mousedown', e => {
      if (e.button === 2 || (e.button === 0 && (e.ctrlKey || e.metaKey))) {
        if (Cam.mode !== '3d' || UI.isModalOpen()) return;
        app.orbit = { x: e.clientX, y: e.clientY, az: Cam.az, el: Cam.el };
        e.preventDefault();
      }
    });
    window.addEventListener('mousemove', e => {
      if (!app.orbit) return;
      const dx = e.clientX - app.orbit.x, dy = e.clientY - app.orbit.y;
      Cam.az = app.orbit.az - dx * 0.35;
      Cam.el = U.clamp(app.orbit.el + dy * 0.3, 28, 80);
      applyCam();
    });
    window.addEventListener('mouseup', () => { app.orbit = null; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    // 点白球前方直接瞄准。抓住后方的球杆时，手指控制杆尾，不能把它当成目标点。
    let gesture = null, pinch = null;
    const fingers = touches => {
      const a = pos(touches[0]), b = pos(touches[1]);
      return { x: (a.x+b.x)/2, y: (a.y+b.y)/2, distance: Math.max(1, U.dist(a.x,a.y,b.x,b.y)) };
    };
    function stickAt(p) {
      const dir = aimDir(), cue = app.world.cue();
      const axis = Rd.stickAxis(cue, dir, app.aim.spin, app.elevation(dir));
      if (!axis) return null;
      const dx = p.x-axis.start.x, dy = p.y-axis.start.y;
      const along = dx*axis.x + dy*axis.y;
      if (along < 0 || along > axis.length+14 || Math.abs(dx*axis.y-dy*axis.x) > 17) return null;
      return axis;
    }
    function resetTouch(restore) {
      if (restore && gesture && gesture.state === 'aim' && app.state === 'aim') {
        app.aim.angle = gesture.angle;
        app.setPower(gesture.power);
      }
      gesture = null; pinch = null;
      app.mouse.inside = false;
      app.pulling = false;
      canvas.classList.remove('pulling');
      document.getElementById('pull-hint').hidden = true;
    }
    function dragStick(g, p) {
      const dx = p.x-g.start.x, dy = p.y-g.start.y;
      const back = dx*g.axis.x + dy*g.axis.y;
      const side = dx*g.axis.y - dy*g.axis.x;
      if (!g.mode) {
        if (Math.hypot(dx,dy) < 8) return;
        // 只有沿杆身明显后拉才蓄力，横移调整方向不会意外出杆。
        g.mode = back > 2*Math.abs(side) ? 'pull' : 'turn';
      }
      if (g.mode === 'turn') {
        if (app.aimLocked()) return;
        const c = app.world.cue();
        const a = Cam.toWorld(g.start.x,g.start.y,T.R), b = Cam.toWorld(p.x,p.y,T.R);
        if (U.dist(c.x,c.y,b.x,b.y) < T.R*1.2) return;
        app.aim.angle = g.angle + Math.atan2(b.y-c.y,b.x-c.x) - Math.atan2(a.y-c.y,a.x-c.x);
        app.dirty = true;
        UI.updateElev();
        return;
      }
      app.pulling = back >= 24 && Math.abs(side) < Math.max(22, back*0.65);
      const power = app.pulling ? U.clamp(Math.round((back-12)*100/(g.maxPull-12)), 5, 100) : g.power;
      if (power !== app.aim.power) app.setPower(power);
      const hint = document.getElementById('pull-hint');
      hint.hidden = false;
      hint.textContent = app.pulling ? '松手击球 ' + power + '% · 推回取消' : '继续后拉加力 · 松手取消';
      canvas.classList.toggle('pulling', app.pulling);
    }
    canvas.addEventListener('touchstart', e => {
      if (UI.isModalOpen()) return;
      if (e.touches.length >= 2) {
        resetTouch(true);
        pinch = fingers(e.touches);
        e.preventDefault(); return;
      }
      if (app.isAiTurn() || !['place','aim'].includes(app.state)) return;
      const p = pos(e.touches[0]);
      const pocket = pocketAt(p);
      const axis = app.state === 'aim' && !pocket ? stickAt(p) : null;
      const fixed = app.state === 'aim' && app.aimLocked();
      if (fixed && !axis && !pocket) return;
      gesture = { state: app.state, angle: app.aim.angle, power: app.aim.power, start: p, axis, pocket };
      if (axis) {
        // 白球靠近屏幕边缘时，缩短满力所需的拖动距离。
        const edge = (start, dir, size) => dir ? (dir > 0 ? size-start : start)/Math.abs(dir) : Infinity;
        const finger = e.touches[0];
        const room = Math.min(edge(finger.clientX,axis.x,innerWidth), edge(finger.clientY,axis.y,innerHeight));
        gesture.maxPull = U.clamp(room-8, 46, 112);
      }
      app.mouse.sx = p.x; app.mouse.sy = p.y; app.mouse.inside = true;
      if (!pocket && !axis) aimAt(p.x,p.y);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      if (pinch && e.touches.length >= 2) {
        const next = fingers(e.touches);
        Cam.zoomAt(Cam.zoom * next.distance / pinch.distance, pinch, next);
        pinch = next; applyCam(); e.preventDefault(); return;
      }
      if (!gesture || gesture.state !== app.state || e.touches.length !== 1) return;
      const p = pos(e.touches[0]); app.mouse.sx = p.x; app.mouse.sy = p.y;
      if (gesture.axis) dragStick(gesture,p);
      else if (!gesture.pocket) aimAt(p.x,p.y);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', e => {
      if (!gesture && !pinch) return;
      e.preventDefault();
      if (e.touches.length) {
        pinch = e.touches.length >= 2 ? fingers(e.touches) : null;
        return;
      }
      const g = gesture;
      if (!g || g.state !== app.state || UI.isModalOpen()) { resetTouch(true); return; }
      const p = pos(e.changedTouches[0]);
      if (g.axis) dragStick(g,p);
      const release = app.pulling;
      resetTouch(false);
      if (release) app.action('shoot', { pulled: true });
      else if (g.state === 'place' || g.pocket) selectAt(p,true);
      else if (!g.axis) aimAt(p.x,p.y);
    }, { passive: false });
    canvas.addEventListener('touchcancel', () => resetTouch(true));
    window.addEventListener('blur', () => resetTouch(true));
    window.addEventListener('orientationchange', () => resetTouch(true));
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {          // Ctrl/⌘ + 滚轮：缩放视角
        Cam.zoomAt(Cam.zoom * (e.deltaY > 0 ? 1 / 1.1 : 1.1), pos(e));
        applyCam(); return;
      }
      if (app.aimLocked() || e.deltaY === 0) return;
      // 一格滚轮 = 0.02°（Shift 放大 10 倍）。进球的瞄准窗口常常只有零点几度，步长太粗就没法微调；
      // 触控板会连发很多小位移事件，按 deltaY 累计，保证"一格"的量一致
      const unit = Math.max(Math.abs(e.deltaY) / 100, 0.25) * (e.shiftKey ? 0.2 : 0.02);
      app.fineAim(e.deltaY > 0 ? -unit : unit);
    }, { passive: false });
    canvas.addEventListener('click', e => {
      if (!e.ctrlKey && !e.metaKey) selectAt(pos(e));
    });
    window.addEventListener('keydown', e => {
      if (UI.isModalOpen()) { if (e.key === 'Escape') UI.closeModal(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onSlider = document.activeElement && (document.activeElement.id === 'power' || document.activeElement.id === 'elev');
      S.init();
      const aimLocked = app.mode === 'lessons' && app.lesson.st && app.lesson.st.aimLock;
      switch (e.key) {
        case ' ': case 'Enter':
          e.preventDefault();
          if (app.state === 'idle' && app.mode === 'lessons' && app.lesson.index >= 0 && !app.demoActive) { lessonIdleKey(); break; }
          app.action('shoot'); break;
        case 'ArrowLeft': case 'ArrowRight':
          if (onSlider || aimLocked) break;
          e.preventDefault();
          app.fineAim((e.key === 'ArrowLeft' ? 1 : -1) * (e.shiftKey ? 0.5 : 0.05));
          break;
        case 'ArrowUp': case 'ArrowDown':
          if (onSlider) break;
          e.preventDefault();
          if (app.state === 'aim' && !app.isAiTurn()) app.setPower(app.aim.power + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1));
          break;
        case 'r': case 'R': if (app.mode === 'lessons' && app.lesson.index >= 0) app.action('stage', { i: app.lesson.stage }); break;
        case 'd': case 'D': if (app.mode === 'lessons') app.action('demo'); break;
        case 'v': case 'V': startReplay(); break;
      }
    });
    window.addEventListener('resize', () => Rd.resize());
  }

  // ------------------------------------------------------------ 启动
  app.init = function () {
    UI = BA.UI; Rd = BA.Render; S = BA.Sound;
    loadSettings();
    Rd.init(document.getElementById('table'));
    UI.init(app);
    bindInput();
    if (BA.AimPanel) BA.AimPanel.init(app);
    updateSoundBtn();
    app.mode = 'lessons';
    showLobby();
    UI.render(); UI.refreshNav(); UI.updateControls(); UI.refreshViewbar();
    requestAnimationFrame(frame);
  };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', app.init);
})(typeof window !== 'undefined' ? window : globalThis);
