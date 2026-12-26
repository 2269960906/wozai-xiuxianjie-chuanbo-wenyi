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

  return {
    GROUPS: GROUPS,
    REGIONS: regions,
    ROUTES: routes,
    byId: byId
  };
});
