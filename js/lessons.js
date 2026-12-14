/* 教学课程：原理讲解 + 分阶段练习 + 示范杆 + 自动反馈
 *
 * 坐标用球台比例 [fx, fy]：fx 0=左库 1=右库，fy 0=下库 1=上库
 */
(function (g) {
  const BA = g.BA = g.BA || {};
  const U = BA.Util, T = BA.Table, A = BA.Assist, P = BA.CONFIG.physics;
  const L = BA.Lessons = {};
  const pos = (fx, fy) => ({ x: fx * T.W, y: fy * T.H });
  const CUE_SPIN_NONE = 'rgba(255,255,255,0.7)';

  /** 教学用的固定球堆：位置与标准摆球相同（贴紧、不带随机细缝，保证示范可复现）、号码固定（8 号在第三排中间，两底角一全色一花色），方便示范和判定 */
  function rackBalls() {
    const R = T.R, f = T.footSpot;
    const dx = 2 * R * Math.cos(Math.PI / 6), dy = 2 * R;
    const rows = [[1], [11, 12], [3, 8, 13], [14, 4, 15, 5], [9, 6, 10, 7, 2]];
    return rows.flatMap((row, i) => row.map((id, j) => ({ id, p: [(f.x + i * dx) / T.W, (f.y + (j - i / 2) * dy) / T.H] })));
  }

  // --------------------------------------------------------------- 课程内容
  L.chapters = [
    { title: '第一章 · 基础：瞄准、力度、杆法', lessons: [0, 1, 2, 3, 4, 5, 6] },
    { title: '第二章 · 走位与实战', lessons: [7, 8, 9, 10, 11] },
    { title: '第三章 · 实战场景', lessons: [12, 13, 14, 15, 16, 17, 18] }
  ];

  L.list = [
  // ============================================================ 0 瞄准
  {
    id: 'aim', title: '瞄准：假想球', subtitle: '目标球到底往哪走',
    assist: 'full',
    theory: `
<h4>目标球往哪走？</h4>
<p>白球撞到目标球的一瞬间，<b>两颗球球心连线的方向</b>，就是目标球前进的方向。撞得越正，目标球走得越直；撞得越偏（切角越大），目标球偏离白球原方向越多。</p>
<h4>什么是假想球</h4>
<p>从袋口向目标球画一条线，越过目标球再延长<b>一个球的直径</b>，那个位置就是"假想球"——白球中心在撞球那一刻应该到达的位置。瞄准时想象那里有一颗透明的球，让白球中心对准它打过去。</p>
<h4>辅助线怎么看</h4>
<p>白线是白球路线，虚线圆是假想球，黄线是切线。下方特写中的红点标出两球的接触位置，蓝字显示切角。绿色指向可能的进球路线，最终能否进袋还取决于力度。</p>
<h4>中袋和远距离薄球</h4>
<p>中袋的进球角度很窄：目标球离中袋越远、越偏离中袋正前方，能进球的角度就越小，要瞄得更准。远距离薄球（大切角）只有一小部分力量传给目标球，<b>同样距离要加力</b>，而且角度误差会被放大，是瞄准里最难的两类球。</p>`,
    keys: ['切角越小越好进，超过 60° 基本不考虑', '瞄准的是假想球位置，不是目标球中心', '直球也要让白球中心对准连心线', '中袋口窄：目标球离中袋越远越难进', '远距离薄球：力量传得少，要比直球更用力'],
    stages: [
      { title: '阶段 1 · 直球', instruction: '把 1 号球打进右上角袋。', hint: '直球：让白球、目标球、袋口三者在一条直线上。',
        balls: [{ id: 1, p: [0.60, 0.60] }], cue: [0.45, 0.45],
        goal: { pocket: 'tr', pot: [1] }, demo: { pot: 1, pocket: 'tr', spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 2 · 小切角', instruction: '把 2 号球打进右下角袋。', hint: '看虚线圆（假想球）的位置，让白球中心撞到它。',
        balls: [{ id: 2, p: [0.62, 0.52] }], cue: [0.486, 0.603],
        goal: { pocket: 'br', pot: [2] }, demo: { pot: 2, pocket: 'br', spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 3 · 中切角', instruction: '把 3 号球打进右上角袋。', hint: '切角约 40°，假想球在目标球的左下方，慢一点瞄准。',
        balls: [{ id: 3, p: [0.55, 0.45] }], cue: [0.390, 0.468],
        goal: { pocket: 'tr', pot: [3] }, demo: { pot: 3, pocket: 'tr', spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 4 · 中袋球', instruction: '把 4 号球打进上中袋。', hint: '中袋口窄，4 号球又不在袋口正前方。盯紧虚线圆，慢慢瞄准，力度约 42%。',
        balls: [{ id: 4, p: [0.50, 0.42] }], cue: [0.44, 0.20],
        goal: { pocket: 'ts', pot: [4] }, demo: { pot: 4, pocket: 'ts', spin: { a: 0, b: 0 }, power: 42 } },
      { title: '阶段 5 · 远距离薄球', instruction: '白球离 5 号球 60 多厘米，切角约 65°，是很薄的球。把 5 号球薄切进右下角袋。',
        hint: '薄球只传给目标球一小部分力量，要比直球更用力：力度约 58%。先用绿线确认目标球能到袋口。',
        balls: [{ id: 5, p: [0.85, 0.55] }], cue: [0.60, 0.565],
        goal: { pocket: 'br', pot: [5] }, demo: { pot: 5, pocket: 'br', spin: { a: 0, b: 0 }, power: 58 } }
    ]
  },
  // ============================================================ 1 力度
  {
    id: 'power', title: '力度：距离怎么控制', subtitle: '力度与距离的平方关系',
    assist: 'full',
    theory: `
<h4>球是怎么停下来的</h4>
<p>球在台呢上先<b>滑动</b>（摩擦大、减速快），随后变成<b>纯滚动</b>（阻力小、能滚很远）。关键规律：<b>滚动距离和速度的平方成正比</b>——球速加一倍，距离变四倍。所以走位靠的是对力度"小变化"的精确控制，而不是大力。</p>
<h4>这张台的参考数据</h4>
<p>中杆击球、不碰库：力度 20% ≈ 滚 0.2 米，30% ≈ 0.85 米，40% ≈ 2.7 米。力度条下面的"预计距离"是按当前力度和杆法实时算出来的。</p>
<h4>怎么练</h4>
<p>让白球朝右边的目标区打过去并停在区域里。先凭感觉，看"预计距离"校正，再打一次。目标是建立"多远的距离 → 多大的力度"的手感。</p>`,
    keys: ['距离 ∝ 速度²：力度多一点点，距离多很多', '中杆不碰库：滑行距离 ≈ 2.5 × v²（米）', '走位七分靠力度，三分靠杆法'],
    stages: [
      { title: '阶段 1 · 近距离', instruction: '中杆击打白球，让白球停在第一个目标区内。', hint: '大约 0.8 米，力度 30% 左右。',
        balls: [], cue: [0.25, 0.50], aimLock: [1.0, 0.50],
        zones: [{ type: 'rect', x: [0.52, 0.62], y: [0.25, 0.75], label: '目标区 A', color: '#ffd54a' }],
        goal: { cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '这一课练力度：击球点放在正中心（中杆）。' },
        demo: { aim: [1.0, 0.50], spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 2 · 中距离', instruction: '让白球停在第二个目标区内。', hint: '大约 1.3 米，力度 33% 左右。',
        balls: [], cue: [0.25, 0.50], aimLock: [1.0, 0.50],
        zones: [{ type: 'rect', x: [0.70, 0.80], y: [0.25, 0.75], label: '目标区 B', color: '#ffd54a' }],
        goal: { cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '这一课练力度：击球点放在正中心（中杆）。' },
        demo: { aim: [1.0, 0.50], spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 3 · 远距离', instruction: '让白球停在第三个目标区内。', hint: '大约 1.7 米，力度 36% 左右。',
        balls: [], cue: [0.25, 0.50], aimLock: [1.0, 0.50],
        zones: [{ type: 'rect', x: [0.88, 0.98], y: [0.25, 0.75], label: '目标区 C', color: '#ffd54a' }],
        goal: { cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '这一课练力度：击球点放在正中心（中杆）。' },
        demo: { aim: [1.0, 0.50], spin: { a: 0, b: 0 }, power: 'auto' } }
    ]
  },
  // ============================================================ 2 中杆
  {
    id: 'stun', title: '中杆：定杆与切线', subtitle: '90° 分离规则',
    assist: 'basic',
    theory: `
<h4>中杆 = 击打白球正中心</h4>
<p>白球出发时<b>没有旋转</b>，在台呢上纯"滑行"。滑行途中，摩擦会让它慢慢获得向前滚动。</p>
<h4>定杆为什么能定住</h4>
<p>正撞时白球把前进速度<b>全部</b>交给目标球，自己速度归零。只要此刻白球还没怎么向前滚，它就原地停住——这就是<b>定杆</b>。所以定杆的条件是：<b>距离近，或者发力</b>。距离远、力度小，白球到达时已经在滚动，就会往前跟一点（相当于带了高杆）。</p>
<h4>切球时：90° 规则</h4>
<p>切球时白球只把"沿连心线方向"的速度交给目标球，自己保留<b>垂直于连心线</b>的那部分速度，于是沿<b>切线方向</b>离开，与目标球方向正好成 90°。这是走位最基本的依据：先看切线在哪，再决定用高杆还是低杆去改变它。</p>`,
    keys: ['中杆 + 近距离或发力 = 定杆', '定杆状态切球，白球走切线，与目标球 90° 分离', '切角越大，白球保留的速度越多，走得越远'],
    stages: [
      { title: '阶段 1 · 定杆', instruction: '中杆发力正撞 2 号球：目标球进右上角袋，白球原地停住（停在圆圈内）。', hint: '中杆，力度 50% 左右。力度小球会往前跟。',
        balls: [{ id: 2, p: [0.40, 0.40] }], cue: [0.35, 0.35],
        zones: [{ type: 'ghost', ball: 2, pocket: 'tr', r: 0.06, label: '白球停点', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [2], cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '定杆要用中杆（击球点在中心）。', minPower: 45, powerMsg: '定杆需要发力，让白球还在滑行状态时撞上目标球。' },
        demo: { pot: 2, pocket: 'tr', spin: { a: 0, b: 0 }, power: 52 } },
      { title: '阶段 2 · 切线', instruction: '中杆切 3 号球进右上角袋，让白球沿切线停在圆圈内。', hint: '看黄线（切线）方向，中杆、力度 50% 左右。',
        balls: [{ id: 3, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.10, label: '切线方向', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [3], cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '这一杆用中杆，白球才会走切线。' },
        demo: { pot: 3, pocket: 'tr', spin: { a: 0, b: 0 }, power: 50 } }
    ]
  },
  // ============================================================ 3 高杆
  {
    id: 'follow', title: '高杆：跟杆', subtitle: '让白球往前走',
    assist: 'full',
    theory: `
<h4>高杆 = 击打白球中心上方</h4>
<p>白球带着<b>上旋</b>前进（球顶向前转）。撞到目标球时，前进速度被交了出去，<b>但上旋还在</b>：球底相对于台面向后蹭，摩擦力把白球<b>往前推</b>。于是白球先沿切线滑一小段，然后向前滚动——这就是<b>跟杆</b>。</p>
<h4>分离角变小（&lt; 90°）</h4>
<p>正撞时白球跟着目标球往前走；切球时白球离开的方向比切线<b>更靠前</b>，与目标球的夹角小于 90°。高杆越足、发力越大，往前越多。</p>
<h4>2/7 法则</h4>
<p>即使不打高杆，白球滚一段距离后也会变成自然滚动。自然滚动的白球正撞后，会以碰撞前速度的 <b>2/7</b>（约 29%）往前跟——这就是为什么直球打重了白球容易跟着进袋。</p>`,
    keys: ['高杆：白球先走切线，再往前滚', '分离角 &lt; 90°，高杆越足偏得越多', '自然滚动的白球正撞后以 2/7 速度跟杆'],
    stages: [
      { title: '阶段 1 · 正撞跟杆', instruction: '用高杆正撞 4 号球：目标球进右上角袋，白球跟着往前停在圆圈内。', hint: '击球点放在中心上方（约 4/5 高度），力度 40% 左右。',
        balls: [{ id: 4, p: [0.40, 0.40] }], cue: [0.35, 0.35],
        zones: [{ type: 'circle', at: 'demo', r: 0.10, label: '白球跟到这', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [4], cueZone: 0, spinB: [0.35, 1], spinMsg: '这一杆要用高杆：击球点放在中心上方。' },
        demo: { pot: 4, pocket: 'tr', spin: { a: 0, b: 0.8 }, power: 40 } },
      { title: '阶段 2 · 切球高杆', instruction: '高杆切 5 号球进右上角袋，白球会往切线的前方走，停进圆圈内。', hint: '和上一课的切球相比，白球落点明显更靠前。高杆、力度 45% 左右。',
        balls: [{ id: 5, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.10, label: '高杆落点', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [5], cueZone: 0, spinB: [0.35, 1], spinMsg: '这一杆要用高杆：击球点放在中心上方。' },
        demo: { pot: 5, pocket: 'tr', spin: { a: 0, b: 0.8 }, power: 45 } }
    ]
  },
  // ============================================================ 4 低杆
  {
    id: 'draw', title: '低杆：拉杆', subtitle: '让白球往回走',
    assist: 'full',
    theory: `
<h4>低杆 = 击打白球中心下方</h4>
<p>白球带着<b>下旋</b>前进（球底向前蹭台呢）。撞到目标球后，惯性让它先向前/沿切线<b>滑一小段</b>，随后下旋"咬住"台呢，摩擦力把白球<b>往回拉</b>——这就是<b>拉杆</b>。</p>
<h4>为什么低杆要发力</h4>
<p>下旋在途中会被摩擦不断消耗。轻力度的低杆走不了多远旋转就没了，到目标球时已经变成前滚，结果反而往前跟。所以低杆的口诀是：<b>打点低、出杆快、距离短</b>。</p>
<h4>分离角变大（&gt; 90°）</h4>
<p>正撞时白球原路拉回；切球时白球离开的方向比切线<b>更靠后</b>，与目标球夹角大于 90°。下旋越足，回拉越多。</p>`,
    keys: ['低杆先滑行再回拉，不是立刻回来', '距离远 / 力度小 → 下旋耗尽 → 变成跟杆', '分离角 &gt; 90°'],
    stages: [
      { title: '阶段 1 · 正撞拉回', instruction: '用低杆正撞 6 号球：目标球进右上角袋，白球往回拉进圆圈内。', hint: '击球点放在中心下方（约 4/5 高度），力度 40% 左右。',
        balls: [{ id: 6, p: [0.610, 0.709] }], cue: [0.563, 0.675],
        zones: [{ type: 'circle', at: 'demo', r: 0.14, label: '白球拉到这', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [6], cueZone: 0, spinB: [-1, -0.35], spinMsg: '这一杆要用低杆：击球点放在中心下方。', minPower: 35, powerMsg: '低杆要发力：力度不够，下旋在路上就耗光了，白球不会回来。' },
        demo: { pot: 6, pocket: 'tr', spin: { a: 0, b: -0.8 }, power: 40 } },
      { title: '阶段 2 · 切球低杆', instruction: '低杆切 7 号球进右上角袋，白球会往切线的后方走，停进圆圈内。', hint: '低杆、力度 50% 左右。',
        balls: [{ id: 7, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.10, label: '低杆落点', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [7], cueZone: 0, spinB: [-1, -0.35], spinMsg: '这一杆要用低杆：击球点放在中心下方。', minPower: 40 },
        demo: { pot: 7, pocket: 'tr', spin: { a: 0, b: -0.8 }, power: 50 } }
    ]
  },
  // ============================================================ 5 分离角
  {
    id: 'angle', title: '分离角：一颗球三种走法', subtitle: '杆法决定方向',
    assist: 'basic',
    theory: `
<h4>同一颗球，三种杆法</h4>
<p>白球碰目标球后的去向由两部分决定：<b>切线方向</b>（由切角决定，中杆时就是它）和<b>剩余旋转</b>（高杆往前拉、低杆往后拉）。同一颗球、同一个切角，换杆法就能让白球去三个不同的地方。</p>
<h4>走位口诀</h4>
<p><b>方向靠杆法，距离靠力度。</b>先用中杆判断切线朝哪，再决定：要往前 → 高杆；要往后 → 低杆；要停在切线上 → 中杆发力。最后用力度控制走多远。</p>
<h4>本课练习</h4>
<p>路线预测已关闭，只保留基础辅助线。先在脑子里想清楚白球会往哪走，再选杆法把白球送进目标区。</p>`,
    keys: ['中杆 = 切线，高杆 &lt; 90°，低杆 &gt; 90°', '方向靠杆法，距离靠力度', '打之前先预测，打完对照，进步最快'],
    stages: [
      { title: '阶段 1 · 切线', instruction: '打进 3 号球，让白球停在切线上的目标区。', hint: '中杆。',
        balls: [{ id: 3, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.11, label: 'A 区', color: '#8ecbff' }],
        goal: { pot: [3], cueZone: 0, spinB: [-0.15, 0.15], spinMsg: 'A 区在切线上：用中杆。' },
        demo: { pot: 3, pocket: 'tr', spin: { a: 0, b: 0 }, power: 50 } },
      { title: '阶段 2 · 往前', instruction: '打进 5 号球，让白球往切线前方走，停在目标区。', hint: '高杆。',
        balls: [{ id: 5, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.11, label: 'B 区', color: '#8ecbff' }],
        goal: { pot: [5], cueZone: 0, spinB: [0.35, 1], spinMsg: 'B 区在切线前方：用高杆。' },
        demo: { pot: 5, pocket: 'tr', spin: { a: 0, b: 0.8 }, power: 45 } },
      { title: '阶段 3 · 往后', instruction: '打进 7 号球，让白球往切线后方走，停在目标区。', hint: '低杆，发力。',
        balls: [{ id: 7, p: [0.60, 0.60] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.11, label: 'C 区', color: '#8ecbff' }],
        goal: { pot: [7], cueZone: 0, spinB: [-1, -0.35], spinMsg: 'C 区在切线后方：用低杆。', minPower: 40 },
        demo: { pot: 7, pocket: 'tr', spin: { a: 0, b: -0.8 }, power: 50 } }
    ]
  },
  // ============================================================ 6 加塞
  {
    id: 'english', title: '加塞：侧旋与库边', subtitle: '改变反弹角',
    assist: 'full',
    theory: `
<h4>加塞 = 击打白球中心左侧或右侧</h4>
<p>白球得到绕竖轴的<b>侧旋</b>。球杆放平直线击球时，侧旋几乎不改变白球的直线方向，它的作用体现在<b>碰库</b>的时候。</p>
<h4>碰库后的变化</h4>
<p>站在球杆后看向白球。正对库边击球时，<b>右塞</b>使白球第一次反弹偏右，<b>左塞</b>使它偏左。斜着入射或多次碰库时，最终停点还取决于角度和力度。顺着白球沿库方向的旋转叫<b>顺塞</b>，反弹角变大、速度保留更多；反方向叫<b>反塞</b>，反弹角变小、减速明显。</p>
<h4>什么时候用</h4>
<p>绕库走位、需要白球弹开后加速或减速时。提醒：真实打球时加塞会让白球出射方向产生一点偏移，需要长期练习修正；初学阶段先把高、中、低杆练熟。</p>`,
    keys: ['正对库边，比较第一次反弹', '顺塞：角度大、速度快；反塞：角度小、速度慢', '直线行驶时侧旋不改变方向'],
    stages: [
      { title: '阶段 1 · 不加塞', instruction: '方向固定，力度 40%，用中杆让白球直线弹回。', hint: '中杆，力度 40%。',
        balls: [], cue: [0.30, 0.45], aimLock: [0.30, 1.0],
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '自然反弹落点', color: '#ffd54a' }],
        goal: { cueZone: 0, spinA: [-0.15, 0.15], spinMsg: '这一阶段用中杆，先记住不加塞的反弹落点。' },
        demo: { aim: [0.30, 1.0], spin: { a: 0, b: 0 }, power: 40 } },
      { title: '阶段 2 · 右塞', instruction: '保持 40% 力度，点右塞，观察白球碰库后向右弹。', hint: '击球点放在中心右侧。',
        balls: [], cue: [0.30, 0.45], aimLock: [0.30, 1.0],
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '右塞落点', color: '#ffd54a' }],
        goal: { cueZone: 0, spinA: [0.35, 1], spinMsg: '这一阶段要用右塞：击球点放在中心右侧。' },
        demo: { aim: [0.30, 1.0], spin: { a: 0.8, b: 0 }, power: 40 } },
      { title: '阶段 3 · 左塞', instruction: '保持 40% 力度，点左塞，观察白球碰库后向左弹。', hint: '击球点放在中心左侧。',
        balls: [], cue: [0.30, 0.45], aimLock: [0.30, 1.0],
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '左塞落点', color: '#ffd54a' }],
        goal: { cueZone: 0, spinA: [-1, -0.35], spinMsg: '这一阶段要用左塞：击球点放在中心左侧。' },
        demo: { aim: [0.30, 1.0], spin: { a: -0.8, b: 0 }, power: 40 } }
    ]
  },
  // ============================================================ 7 走位入门
  {
    id: 'position', title: '走位入门：打一颗想两颗', subtitle: '下一颗球的理想停点',
    assist: 'full',
    theory: `
<h4>走位是什么</h4>
<p>走位 = 在打进当前这颗球的同时，让白球停在<b>便于打下一颗球</b>的位置。球进了，白球却停到没角度的地方，下一杆就难了。</p>
<h4>下一颗球的"理想停点"</h4>
<p>看下一颗球进哪个袋，从袋口经过这颗球反向延长一条线——白球停在这条线<b>后方</b>（远离袋口的一侧），下一杆就是最简单的直球。太近不好发力，太远难度上升，一般留 30~60 厘米。</p>
<h4>怎么让白球去那</h4>
<p>先看当前这颗球的切线方向：切线正好指向理想停点就用<b>中杆</b>；偏了就用高低杆修正；再用力度控制距离。本课的路线预测已打开：先看白线终点，再调整。</p>`,
    keys: ['打一颗，看两颗', '理想停点：下一颗球与袋口连线的反向延长线上', '切线 → 选杆法 → 定力度'],
    stages: [
      { title: '阶段 1 · 为 6 号球走位', instruction: '中杆打进 5 号球，让白球走到能直线打 6 号球的位置（圆圈内）。', hint: '中杆、力度 44% 左右。看预测的白线终点是否落在圆圈里。',
        balls: [{ id: 5, p: [0.60, 0.50] }, { id: 6, p: [0.891, 0.405] }], cue: [0.30, 0.65],
        zones: [{ type: 'circle', at: 'demo', r: 0.11, label: '下一杆的位置', color: '#ffd54a' }],
        goal: { pot: [5], cueZone: 0, spinB: [-0.15, 0.15], spinMsg: '先用中杆打，让白球自然沿切线走。' },
        demo: { pot: 5, pocket: 'br', spin: { a: 0, b: 0 }, power: 44 } },
      { title: '阶段 2 · 打进 6 号球', instruction: '从白球现在的位置把 6 号球打进右下角袋。', hint: '应该是一颗很直的球。',
        balls: [{ id: 6, p: [0.891, 0.405] }], cue: 'keep',
        goal: { pocket: 'br', pot: [6] }, demo: { pot: 6, pocket: 'br', spin: { a: 0, b: 0 }, power: 'auto' } }
    ]
  },
  // ============================================================ 8 防白球进袋
  {
    id: 'scratch', title: '别把白球送进袋', subtitle: '两种常见的犯规',
    assist: 'full',
    theory: `
<h4>最常见的两种白球进袋</h4>
<p><b>① 跟杆进袋：</b>直球 + 白球处于滚动状态，碰球后以约 2/7 的速度跟着往前，打重了就跟着目标球一起进袋。<br><b>② 切线进袋：</b>切球时切线方向正好对着袋口，中杆发力白球就一头扎进去。</p>
<h4>怎么避免</h4>
<p>① 用<b>中杆发力定杆</b>（近处）、<b>低杆</b>（拉回来）或<b>减小力度</b>；② 用<b>高杆 / 低杆</b>让白球离开切线，或减小力度让白球走不到袋口。辅助线出现"⚠ 白球会进袋"时一定要换杆法或力度。</p>`,
    keys: ['直球打重 = 白球跟着进袋', '切线对着袋口 = 中杆发力必进', '定杆、低杆、减力，三选一'],
    stages: [
      { title: '阶段 1 · 跟杆进袋', instruction: '把 1 号球打进右下角袋，但力度不能低于 54%，且白球不能进袋。', hint: '这个距离中杆定不住：滚动中的白球会跟着进袋。试试低杆并适当发力。',
        balls: [{ id: 1, p: [0.787, 0.354] }], cue: [0.618, 0.634],
        zones: [{ type: 'danger', from: [0.787, 0.354], to: [1, 0] }],
        goal: { pocket: 'br', pot: [1], minPower: 54, powerMsg: '这题限定力度 ≥ 54%，请用杆法而不是减力来解决。' },
        demo: { pot: 1, pocket: 'br', spin: { a: 0, b: -0.8 }, power: 56 } },
      { title: '阶段 2 · 切线进袋', instruction: '力度 ≥ 50% 打进 7 号球，白球不能进袋。', hint: '切线指着右上角袋。中杆发力必进，换高杆或低杆让白球离开切线。',
        balls: [{ id: 7, p: [0.75, 0.06] }], cue: [0.56, 0.23],
        zones: [{ type: 'danger', from: 'ghost', ball: 7, pocket: 'br', dir: 'tangent', len: 1.2 }],
        goal: { pot: [7], minPower: 50, powerMsg: '这题限定力度 ≥ 50%。' },
        demo: { pot: 7, pocket: 'br', spin: { a: 0, b: 0.6 }, power: 52 } }
    ]
  },
  // ============================================================ 9 力度与走位
  {
    id: 'speed', title: '力度与走位', subtitle: '同杆法不同距离',
    assist: 'full',
    theory: `
<h4>同样的杆法，不同的距离</h4>
<p>杆法决定白球<b>往哪个方向</b>走，力度决定它<b>走多远</b>。高杆切球，轻打白球只往前一小步，重打就能冲过半个球台。职业选手走位精确到几厘米，靠的就是力度的微调。</p>
<h4>怎么控制</h4>
<p>距离与球速的平方成正比，所以力度条每加一点，距离增加得越来越多。目标区近 → 25% 左右；远 → 45% 以上。每次打完看白球停点与目标区的偏差，下次修正。</p>
<h4>本课练习</h4>
<p>同样一颗直球、同样打高杆，分别让白球跟到近、中、远三个目标区。</p>`,
    keys: ['杆法定方向，力度定距离', '正撞跟杆：38% ≈ 0.15 米、42% ≈ 0.3 米、48% ≈ 0.5 米', '打完对照停点，下一次修正'],
    stages: [
      { title: '阶段 1 · 近', instruction: '高杆正撞 5 号球进右上角袋，白球轻轻跟一小步，停在近处目标区。', hint: '高杆，力度约 38%。',
        balls: [{ id: 5, p: [0.40, 0.40] }], cue: [0.30, 0.30],
        zones: [{ type: 'circle', at: 'demo', r: 0.07, label: '近', color: '#ffd54a' }],
        goal: { pocket: 'tr', pot: [5], cueZone: 0, spinB: [0.3, 1], spinMsg: '这一课统一用高杆，只改变力度。' },
        demo: { pot: 5, pocket: 'tr', spin: { a: 0, b: 0.6 }, power: 38 } },
      { title: '阶段 2 · 中', instruction: '同样的高杆，让白球跟得远一些，停在中间的目标区。', hint: '高杆，力度约 42%。',
        balls: [{ id: 5, p: [0.40, 0.40] }], cue: [0.30, 0.30],
        zones: [{ type: 'circle', at: 'demo', r: 0.08, label: '中', color: '#ffd54a' }],
        goal: { pot: [5], cueZone: 0, spinB: [0.3, 1], spinMsg: '这一课统一用高杆，只改变力度。' },
        demo: { pot: 5, pocket: 'tr', spin: { a: 0, b: 0.6 }, power: 42 } },
      { title: '阶段 3 · 远', instruction: '同样的高杆，让白球跟得更远。', hint: '高杆，力度约 48%。',
        balls: [{ id: 5, p: [0.40, 0.40] }], cue: [0.30, 0.30],
        zones: [{ type: 'circle', at: 'demo', r: 0.09, label: '远', color: '#ffd54a' }],
        goal: { pot: [5], cueZone: 0, spinB: [0.3, 1], spinMsg: '这一课统一用高杆，只改变力度。' },
        demo: { pot: 5, pocket: 'tr', spin: { a: 0, b: 0.6 }, power: 48 } }
    ]
  },
  // ============================================================ 10 三颗球走位
  {
    id: 'run', title: '走位组合：三颗球', subtitle: '连打进三颗',
    assist: 'full',
    theory: `
<h4>连打多颗球</h4>
<p>实战中要在打进每一颗球的同时，为下一颗球留好位置——这叫<b>走位组合</b>。原则是：先规划顺序（哪颗先进、进哪个袋），每一杆都问自己"白球接下来去哪"。</p>
<h4>小技巧</h4>
<p>优先选择切线方向<b>自然指向下一杆位置</b>的球，这样用中杆就够了，最省力。走位过头比走位不足更难补救，力度宁可略小。本课沿球台右侧连打三颗，路线预测已打开，先看白线终点再出杆。</p>`,
    keys: ['先规划顺序，再逐杆执行', '让切线自然指向下一杆的位置', '力度宁小勿大'],
    stages: [
      { title: '第 1 杆', instruction: '中杆打进 1 号球，白球走到能打 2 号球的位置。', hint: '中杆、力度 42% 左右。看预测白线。',
        balls: [{ id: 1, p: [0.75, 0.25] }, { id: 2, p: [0.912, 0.587] }, { id: 3, p: [0.948, 0.370] }], cue: [0.50, 0.40],
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '为 2 号走位', color: '#ffd54a' }],
        goal: { pot: [1], cueZone: 0, spinB: [-0.2, 0.2], spinMsg: '第一杆用中杆，让白球沿切线走。' },
        demo: { pot: 1, pocket: 'br', spin: { a: 0, b: 0 }, power: 42 } },
      { title: '第 2 杆', instruction: '打进 2 号球，白球走到能打 3 号球的位置。', hint: '中杆、力度 34% 左右。',
        balls: [{ id: 2, p: [0.912, 0.587] }, { id: 3, p: [0.948, 0.370] }], cue: 'keep',
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '为 3 号走位', color: '#ffd54a' }],
        goal: { pot: [2], cueZone: 0 }, demo: { pot: 2, pocket: 'tr', spin: { a: 0, b: 0 }, power: 34 } },
      { title: '第 3 杆', instruction: '打进 3 号球。', hint: '右下角袋，力度 36% 左右。',
        balls: [{ id: 3, p: [0.948, 0.370] }], cue: 'keep',
        goal: { pot: [3] }, demo: { pot: 3, pocket: 'br', spin: { a: 0, b: 0 }, power: 'auto' } }
    ]
  },
  // ============================================================ 11 贴库球
  {
    id: 'rail', title: '贴库球', subtitle: '白球贴库抬杆 · 沿库进球',
    assist: 'full',
    theory: `
<h4>什么是贴库球</h4>
<p>球紧贴库边、和库边之间没有缝隙，就是<b>贴库球</b>。贴库球是实战里最让人头疼的局面：白球贴库时球杆放不平，目标球贴库时进球线路受限。切到<b>立体视图</b>能看清球杆是怎么越过库边的。</p>
<h4>白球贴库：必须抬高杆尾</h4>
<p>白球贴着库边、又要朝远离库边的方向出杆时，水平的球杆会直接打到库边。只能<b>抬高杆尾</b>，让球杆从库边上方越过。本游戏会自动算出最低的抬杆角度（右侧"杆尾抬高"），也可以关掉自动自己调。</p>
<p>抬杆之后有三个变化：① 球杆斜着发力，<b>向前的力量变小</b>（抬 30° 只剩约 87%），同样的距离要比平时多加一点力；② 杆头下压，白球带一点<b>低杆</b>效果；③ 白球会轻微<b>跳起</b>，落地前不吃台呢摩擦。所以近距离的贴库白球撞球后基本<b>定住</b>，而不像平时那样自然跟进——别指望用它做跟杆走位。</p>
<h4>目标球贴库：沿库推进</h4>
<p>贴库的目标球，进球线路基本只剩一条：<b>沿着库边方向</b>推进最近的角袋（俗称"沿库球"）。让白球把目标球朝库边的延长线方向推出去即可；角度不对时目标球会先碰库再弹进袋，难度大增。</p>
<h4>近库球：离库很近，但没有贴库</h4>
<p>球离库边还有几厘米，叫<b>近库球</b>。它和贴库球不是一回事，而且离库越远，差别越大：</p>
<p>白球近库时，杆尾<b>还是要抬，但抬得少得多</b>：贴库抬约 31°，离库 5 厘米只要约 12°。抬杆少，向前的力量损失就小，高杆、低杆的效果也保留得更多，所以近库的白球比贴库的白球好打很多。实战里近库球比贴库球更常见，值得单独练。</p>
<p>目标球近库时，不再只能沿库推进，可以<b>斜着切进角袋</b>。离库越远，能用的角度越多。</p>`,
    keys: ['白球贴库 → 抬高杆尾，否则球杆打不到球', '抬杆后力量打折，要适当加力', '贴库白球撞球后容易定住，难做跟杆走位', '目标球贴库 → 沿库边推进最近的角袋', '白球近库 → 也要抬杆，但抬得少，杆法效果保留更多', '目标球近库 → 可以斜着切进角袋'],
    stages: [
      { title: '阶段 1 · 白球贴库', instruction: '白球贴着下库。抬高杆尾，把 1 号球打进上中袋。',
        hint: '瞄准 1 号球正后方（直球），"杆尾抬高"保持自动（约 31°）。抬杆后力量会打折，力度约 46%。',
        balls: [{ id: 1, p: [0.5268, 0.2976] }], cue: [0.5374, 0.0225],
        zones: [{ type: 'circle', at: 'demo', r: 0.14, label: '白球停点', color: '#ffd54a' }],
        goal: { pocket: 'ts', pot: [1], cueZone: 0, minElev: 20, spinB: [-0.2, 0.2], spinMsg: '这一杆打中杆就行，抬杆由游戏自动处理。' },
        demo: { pot: 1, pocket: 'ts', spin: { a: 0, b: 0 }, power: 46 } },
      { title: '阶段 2 · 贴库近球定杆', instruction: '目标球离白球只有 12 厘米。贴库抬杆打进上中袋，观察白球碰球后基本停在原地。',
        hint: '直球、中杆，力度约 46%。可以切换立体视图，看白球轻微跳起、碰球后定住。',
        balls: [{ id: 1, p: [0.5339, 0.1170] }], cue: [0.5374, 0.0225],
        zones: [{ type: 'ghost', ball: 1, pocket: 'ts', r: 0.08, label: '白球定住', color: '#ffd54a' }],
        goal: { pocket: 'ts', pot: [1], cueZone: 0, minElev: 20 },
        demo: { pot: 1, pocket: 'ts', spin: { a: 0, b: 0 }, power: 46 } },
      { title: '阶段 3 · 目标球贴库', instruction: '2 号球贴着下库。沿库边方向把它推进右下角袋。',
        hint: '白球也放在库边线上，沿库边方向直打 2 号球，力度约 38%。',
        balls: [{ id: 2, p: [0.8031, 0.0225] }], cue: [0.6614, 0.0225],
        goal: { pocket: 'br', pot: [2] }, demo: { pot: 2, pocket: 'br', spin: { a: 0, b: 0 }, power: 38 } },
      { title: '阶段 4 · 白球近库（不是贴库）', instruction: '白球离下库 5 厘米，没有贴库。还是把 1 号球打进上中袋，对比阶段 1 的抬杆角度。',
        hint: '和阶段 1 是同一颗球。瞄准 1 号球正后方（直球），中杆，力度约 40%。看右侧"杆尾抬高"：贴库约 31°，离库 5 厘米只要约 12°。',
        balls: [{ id: 1, p: [0.5268, 0.2976] }], cue: [0.5374, 0.0619],
        zones: [{ type: 'circle', at: 'demo', r: 0.14, label: '白球停点', color: '#ffd54a' }],
        goal: { pocket: 'ts', pot: [1], cueZone: 0, minElev: 8, spinB: [-0.2, 0.2], elevMsg: '白球离库只有 5 厘米，杆尾还是要抬一点（自动约 12°）。把"杆尾抬高"设为自动。', spinMsg: '这一杆打中杆就行，抬杆由游戏自动处理。' },
        demo: { pot: 1, pocket: 'ts', spin: { a: 0, b: 0 }, power: 40 } },
      { title: '阶段 5 · 目标球近库', instruction: '2 号球离下库 5 厘米，没有贴库。它不再只能沿库推进，从斜后方切着把它打进右下角袋。',
        hint: '瞄准假想球（虚线圆）的位置，白球斜着撞 2 号球，中杆，力度约 50%。',
        balls: [{ id: 2, p: [0.70, 0.0619] }], cue: [0.60, 0.30],
        goal: { pocket: 'br', pot: [2] }, demo: { pot: 2, pocket: 'br', spin: { a: 0, b: 0 }, power: 50 } }
    ]
  },
  // ============================================================ 12 黑八
  {
    id: 'eight', title: '黑八规则与实战', subtitle: '标准中式黑八',
    assist: 'full', rules: true,
    theory: `
<h4>基本规则（中式台球）</h4>
<p>• 双方各 7 颗球：全色 1-7、花色 9-15，<b>8 号最后打</b>。开球后球台开放，第一颗<b>合法</b>打进的球决定你的花色。<br>
• <b>犯规</b>：白球落袋、没碰到球、先碰到不该碰的球、击球后无球碰库且无进球。开球需至少 1 球进袋或 4 颗球碰库。<br>
• 犯规后对方获得<b>自由球</b>：白球可摆在任意位置。<br>
• 清完自己花色后<b>指定袋口</b>打进 8 号获胜；提前打进 8 号、打 8 号时白球落袋、或 8 号进错袋口，直接输。</p>
<h4>实战思路</h4>
<p>先打容易的球建立节奏；让白球尽量待在球台中央，下一杆选择更多；不要无谓挪动其它球。清台练习：按规则打进三颗花色球，再指定袋口打进 8 号。</p>`,
    keys: ['先定花色，再清台，最后打 8 号', '犯规 = 对方自由球', '打 8 号前先指定袋口'],
    stages: [
      { title: '清台练习', instruction: '任意顺序打进 9、11、13 号球，然后指定袋口打进 8 号球。白球落袋或犯规要重来。', hint: '先想好顺序，让白球走到下一颗球附近。',
        balls: [{ id: 9, p: [0.62, 0.50] }, { id: 11, p: [0.45, 0.25] }, { id: 13, p: [0.70, 0.80] }, { id: 8, p: [0.85, 0.50] }], cue: [0.30, 0.50],
        goal: { clearRun: true }, demo: { pot: 9, pocket: 'br', spin: { a: 0, b: 0 }, power: 46 } }
    ]
  },
  // ============================================================ 13 解障碍球
  {
    id: 'kick', title: '解障碍球', subtitle: '直线不通 · 先碰库再绕过去',
    assist: 'full',
    theory: `
<h4>什么是障碍球</h4>
<p>对手防守之后，白球和自己的目标球之间常常隔着别的球，直线打不过去，这就是<b>障碍球</b>。硬打会先碰到挡路的球——犯规，对方又得到自由球。</p>
<h4>一库解球：瞄准库边上的"镜像点"</h4>
<p>把目标球的假想球沿库边"照镜子"，得到一个镜像点；让白球朝镜像点的方向打，碰库之后就会弹向假想球。库边会吃掉一部分角度，白球弹出的方向比镜子里的更"平"，所以要盯着<b>白线</b>（预测轨迹）微调，让白线碰库之后的终点落在虚线圆上。</p>
<p>三个要点：</p>
<p>• 力度要够。白球碰库后速度大减，还要有足够的力量把目标球送到袋口，解球通常比直球更用力。<br>
• 碰库越"正"（越接近垂直碰库），反弹方向越准；贴着库边擦过去的薄角度最难控制。<br>
• 白球离库边要有一定距离，太近的话球杆需要抬得很高。</p>
<h4>先想能不能解到</h4>
<p>解球的第一目标是<b>合法地碰到目标球</b>，进球其次——解不到同样是犯规。所以本课的过关条件是"白球先碰库、再碰到目标球"；解到之后还能把球送进袋，是加分项。</p>`,
    keys: ['直线被挡：先碰库再打目标球，别硬打', '瞄准假想球在库边上的镜像点', '白球碰库后速度大减，解球要比直球加力', '首要目标是碰到目标球，进球其次'],
    stages: [
      { title: '阶段 1 · 短距离一库解球', instruction: '对手的 15 号球挡住了直线。让白球先碰下库，再绕过去碰到 1 号球——能顺便打进左上角袋更好。',
        hint: '把白线对准 1 号球假想球在下库边的镜像点，让白线碰库之后指向 1 号球。中杆，力度约 60%。',
        balls: [{ id: 1, p: [0.18, 0.50] }, { id: 15, p: [0.281, 0.29] }], cue: [0.370, 0.118],
        goal: { pot: [1], kick: true, potOptional: true }, demo: { pot: 1, pocket: 'tl', kick: 'bottom', spin: { a: 0, b: 0 }, power: 60 } },
      { title: '阶段 2 · 换一条库边：上库解球', instruction: '还是 15 号球挡路，这次白球在上半区。让白球先碰上库，再绕过去碰到 1 号球（能打进左下角袋更好）。',
        hint: '思路完全一样：找假想球在上库边的镜像点，让白线碰库之后指向 1 号球。距离稍远，力度约 65%。',
        balls: [{ id: 1, p: [0.18, 0.45] }, { id: 15, p: [0.291, 0.672] }], cue: [0.388, 0.859],
        goal: { pot: [1], kick: true, potOptional: true }, demo: { pot: 1, pocket: 'bl', kick: 'top', spin: { a: 0, b: 0 }, power: 65 } }
    ]
  },
  // ============================================================ 14 自由球
  {
    id: 'ballinhand', title: '自由球摆放', subtitle: '对手犯规后，白球放在哪',
    assist: 'full',
    theory: `
<h4>什么是自由球</h4>
<p>对方犯规（白球落袋、没碰到球、先碰到不该碰的球……）之后，你可以把白球<b>摆在球台任意位置</b>再打。这就是自由球，也是黑八里最大的进攻机会，不要随便一放。</p>
<h4>先想下一杆，再摆这一杆</h4>
<p>自由球最重要的不是这一杆能不能进——怎么摆都差不多能进——而是<b>打完之后白球停在哪</b>。摆放之前先想好：打完这颗球，下一颗球从哪里打最舒服？再倒推白球该摆在哪。</p>
<h4>几种常见摆法</h4>
<p>• <b>摆成直球</b>：把白球放在"袋口—目标球"连线的延长线上。直球最稳，出杆稍有偏差也不会失手。<br>
• <b>摆出合适的距离</b>：白球离目标球 30–60 厘米最好控制。太近，一点偏差就会变成很大的切角；太远，瞄准精度下降。<br>
• <b>摆出一点角度来走位</b>：想给下一杆走位，就故意摆出一点切角，利用切线方向把白球送到下一颗球附近。<br>
• <b>避开麻烦</b>：别把白球摆在贴库、或者紧挨着别的球的地方。</p>
<h4>操作</h4>
<p>自由球阶段白球是一个虚影：<b>移动鼠标选择位置，点击放下</b>，然后正常瞄准、击球。</p>`,
    keys: ['自由球 = 白球任意摆放，是最大的进攻机会', '先想下一杆，再决定白球摆哪', '摆成直球最稳；想走位就摆出一点角度', '别把白球摆在贴库或紧挨着别的球的地方'],
    stages: [
      { title: '阶段 1 · 摆成直球', instruction: '对手犯规，你获得自由球。把白球摆好后打进 2 号球（任意袋）。这一关要求打成直球：切角不超过 10°。',
        hint: '沿着"袋口—2 号球"的连线往后找一点摆下白球，白球、2 号球、袋口成一条直线。离 2 号球大约半米，中杆，力度约 45%。',
        balls: [{ id: 2, p: [0.62, 0.50] }], cue: [0.30, 0.70], ballInHand: true,
        goal: { pot: [2], maxCut: 10 }, demo: { place: [0.420, 0.760], pot: 2, pocket: 'br', spin: { a: 0, b: 0 }, power: 46 } },
      { title: '阶段 2 · 摆出角度，给下一杆走位', instruction: '自由球。打进 3 号球，同时让白球停在目标区里——那是打 4 号球的直球位置。',
        hint: '不要摆成正对 3 号球的直球。往左上方挪一点，让白球斜着切 3 号球进右下角袋，中杆，白球会沿切线方向走到目标区。',
        balls: [{ id: 3, p: [0.62, 0.55] }, { id: 4, p: [0.30, 0.35] }], cue: [0.30, 0.70], ballInHand: true,
        zones: [{ type: 'circle', at: 'demo', r: 0.12, label: '下一杆的位置', color: '#ffd54a' }],
        goal: { pot: [3], cueZone: 0 }, demo: { place: [0.450, 0.660], pot: 3, pocket: 'br', spin: { a: 0, b: 0 }, power: 50 } }
    ]
  },
  // ============================================================ 15 防守
  {
    id: 'safety', title: '防守', subtitle: '没机会进攻时，让对手难打',
    assist: 'full',
    theory: `
<h4>什么时候防守</h4>
<p>自己的球没有进球机会，或者打进去了反而给对手留下好机会，这时就该<b>防守</b>：不追求进球，而是让对手<b>难打</b>。</p>
<h4>防守的两个目标</h4>
<p>• <b>让目标球回到库边</b>：轻轻推动目标球，让它刚好碰到库边就停下。贴库的球很难打，对手往往只能再防守。<br>
• <b>让白球远离对手的球</b>：白球离对手的球越远、线路越不顺，对手越难。最好是让白球停在<b>库边</b>（对手下一杆必须抬杆），或者<b>藏在自己球的后面</b>（做障碍）。</p>
<p>本课的判定：<b>白球到对手球的距离</b>要大于要求的米数；如果白球和对手球之间隔着自己的球（线路被挡），这段距离会额外加分。</p>
<h4>力度是关键</h4>
<p>防守几乎都是<b>小力</b>：力量小，球走得短，停点才好控制。但要注意规则：碰到目标球之后，<b>必须有球碰库或者进球</b>，否则就是犯规。所以"轻推目标球碰库"是最基本的防守功。</p>`,
    keys: ['没机会进攻就防守：让对手难打', '防守用小力：停点比力量重要', '碰球后必须有球碰库，否则犯规', '让目标球回到库边，白球远离对手的球'],
    stages: [
      { title: '阶段 1 · 轻推目标球回库', instruction: '对手的 15 号球在左上角。轻推 3 号球，让它碰到下库后停在库边；白球留在原地，不要跟着跑远。',
        hint: '直球、中杆。力度刚好够 3 号球走到库边就行：太小，3 号球到不了库边会犯规；太大，白球会跟着走远。大约 35%。',
        balls: [{ id: 3, p: [0.45, 0.14] }, { id: 15, p: [0.25, 0.85] }], cue: [0.45, 0.36],
        goal: { safety: { touch: 3, opp: [15], minDist: 0.8, nearRail: 3, railDist: 0.12 } }, demo: { touch: 3, spin: { a: 0, b: 0 }, power: 'auto' } },
      { title: '阶段 2 · 白球回到库边', instruction: '白球离对手的 15 号球很近。先碰 3 号球并把它送到库边，同时让白球走到左边库边停下（离库边 8 厘米以内）——离 15 号球越远越好。',
        hint: '稍微切一点 3 号球，加<b>高杆</b>，力度约 46%：3 号球碰到左库，白球也跟着走到左库库边。',
        balls: [{ id: 3, p: [0.35, 0.42] }, { id: 15, p: [0.70, 0.30] }], cue: [0.55, 0.42],
        goal: { safety: { touch: 3, opp: [15], minDist: 0.85, cueRail: 0.08 } }, demo: { touch: 3, off: -6, spin: { a: 0, b: 1 }, power: 46 } }
    ]
  },
  // ============================================================ 16 开球
  {
    id: 'break', title: '开球', subtitle: '打散球堆 · 白球不进袋',
    assist: 'full',
    theory: `
<h4>开球要做什么</h4>
<p>开球的目标有三件事：<b>把球堆打散</b>、<b>白球不进袋</b>、<b>白球别停在库边</b>（最好回到球台中段）方便继续进攻。能不能进球反而是次要的——开球进球有很大的运气成分。</p>
<h4>规则：有效开球</h4>
<p>本作采用的开球规则是，开球后至少 <b>1 颗球进袋</b>，或者 <b>4 颗目标球碰库</b>，否则是无效开球（犯规），对方获得自由球。此外：白球必须放在<b>开球线后</b>；白球要先碰到球堆最前面那颗球；白球进袋是犯规。</p>
<h4>怎么开球</h4>
<p>• 白球放在开球线上，左右位置可以自选，很多人喜欢略偏一点。<br>
• 瞄准球堆<b>最前面那颗球的正面</b>，全力击打。撞得越正，白球越容易弹回球台中段；打偏了力量会散掉、球堆散不开，白球也会跑向库边。<br>
• 用中杆或稍低的击球点，白球撞散球堆后不会跟着冲向袋口。<br>
• 开球前记得把力度拉到接近 <b>100%</b>——小力开球是最常见的犯规。</p>`,
    keys: ['开球：打散球堆、白球不进袋、白球别停在库边', '有效开球：至少 1 球进袋，或 4 颗球碰库', '白球放开球线后，正面撞球堆最前面的球，全力', '开球进球靠运气，白球的位置才重要'],
    stages: [
      { title: '阶段 1 · 大力开球', instruction: '白球放在开球线上。正面撞上球堆最前面的 1 号球，把球堆打散。力度 85% 以上。',
        hint: '瞄准 1 号球的正中心，力度拉满，中杆。',
        get balls() { return rackBalls(); }, cue: [0.25, 0.50], apex: 1,
        goal: { break: true, minPower: 85, powerMsg: '开球要果断发力，小力开球容易判无效。' }, demo: { aimBall: 1, spin: { a: 0, b: 0 }, power: 100 } },
      { title: '阶段 2 · 开球线后自选位置', instruction: '和真实开局一样：先把白球放在开球线后（虚线左侧）的任意位置，点击放下，再开球。开球后白球别停在库边：离库边至少 10 厘米。',
        hint: '放在开球线后、靠左一点和 1 号球差不多高的位置，瞄准 1 号球正中心，全力开球。撞得越正，白球越容易弹回球台中段；撞偏了白球会跑向库边。',
        get balls() { return rackBalls(); }, cue: [0.25, 0.50], ballInHand: true, kitchen: true, apex: 1,
        goal: { break: true, minPower: 85, awayRail: 0.10 }, demo: { place: [0.14, 0.50], aimBall: 1, spin: { a: 0, b: 0 }, power: 100 } }
    ]
  },
  // ============================================================ 17 别停在库边
  {
    id: 'offrail', title: '走位：别把白球停在库边', subtitle: '进球之前，先看白球会走到哪',
    assist: 'full',
    theory: `
<h4>为什么白球不要停在库边</h4>
<p>白球贴库或者离库边很近时，下一杆必须<b>抬高杆尾</b>：力量打折、杆法失灵，还容易打到库边。更麻烦的是，贴库的白球<b>只能在很窄的角度范围内</b>打出去，很多球根本打不到。进球了却把白球停在库边，等于把好局面送给了对手。</p>
<h4>白球是怎么停在库边的</h4>
<p>最常见的情况有两种：</p>
<p>• 目标球离库边很近，打进之后白球顺着球路<b>跟到了库边</b>；<br>
• 切球之后，白球沿着<b>切线方向</b>一路走到库边。</p>
<h4>怎么避免</h4>
<p>瞄准时先看一眼<b>黄线</b>（中杆时白球的分离方向）：如果它指向库边，就换一种杆法或力度——</p>
<p>• <b>低杆</b>：白球往回拉，离开库边；<br>
• <b>高杆</b>：白球顺着目标球的方向跟出去，走到另一侧的开放区域；<br>
• 或者<b>减小力度</b>，让白球半路就停下。</p>
<p>目标：让白球停在离库边至少 10 厘米的地方。</p>`,
    keys: ['白球停在库边：下一杆抬杆、力量打折、角度受限', '进球前先看切线方向，别让白球走向库边', '切线指向库边时，用低杆拉回或高杆跟进', '白球离库边至少留 10 厘米'],
    stages: [
      { title: '阶段 1 · 切线指向库边', instruction: '把 1 号球打进右下角袋，同时让白球停在离库边至少 10 厘米的地方。',
        hint: '中杆时白球会沿切线走到下库库边。改用<b>低杆</b>，白球会往回拉向球台中部。选择低杆，力度约 50%。',
        balls: [{ id: 1, p: [0.66, 0.25] }], cue: [0.52, 0.375],
        goal: { pocket: 'br', pot: [1], awayRail: 0.10 }, demo: { pot: 1, pocket: 'br', spin: { a: 0, b: -0.8 }, power: 50 } },
      { title: '阶段 2 · 高杆跟离库边', instruction: '把 2 号球打进右上角袋。中杆的话白球又会停在库边——用高杆让白球跟着走开，离库边至少 10 厘米。',
        hint: '高杆，力度约 58%。对比一下中杆时白球的停点。',
        balls: [{ id: 2, p: [0.66, 0.55] }], cue: [0.47, 0.375],
        goal: { pocket: 'tr', pot: [2], awayRail: 0.10 }, demo: { pot: 2, pocket: 'tr', spin: { a: 0, b: 0.8 }, power: 58 } }
    ]
  },
  // ============================================================ 18 清台顺序
  {
    id: 'order', title: '清台顺序', subtitle: '先难后易 · 给 8 号球留好角度',
    assist: 'full', rules: true,
    theory: `
<h4>清台的顺序怎么选</h4>
<p>轮到自己连续进攻时，打球的顺序决定了难易。几条原则：</p>
<p>• <b>先难后易</b>：贴库球、远球、角度不好的球先打。刚接手时白球位置自由、选择最多，难球更有机会处理；容易的球留到最后，从哪里打都能进。<br>
• <b>沿"路线"打</b>：让每打完一颗球，白球自然走到下一颗球附近，减少大范围走位。<br>
• <b>不要搬动别的球</b>：避免不必要的碰撞打乱局面。</p>
<h4>给 8 号球留好角度</h4>
<p>打最后一颗花色球之前，先想好 <b>8 号球要从哪个位置、打进哪个袋</b>，让白球停在 8 号球的进球线路上，并且留出合适的距离。最忌讳的是清完最后一颗球，白球却停在库边或者没有角度打 8 号。</p>
<p>本课要求<b>按指定顺序</b>清台，顺序不对要重来。打的时候体会一下：为什么这个顺序更顺？换个顺序会难在哪里？</p>`,
    keys: ['先难后易：难打的球趁早处理', '沿路线打球，减少大范围走位', '打最后一颗球之前，先想好 8 号球怎么打', '顺序错、犯规或白球落袋都要重来'],
    stages: [
      { title: '清台练习一 · 先难后易', instruction: '按 15 → 13 → 9 → 11 的顺序打进四颗花色球（15 号球在库边，最难，所以先打），然后指定袋口打进 8 号球。',
        hint: '先把贴库的 15 号球沿库边推进右下角袋，再依次处理 13、9、11。每一杆都想想打完白球会停在哪。',
        balls: [{ id: 15, p: [0.80, 0.0619] }, { id: 13, p: [0.55, 0.30] }, { id: 9, p: [0.35, 0.70] }, { id: 11, p: [0.65, 0.85] }, { id: 8, p: [0.85, 0.50] }], cue: [0.60, 0.22],
        goal: { order: [15, 13, 9, 11] }, demo: { pot: 15, pocket: 'br', spin: { a: 0, b: 0 }, power: 50 } },
      { title: '清台练习二 · 给 8 号球留角度', instruction: '按 12 → 10 → 14 的顺序清掉三颗花色球，然后打进 8 号球。打 14 号球之前，先想好 8 号球要从哪里打。',
        hint: '贴库的 12 号球先推进下中袋，再打 10、14。最后一杆留出角度和距离，别把白球停在库边。',
        balls: [{ id: 12, p: [0.50, 0.0619] }, { id: 10, p: [0.70, 0.40] }, { id: 14, p: [0.45, 0.70] }, { id: 8, p: [0.80, 0.75] }], cue: [0.50, 0.22],
        goal: { order: [12, 10, 14] }, demo: { pot: 12, pocket: 'bs', spin: { a: 0, b: 0 }, power: 26 } }
    ]
  }
  ];

  // --------------------------------------------------------------- 关卡构建
  // 连杆练习优先用玩家上一杆的落点。直接跳关时先模拟前置示范，避免借用无关球局的白球。
  L.setupStage = function (li, si, world, previousCue) {
    const sd = L.list[li].stages[si];
    let cue;
    if (sd.cue !== 'keep') cue = pos(...sd.cue);
    else if (previousCue && Number.isFinite(previousCue.x) && Number.isFinite(previousCue.y)) cue = previousCue;
    else {
      const prev = new BA.World({ visual: false });
      const d = L.setupStage(li, si - 1, prev).demo;
      if (d.place) prev.restoreCue(d.place.x, d.place.y);
      const shot = BA.simulateShot(prev, d.dir, d.power, d.spin, null, d.elev);
      cue = shot.cueFinal || pos(0.25, 0.5);
    }
    const balls = (sd.balls || []).map(b => ({ id: b.id, ...pos(...b.p) }));
    world.load([...balls, { id: 0, x: cue.x, y: cue.y }]);
    return L.resolve(li, si, world);
  };

  const inZone = (z, p) => z.type === 'rect'
    ? (p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1)
    : (U.dist(p.x, p.y, z.x, z.y) <= z.r);
  L.inZonePub = inZone;

  /** 把静态定义解析成可运行的关卡（坐标换算、示范区、锁定瞄准） */
  L.resolve = function (lessonIndex, stageIndex, world) {
    const def = L.list[lessonIndex], sd = def.stages[stageIndex];
    const st = {
      lessonIndex, stageIndex, def, sd,
      title: sd.title, instruction: sd.instruction, hint: sd.hint,
      assist: sd.assist || def.assist || 'full',
      balls: (sd.balls || []).map(b => ({ id: b.id, ...pos(b.p[0], b.p[1]) })),
      cue: sd.cue === 'keep' ? null : pos(sd.cue[0], sd.cue[1]),
      aimLock: sd.aimLock ? pos(sd.aimLock[0], sd.aimLock[1]) : null,
      zones: [], goal: sd.goal || {}, demoDef: sd.demo, rules: !!def.rules,
      // 自由球阶段：白球先由玩家摆放；apex = 开球时要先撞到的球堆最前面的球
      ballInHand: !!sd.ballInHand, kitchen: !!sd.kitchen, apex: sd.apex
    };
    // 先摆球，才能算"示范落点""假想球"这类动态区域
    const list = st.balls.map(b => ({ id: b.id, x: b.x, y: b.y }));
    const cuePos = st.cue || (world && world.cue() ? { x: world.cue().x, y: world.cue().y } : pos(0.25, 0.5));
    list.push({ id: 0, x: cuePos.x, y: cuePos.y });
    const tmp = new BA.World().load(list);
    // 自由球阶段：示范杆会先把白球摆到示范位置，后续的预测都按摆放后的位置计算
    if (st.ballInHand && sd.demo && sd.demo.place) { const p = pos(sd.demo.place[0], sd.demo.place[1]); tmp.restoreCue(p.x, p.y); }
    for (const z of sd.zones || []) {
      if (z.type === 'rect') {
        const a = pos(z.x[0], z.y[0]), b = pos(z.x[1], z.y[1]);
        st.zones.push({ type: 'rect', x0: a.x, y0: a.y, x1: b.x, y1: b.y, label: z.label, color: z.color, phase: st.zones.length });
      } else if (z.type === 'circle') {
        const c = z.at === 'demo' ? null : pos(z.at[0], z.at[1]);
        st.zones.push({ type: 'circle', ...(c || {}), r: z.r, label: z.label, color: z.color, fromDemo: !c, phase: st.zones.length });
      } else if (z.type === 'ghost') {
        const b = tmp.ball(z.ball), gp = A.ghostFor(b, z.pocket);
        st.zones.push({ type: 'circle', x: gp.x, y: gp.y, r: z.r, label: z.label, color: z.color, phase: st.zones.length });
      } else if (z.type === 'danger') {
        st.zones.push(resolveDanger(z, tmp));
      }
    }
    st.world0 = tmp;
    if (st.zones.some(z => z.fromDemo)) {
      const shot = L.demoShot(st, tmp);
      const pr = A.predict(tmp, shot.dir.x, shot.dir.y, BA.powerToSpeed(shot.power), shot.spin, { elev: elevFor(tmp, shot.dir) });
      const c = pr.cueFinal || pos(0.5, 0.5);
      for (const z of st.zones) if (z.fromDemo) { z.x = c.x; z.y = c.y; }
      st.demo = shot;
    } else {
      st.demo = L.demoShot(st, tmp);
    }
    return st;
  };
  function resolveDanger(z, world) {
    let from, dir;
    if (z.from === 'ghost') {
      // 切线方向：白球来向去掉沿连心线的分量
      const b = world.ball(z.ball), gp = A.ghostFor(b, z.pocket), cue = world.cue();
      const d = U.norm(gp.x - cue.x, gp.y - cue.y);
      const n = U.norm(b.x - gp.x, b.y - gp.y);
      const dot = d.x * n.x + d.y * n.y;
      from = gp;
      dir = U.norm(d.x - dot * n.x, d.y - dot * n.y);
    } else {
      from = pos(z.from[0], z.from[1]);
      const to = pos(z.to[0], z.to[1]);
      dir = U.norm(to.x - from.x, to.y - from.y);
    }
    const len = z.len || U.dist(from.x, from.y, pos(1, 1).x, pos(1, 1).y);
    return { type: 'danger', x0: from.x, y0: from.y, x1: from.x + dir.x * len, y1: from.y + dir.y * len, label: '危险：白球进袋方向', color: '#ff5252' };
  }

  /** 示范杆：返回 {dir, power, spin, elev, place?}；place = 自由球阶段示范杆的摆球位置 */
  L.demoShot = function (st, world) {
    const d = st.demoDef;
    const cue = world.cue();
    let aim, dir;
    if (d.pot != null) {
      const b = world.ball(d.pot);
      aim = b ? A.ghostFor(b, d.pocket) : { x: T.W / 2, y: T.H / 2 };
    } else if (d.aimBall != null) {
      const b = world.ball(d.aimBall);     // 开球：瞄准球堆最前面的球的正中心
      aim = b ? { x: b.x, y: b.y } : T.footSpot;
    } else if (d.touch != null) {
      aim = null;                            // 防守：只要求先碰到这颗球
    } else {
      aim = pos(d.aim[0], d.aim[1]);
    }
    if (d.touch != null) dir = touchDir(world, d.touch, d.off || 0);
    else dir = U.norm(aim.x - cue.x, aim.y - cue.y);
    const spin = { a: d.spin.a, b: d.spin.b };
    let power = d.power;
    if (power === 'auto') power = (st.goal.safety && !d.kick) ? L.solveSafety(world, dir, spin, st) : L.solvePower(world, dir, spin, st);
    if (d.kick) dir = solveKick(world, aim, d.kick, power, spin);   // 解球：白球先碰库再绕到假想球
    const shot = { dir, power, spin, elev: elevFor(world, dir) };
    if (d.place) { const p = pos(d.place[0], d.place[1]); shot.place = { x: p.x, y: p.y }; }
    return shot;
  };

  /** 防守示范：瞄准点相对"球心方向"横向偏移 off 毫米（0 = 正撞，正值偏向顺时针一侧） */
  function touchDir(world, id, off) {
    const b = world.ball(id), c = world.cue();
    const d = U.norm(b.x - c.x, b.y - c.y), px = -d.y, py = d.x, k = off / 1000;
    return U.norm(b.x + px * k - c.x, b.y + py * k - c.y);
  }

  /**
   * 解球瞄准求解：以"假想球在库边上的镜像点"为基准方向，扫描偏角，
   * 让白球碰库之后的轨迹正好穿过假想球（库边反弹并不是完全对称的，所以要数值求解）。
   * rail: 'bottom' | 'top' | 'left' | 'right'
   */
  function solveKick(world, ghost, rail, power, spin) {
    const cue = world.cue(), R = T.R;
    const m = rail === 'bottom' ? { x: ghost.x, y: 2 * R - ghost.y }
      : rail === 'top' ? { x: ghost.x, y: 2 * (T.H - R) - ghost.y }
      : rail === 'left' ? { x: 2 * R - ghost.x, y: ghost.y }
      : { x: 2 * (T.W - R) - ghost.x, y: ghost.y };
    const d0 = U.norm(m.x - cue.x, m.y - cue.y);
    const speed = BA.powerToSpeed(power);
    const elev = elevFor(world, d0);
    // 返回白球轨迹穿过"过假想球、平行于库边的那条线"时，相对假想球的偏差；穿不到返回 null
    const err = (d) => {
      const pr = A.predict(world, d.x, d.y, speed, spin, { elev });
      const p = pr.cuePath, horiz = rail === 'bottom' || rail === 'top';
      const sgn = rail === 'bottom' || rail === 'left' ? 1 : -1;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        const u0 = horiz ? a[1] - ghost.y : a[0] - ghost.x, u1 = horiz ? b[1] - ghost.y : b[0] - ghost.x;
        if (sgn * u1 >= 0 && sgn * u0 < 0 && sgn * (u1 - u0) > 0) {
          const t = (u0) / (u0 - u1);
          return (horiz ? a[0] + (b[0] - a[0]) * t - ghost.x : a[1] + (b[1] - a[1]) * t - ghost.y);
        }
      }
      return null;
    };
    const turn = (d, deg) => { const a = Math.atan2(d.y, d.x) + deg * Math.PI / 180; return { x: Math.cos(a), y: Math.sin(a) }; };
    let best = null;
    for (const step of [1, 0.25, 0.05]) {
      const c = best ? best.off : 0, span = step * (step === 1 ? 24 : 3);
      for (let off = c - span; off <= c + span + 1e-9; off += step) {
        const e = err(turn(d0, off));
        if (e != null && (!best || Math.abs(e) < Math.abs(best.e))) best = { off, e };
      }
      if (!best) return d0;
    }
    return turn(d0, best.off);
  }

  /** 防守示范力度：小力到中力逐个试，取能通过判定的力度区间的中间值 */
  L.solveSafety = function (world, dir, spin, st) {
    const elev = elevFor(world, dir), ok = [];
    for (let p = 14; p <= 56; p += 3) {
      const w = world.clone();
      const r = BA.simulateShot(w, dir, p, spin, null, elev);
      if (L.evaluate(st, r, w).ok) ok.push(p);
    }
    return ok.length ? ok[Math.floor(ok.length / 2)] : 30;
  };

  /** 球心到最近一条库边的距离（已扣除球半径：0 = 贴库） */
  function railDist(p) { return Math.min(p.x, p.y, T.W - p.x, T.H - p.y) - T.R; }
  function segDist(px, py, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 ? U.clamp(((px - ax) * ex + (py - ay) * ey) / l2, 0, 1) : 0;
    return Math.hypot(px - (ax + ex * t), py - (ay + ey * t));
  }
  /** 防守评分：白球到各对手球的距离（米）；中间隔着自己的球时 +0.6（做障碍） */
  function safetyScore(world, cue, opp) {
    let best = null;
    for (const id of opp) {
      const b = world.ball(id);
      if (!b || !b.active) continue;
      let blk = false;
      for (const o of world.balls) {
        if (!o.active || o.id === 0 || o.id === id) continue;
        if (segDist(o.x, o.y, cue.x, cue.y, b.x, b.y) < 2 * T.R) { blk = true; break; }
      }
      const d = U.dist(cue.x, cue.y, b.x, b.y), s = d + (blk ? 0.6 : 0);
      if (!best || s < best.s) best = { id, d, blk, s };
    }
    return best;
  }

  // 贴库时必须抬杆：示范杆和玩家一样按"最低能越过库边的角度"自动抬杆
  function elevFor(world, dir) { const cue = world.cue(); return cue ? A.minElevation(cue, dir.x, dir.y) : 0; }
  L.elevFor = elevFor;

  /** 扫描力度，找到最能把白球送进目标区（同时进球）的值 */
  L.solvePower = function (world, dir, spin, st) {
    const zone = (st.zones || []).find(z => z.type !== 'danger' && z.type !== 'rect' && z.x != null)
      || (st.zones || []).find(z => z.type === 'rect');
    const need = (st.goal && st.goal.pot) || [];
    const zx = zone ? (zone.x != null ? zone.x : (zone.x0 + zone.x1) / 2) : 0;
    const zy = zone ? (zone.y != null ? zone.y : (zone.y0 + zone.y1) / 2) : 0;
    let best = { p: 35, s: -Infinity };
    const elev = elevFor(world, dir);
    const score = (p) => {
      const pr = A.predict(world, dir.x, dir.y, BA.powerToSpeed(p), spin, { elev });
      let s = 0;
      if (pr.cuePocketed) s -= 500;
      for (const id of need) if (!pr.pocketed.some(k => k.id === id)) s -= 300;
      if (zone && pr.cueFinal) s -= U.dist(pr.cueFinal.x, pr.cueFinal.y, zx, zy) * 10;
      s -= pr.cushionHits * 25;   // 示范杆尽量不碰库
      s -= p * 0.02;      // 同分时取更轻的力度
      return s;
    };
    for (let p = 12; p <= 66; p += 3) { const s = score(p); if (s > best.s) best = { p, s }; }
    const c = best.p;
    for (let p = Math.max(8, c - 3); p <= c + 3; p += 1) { const s = score(p); if (s > best.s) best = { p, s }; }
    return U.clamp(best.p, 8, 72);
  };

  /** 某点的白球停点 */
  L.cueStop = function (world, dir, power, spin) {
    const pr = A.predict(world, dir.x, dir.y, BA.powerToSpeed(power), spin, { elev: elevFor(world, dir) });
    return pr;
  };

  // --------------------------------------------------------------- 结果评价
  L.spinName = function (s) {
    const v = s.b >= 0.35 ? '高杆' : s.b <= -0.35 ? '低杆' : '中杆';
    const h = s.a >= 0.35 ? '右塞' : s.a <= -0.35 ? '左塞' : '';
    return h ? (v === '中杆' ? h : v + '+' + h) : v;
  };

  /** r = {pocketed, cuePocketed, cueFinal, firstHit, power, spin, objCushion, cueCushionBefore}；world = 击球后的球台（防守判定要用各球的最终位置） */
  L.evaluate = function (st, r, world) {
    const goal = st.goal || {}, msgs = [];
    let ok = true;
    const need = goal.pot || [];
    const missed = need.filter(id => !r.pocketed.includes(id));
    if (r.cuePocketed) { ok = false; msgs.push('白球进袋了（犯规）。' + (goal.scratchMsg || '换一种杆法或减小力度，避开袋口方向。')); }
    // 解球关（potOptional）：只要"先碰库、再碰到目标球"就算完成，进球是加分项
    const kickDone = !!goal.potOptional && r.firstHit === need[0] && r.cueCushionBefore >= 1;
    if (goal.kick && !kickDone) {
      ok = false;
      msgs.push(kickMiss(st, r, world));
    } else if (missed.length && !kickDone) {
      ok = false;
      const aimed = r.aimedContact;
      if (r.firstHit == null && !r.cuePocketed && !r.cushions && aimed && aimed.type === 'ball' && aimed.ball.id === missed[0]) {
        const short = U.dist(r.cueFinal.x, r.cueFinal.y, aimed.ghost.x, aimed.ghost.y);
        msgs.push('方向能碰到 ' + missed[0] + ' 号球，但白球提前约 ' + Math.round(short * 100) + ' 厘米停下了。保持方向，加大力度再试。');
      }
      else if (r.firstHit !== missed[0]) {
        const other = r.firstHit != null ? `（白球先碰到了 ${r.firstHit} 号球${goal.kick ? '：直线被挡住了' : ''}）` : '';
        msgs.push('白球没有碰到 ' + missed.join('、') + ' 号球' + other + '——瞄准时让白球中心对准假想球（虚线圆）的位置。');
      }
      else if (r.objCushion) msgs.push(missed.join('、') + ' 号球撞库了没进——切角太大或瞄准偏了，微调方向再试。');
      else if (r.objTravel != null && r.objStart) {
        // 没撞库也没进：看它是"没走到袋口"（力量不够）还是"走到袋口附近偏了"（方向问题）
        let dmin = Infinity;
        for (const p of T.pockets) {
          if (goal.pocket && goal.pocket !== p.id) continue;
          dmin = Math.min(dmin, U.dist(r.objStart.x, r.objStart.y, p.aim.x, p.aim.y));
        }
        if (r.objTravel < dmin - 0.12) msgs.push(`${missed[0]} 号球力量不够：只走了 ${r.objTravel.toFixed(2)} 米，离袋口还差约 ${(dmin - r.objTravel).toFixed(2)} 米——力度加一点。`);
        else msgs.push(missed.join('、') + ' 号球没进——方向差一点，点微调箭头调整方向（每次 0.02°）。');
      }
      else msgs.push(missed.join('、') + ' 号球没进——方向差一点，点微调箭头调整方向（每次 0.02°）。');
    }
    if (goal.pocket && !missed.length) {
      const actual = r.pocketList.find(p => p.id === need[0]);
      if (actual && actual.pocket !== goal.pocket) {
        ok = false;
        msgs.push(need[0] + ' 号球进了' + T.pocket(actual.pocket).name + '，这关要打进' + T.pocket(goal.pocket).name + '。');
      }
    }
    if (goal.cueZone != null && !r.cuePocketed && r.cueFinal) {
      const z = st.zones[goal.cueZone];
      if (z && !inZone(z, r.cueFinal)) {
        ok = false;
        msgs.push(zoneMiss(st, z, r));
      }
    }
    if (goal.spinB && (r.spin.b < goal.spinB[0] || r.spin.b > goal.spinB[1])) { ok = false; msgs.push(goal.spinMsg || '击球点不对。'); }
    if (goal.spinA && (r.spin.a < goal.spinA[0] || r.spin.a > goal.spinA[1])) { ok = false; msgs.push(goal.spinMsg || '击球点不对。'); }
    if (goal.minElev && (r.elev || 0) < goal.minElev) { ok = false; msgs.push(goal.elevMsg || '这一杆必须抬高杆尾（白球贴库，平杆会打到库边）。把"杆尾抬高"设为自动，或手动调高。'); }
    if (goal.minPower && r.power < goal.minPower) { ok = false; msgs.push('力度 ' + Math.round(r.power) + '%，低于本关要求的 ' + goal.minPower + '%。' + (goal.powerMsg || '')); }
    if (goal.maxPower && r.power > goal.maxPower) { ok = false; msgs.push('力度超过了本关要求的 ' + goal.maxPower + '%。'); }
    if (r.cuePocketed) return { ok, msgs };
    // 直球要求（自由球摆放）
    if (goal.maxCut != null && r.cut != null && r.cut > goal.maxCut) {
      ok = false; msgs.push(`切角有 ${Math.round(r.cut)}°，这一关要求不超过 ${goal.maxCut}°——把白球摆在"袋口—目标球"连线的延长线上，摆成直球。`);
    }
    // 进球后白球别停在库边（开球：撞得越正，白球越容易弹回台中）
    if (goal.awayRail != null && r.cueFinal && railDist(r.cueFinal) < goal.awayRail) {
      ok = false;
      msgs.push(goal.break
        ? `开球后白球停到了离库边只有 ${(railDist(r.cueFinal) * 100).toFixed(0)} 厘米的地方（要求至少 ${goal.awayRail * 100} 厘米）——下一杆很难打。更正地撞上球堆（瞄准 ${st.apex} 号球的正中心），白球才会弹回球台中段。`
        : `球进了，但白球停在离库边只有 ${(railDist(r.cueFinal) * 100).toFixed(0)} 厘米的地方（要求至少 ${goal.awayRail * 100} 厘米）——换个杆法：低杆往回拉，或高杆跟着走开。`);
    }
    // 开球：先撞球堆最前面的球；至少 1 球进袋或 4 颗目标球碰库
    if (goal.break) {
      if (r.firstHit !== st.apex) {
        ok = false;
        msgs.push(r.firstHit == null ? '白球没有碰到球堆——瞄准球堆最前面那颗球的正中心。' : `白球先碰到了 ${r.firstHit} 号球——开球要正面撞上球堆最前面的 ${st.apex} 号球。`);
      } else if (!r.pocketed.length && r.objCushionIds.length < 4) {
        ok = false;
        msgs.push(`开球无效：没有球进袋，碰库的球只有 ${r.objCushionIds.length} 颗（规则要求至少 4 颗）——把力度拉到 100%。`);
      }
    }
    // 防守：先碰到自己的球；碰球后必须有球碰库；目标球回到库边；白球远离对手的球 / 停到库边
    const sf = goal.safety;
    if (sf) {
      if (r.firstHit !== sf.touch) {
        ok = false;
        msgs.push(r.firstHit == null ? '白球没有碰到任何球——防守也要先碰到自己的球。' : `白球先碰到了 ${r.firstHit} 号球——应该先碰 ${sf.touch} 号球。`);
      } else {
        if (!r.pocketed.length && r.cushions <= r.cueCushionBefore) { ok = false; msgs.push('碰到球了，但之后没有任何球碰库——这是犯规。轻推也要让目标球碰到库边。'); }
        if (sf.nearRail != null) {
          const b = world && world.ball(sf.nearRail);
          const d = b && b.active ? railDist(b) : 0;
          if (d > sf.railDist) { ok = false; msgs.push(`${sf.nearRail} 号球离库边还有 ${(d * 100).toFixed(0)} 厘米——力度再轻一点，让它刚好碰到库边就停。`); }
        }
        if (r.cueFinal && sf.opp && world) {
          const sc = safetyScore(world, r.cueFinal, sf.opp);
          if (sc && sc.s < sf.minDist) {
            ok = false;
            msgs.push(`白球停在离对手 ${sc.id} 号球约 ${sc.d.toFixed(2)} 米的地方${sc.blk ? '（虽然中间有球遮挡，但还是太近）' : '，中间也没有球遮挡'}——对手太好打了。让白球远离对手的球，或者藏到自己的球后面。`);
          }
        }
        if (r.cueFinal && sf.cueRail != null && railDist(r.cueFinal) > sf.cueRail) {
          ok = false;
          msgs.push(`白球停在离库边 ${(railDist(r.cueFinal) * 100).toFixed(0)} 厘米的地方——这一关要求白球停到库边（离库边 ${Math.round(sf.cueRail * 100)} 厘米以内）。加高杆跟过去，或加一点力度。`);
        }
      }
    }
    if (ok && !msgs.length) msgs.push(successMsg(st, r));
    return { ok, msgs };
  };

  function zoneMiss(st, z, r) {
    const name = z.label || '目标区';
    const d = U.dist(r.cueFinal.x, r.cueFinal.y, z.x, z.y);
    if (z.type === 'rect') {
      if (r.cueFinal.x < z.x0) return '白球没走到 ' + name + '（还差 ' + (z.x0 - r.cueFinal.x).toFixed(2) + ' 米），力度再加一点。';
      if (r.cueFinal.x > z.x1) return '白球冲过了 ' + name + '（过头 ' + (r.cueFinal.x - z.x1).toFixed(2) + ' 米），力度减一点。';
      return '白球没停在 ' + name + ' 里，检查方向。';
    }
    // 就差一点点：不必分析方向
    if (d < z.r + 0.05) return `就差一点点：白球停在 ${name} 边上（偏了 ${d.toFixed(2)} 米），力度微调一下。`;
    // 看停点相对碰撞点的远近，判断是力度问题还是方向问题
    const g = r.contact;
    if (g) {
      const dc = U.dist(g.x, g.y, z.x, z.y), df = U.dist(g.x, g.y, r.cueFinal.x, r.cueFinal.y);
      const ang = U.deg(U.angleBetween(z.x - g.x, z.y - g.y, r.cueFinal.x - g.x, r.cueFinal.y - g.y));
      if (ang > 22) return '白球走的方向不对（偏离 ' + name + ' 约 ' + ang.toFixed(0) + '°）——检查杆法：高杆往前、低杆往后、中杆走切线。';
      if (df < dc - 0.03) return '白球没走到 ' + name + '（还差 ' + (dc - df).toFixed(2) + ' 米），力度再加一点。';
      return '白球冲过了 ' + name + '（过头 ' + (df - dc).toFixed(2) + ' 米），力度减一点。';
    }
    return '白球没停在 ' + name + ' 里（偏差 ' + d.toFixed(2) + ' 米）。';
  }
  /** 解球没过关的原因：直线被挡 / 没先碰库 / 碰库后撞错球 / 停在半路 / 从目标球旁边绕过 */
  function kickMiss(st, r, world) {
    const id = (st.goal.pot || [])[0], after = r.cueCushionBefore >= 1;   // after = 白球已经先碰过库
    const kickAim = `瞄准假想球在库边上的镜像点，让白球先碰库再绕过去。`;
    if (r.firstHit === id) return `白球直接碰到了 ${id} 号球，没有先碰库——这一关要求先让白球碰库：` + kickAim;
    if (r.firstHit != null) {
      return after
        ? `白球碰库之后撞到了 ${r.firstHit} 号球，没碰到 ${id} 号球——白线碰库后的那一段偏了，微调瞄准。`
        : `直线被挡住了（白球先碰到了 ${r.firstHit} 号球）——` + kickAim;
    }
    if (!after) return `白球没有先碰库——这一关要求先让白球碰库，再绕过去打 ${id} 号球：` + kickAim;
    const b = world && world.ball(id);
    if (!b || !r.cuePath || !r.cuePath.length) return `白球碰库之后没有碰到 ${id} 号球——微调瞄准，让白线碰库之后的那一段指向 ${id} 号球。`;
    // 白线离目标球最近的地方：停在半路 = 力度不够；从旁边绕过 = 方向偏了
    let dm = Infinity, pm = null;
    for (const p of r.cuePath) { const d = U.dist(p[0], p[1], b.x, b.y) - 2 * T.R; if (d < dm) { dm = d; pm = p; } }
    if (dm < 0) dm = 0;
    const dEnd = r.cueFinal ? U.dist(r.cueFinal.x, r.cueFinal.y, b.x, b.y) - 2 * T.R : dm;
    if (!r.cueFinal || dEnd - dm < 0.005) return `白球碰库之后停在了半路，离 ${id} 号球还差约 ${(dm * 100).toFixed(0)} 厘米——力度不够，加一点。`;
    const ox = pm[0] - b.x, oy = pm[1] - b.y;
    const side = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? '右侧' : '左侧') : (oy > 0 ? '上方' : '下方');
    return `白球从 ${id} 号球的${side}绕了过去（最近只差 ${(dm * 100).toFixed(0)} 厘米）——微调瞄准，让白线碰库之后的那一段指向 ${id} 号球。`;
  }
  function successMsg(st, r) {
    const extra = r.power ? '（' + L.spinName(r.spin) + '，力度 ' + Math.round(r.power) + '%）' : '';
    if (st.goal.safety) return (st.goal.safety.cueRail != null ? '漂亮的防守！白球回到了库边。' : '漂亮的防守！') + extra;
    if (st.goal.break) return '开球成功！' + extra;
    if (st.goal.kick) return (r.pocketed.length ? '解到了，而且球进了！' : `解到了！白球先碰库，再碰到了 ${(st.goal.pot || [])[0]} 号球。`) + extra;
    if ((st.goal.pot || []).length && st.goal.cueZone == null) return '进球了！' + extra;
    if (st.goal.cueZone != null && !(st.goal.pot || []).length) return '走位到位！' + extra;
    if ((st.goal.pot || []).length) return '漂亮！球进了，白球也走到了位。' + extra;
    return '完成！' + extra;
  }
})(typeof window !== 'undefined' ? window : globalThis);
