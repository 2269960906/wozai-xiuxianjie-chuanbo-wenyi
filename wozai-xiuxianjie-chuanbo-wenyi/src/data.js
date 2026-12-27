// 原创虚构世界地图数据：37 个地区 / 6 个大陆组
// 纯数据文件，无 DOM 依赖，浏览器与 Node 均可加载
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorldData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var GROUPS = [
    { id: 'frost',  name: '霜原洲',   color: '#5C87A0' },
    { id: 'dusk',   name: '暮海西陆', color: '#A0673F' },
    { id: 'east',   name: '云岚东陆', color: '#B4543F' },
    { id: 'verdant',name: '苍林中洲', color: '#5F8A5C' },
    { id: 'sun',    name: '赤砂洲',   color: '#9A7B33' },
    { id: 'ring',   name: '群岛之环', color: '#6B5B95' }
  ];

  // x/y 为 1000x571.43 逻辑坐标系（对齐 assets/world-map.jpg 1792x1024 底图，节点均落在陆地/岛屿上）；climate: cold/temperate/hot/humid/arid
  var REGIONS = [
    // 霜原洲 —— 左侧大陆北部
    { id: 'baiya',     name: '白鸦堡', group: 'frost', x: 150, y: 95,  pop: 6000000,  climate: 'cold',      wealth: 0.55, healthcare: 0.60 },
    { id: 'beishuang', name: '北霜港', group: 'frost', x: 228, y: 64,  pop: 12000000, climate: 'cold',      wealth: 0.62, healthcare: 0.66 },
    { id: 'donghu',    name: '冻湖畔', group: 'frost', x: 162, y: 165, pop: 5000000,  climate: 'cold',      wealth: 0.48, healthcare: 0.52 },
    { id: 'xuesong',   name: '雪松镇', group: 'frost', x: 245, y: 118, pop: 9000000,  climate: 'cold',      wealth: 0.58, healthcare: 0.64 },
    { id: 'jiguang',   name: '极光湾', group: 'frost', x: 92,  y: 145, pop: 4000000,  climate: 'cold',      wealth: 0.44, healthcare: 0.50 },

    // 暮海西陆 —— 左侧大陆南部
    { id: 'mugang',    name: '暮港',   group: 'dusk',  x: 100, y: 365, pop: 18000000, climate: 'temperate', wealth: 0.66, healthcare: 0.70 },
    { id: 'tiean',     name: '铁砧城', group: 'dusk',  x: 212, y: 272, pop: 24000000, climate: 'temperate', wealth: 0.60, healthcare: 0.62 },
    { id: 'jinmai',    name: '金麦郡', group: 'dusk',  x: 268, y: 315, pop: 15000000, climate: 'temperate', wealth: 0.52, healthcare: 0.55 },
    { id: 'xiangmu',   name: '橡木堡', group: 'dusk',  x: 205, y: 385, pop: 11000000, climate: 'temperate', wealth: 0.50, healthcare: 0.54 },
    { id: 'huifan',    name: '灰帆镇', group: 'dusk',  x: 145, y: 448, pop: 7000000,  climate: 'temperate', wealth: 0.42, healthcare: 0.46 },

    // 云岚东陆 —— 右侧大陆北部
    { id: 'yunjing',   name: '云京城', group: 'east',  x: 838, y: 205, pop: 42000000, climate: 'temperate', wealth: 0.72, healthcare: 0.74 },
    { id: 'daoxiang',  name: '稻香郡', group: 'east',  x: 735, y: 270, pop: 26000000, climate: 'humid',     wealth: 0.55, healthcare: 0.58 },
    { id: 'liuli',     name: '琉璃港', group: 'east',  x: 912, y: 252, pop: 33000000, climate: 'humid',     wealth: 0.76, healthcare: 0.78 },
    { id: 'zhijin',    name: '织锦州', group: 'east',  x: 850, y: 305, pop: 21000000, climate: 'humid',     wealth: 0.60, healthcare: 0.62 },
    { id: 'shita',     name: '石塔城', group: 'east',  x: 800, y: 125, pop: 14000000, climate: 'temperate', wealth: 0.64, healthcare: 0.66 },

    // 苍林中洲 —— 中央岛链与右上雾山
    { id: 'qinglan',   name: '青岚城', group: 'verdant', x: 486, y: 172, pop: 28000000, climate: 'temperate', wealth: 0.62, healthcare: 0.65 },
    { id: 'wushan',    name: '雾杉谷', group: 'verdant', x: 498, y: 122, pop: 16000000, climate: 'humid',     wealth: 0.50, healthcare: 0.52 },
    { id: 'shiqiao',   name: '石桥郡', group: 'verdant', x: 476, y: 244, pop: 22000000, climate: 'temperate', wealth: 0.56, healthcare: 0.58 },
    { id: 'hupo',      name: '琥珀原', group: 'verdant', x: 522, y: 204, pop: 13000000, climate: 'arid',      wealth: 0.46, healthcare: 0.48 },
    { id: 'fengling',  name: '风铃港', group: 'verdant', x: 464, y: 300, pop: 19000000, climate: 'humid',     wealth: 0.58, healthcare: 0.60 },

    // 赤砂洲 —— 中南部岛屿群
    { id: 'chisha',    name: '赤砂城', group: 'sun',   x: 420, y: 438, pop: 20000000, climate: 'arid',      wealth: 0.48, healthcare: 0.50 },
    { id: 'cuiquan',   name: '翠泉驿', group: 'sun',   x: 478, y: 423, pop: 8000000,  climate: 'arid',      wealth: 0.40, healthcare: 0.42 },
    { id: 'gucheng',   name: '古城砾', group: 'sun',   x: 372, y: 390, pop: 10000000, climate: 'arid',      wealth: 0.36, healthcare: 0.38 },
    { id: 'yanhu',     name: '盐湖镇', group: 'sun',   x: 468, y: 472, pop: 9000000,  climate: 'arid',      wealth: 0.42, healthcare: 0.44 },
    { id: 'tuoling',   name: '驼铃港', group: 'sun',   x: 400, y: 483, pop: 12000000, climate: 'hot',       wealth: 0.50, healthcare: 0.52 },

    // 群岛之环 —— 右侧大陆南缘与中央外海（含新增七屿）
    { id: 'shanhu',    name: '珊瑚屿', group: 'ring',  x: 682, y: 415, pop: 10000000, climate: 'hot',       wealth: 0.52, healthcare: 0.54 },
    { id: 'yefeng',    name: '椰风港', group: 'ring',  x: 893, y: 397, pop: 17000000, climate: 'hot',       wealth: 0.58, healthcare: 0.56 },
    { id: 'huoshan',   name: '火山坳', group: 'ring',  x: 755, y: 437, pop: 6000000,  climate: 'hot',       wealth: 0.38, healthcare: 0.40 },
    { id: 'chaoxi',    name: '潮汐镇', group: 'ring',  x: 830, y: 422, pop: 8000000,  climate: 'hot',       wealth: 0.46, healthcare: 0.48 },
    { id: 'zhenzhu',   name: '珍珠湾', group: 'ring',  x: 724, y: 494, pop: 13000000, climate: 'hot',       wealth: 0.54, healthcare: 0.55 },
    { id: 'luoyan',    name: '落雁屿', group: 'ring',  x: 362, y: 278, pop: 4500000,  climate: 'humid',     wealth: 0.42, healthcare: 0.44 },
    { id: 'cangyu',    name: '沧屿',   group: 'ring',  x: 551, y: 124, pop: 6000000,  climate: 'hot',       wealth: 0.46, healthcare: 0.46 },
    { id: 'wuyin',     name: '无音屿', group: 'ring',  x: 612, y: 221, pop: 3500000,  climate: 'hot',       wealth: 0.36, healthcare: 0.40 },
    { id: 'bailing',   name: '白翎屿', group: 'ring',  x: 343, y: 192, pop: 5000000,  climate: 'temperate', wealth: 0.44, healthcare: 0.46 },
    { id: 'henglang',  name: '恒浪屿', group: 'ring',  x: 552, y: 323, pop: 7500000,  climate: 'humid',     wealth: 0.50, healthcare: 0.50 },
    { id: 'luoming',   name: '落星屿', group: 'ring',  x: 558, y: 463, pop: 5500000,  climate: 'hot',       wealth: 0.46, healthcare: 0.48 },
    { id: 'qiling',    name: '栖灵屿', group: 'ring',  x: 301, y: 486, pop: 4000000,  climate: 'hot',       wealth: 0.40, healthcare: 0.42 }
  ];

  var LAND = [
    ['baiya', 'beishuang'], ['baiya', 'donghu'], ['beishuang', 'xuesong'], ['donghu', 'xuesong'], ['donghu', 'tiean'],
    ['mugang', 'tiean'], ['tiean', 'jinmai'], ['tiean', 'xiangmu'], ['jinmai', 'xiangmu'], ['mugang', 'huifan'],
    ['jinmai', 'shiqiao'],
    ['yunjing', 'daoxiang'], ['yunjing', 'shita'], ['yunjing', 'liuli'], ['daoxiang', 'liuli'], ['daoxiang', 'zhijin'], ['liuli', 'zhijin'], ['shita', 'liuli'],
    ['qinglan', 'wushan'], ['qinglan', 'shiqiao'], ['qinglan', 'hupo'], ['wushan', 'shiqiao'], ['wushan', 'hupo'], ['wushan', 'fengling'], ['shiqiao', 'fengling'],
    ['hupo', 'daoxiang'],
    ['shiqiao', 'gucheng'], ['fengling', 'chisha'],
    ['chisha', 'cuiquan'], ['chisha', 'gucheng'], ['cuiquan', 'yanhu'], ['chisha', 'tuoling'], ['gucheng', 'tuoling'], ['yanhu', 'tuoling'],
    ['shanhu', 'yefeng'], ['shanhu', 'huoshan'], ['yefeng', 'huoshan'], ['yefeng', 'chaoxi'], ['huoshan', 'zhenzhu'], ['chaoxi', 'zhenzhu'],
    ['shanhu', 'chaoxi'], ['huoshan', 'chaoxi']
  ];

  var AIR = [
    ['beishuang', 'yunjing'], ['beishuang', 'liuli'], ['beishuang', 'mugang'],
    ['mugang', 'yunjing'], ['mugang', 'liuli'], ['mugang', 'chisha'],
    ['yunjing', 'liuli'], ['yunjing', 'chisha'], ['yunjing', 'qinglan'],
    ['liuli', 'yefeng'], ['liuli', 'chisha'], ['liuli', 'qinglan'],
    ['fengling', 'chisha'], ['fengling', 'yefeng'], ['chisha', 'yefeng'],
    ['chisha', 'zhenzhu'], ['qinglan', 'yefeng'],
    ['wuyin', 'yunjing'], ['henglang', 'liuli'], ['luoming', 'liuli'], ['qiling', 'mugang']
  ];

  var SEA = [
    ['beishuang', 'mugang'], ['jiguang', 'mugang'],
    ['huifan', 'tuoling'], ['huifan', 'zhenzhu'], ['tuoling', 'zhenzhu'], ['tuoling', 'chaoxi'],
    ['zhijin', 'yefeng'], ['liuli', 'shanhu'], ['yefeng', 'zhenzhu'], ['yefeng', 'chisha'],
    ['shanhu', 'zhenzhu'], ['huoshan', 'tuoling'],
    ['xiangmu', 'shiqiao'], ['fengling', 'zhijin'], ['shiqiao', 'chisha'], ['qinglan', 'hupo'],
    ['luoyan', 'bailing'], ['luoyan', 'qinglan'], ['bailing', 'shiqiao'], ['bailing', 'jinmai'],
    ['cangyu', 'wushan'], ['cangyu', 'hupo'], ['wuyin', 'cangyu'], ['wuyin', 'hupo'],
    ['henglang', 'wushan'], ['henglang', 'chisha'], ['henglang', 'fengling'],
    ['luoming', 'henglang'], ['luoming', 'zhenzhu'], ['luoming', 'shanhu'], ['luoming', 'yefeng'],
    ['qiling', 'gucheng'], ['qiling', 'huifan'], ['qiling', 'tuoling'], ['qiling', 'chisha']
  ];

  function indexRegions(list) {
    var byId = {};
    for (var i = 0; i < list.length; i++) byId[list[i].id] = list[i];
    return byId;
  }

  function buildRoutes(pairs, type) {
    var out = [];
    var seen = {};
    for (var i = 0; i < pairs.length; i++) {
      var a = pairs[i][0], b = pairs[i][1];
      var key = a < b ? a + '|' + b : b + '|' + a;
      if (seen[key]) continue;
      seen[key] = true;
      out.push({ a: a, b: b, type: type });
    }
    return out;
  }

  var regions = JSON.parse(JSON.stringify(REGIONS));
  var byId = indexRegions(regions);
  var routes = buildRoutes(LAND, 'land').concat(buildRoutes(AIR, 'air'), buildRoutes(SEA, 'sea'));

  // 为每个地区填充连接表
  for (var r = 0; r < regions.length; r++) {
    regions[r].land = [];
    regions[r].air = [];
    regions[r].sea = [];
  }
  for (var k = 0; k < routes.length; k++) {
    var rt = routes[k];
    byId[rt.a][rt.type].push(rt.b);
    byId[rt.b][rt.type].push(rt.a);
  }

  // §5.8B B1/B2：天庭九重天与地府十殿数据（坐标 1000x551 逻辑系，对齐 assets/heaven-map.jpg / underworld-map.jpg 1792x1024）
  var HEAVEN_LAYERS = [
    { layer: 1, name: '太霄·大罗天', short: '一重天', suscept: 0.22 },
    { layer: 2, name: '紫霄·凌霄天', short: '二重天', suscept: 0.29 },
    { layer: 3, name: '琅霄·瑶池天', short: '三重天', suscept: 0.36 },
    { layer: 4, name: '玉霄·兜率天', short: '四重天', suscept: 0.44 },
    { layer: 5, name: '景霄·广寒天', short: '五重天', suscept: 0.53 },
    { layer: 6, name: '丹霄·星斗天', short: '六重天', suscept: 0.63 },
    { layer: 7, name: '碧霄·雷部天', short: '七重天', suscept: 0.74 },
    { layer: 8, name: '青霄·南天门', short: '八重天', suscept: 0.86 },
    { layer: 9, name: '神霄·接引天', short: '九重天', suscept: 1.00 }
  ];

  // 16 宫：zhen=真仙 / jin=金仙 / daluo=大罗（仅大罗宫 1 位）；eye=周天净世阵眼宫；thunder=天雷诛邪源头
  var HEAVEN_PALACES = [
    { id: 'daluo',    name: '大罗宫',   layer: 1, x: 536, y: 108, glyph: '罗', zhen: 0,    jin: 0,   daluo: 1, eye: false, thunder: false, daluoName: '昊天' },
    { id: 'lingxiao', name: '凌霄宝殿', layer: 2, x: 452, y: 165, glyph: '霄', zhen: 3200, jin: 800, daluo: 0, eye: false, thunder: false },
    { id: 'tongming', name: '通明殿',   layer: 2, x: 622, y: 180, glyph: '明', zhen: 2400, jin: 600, daluo: 0, eye: false, thunder: false },
    { id: 'yaochi',   name: '瑶池',     layer: 3, x: 345, y: 200, glyph: '瑶', zhen: 4740, jin: 260, daluo: 0, eye: false, thunder: false },
    { id: 'pantao',   name: '蟠桃园',   layer: 3, x: 725, y: 222, glyph: '蟠', zhen: 3780, jin: 220, daluo: 0, eye: false, thunder: false },
    { id: 'doushuai', name: '兜率宫',   layer: 4, x: 215, y: 238, glyph: '兜', zhen: 5760, jin: 240, daluo: 0, eye: true,  thunder: false },
    { id: 'danfang',  name: '丹房',     layer: 4, x: 391, y: 250, glyph: '丹', zhen: 4800, jin: 200, daluo: 0, eye: true,  thunder: false },
    { id: 'guanghan', name: '广寒宫',   layer: 5, x: 120, y: 330, glyph: '寒', zhen: 5820, jin: 180, daluo: 0, eye: false, thunder: false },
    { id: 'tianhe',   name: '天河渡',   layer: 5, x: 435, y: 305, glyph: '河', zhen: 5860, jin: 140, daluo: 0, eye: false, thunder: false },
    { id: 'doubu',    name: '斗部星宫', layer: 6, x: 786, y: 340, glyph: '斗', zhen: 7740, jin: 260, daluo: 0, eye: true,  thunder: false },
    { id: 'ziwei',    name: '紫微垣',   layer: 6, x: 700, y: 380, glyph: '微', zhen: 6760, jin: 240, daluo: 0, eye: true,  thunder: false },
    { id: 'leibu',    name: '雷部',     layer: 7, x: 270, y: 405, glyph: '雷', zhen: 8740, jin: 260, daluo: 0, eye: false, thunder: true },
    { id: 'leichi',   name: '雷池',     layer: 7, x: 150, y: 445, glyph: '池', zhen: 6820, jin: 180, daluo: 0, eye: false, thunder: true },
    { id: 'nantian',  name: '南天门',   layer: 8, x: 463, y: 420, glyph: '天', zhen: 9800, jin: 200, daluo: 0, eye: false, thunder: false },
    { id: 'jieyin',   name: '接引云台', layer: 9, x: 635, y: 462, glyph: '引', zhen: 8880, jin: 120, daluo: 0, eye: false, thunder: false },
    { id: 'yunmen',   name: '云门关',   layer: 9, x: 475, y: 482, glyph: '关', zhen: 7900, jin: 100, daluo: 0, eye: false, thunder: false }
  ];

  // 同层云路 7 条 + 相邻重天天门云桥 15 条（gate = 上层重天编号 1..8；gate 1 需大道动摇后开启）
  var HEAVEN_ROUTES = [
    { a: 'lingxiao', b: 'tongming', type: 'cloud', gate: 0 },
    { a: 'yaochi',   b: 'pantao',   type: 'cloud', gate: 0 },
    { a: 'doushuai', b: 'danfang',  type: 'cloud', gate: 0 },
    { a: 'tianhe',   b: 'guanghan', type: 'cloud', gate: 0 },
    { a: 'doubu',    b: 'ziwei',    type: 'cloud', gate: 0 },
    { a: 'leibu',    b: 'leichi',   type: 'cloud', gate: 0 },
    { a: 'jieyin',   b: 'yunmen',   type: 'cloud', gate: 0 },
    { a: 'daluo',    b: 'lingxiao', type: 'bridge', gate: 1 },
    { a: 'daluo',    b: 'tongming', type: 'bridge', gate: 1 },
    { a: 'lingxiao', b: 'yaochi',   type: 'bridge', gate: 2 },
    { a: 'tongming', b: 'pantao',   type: 'bridge', gate: 2 },
    { a: 'yaochi',   b: 'doushuai', type: 'bridge', gate: 3 },
    { a: 'pantao',   b: 'danfang',  type: 'bridge', gate: 3 },
    { a: 'doushuai', b: 'guanghan', type: 'bridge', gate: 4 },
    { a: 'danfang',  b: 'tianhe',   type: 'bridge', gate: 4 },
    { a: 'tianhe',   b: 'ziwei',    type: 'bridge', gate: 5 },
    { a: 'tianhe',   b: 'doubu',    type: 'bridge', gate: 5 },
    { a: 'ziwei',    b: 'leibu',    type: 'bridge', gate: 6 },
    { a: 'leibu',    b: 'nantian',  type: 'bridge', gate: 7 },
    { a: 'leichi',   b: 'nantian',  type: 'bridge', gate: 7 },
    { a: 'nantian',  b: 'yunmen',   type: 'bridge', gate: 8 },
    { a: 'nantian',  b: 'jieyin',   type: 'bridge', gate: 8 }
  ];

  // 地府 18 节点：yanwang=阎王 / panguan=判官 / yinchai=阴差 / guizu=鬼卒游魂 / dizang=地藏王（不染疫）
  var UNDERWORLD_NODES = [
    { id: 'guimen',   name: '鬼门关',               short: '鬼门关',   kind: 'landmark', x: 103, y: 129, glyph: '门', yanwang: 0, panguan: 0,  yinchai: 200, guizu: 8000, dizang: 0, suscept: 1.00 },
    { id: 'huangquan', name: '黄泉路',              short: '黄泉路',   kind: 'landmark', x: 218, y: 178, glyph: '泉', yanwang: 0, panguan: 0,  yinchai: 150, guizu: 6000, dizang: 0, suscept: 0.94 },
    { id: 'wangxiang', name: '望乡台',              short: '望乡台',   kind: 'landmark', x: 273, y: 135, glyph: '望', yanwang: 0, panguan: 0,  yinchai: 0,   guizu: 4000, dizang: 0, suscept: 0.88 },
    { id: 'sansheng', name: '三生石',               short: '三生石',   kind: 'landmark', x: 313, y: 194, glyph: '石', yanwang: 0, panguan: 0,  yinchai: 0,   guizu: 3000, dizang: 0, suscept: 0.86 },
    { id: 'naihe',    name: '奈何桥',               short: '奈何桥',   kind: 'landmark', x: 346, y: 245, glyph: '桥', yanwang: 0, panguan: 0,  yinchai: 200, guizu: 5000, dizang: 0, suscept: 0.80 },
    { id: 'mengpo',   name: '孟婆亭',               short: '孟婆亭',   kind: 'landmark', x: 251, y: 414, glyph: '婆', yanwang: 0, panguan: 0,  yinchai: 100, guizu: 2000, dizang: 0, suscept: 0.78 },
    { id: 'lianhua',  name: '莲花池',               short: '莲花池',   kind: 'landmark', x: 709, y: 406, glyph: '莲', yanwang: 0, panguan: 0,  yinchai: 100, guizu: 1000, dizang: 1, suscept: 0.70, azure: true, dizangName: '地藏王' },
    { id: 'lunhui',   name: '轮回台',               short: '轮回台',   kind: 'landmark', x: 820, y: 108, glyph: '轮', yanwang: 0, panguan: 0,  yinchai: 200, guizu: 5000, dizang: 0, suscept: 0.74, labelPos: 'left' },
    { id: 'h1',  hall: 1,  king: '秦广王', name: '一殿·秦广王殿', short: '一殿', kind: 'hall', alias: '孽镜台', x: 346, y: 86,  glyph: '秦', yanwang: 1, panguan: 80, yinchai: 250, guizu: 8000, dizang: 0, suscept: 0.86 },
    { id: 'h2',  hall: 2,  king: '楚江王', name: '二殿·楚江王殿', short: '二殿', kind: 'hall', x: 407, y: 70,  glyph: '楚', yanwang: 1, panguan: 60, yinchai: 200, guizu: 7000, dizang: 0, suscept: 0.80 },
    { id: 'h3',  hall: 3,  king: '宋帝王', name: '三殿·宋帝王殿', short: '三殿', kind: 'hall', x: 463, y: 94,  glyph: '宋', yanwang: 1, panguan: 60, yinchai: 200, guizu: 7000, dizang: 0, suscept: 0.74 },
    { id: 'h4',  hall: 4,  king: '五官王', name: '四殿·五官王殿', short: '四殿', kind: 'hall', x: 547, y: 68,  glyph: '五', yanwang: 1, panguan: 60, yinchai: 200, guizu: 6000, dizang: 0, suscept: 0.68 },
    { id: 'h5',  hall: 5,  king: '阎罗王', name: '五殿·阎罗王殿', short: '五殿', kind: 'hall', x: 575, y: 178, glyph: '阎', yanwang: 1, panguan: 80, yinchai: 250, guizu: 8000, dizang: 0, suscept: 0.62 },
    { id: 'h6',  hall: 6,  king: '卞城王', name: '六殿·卞城王殿', short: '六殿', kind: 'hall', x: 642, y: 81,  glyph: '卞', yanwang: 1, panguan: 50, yinchai: 200, guizu: 6000, dizang: 0, suscept: 0.56 },
    { id: 'h7',  hall: 7,  king: '泰山王', name: '七殿·泰山王殿', short: '七殿', kind: 'hall', x: 742, y: 75,  glyph: '泰', yanwang: 1, panguan: 50, yinchai: 200, guizu: 6000, dizang: 0, suscept: 0.52 },
    { id: 'h8',  hall: 8,  king: '都市王', name: '八殿·都市王殿', short: '八殿', kind: 'hall', x: 848, y: 199, glyph: '都', yanwang: 1, panguan: 50, yinchai: 200, guizu: 5000, dizang: 0, suscept: 0.48 },
    { id: 'h9',  hall: 9,  king: '平等王', name: '九殿·平等王殿', short: '九殿', kind: 'hall', x: 781, y: 344, glyph: '平', yanwang: 1, panguan: 50, yinchai: 200, guizu: 5000, dizang: 0, suscept: 0.44 },
    { id: 'h10', hall: 10, king: '转轮王', name: '十殿·转轮王殿', short: '十殿', kind: 'hall', x: 871, y: 145, glyph: '轮', yanwang: 1, panguan: 60, yinchai: 300, guizu: 6000, dizang: 0, suscept: 0.40 }
  ];

  // 地标冥途 10 条 + 十殿殿链 9 条（door=1..9 对应 h1→h2 … h9→h10）+ 后门 h9↔lunhui
  var UNDERWORLD_ROUTES = [
    { a: 'guimen',    b: 'huangquan', type: 'path' },
    { a: 'huangquan', b: 'wangxiang', type: 'path' },
    { a: 'huangquan', b: 'sansheng',  type: 'path' },
    { a: 'huangquan', b: 'naihe',     type: 'path' },
    { a: 'wangxiang', b: 'naihe',     type: 'path' },
    { a: 'sansheng',  b: 'naihe',     type: 'path' },
    { a: 'naihe',     b: 'mengpo',    type: 'path' },
    { a: 'naihe',     b: 'h1',        type: 'path' },
    { a: 'mengpo',    b: 'lianhua',   type: 'path' },
    { a: 'mengpo',    b: 'lunhui',    type: 'path' },
    { a: 'h1',  b: 'h2',  type: 'door', door: 1 },
    { a: 'h2',  b: 'h3',  type: 'door', door: 2 },
    { a: 'h3',  b: 'h4',  type: 'door', door: 3 },
    { a: 'h4',  b: 'h5',  type: 'door', door: 4 },
    { a: 'h5',  b: 'h6',  type: 'door', door: 5 },
    { a: 'h6',  b: 'h7',  type: 'door', door: 6 },
    { a: 'h7',  b: 'h8',  type: 'door', door: 7 },
    { a: 'h8',  b: 'h9',  type: 'door', door: 8 },
    { a: 'h9',  b: 'h10', type: 'door', door: 9 },
    { a: 'h9',  b: 'lunhui', type: 'backdoor' }
  ];

  var heavenById = indexRegions(HEAVEN_PALACES);
  var underworldById = indexRegions(UNDERWORLD_NODES);

  return {
    GROUPS: GROUPS,
    REGIONS: regions,
    ROUTES: routes,
    byId: byId,
    HEAVEN_LAYERS: HEAVEN_LAYERS,
    HEAVEN_PALACES: HEAVEN_PALACES,
    HEAVEN_ROUTES: HEAVEN_ROUTES,
    HEAVEN_BY_ID: heavenById,
    UNDERWORLD_NODES: UNDERWORLD_NODES,
    UNDERWORLD_ROUTES: UNDERWORLD_ROUTES,
    UNDERWORLD_BY_ID: underworldById
  };
});
