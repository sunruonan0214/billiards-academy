/* 全局配置：球台尺寸（米）、物理参数、球的颜色 */
(function (g) {
  const BA = g.BA = g.BA || {};

  BA.CONFIG = {
    table: {
      W: 2.54,          // 台面内沿长（9尺台）
      H: 1.27,          // 台面内沿宽
      R: 0.028575,      // 球半径（57.15mm 直径）
      rail: 0.11,       // 库边木框宽度（显示用）
      cushion: 0.05,    // 库边胶皮宽度（显示 & 碰撞几何用）
      railH: 0.046,     // 木框顶面高度
      cushionH: 0.040   // 库边胶皮顶面高度
    },
    // 袋口尺寸（随难度变化，Table 会按 pocketLevel 重新计算）
    pockets: {
      easy:     { cornerMouth: 0.120, sideMouth: 0.126 },
      standard: { cornerMouth: 0.106, sideMouth: 0.114 },
      hard:     { cornerMouth: 0.094, sideMouth: 0.102 }
    },
    pocketLevel: 'standard',
    physics: {
      g: 9.81,
      muSlide: 0.2,        // 滑动摩擦系数
      muRoll: 0.011,       // 滚动摩擦系数
      eBall: 0.98,         // 球-球恢复系数
      eCushion: 0.78,      // 库边恢复系数
      muCushion: 0.25,     // 库边摩擦系数
      spinTop: 1.8,        // 击球点拉到极限时，上下旋 / 自然滚转 的倍数
      spinSide: 1.5,       // 击球点拉到极限时，侧旋表面线速度 / 球速 的倍数
      sideDecay: 12,       // 侧旋自然衰减（rad/s²）
      cushionSpinKeep: 0.9,// 碰库后"沿库边滚动"的那部分前后旋保留比例（朝向库边的上旋会被库边摩擦吃掉）
      powerBase: 6.5,      // 力度曲线：70% 以内 v = powerBase × (力度/100)²，柔和、便于教小力
      powerKnee: 70,       // 曲线拐点（%），到这里是 3.19 m/s
      powerExpTop: 1.5,    // 拐点以上的指数：更陡，满力够开球
      vMax: 9.0,           // 力度 100% 对应的球速（m/s），接近职业开球
      powerExp: 2,         // 力度→球速 曲线指数（拐点以下）
      dt: 1 / 480,         // 物理步长
      stopV: 0.006,        // 低于此速度视为停止（必须大于单步摩擦减速量 muSlide·g·dt≈0.0041，否则贴球时会死循环）
      maxShotTime: 25      // 单杆最长模拟时间（秒）
    },
    balls: {
      0:  { color: '#f6f6f2', type: 'cue' },
      1:  { color: '#f2c400', type: 'solid' },
      2:  { color: '#1f5fbf', type: 'solid' },
      3:  { color: '#d7282f', type: 'solid' },
      4:  { color: '#6a3fa0', type: 'solid' },
      5:  { color: '#f08a1c', type: 'solid' },
      6:  { color: '#1d8a4a', type: 'solid' },
      7:  { color: '#8b2a2a', type: 'solid' },
      8:  { color: '#15151a', type: 'solid' },
      9:  { color: '#f2c400', type: 'stripe' },
      10: { color: '#1f5fbf', type: 'stripe' },
      11: { color: '#d7282f', type: 'stripe' },
      12: { color: '#6a3fa0', type: 'stripe' },
      13: { color: '#f08a1c', type: 'stripe' },
      14: { color: '#1d8a4a', type: 'stripe' },
      15: { color: '#8b2a2a', type: 'stripe' }
    },
    colors: {
      cloth: '#1a7a4a',
      clothDark: '#136040',
      wood: '#5a3520',
      woodDark: '#3a2011'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
