// 所有可调数值都在这里。坐标单位是「逻辑像素」，画面为 320×200。
(function (root) {
  const GM = (root.GM = root.GM || {});

  GM.CFG = {
    W: 320, H: 200,
    GROUND_Y: 60,               // 地表高度
    LEVEL_TIME: 60,             // 每关秒数
    PIVOT: { x: 160, y: 59 },   // 钩子的悬挂点
    ROPE_MIN: 12,
    SWING_MAX: 1.3,             // 最大摆角（弧度，约 74°）
    SWING_SPEED: 1.7,
    EXTEND_SPEED: 125,
    RETRACT_SPEED: 135,         // 空钩回收速度；抓到东西时除以 weight
    STRENGTH_MUL: 1.6,          // 大力水的回收倍率
    BLAST_RADIUS: 40,
    MOLE_SPEED: 24,
    TIME_BONUS: 10,             // 过关时每剩 1 秒奖励的钱
    COMBO_STEP: 0.1,            // 连击从第 2 件起，每件多加一成
    COMBO_MAX: 0.5,             // 连击加成上限
    PET_CHANCE: 0.5,            // 每关宠物来帮忙的概率
    PET_SPEED: 95,
    FIELD: { x0: 12, x1: 308, y0: 84, y1: 188 }, // 物品生成范围
  };

  // 场景：'day' 蓝天白云，'night' 月夜星空。配色见 sprites.js 的 THEMES
  GM.SCENE = 'day';

  // r：碰撞半径；weight：越大拉得越慢
  GM.ITEMS = {
    goldS:   { name: '小金块', r: 5,  value: 50,  weight: 1.4, gold: true },
    goldM:   { name: '金块',   r: 8,  value: 100, weight: 2.4, gold: true },
    goldL:   { name: '大金块', r: 14, value: 500, weight: 6, gold: true },
    rockS:   { name: '石头',   r: 6,  value: 10,  weight: 3.2, rock: true },
    rockL:   { name: '大石头', r: 11, value: 20,  weight: 6.5, rock: true },
    diamond: { name: '钻石',   r: 5,  value: 600, weight: 1.1, gem: true },
    bag:     { name: '神秘袋', r: 7,  value: 0,   weight: 2 },
    mole:    { name: '鼹鼠',   r: 6,  value: 5,   weight: 1.2, moves: true },
    moleGem: { name: '钻石鼹鼠', r: 6, value: 605, weight: 1.2, moves: true, gem: true },
    golem:   { name: '石头怪', r: 7,  value: 15,  weight: 4, rock: true, moves: true, speed: 38 }, // 会跑的障碍
    tnt:     { name: '炸药桶', r: 7,  value: 0,   weight: 1 },
  };

  // 可选矿工。特性全部由这些字段驱动，core.js 不按角色 id 写分支：
  //   gem 宝石在该角色眼里的样子（sprites.js 的 ICONS 名），只换外观，内部仍叫 diamond；
  //   pullWeight 拉石头和黄金时的重量上限（1.4 = 小金块），越小越快；goldMul / gemMul 黄金 / 宝石价值倍率；
  //   rockLoss [小石头, 大石头] 拉到石头时按半径在两者间取值扣钱
  GM.HEROES = [
    { id: 'jinzitong', name: '金子童', perk: '天生神力', gem: 'console', lines: ['石头和黄金不论大小', '都一样快速拉起'], pullWeight: 1.4 },
    { id: 'weiyufei', name: '魏宇菲', perk: '财神附体', gem: 'handbag', lines: ['挖到奢侈品包包', '奖励变成 3 倍'], gemMul: 3 },
    { id: 'freya', name: 'Freya', perk: '天使祝福', gem: 'bottle', lines: ['黄金和奶瓶价值翻倍', '拉到石头会哭哭', '还要损失 $200~$500'], goldMul: 2, gemMul: 2, rockLoss: [200, 500] },
  ];

  GM.SHOP = [
    { id: 'dynamite', name: '炸药',   desc: '炸掉钩上的重物', price: (l) => 60 + l * 15 },
    { id: 'strength', name: '大力水', desc: '下关拉得更快',   price: (l) => 120 + l * 25 },
    { id: 'clover',   name: '四叶草', desc: '下关袋子更值钱', price: (l) => 50 + l * 10 },
    { id: 'rockbook', name: '石头书', desc: '下关石头值8倍',  price: (l) => 40 + l * 10 },
    { id: 'polish',   name: '抛光剂', desc: '下关宝贝加五成', price: (l) => 100 + l * 30 },
  ];

  // 第 n 关「新增」的目标金额；关卡目标是累计值
  // 前 5 关平缓上升，之后越涨越快
  GM.goalStep = (level) => {
    const k = Math.max(0, level - 5);
    return 650 + (Math.min(level, 5) - 1) * 130 + 330 * k + 25 * k * k;
  };
  // 场上总价值的保底；封顶后，后期只能靠特性、连击和道具撑下去
  GM.fieldValue = (level) => Math.min(GM.goalStep(level) * 1.7, 5000);
  GM.goalFor = (level) => {
    let sum = 0;
    for (let i = 1; i <= level; i++) sum += GM.goalStep(i);
    return sum;
  };

  // 各关物品数量
  GM.composition = (l) => ({
    goldL: l >= 3 ? 2 : 1,
    rockL: 1 + Math.min(Math.floor(l / 3), 2),
    goldM: 4,
    tnt: l >= 3 ? Math.min(1 + Math.floor((l - 3) / 3), 3) : 0,
    bag: l % 2 ? 1 : 2,
    rockS: 3 + Math.min(Math.floor(l / 2), 3),
    golem: l >= 5 ? Math.min(1 + Math.floor((l - 5) / 2), 4) : 0,
    mole: l >= 3 ? 1 : 0,
    moleGem: l >= 4 ? Math.min(1 + Math.floor((l - 4) / 4), 2) : 0,
    diamond: l >= 2 ? Math.min(1 + Math.floor(l / 3), 4) : 0,
    goldS: 5,
  });
})(typeof window !== 'undefined' ? window : globalThis);
