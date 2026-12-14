/* 标准中式黑八（中式台球）规则引擎 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, T = BA.Table;

  const GROUP_NAME = { solid: '全色球（1-7）', stripe: '花色球（9-15）' };
  BA.groupOf = id => (id === 0 ? 'cue' : id === 8 ? 'eight' : id >= 9 ? 'stripe' : 'solid');
  BA.groupName = gr => GROUP_NAME[gr] || '';
  BA.ballName = id => (id === 0 ? '白球' : id + ' 号球');

  class Rules8 {
    constructor(opts) {
      this.opts = Object.assign({ callEight: true }, opts || {});
      this.reset(['玩家一', '玩家二']);
    }

    reset(names) {
      this.turn = 0;
      this.players = [{ name: names ? names[0] : '玩家一', group: null }, { name: names ? names[1] : '玩家二', group: null }];
      this.open = true;            // 球台开放（未定花色）
      this.isBreak = true;         // 下一杆是否开球
      this.ballInHand = false;     // 自由球
      this.over = false;
      this.winner = null;
      this.reason = '';
      this.calledPocket = null;    // 打 8 号时指定的袋口
      this.shotCount = 0;
      this.shot = null;
    }

    remaining(world, group) {
      return world.balls.filter(b => b.active && BA.groupOf(b.id) === group).map(b => b.id).sort((a, b) => a - b);
    }

    /** 当前轮到选手的合法首碰目标 */
    legalTargets(world, idx) {
      const i = idx == null ? this.turn : idx;
      if (this.isBreak) {
        // 实战球堆的号码随机，最靠近开球线的才是顶球。
        let apex = null;
        for (const b of world.balls) {
          if (b.active && b.id !== 0 && (!apex || b.x < apex.x)) apex = b;
        }
        return apex ? [apex.id] : [];
      }
      if (this.open) return world.balls.filter(b => b.active && b.id !== 0 && b.id !== 8).map(b => b.id);
      const gr = this.players[i].group;
      const left = this.remaining(world, gr);
      return left.length ? left : [8];
    }

    /** 当前选手是否在打 8 号 */
    onEight(world, idx) {
      const i = idx == null ? this.turn : idx;
      return !this.isBreak && !this.open && this.remaining(world, this.players[i].group).length === 0;
    }

    // 某颗球对当前选手是否是合法首碰目标（教学提示用）
    isLegalFirst(world, id) { return this.legalTargets(world).includes(id); }

    beginShot(world) {
      const cue = world.cue();
      this.shot = {
        pocketed: [], pocketPocket: {}, firstHit: null,
        targets: this.legalTargets(world, this.turn),     // 首碰合法性以开杆时的目标为准
        railAfter: false, railBalls: new Set(),
        cuePocketed: false,
        cueInKitchen: !!(cue && cue.active && cue.x <= T.headString + 1e-6)
      };
    }

    onEvent(e) {
      const s = this.shot;
      if (!s || this.over) return;
      if (e.type === 'hit') {
        if (s.firstHit === null && (e.a === 0 || e.b === 0)) s.firstHit = e.a === 0 ? e.b : e.a;
      } else if (e.type === 'cushion') {
        if (s.firstHit !== null) s.railAfter = true;
        if (e.id !== 0) s.railBalls.add(e.id);
      } else if (e.type === 'pocket') {
        if (e.id === 0) s.cuePocketed = true;
        else { s.pocketed.push(e.id); s.pocketPocket[e.id] = e.pocket; }
      }
    }

    /** 一杆结束：结算规则，返回 {foul, messages, continueTurn, special, winner, reason} */
    endShot(world) {
      const s = this.shot;
      this.shot = null;
      if (!s) return { foul: null, messages: [], continueTurn: false };
      this.shotCount++;
      const me = this.turn, my = this.players[me];
      const msgs = [];
      const log = m => { msgs.push(m); };
      const eightIn = s.pocketed.includes(8);
      const onEight = !this.isBreak && !!s.targets && s.targets.length === 1 && s.targets[0] === 8;   // 开杆时唯一目标就是 8 号
      const targets = s.targets || this.legalTargets(world, me);
      let breakFoul = null;
      if (this.isBreak) {
        if (!s.cueInKitchen) breakFoul = '开球时白球不在开球线后';
        else if (s.firstHit !== null && !targets.includes(s.firstHit)) breakFoul = '开球没有先碰球堆最前面的球';
      }

      // ---------- 8 号球进袋 ----------
      if (eightIn) {
        if (this.isBreak) {
          log('开球时 8 号球进袋，重新摆球开球。');
          const foul = s.cuePocketed ? '开球白球落袋' : breakFoul;
          this.resetKeepTurn(world, me, !!foul);
          if (foul) log(foul + '，由对手重新开球。');
          return { special: 'rerack', foul, messages: msgs };
        }
        if (!onEight || s.firstHit !== 8) {
          return this.gameOver(1 - me, my.name + ' 在没清完自己花色时把 8 号球打进了袋，输掉本局', msgs);
        }
        if (s.cuePocketed) return this.gameOver(1 - me, my.name + ' 打 8 号球时白球落袋，输掉本局', msgs);
        if (this.opts.callEight && !this.calledPocket) {
          return this.gameOver(1 - me, my.name + ' 未指定袋口就打进了 8 号球，输掉本局', msgs);
        }
        if (this.opts.callEight && s.pocketPocket[8] !== this.calledPocket) {
          return this.gameOver(1 - me, my.name + ' 把 8 号球打进了非指定袋口，输掉本局', msgs);
        }
        return this.gameOver(me, my.name + ' 清完花色并打进 8 号球，赢得本局！', msgs);
      }

      // ---------- 犯规判定 ----------
      let foul = null;
      if (s.cuePocketed) foul = '白球落袋';
      else if (breakFoul) foul = breakFoul;
      else if (s.firstHit === null) foul = '白球没有碰到任何目标球';
      else if (!this.isBreak && !targets.includes(s.firstHit)) foul = '先碰到了不该先碰的' + BA.ballName(s.firstHit);
      else if (this.isBreak && s.pocketed.length === 0 && s.railBalls.size < 4) foul = '开球无效：没有进球，且碰库的目标球不足 4 颗';
      else if (!this.isBreak && !s.railAfter && s.pocketed.length === 0) foul = '击球后没有任何球碰库，也没有进球';

      // ---------- 定花色（开球后第一颗合法打进的球） ----------
      if (!foul && this.open && !this.isBreak) {
        const first = s.pocketed.find(id => id !== 8);
        if (first != null) {
          const gr = BA.groupOf(first);
          my.group = gr;
          this.players[1 - me].group = gr === 'solid' ? 'stripe' : 'solid';
          this.open = false;
          log(my.name + ' 打进 ' + BA.ballName(first) + '，分到 ' + BA.groupName(gr) + '；对手是 ' + BA.groupName(this.players[1 - me].group));
        }
      }

      // ---------- 是否继续击球 ----------
      let goOn = false;
      if (!foul) {
        if (this.isBreak) goOn = s.pocketed.length > 0;
        else if (this.open) goOn = s.pocketed.some(id => id !== 8);
        else goOn = s.pocketed.some(id => BA.groupOf(id) === my.group);
      }
      const wasBreak = this.isBreak;
      this.isBreak = false;
      this.calledPocket = null;

      if (foul) {
        log('犯规：' + foul + '。' + this.players[1 - me].name + ' 获得自由球。');
        this.turn = 1 - me;
        this.ballInHand = true;
      } else if (!goOn) {
        this.turn = 1 - me;
        this.ballInHand = false;
      } else {
        log(my.name + ' 合法进球，继续击球。');
      }
      return { foul, messages: msgs, continueTurn: goOn && !foul, wasBreak };
    }

    resetKeepTurn(world, breaker, scratch) {
      const names = this.players.map(p => p.name);
      const old = this.players.map(p => p.name);
      this.reset(names);
      this.turn = scratch ? 1 - breaker : breaker;
      this.players.forEach((p, i) => { p.name = old[i]; });
      this.isBreak = true;
      this.ballInHand = false;
    }

    gameOver(winner, reason, msgs) {
      this.over = true;
      this.winner = winner;
      this.reason = reason;
      this.ballInHand = false;
      return { special: 'over', winner, reason, messages: msgs };
    }

    /** 面板展示用 */
    status(world) {
      const cur = this.players[this.turn];
      const result = {
        turn: this.turn,
        current: cur,
        isBreak: this.isBreak,
        open: this.open,
        ballInHand: this.ballInHand,
        over: this.over,
        onEight: this.onEight(world),
        calledPocket: this.calledPocket,
        players: this.players.map((p, i) => ({
          name: p.name, group: p.group,
          left: p.group ? this.remaining(world, p.group) : [],
          active: i === this.turn && !this.over
        }))
      };
      return result;
    }

    /** 给选手的目标提示 */
    targetHint(world) {
      if (this.isBreak) return '开球时先碰球堆最前面的球，至少进 1 球或让 4 颗目标球碰库';
      if (this.open) return '球台开放：打进任何一颗非 8 号球即可定花色（不能先碰 8 号）';
      const p = this.players[this.turn];
      const left = this.remaining(world, p.group);
      if (left.length) return '打 ' + BA.groupName(p.group) + '，剩 ' + left.join('、') + ' 号';
      return this.opts.callEight ? '打 8 号球（先指定袋口）' : '打 8 号球';
    }
  }

  BA.Rules8 = Rules8;
})(typeof window !== 'undefined' ? window : globalThis);
