/* 界面：侧边面板、击球控件、弹窗、提示 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, T = BA.Table, L = BA.Lessons;
  const UI = BA.UI = {};
  let app, panelBody, controls, hudTop, hudBottom, toastEl, modalEl, spinCv, powerInput, powerText;
  let elevInput, elevVal, elevAuto, viewSeg, speedSeg, trailChk, btnReplay;

  UI.init = function (a) {
    app = a;
    panelBody = document.getElementById('panel-body');
    controls = document.getElementById('controls');
    hudTop = document.getElementById('hud-top');
    hudBottom = document.getElementById('hud-bottom');
    toastEl = document.getElementById('toast');
    modalEl = document.getElementById('modal');

    document.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => app.action('nav', { mode: b.dataset.nav })));
    document.querySelectorAll('[data-assist]').forEach(b => b.addEventListener('click', () => app.action('assist', { level: b.dataset.assist })));
    document.getElementById('btn-sound').addEventListener('click', () => app.action('toggle-sound'));
    document.getElementById('btn-settings').addEventListener('click', () => UI.settingsModal());
    // 视角 / 播放速度 / 轨迹
    viewSeg = document.getElementById('view-seg');
    speedSeg = document.getElementById('speed-seg');
    trailChk = document.getElementById('chk-trail');
    viewSeg.addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) app.action('cam-toggle', { view: b.dataset.view }); });
    speedSeg.addEventListener('click', e => { const b = e.target.closest('[data-speed]'); if (b) app.action('speed', { v: b.dataset.speed }); });
    trailChk.addEventListener('change', () => { if (trailChk.checked !== !!app.settings.trail) app.action('trail'); });
    document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.cam === 'reset') app.action('cam-reset');
      else app.action('cam-zoom', { k: b.dataset.cam === 'in' ? 1 : -1 });
    }));

    panelBody.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (el) app.action(el.dataset.act, el.dataset);
    });
    modalEl.addEventListener('click', e => {
      if (e.target === modalEl) { UI.closeModal(); return; }
      const el = e.target.closest('[data-act]');
      if (el) app.action(el.dataset.act, el.dataset);
    });

    // 击球控件
    controls.innerHTML = `
      <div class="spin-row">
        <canvas id="spin-cv" width="360" height="360" title="点击或拖动选择白球击球点"></canvas>
        <div class="spin-side">
          <div class="spin-heading"><b id="spin-name">中杆</b><button id="expand-spin"><span>选杆法 / </span>放大打点 ⤢</button></div>
          <div class="spin-presets">
            <button data-preset="-0.6,0.6">高左</button><button data-preset="0,0.8">高杆</button><button data-preset="0.6,0.6">高右</button>
            <button data-preset="-0.8,0">左塞</button><button data-preset="0,0">中杆</button><button data-preset="0.8,0">右塞</button>
            <button data-preset="-0.6,-0.6">低左</button><button data-preset="0,-0.8">低杆</button><button data-preset="0.6,-0.6">低右</button>
          </div>
        </div>
      </div>
      <div class="power-row">
        <div class="power-label"><span>力度</span><b id="power-val">35%</b><span class="muted" id="power-dist"></span></div>
        <input type="range" aria-label="力度" id="power" min="5" max="100" step="1" value="35">
      </div>
      <div class="elev-row" title="白球贴库时球杆要抬高杆尾才能越过库边。自动 = 刚好越过库边；关掉自动可以自己调高。">
        <span>杆尾抬高</span>
        <label class="elev-auto"><input type="checkbox" id="elev-auto"> 自动</label>
        <input type="range" aria-label="杆尾抬高" id="elev" min="0" max="50" step="1" value="0">
        <b id="elev-val">0°</b>
      </div>
      <div class="shoot-row">
        <button class="btn primary shoot" id="btn-shoot">击球 <kbd>空格</kbd></button>
        <button class="btn" id="btn-replay" title="以 0.25 倍速观察白球和目标球的旋转与轨迹">🔁 慢放回放 <kbd>V</kbd></button>
      </div>`;
    spinCv = document.getElementById('spin-cv');

    powerInput = document.getElementById('power');
    powerText = document.getElementById('power-val');
    elevInput = document.getElementById('elev');
    elevVal = document.getElementById('elev-val');
    elevAuto = document.getElementById('elev-auto');
    btnReplay = document.getElementById('btn-replay');
    elevAuto.addEventListener('change', () => app.setElev(app.elev.deg, elevAuto.checked));
    elevInput.addEventListener('input', () => app.setElev(+elevInput.value, false));
    btnReplay.addEventListener('click', () => app.action('replay'));
    function bindPresets(container) {
      container.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
        const [a, bb] = b.dataset.preset.split(',').map(Number);
        app.setSpin(a, bb);
      }));
    }
    bindPresets(controls);
    bindSpin(spinCv);
    document.getElementById('expand-spin').addEventListener('click', () => {
      if (app.state !== 'aim') return;
      UI.modal(`<div class="spin-editor">
        <h2>白球打点</h2>
        <p class="muted">顺着出杆方向看，左塞打左边，右塞打右边。上高杆，下低杆。</p>
        <canvas id="spin-large" width="840" height="840"></canvas>
        <div id="spin-position"></div>
        <div class="btn-row"><button class="btn" id="center-spin">回到中心</button>
        <button class="btn primary" data-act="close-modal">完成</button></div></div>`);
      const presets = controls.querySelector('.spin-presets');
      if (!presets.offsetWidth) {
        const group = presets.cloneNode(true);
        document.getElementById('spin-position').after(group);
        bindPresets(group);
      }
      bindSpin(document.getElementById('spin-large'));
      document.getElementById('center-spin').onclick = () => app.setSpin(0, 0);
      UI.drawSpin();
    });
    powerInput.addEventListener('input', () => app.setPower(+powerInput.value));
    document.getElementById('btn-shoot').addEventListener('click', () => app.action('shoot'));
    UI.drawSpin();
  };

  // ---------------------------------------------------------------- 击球点
  // 直接读取触点。部分内置浏览器不支持指针捕获，不能让它阻断白球打点。
  UI.bindDrag = function (area, start, move, horizontal = false) {
    let active = false, origin = null;
    area.addEventListener('touchstart', e => {
      active = false;
      if (e.touches.length !== 1) return;
      origin = e.touches[0];
      active = start(origin) !== false;
      if (active && !horizontal && e.cancelable) e.preventDefault();
    }, { passive: false });
    area.addEventListener('touchmove', e => {
      if (!active || e.touches.length !== 1) return;
      const finger = e.touches[0];
      if (horizontal && origin) {
        const dx = Math.abs(finger.clientX-origin.clientX), dy = Math.abs(finger.clientY-origin.clientY);
        if (dx < 4 && dy < 4) return;
        if (dy > dx) { active = false; return; }
        origin = null;
      }
      if (e.cancelable) e.preventDefault();
      move(finger);
    }, { passive: false });
    const end = () => { active = false; origin = null; };
    area.addEventListener('touchend', end);
    area.addEventListener('touchcancel', end);
    area.addEventListener('mousedown', e => {
      if (e.button || start(e) === false) return;
      e.preventDefault();
      const stop = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', stop);
        window.removeEventListener('blur', stop);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', stop);
      window.addEventListener('blur', stop);
    });
  };
  const spinRadius = 56;
  function bindSpin(canvas) {
    const pick = e => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || app.state !== 'aim') return;
      const a = ((e.clientX - rect.left) / rect.width * 120 - 60) / (spinRadius / 2);
      const b = (60 - (e.clientY - rect.top) / rect.height * 120) / (spinRadius / 2);
      const len = Math.max(1, Math.hypot(a, b));
      app.setSpin(a / len, b / len);
    };
    UI.bindDrag(canvas, pick, pick);
  }
  function paintSpin(canvas, s) {
    const c = canvas.getContext('2d'), w = 120, r = spinRadius, cx = 60, cy = 60;
    c.setTransform(canvas.width/w, 0, 0, canvas.height/w, 0, 0);
    c.clearRect(0, 0, w, w);
    // 球体
    const g = c.createRadialGradient(cx - 18, cy - 20, 6, cx, cy, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ececea'); g.addColorStop(1, '#b9b9b4');
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = g; c.fill();
    // 易滑杆区（中心半径一半之外）
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2);
    c.arc(cx, cy, r * 0.5, 0, Math.PI * 2, true);
    c.fillStyle = 'rgba(120,40,40,0.16)'; c.fill();
    c.setLineDash([3, 3]); c.strokeStyle = 'rgba(90,30,30,0.55)'; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, r * 0.5, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    // 十字线
    c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
    // 击球点
    const px = cx + s.a * r * 0.5, py = cy - s.b * r * 0.5;
    c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fillStyle = '#d62828'; c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.arc(px, py, 1.5, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
  }
  UI.drawSpin = function (s = app.aim.spin) {
    paintSpin(spinCv, s);
    document.getElementById('spin-name').textContent = L.spinName(s);
    document.querySelectorAll('[data-preset]').forEach(btn => {
      const [a, b] = btn.dataset.preset.split(',').map(Number);
      btn.setAttribute('aria-pressed', a === s.a && b === s.b);
    });
    const large = document.getElementById('spin-large');
    if (large) {
      paintSpin(large, s);
      const disp = (v, l, r) => v ? (v < 0 ? l : r) + Math.round(Math.abs(v)*100) + '%' : '';
      document.getElementById('spin-position').textContent = [L.spinName(s), disp(s.a,'左','右'), disp(s.b,'下','上')].filter(Boolean).join(' · ');
    }
  };

  UI.updateControls = function () {
    if (!app) return;
    const show = app.state === 'aim' && !app.demoActive && !app.isAiTurn();
    controls.classList.toggle('hidden', !show);
    const stage = document.getElementById('stage');
    stage.toggleAttribute('data-play', app.lesson.index >= 0 || !!app.rules);
    stage.classList.toggle('interactive', show || (app.state === 'place' && !app.isAiTurn()));
    document.getElementById('panel').classList.toggle('with-controls', show);
    const quick = document.getElementById('quick-play');
    const lobby = app.mode === 'lessons' && app.lesson.index < 0;
    const place = app.state === 'place' && app.placeKitchen && !app.isAiTurn();
    quick.classList.toggle('hidden', !lobby && !place);
    if (lobby || place) quick.textContent = lobby ? '开始第一课 · 滑动瞄准' : '一键摆好白球';
    if (!show) return;
    if (+powerInput.value !== Math.round(app.aim.power)) powerInput.value = Math.round(app.aim.power);
    powerText.textContent = Math.round(app.aim.power) + '%';
    document.getElementById('btn-shoot').disabled = app.state !== 'aim';
    UI.updateElev();
  };

  // 抬杆一栏：随瞄准方向变化（贴库 / 近库时自动给出最低角度）
  UI.updateElev = function () {
    if (!app || !elevVal) return;
    const dir = { x: Math.cos(app.aim.angle), y: Math.sin(app.aim.angle) };
    const mn = app.minElevation(dir), eff = app.elevation(dir);
    elevAuto.checked = app.elev.auto;
    elevInput.disabled = app.elev.auto;
    if (+elevInput.value !== Math.round(app.elev.deg)) elevInput.value = Math.round(app.elev.deg);
    let note = '';
    if (mn > 3) note = app.elev.auto ? ' 贴库·自动' : (app.elev.deg < mn ? ` 至少 ${Math.round(mn)}°` : '');
    elevVal.textContent = Math.round(eff) + '°' + note;
    if (btnReplay) btnReplay.disabled = !app.canReplay();
  };

  UI.refreshViewbar = function () {
    if (!app || !viewSeg) return;
    viewSeg.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === (BA.Camera.mode === 'top' ? 'top' : '3d')));
    speedSeg.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.speed - app.playback) < 1e-6));
    trailChk.checked = app.settings.trail !== false;
  };

  // ---------------------------------------------------------------- 面板
  UI.render = function () {
    if (!app) return;
    const key = [app.mode, app.lesson.index, app.lesson.stage].join('/');
    const changed = panelBody.dataset.page !== key;
    const newFeedback = app.lesson.feedback && app.lesson.feedback !== UI.lastFeedback;
    panelBody.dataset.page = key;
    UI.lastFeedback = app.lesson.feedback;
    if (app.mode === 'lessons') {
      if (app.lesson.index < 0) panelBody.innerHTML = lessonList();
      else panelBody.innerHTML = lessonDetail();
    } else panelBody.innerHTML = gamePanel();
    if (changed || newFeedback) {
      panelBody.scrollTop = 0;
      if (changed && window.innerWidth <= 980) window.scrollTo(0, 0);
    }
    const log = panelBody.querySelector('.log');
    if (log) log.scrollTop = log.scrollHeight;
    UI.renderHud();
  };

  function lessonList() {
    const prog = app.progress;
    const total = L.list.reduce((n, ls) => n + ls.stages.length, 0);
    const passed = L.list.reduce((n, ls) => n + (prog[ls.id] || []).length, 0);
    let html = `<div class="panel-head"><h2>教学课程</h2><p class="muted">已通过 ${passed} / ${total} 个阶段。选一课开始练习，打完一杆可慢放回看白球轨迹。</p></div>`;
    L.chapters.forEach(ch => {
      html += `<h3 class="chapter">${ch.title}</h3>`;
      ch.lessons.forEach(i => {
        const ls = L.list[i];
        const done = (prog[ls.id] || []).length >= ls.stages.length;
        const part = (prog[ls.id] || []).length;
        const cur = app.lesson.index === i;
        html += `<div class="lesson-card${cur ? ' current' : ''}${done ? ' done' : ''}" data-act="open-lesson" data-i="${i}">
          <div class="lesson-no">${done ? '✓' : i + 1}</div>
          <div class="lesson-info"><b>${ls.title}</b><span>${ls.subtitle}</span></div>
          <div class="lesson-meta">${done ? '已完成' : part ? part + '/' + ls.stages.length : ls.stages.length + ' 个阶段'}</div>
        </div>`;
      });
    });
    return html;
  }

  function lessonDetail() {
    const i = app.lesson.index, ls = L.list[i], st = app.lesson.st;
    const prog = app.progress[ls.id] || [];
    const fb = app.lesson.feedback;
    const collapsed = app.lesson.theoryCollapsed;
    let html = `<div class="panel-head"><button class="link" data-act="lesson-list">← 返回课程</button>
      <h2>${i + 1}. ${ls.title}</h2><button class="mini-theory" data-act="toggle-theory">${collapsed ? "看原理" : "收起"}</button><p class="muted">${ls.subtitle}</p></div>`;
    if (fb) {
      html += `<div role="status" class="feedback ${fb.ok ? 'ok' : 'bad'}">${fb.msgs.map(U.esc).join('<br>')}
        ${fb.comparison ? '<div class="comparison">' + U.esc(fb.comparison) + '</div>' : ''}</div>`;
      if (app.state === 'idle') {
        html += `<div class="btn-row result-actions">
          <button class="btn primary" data-act="retry">${app.advance ? '继续' : '再练一次'} <kbd>空格</kbd></button>
          ${app.canReplay() ? '<button class="btn" data-act="replay">慢放回放 <kbd>V</kbd></button>' : ''}
        </div>`;
      }
    }
    html += `<div class="theory${collapsed ? ' collapsed' : ''}">
      <div class="theory-toggle" data-act="toggle-theory">${collapsed ? '展开原理讲解' : '收起原理讲解'}</div>
      <div class="theory-body">${ls.theory}
        <ul class="keys">${ls.keys.map(k => `<li>${k}</li>`).join('')}</ul></div></div>`;
    // 阶段
    html += `<div class="drill"><div class="drill-head"><span>练习</span><div class="stage-tabs">`;
    ls.stages.forEach((s, k) => {
      html += `<button class="stage-tab${k === app.lesson.stage ? ' on' : ''}${prog.includes(k) ? ' ok' : ''}" data-act="stage" data-i="${k}">${k + 1}</button>`;
    });
    html += `</div></div>`;
    html += `<div class="stage-title">${st.title}</div><div class="instruction">${st.instruction}</div>`;
    html += `<div class="hint${app.lesson.hintOpen ? ' open' : ''}"><span class="hint-toggle" data-act="toggle-hint">💡 提示</span><div class="hint-body">${st.hint || ''}</div></div>`;
    html += `<div class="btn-row">
        <button class="btn" data-act="demo">▶ 示范 <kbd>D</kbd></button>
        <button class="btn" data-act="replay"${app.canReplay() ? '' : ' disabled'}>🔁 慢放回放 <kbd>V</kbd></button>
        <button class="btn" data-act="reset">↺ 重置 <kbd>R</kbd></button>
        ${app.lesson.stage > 0 ? '<button class="btn" data-act="stage" data-i="' + (app.lesson.stage - 1) + '">上一阶段</button>' : ''}
        ${app.lesson.stage < ls.stages.length - 1 ? '<button class="btn" data-act="stage" data-i="' + (app.lesson.stage + 1) + '">下一阶段 →</button>' : (i < L.list.length - 1 ? '<button class="btn" data-act="next-lesson">下一课 →</button>' : '')}
      </div>`;
    html += `</div>`;
    return html;
  }

  function gamePanel() {
    const rules = app.rules;
    if (!rules) return '';
    const s = rules.status(app.world);
    const isAi = app.mode === 'ai';
    let html = `<div class="panel-head"><h2>${isAi ? '人机对战' : '自由练习'}</h2>
      <p class="muted">${isAi ? '标准中式黑八规则，对手：电脑（' + (app.settings.aiLevel === 'easy' ? '入门' : '进阶') + '）' : '标准中式黑八规则，单人练习，两人轮换'}</p></div>`;
    html += `<div class="players">`;
    s.players.forEach((p, i) => {
      const balls = p.left.map(id => `<i class="mini ${BA.groupOf(id)}" style="background:${BA.CONFIG.balls[id].color}" title="${id}">${BA.groupOf(id) === 'stripe' ? '<s></s>' : ''}</i>`).join('');
      html += `<div class="player${p.active ? ' active' : ''}">
        <div class="p-name">${U.esc(p.name)}${p.active ? ' <em>击球中</em>' : ''}</div>
        <div class="p-group">${p.group ? BA.groupName(p.group) : (s.open ? '花色未定' : '')}</div>
        <div class="p-balls">${balls}${p.group && p.left.length === 0 ? '<span class="eight-tag">→ 打 8 号</span>' : ''}</div>
      </div>`;
    });
    html += `</div>`;
    html += `<div class="status"><b>${U.esc(rules.targetHint(app.world))}</b>${s.onEight && rules.opts.callEight ? `<div class="muted">指定袋口：${s.calledPocket ? T.pocket(s.calledPocket).name : '点击球台上的袋口'}（当前高亮）</div>` : ''}</div>`;
    html += `<div class="log">${app.log.slice(-5).map(m => `<div>${U.esc(m)}</div>`).join('')}</div>`;
    html += `<div class="btn-row">
      <button class="btn primary" data-act="new-game">重新开局</button>
      <button class="btn" data-act="replay"${app.canReplay() ? '' : ' disabled'}>🔁 慢放回放 <kbd>V</kbd></button>
      ${isAi ? `<button class="btn" data-act="ai-level">电脑难度：${app.settings.aiLevel === 'easy' ? '入门' : '进阶'}</button>` : ''}
    </div>`;
    if (isAi) html += `<p class="muted small">电脑 ${app.settings.aiLevel === 'easy' ? '瞄球误差较大，适合入门' : '瞄球较准，会做简单走位'}。</p>`;
    return html;
  }

  UI.renderHud = function () {
    if (!app) return;
    if (app.mode === 'lessons' && app.lesson.index >= 0) {
      const ls = L.list[app.lesson.index];
      hudTop.innerHTML = `<div class="hud-card"><div class="hud-title">第 ${app.lesson.index + 1} 课 · ${ls.title}</div><div class="hud-sub">${app.lesson.st.title} — ${app.lesson.st.instruction}</div></div>`;
    } else if (app.rules && app.rules.over) {
      hudTop.innerHTML = `<div class="hud-card"><div class="hud-title">本局结束</div><div class="hud-sub">共 ${app.rules.shotCount} 杆 · 点「重新开局」再来一局</div></div>`;
    } else if (app.rules) {
      const s = app.rules.status(app.world);
      hudTop.innerHTML = `<div class="hud-card"><div class="hud-title">${app.mode === 'ai' ? (app.isAiTurn() ? '电脑正在思考…' : '轮到你') : '轮到：' + U.esc(s.current.name)}</div><div class="hud-sub">${U.esc(app.rules.targetHint(app.world))}</div></div>`;
    } else hudTop.innerHTML = `<div class="hud-card"><div class="hud-title">欢迎来到台球学院</div><div class="hud-sub">选一课开始练习，也可以直接开一局黑八。</div></div>`;
    const hints = [];
    hudBottom.classList.toggle('picking', !!(app.rules && app.rules.opts.callEight && app.rules.onEight(app.world)));
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (app.replay) hints.push('🔁 慢放回放中（0.25×）');
    else if (app.state === 'place' && !app.isAiTurn()) hints.push(app.placeKitchen ? '在开球线后点击放置白球' : '点击任意空位放置白球（自由球）');
    else if (app.state === 'aim' && !app.isAiTurn()) {
      if (app.rules && app.rules.opts.callEight && app.rules.onEight(app.world)) {
        hints.push(app.rules.calledPocket ? '8 号球指定' + T.pocket(app.rules.calledPocket).name + '，点袋口可更换' : '请先点选 8 号球的袋口');
      } else if (app.mode === 'lessons' && app.lesson.st.aimLock) hints.push('方向已锁定，调整力度和击球点');
      else if (touch) hints.push('在球台上滑动瞄准，调好力度后点击击球');
      else hints.push(app.pinAim ? '方向已固定，单击台面解锁' : '移动瞄准，单击固定', '滚轮 / ← → 微调', '空格 击球');
    }
    else if (app.state === 'idle' && app.mode === 'lessons' && app.lesson.index >= 0 && !app.demoActive) hints.push(app.advance ? '空格 继续' : '空格 重试');
    if (touch && app.state === 'idle') {
      hints.length = 0;
      if (app.mode === 'lessons' && app.lesson.index >= 0) hints.push(app.advance ? '点球台继续' : '点球台再练一次');
    }
    if (!touch) {
      if (app.canReplay()) hints.push('V 慢放回放');
      if (app.mode === 'lessons' && app.lesson.index >= 0) hints.push('D 示范', 'R 重置');
      if (BA.Camera.mode === '3d' && app.state !== 'moving') hints.push('右键拖动 旋转视角');
    }
    hudBottom.innerHTML = hints.map(h => `<span>${h}</span>`).join('<i>·</i>');
  };

  UI.toast = function (msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove('show'), ms || 1800);
  };

  UI.modal = function (html) { modalEl.innerHTML = `<div class="modal-box">${html}</div>`; modalEl.classList.remove('hidden'); };
  UI.closeModal = function () { modalEl.classList.add('hidden'); modalEl.innerHTML = ''; };
  UI.isModalOpen = () => !modalEl.classList.contains('hidden');

  UI.settingsModal = function () {
    const st = app.settings;
    UI.modal(`<h2>设置</h2>
      <div class="set-row"><label>袋口大小</label><div class="seg">${['easy:宽松', 'standard:标准', 'hard:严格'].map(o => { const [v, n] = o.split(':'); return `<button class="${st.pocketLevel === v ? 'on' : ''}" data-act="set" data-key="pocketLevel" data-val="${v}">${n}</button>`; }).join('')}</div></div>
      <div class="set-row"><label>台呢颜色</label><div class="seg">${['green:经典绿', 'blue:比赛蓝'].map(o => { const [v, n] = o.split(':'); return `<button class="${st.cloth === v ? 'on' : ''}" data-act="set" data-key="cloth" data-val="${v}">${n}</button>`; }).join('')}</div></div>
      <div class="set-row"><label>声音</label><div class="seg">${['on:开', 'off:关'].map(o => { const [v, n] = o.split(':'); return `<button class="${st.sound === v ? 'on' : ''}" data-act="set" data-key="sound" data-val="${v}">${n}</button>`; }).join('')}</div></div>
      <div class="set-row"><label>8 号球需指袋</label><div class="seg">${['on:开', 'off:关'].map(o => { const [v, n] = o.split(':'); return `<button class="${st.callEight === v ? 'on' : ''}" data-act="set" data-key="callEight" data-val="${v}">${n}</button>`; }).join('')}</div></div>
      <div class="set-row"><label>电脑难度</label><div class="seg">${['easy:入门', 'hard:进阶'].map(o => { const [v, n] = o.split(':'); return `<button class="${st.aiLevel === v ? 'on' : ''}" data-act="set" data-key="aiLevel" data-val="${v}">${n}</button>`; }).join('')}</div></div>
      <p class="muted small">袋口大小在新开局、切换阶段或重置练习时生效。8 号球指袋设置在新开局时生效，清台课程始终需要指袋。</p>
      <div class="btn-row"><button class="btn" data-act="reset-progress">清除课程进度</button><button class="btn primary" data-act="close-modal">完成</button></div>`);
  };

  UI.gameOverModal = function (title, lines, againLabel) {
    UI.modal(`<h2>${U.esc(title)}</h2><div class="go-lines">${lines.map(l => `<div>${U.esc(l)}</div>`).join('')}</div>
      <div class="btn-row"><button class="btn primary" data-act="new-game">${againLabel || '再来一局'}</button><button class="btn" data-act="close-modal">看看球台</button></div>`);
  };

  UI.refreshNav = function () {
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === app.mode));
    document.querySelectorAll('[data-assist]').forEach(b => b.classList.toggle('active', b.dataset.assist === app.effectiveAssist()));
  };
})(typeof window !== 'undefined' ? window : globalThis);
