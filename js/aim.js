/* 独立的俯视特写。用球心连线重画相切的两球，保留真实半径和入射角。 */
(function (g) {
  const BA = g.BA, U = BA.Util, T = BA.Table, Cam = BA.Camera;
  const panel = BA.AimPanel = {};
  const el = id => document.getElementById(id);
  const tools = el('aim-tools'), canvas = el('impact'), ctx = canvas.getContext('2d');
  const target = el('aim-target'), cut = el('aim-cut'), note = el('aim-note');
  const fine = el('fine'), drag = el('fine-drag'), keys = tools.querySelector('.aim-key');
  let prev, width = 0, height = 0;

  function disc(x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
  }
  function ball(x, y, r, b) {
    ctx.save();
    ctx.shadowColor = '#001c1abb'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
    disc(x, y, r, b ? b.info.color : '#f8f8f3');
    ctx.restore();
    ctx.save(); ctx.clip();
    if (b && b.info.type === 'stripe') {
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(x-r, y-r, 2*r, r*0.36); ctx.fillRect(x-r, y+0.64*r, 2*r, r*0.36);
    }
    const shine = ctx.createRadialGradient(x-r*0.35,y-r*0.45,0,x,y,r);
    shine.addColorStop(0,'#ffffffac'); shine.addColorStop(0.34,'#ffffff10');
    shine.addColorStop(0.7,'#00000014'); shine.addColorStop(1,'#00121880');
    disc(x, y, r, shine);
    if (b) {
      disc(x, y, r * 0.44, '#fff');
      ctx.fillStyle = '#101624'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + Math.round(r * 0.53) + 'px sans-serif';
      ctx.fillText(b.id, x, y + 1);
    }
    ctx.restore();
  }
  function line(x, y, dx, dy, color, dashed = false) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+dx,y+dy); ctx.stroke();
    ctx.restore();
  }
  function draw(guide) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, width*dpr/2, height*dpr/2);
    const c = guide.contact, object = c && c.type === 'ball' && c.ball;
    // 保持与主视图相同的水平方向，取消透视缩短。
    const right = Cam.isFlat() ? {x:1, y:0} : Cam.r;
    const project = v => ({x: v.x*right.x + v.y*right.y, y: v.x*right.y - v.y*right.x});
    const n = project((c && c.n) || guide.dir), incoming = project(guide.dir);
    const r = Math.min((width/2-6)/(1+Math.abs(n.x)), (height/2-6)/(1+Math.abs(n.y)));
    const x = -r*n.x, y = -r*n.y, len = width + height;
    if (object) {
      line(-x, -y, n.x*len, n.y*len, '#6af4ae');
      ball(-x, -y, r, object);
      if (c.cut > 0.05) {
        const t = project(c.tangent);
        line(x, y, t.x*len, t.y*len, '#ffd54a', true);
      }
    } else if (c) {
      line(n.y*len, -n.x*len, -2*n.y*len, 2*n.x*len, '#8cdcc0');
    }
    line(x,y,-incoming.x*len,-incoming.y*len,'#f5fbff',true);
    ball(x, y, r);
    if (c) {
      disc(0,0,6,'#12172177'); disc(0,0,5,'#fff'); disc(0,0,3.6,'#f52d48');
    }
  }

  panel.init = function (app) {
    for (const btn of fine.querySelectorAll('button')) {
      btn.addEventListener('click', () => app.fineAim(Number(btn.dataset.fine)*0.02));
    }
    // 横向拖动时以总位移计算，避免丢掉小于一个步长的触摸增量。
    for (const area of [drag, canvas]) {
      let start, steps;
      BA.UI.bindDrag(area, e => {
        if (app.aimLocked()) return false;
        start = e.clientX;
        steps = 0;
      }, e => {
        const next = Math.round((e.clientX-start)/3);
        if (steps !== next) app.fineAim((steps-next)*0.02);
        steps = next;
      }, true);
    }
    if (window.ResizeObserver) new ResizeObserver(() => { prev = null; }).observe(canvas);
  };

  function makeDetail(key) {
    const root = el(key), cv = root.querySelector('canvas');
    return { root, cv, ctx: cv.getContext('2d'), name: root.querySelector('b'),
      state: root.querySelector('strong'), speed: root.querySelector('small') };
  }
  const white = makeDetail('cue-detail'), object = makeDetail('object-detail');
  function text(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  function detail(view, b, phase, held, replay) {
    const { cv, ctx } = view;
    const done = !b.active || !b.moving();
    text(view.name, b.id ? b.id + ' 号球' : '白球');
    text(view.state, phase || (held ? '未碰到' : b.id ? '待碰撞' : '准备击球'));
    const speed = !b.active ? '已入袋' : done && phase ? '已停' : b.speed.toFixed(2) + ' m/s';
    text(view.speed, (replay && !b.id ? '慢放 · ' : '') + speed);
    // 直接使用球桌的球面投影与实时朝向，不按速度另做一套动画。
    const size = cv.width;
    const pose = [b.id,b.sx,b.sy,b.sz,b.mx,b.my,b.mz,Cam.mode,Cam.el,Cam.az];
    if (view.pose && pose.every((n,i) => n === view.pose[i])) return;
    view.pose = pose;
    ctx.clearRect(0,0,size,size);
    BA.Render.drawDetail(ctx,b,size);
  }
  function showMotion(app) {
    const held = app.state === 'idle' && app.mode === 'lessons' && app.lastShot && app.trail;
    const winding = app.state === 'strike' && app.strike && app.strike.t >= 0;
    if (!held && !winding && app.state !== 'moving') return false;
    const tr = held ? app.trail : app.tracker, m = tr && tr.motion;
    const cue = app.world.cue();
    if (!cue) return false;
    let id = tr && tr.firstHit;
    if (!id && app.replay && app.lastShot) id = app.lastShot.firstHit;
    if (!id && !held && app.effectiveAssist() !== 'none') {
      const hit = tr ? tr.aimedContact : app.guide && app.guide.contact;
      if (hit && hit.type === 'ball') id = hit.ball.id;
    }
    const ob = id && app.world.ball(id);
    if (!tools.classList.contains('watching')) {
      tools.classList.remove('hidden');
      tools.classList.add('watching');
    }
    if (object.root.hidden !== !ob) object.root.hidden = !ob;
    let cuePhase = m && m.cue;
    if (cuePhase === '回拉' && m.initial === '下旋') cuePhase = '下旋 → 回拉';
    if (cuePhase === '滚动' && (m.initial === '滑动' || m.initial === '上旋')) cuePhase = m.initial + ' → 滚动';
    detail(white,cue,cuePhase,held,app.replay);
    if (ob) {
      const phase = m && m.slid && m.object === '滚动' ? '滑动 → 滚动' : m && m.object;
      detail(object,ob,phase,held,app.replay);
    }
    return true;
  }

  panel.update = function (app, guide, zoneHit) {
    if (showMotion(app)) { prev = null; return; }
    if (tools.classList.contains('watching')) tools.classList.remove('watching');
    const show = !!guide && (app.state === 'aim' || app.state === 'strike');
    if (!show) {
      if (!tools.classList.contains('hidden')) tools.classList.add('hidden');
      prev = null;
      return;
    }
    if (guide === prev) return;
    prev = guide;
    tools.classList.remove('hidden');
    const off = guide.assist === 'none', c = !off && guide.contact, hit = c && c.type === 'ball';
    const pr = guide.prediction, zone = app.lesson.st && app.lesson.st.zones[0];
    const fixed = app.lesson.st && app.lesson.st.aimLock;
    const locked = fixed || app.state !== 'aim';
    el('power-dist').textContent = pr ? '预计白球走 ' + pr.cueTravel.toFixed(2) + ' 米' : '';
    canvas.classList.toggle('hidden', off);
    keys.classList.toggle('hidden', off || !c);
    fine.classList.toggle('hidden', !!locked);
    keys.querySelector('.tangent-key').hidden = !hit || c.cut <= 0.05;
    keys.querySelector('.stop-key').hidden = !(pr && pr.cueFinal);
    target.textContent = off ? '无辅助' : hit ? c.ball.id + ' 号球' : c ? '瞄向库边' : '瞄向袋口';
    cut.textContent = hit ? '切角 ' + U.deg(c.cut).toFixed(1) + '°' : '';
    const danger = !off && (guide.illegal || (pr && pr.cuePocketed));
    const pocket = hit && pr && pr.pocketed.find(p => p.id === c.ball.id);
    let msg = window.matchMedia('(pointer: coarse)').matches ? '横拖转杆，后拉松手击球' : '左右滑动微调';
    if (zone) msg = zone.type === 'danger' ? '红色区域有落袋风险' : '目标 · ' + zone.label;
    if (pocket) msg = '预计进' + T.pocket(pocket.pocket).name;
    if (zoneHit) msg = '白球停在目标区';
    if (hit && pr && pr.firstHit == null && !pr.cushionHits) msg = '力度不足，碰不到球';
    if (guide.illegal && !off) msg = '先碰这颗球会犯规';
    if (pr && pr.cuePocketed) msg = '白球会进袋';
    if (fixed) target.textContent = app.lesson.st.goal.spinA ? '方向固定 · 调左右塞' : '方向固定 · 调力度';
    if (app.state === 'strike') msg = app.demoActive ? '示范瞄准' : '电脑瞄准';
    note.textContent = msg;
    note.className = danger ? 'danger' : zoneHit || pocket ? 'positive' : '';
    if (!off) {
      width = canvas.clientWidth; height = canvas.clientHeight;
      if (width && height) draw(guide);
    }
  };
})(window);
