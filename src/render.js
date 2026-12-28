// Canvas 2D 地图渲染：虚构世界、航线、人员流动、地区图标节点
(function (root) {
  'use strict';

  var MAP_W = 1000;
  var MAP_H = 1000 * 1024 / 1792; // 与 assets/world-map.jpg (1792x1024) 等比
  var TAU = Math.PI * 2;
  var PULSE_DUR = 1.65;
  // 感染四档（按现存感染占人口比例）：填充浓度、红圈线宽、外扩墨晕半径/浓度
  var INF_TIERS = [
    null,
    { fill: 0.12, ringW: 3.0, halo: 4.0, haloA: 0.13, ring: '#C43628' },
    { fill: 0.25, ringW: 3.35, halo: 6.5, haloA: 0.19, ring: '#C43628' },
    { fill: 0.41, ringW: 3.7, halo: 9.0, haloA: 0.25, ring: '#B32E20' },
    { fill: 0.58, ringW: 4.0, halo: 12.0, haloA: 0.31, ring: '#8E241A' }
  ];
  var ROUTE_LABELS = { land: '陆路', sea: '海路', air: '空路' };

  function nowSec() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now() / 1000;
    return Date.now() / 1000;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function hexToRgba(hex, alpha) {
    var h = hex.replace('#', '');
    var n = parseInt(h, 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function quadAt(p1x, p1y, cx, cy, p2x, p2y, t) {
    var u = 1 - t;
    return {
      x: u * u * p1x + 2 * u * t * cx + t * t * p2x,
      y: u * u * p1y + 2 * u * t * cy + t * t * p2y
    };
  }

  function MapRenderer(canvas, data, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.data = data;
    this.callbacks = callbacks || {};
    this.icons = this.callbacks.icons || (root.RegionIcons && root.RegionIcons.ICONS) || {};
    this.cssW = 1;
    this.cssH = 1;
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.hoverId = null;
    this.selectedId = null;
    this.state = null;
    this.coarse = !!(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    this.flowTime = 0;
    this.flowSpeed = 0.35;
    this._rmDrawn = false;
    this._lastTs = 0;
    this._lastDraw = 0;
    this._pathCache = {};
    this._prevInfected = null;
    this._pulses = {};

    this._buildFlows();

    var self = this;
    this._bg = new Image();
    this._bg.onload = function () { self.render(); };
    this._bg.src = 'assets/world-map.jpg';
    canvas.addEventListener('pointermove', function (e) { self._onMove(e); });
    canvas.addEventListener('pointerleave', function () {
      if (self.hoverId !== null) { self.hoverId = null; canvas.style.cursor = ''; self.render(); }
    });
    canvas.addEventListener('pointerdown', function (e) { self._onDown(e); });

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { self.resize(); });
      this._ro.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('resize', function () { self.resize(); });
    this.resize();
    this._startFlowLoop();
  }

  MapRenderer.prototype._hash = function (n) {
    var x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return Math.floor((x - Math.floor(x)) * 100000);
  };

  // 沿每条开放航线预生成确定性的流动粒子（仅视觉，不参与引擎随机）
  MapRenderer.prototype._buildFlows = function () {
    var movers = [];
    var routes = this.data.ROUTES;
    for (var i = 0; i < routes.length; i++) {
      var r = routes[i];
      var a = this.data.byId[r.a], b = this.data.byId[r.b];
      if (!a || !b) continue;
      var base = Math.min(a.pop, b.pop);
      var count;
      if (r.type === 'land') count = base > 16000000 ? 3 : 2;
      else if (r.type === 'sea') count = base > 20000000 ? 2 : 1;
      else count = base > 18000000 ? 2 : 1;
      for (var m = 0; m < count; m++) {
        var seed = this._hash(i * 7 + m * 13 + 1);
        movers.push({
          ri: i,
          type: r.type,
          dir: (m % 2 === 0) ? 1 : -1,
          offset: (seed % 1000) / 1000,
          speed: (r.type === 'land' ? 0.082 : r.type === 'sea' ? 0.052 : 0.105) * (0.78 + ((seed >> 3) % 89) / 220),
          phase: (seed % 628) / 100,
          lane: ((m >> 1) % 2 === 0) ? 1 : -1
        });
      }
    }
    this._movers = movers;
  };

  MapRenderer.prototype.resize = function () {
    var parent = this.canvas.parentElement;
    var rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    var w = Math.max(200, Math.floor(rect.width));
    var h = Math.max(180, Math.floor(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = w;
    this.cssH = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pad = 10;
    this.scale = Math.min((w - pad * 2) / MAP_W, (h - pad * 2) / MAP_H);
    this.offX = (w - MAP_W * this.scale) / 2;
    this.offY = (h - MAP_H * this.scale) / 2;
    this.render();
  };

  MapRenderer.prototype.toScreen = function (x, y) {
    return { x: this.offX + x * this.scale, y: this.offY + y * this.scale };
  };

  MapRenderer.prototype._eventPos = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  MapRenderer.prototype._hitTest = function (pos, isTouch) {
    var touch = !!(isTouch || this.coarse);
    var extra = touch ? 14 : 6;
    var best = null, bestDist = Infinity;
    for (var i = 0; i < this.data.REGIONS.length; i++) {
      var r = this.data.REGIONS[i];
      var s = this.toScreen(r.x, r.y);
      var dx = pos.x - s.x, dy = pos.y - s.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var hitR = this._nodeRadius(r) + extra;
      if (touch && hitR < 22) hitR = 22;
      if (d <= hitR && d < bestDist) { best = r.id; bestDist = d; }
    }
    return best;
  };

  MapRenderer.prototype._nodeRadius = function (r) {
    var base = 8.2 + Math.sqrt(r.pop / 1e6) * 1.22;
    return Math.max(this.coarse ? 8 : 7, base * Math.max(this.scale, 0.55));
  };

  MapRenderer.prototype._onMove = function (e) {
    var id = this._hitTest(this._eventPos(e), e.pointerType === 'touch');
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.canvas.style.cursor = id ? 'pointer' : '';
      this.render();
    }
  };

  MapRenderer.prototype._onDown = function (e) {
    var id = this._hitTest(this._eventPos(e), e.pointerType === 'touch');
    if (id && this.callbacks.onSelect) this.callbacks.onSelect(id);
  };

  MapRenderer.prototype.setState = function (state) { this.state = state; };
  MapRenderer.prototype.setSelected = function (id) { this.selectedId = id; this.render(); };

  MapRenderer.prototype.setFlowSpeed = function (mult) {
    if (typeof mult === 'number' && isFinite(mult)) this.flowSpeed = mult;
  };

  MapRenderer.prototype._reducedMotion = function () {
    return typeof document !== 'undefined' && document.body && document.body.classList.contains('reduce-motion');
  };

  MapRenderer.prototype._worldVisible = function () {
    if (typeof document === 'undefined') return true;
    var layers = document.querySelectorAll('.gate, .menu-layer');
    for (var i = 0; i < layers.length; i++) {
      if (!layers[i].hidden) return false;
    }
    return true;
  };

  MapRenderer.prototype._startFlowLoop = function () {
    var self = this;
    if (typeof requestAnimationFrame !== 'function') return;
    function step(ts) {
      self._raf = requestAnimationFrame(step);
      if (!self._lastTs) self._lastTs = ts;
      var dt = Math.min(0.1, (ts - self._lastTs) / 1000);
      self._lastTs = ts;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (self._reducedMotion()) {
        // 减少动效：清零流动粒子后只重绘一帧，之后不再自动刷新
        self.flowTime = 0;
        if (!self._rmDrawn) { self._rmDrawn = true; self.render(); }
        return;
      }
      self._rmDrawn = false;
      self.flowTime += dt * self.flowSpeed;
      if (ts - self._lastDraw < 33) return;
      self._lastDraw = ts;
      if (!self._worldVisible()) return;
      self.render();
    }
    this._raf = requestAnimationFrame(step);
  };

  MapRenderer.prototype._getPath = function (d) {
    var p = this._pathCache[d];
    if (!p) { p = new Path2D(d); this._pathCache[d] = p; }
    return p;
  };

  MapRenderer.prototype._routeGeom = function (route, p1, p2) {
    var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    var dx = p2.x - p1.x, dy = p2.y - p1.y;
    if (route.type === 'air') return { cx: mx - dy * 0.16, cy: my + dx * 0.16 };
    if (route.type === 'sea') return { cx: mx + dy * 0.14, cy: my - dx * 0.14 };
    return { cx: mx, cy: my };
  };

  MapRenderer.prototype._isRouteClosed = function (route, stateById) {
    var sa = stateById[route.a], sb = stateById[route.b];
    if (!sa || !sb) return false;
    if (route.type === 'land') return !!(sa.closedLand || sb.closedLand);
    if (route.type === 'air') return !!(sa.closedAir || sb.closedAir);
    return !!(sa.closedSea || sb.closedSea);
  };

  MapRenderer.prototype._drawFlows = function (stateById) {
    var ctx = this.ctx;
    var routes = this.data.ROUTES;
    var movers = this._movers;
    var ms = Math.max(0.78, Math.min(1.2, this.scale * 1.12));
    for (var m = 0; m < movers.length; m++) {
      var mv = movers[m];
      var route = routes[mv.ri];
      if (!route) continue;
      if (this._isRouteClosed(route, stateById)) continue;
      var ra = this.data.byId[route.a], rb = this.data.byId[route.b];
      if (!ra || !rb) continue;
      var p1 = this.toScreen(ra.x, ra.y), p2 = this.toScreen(rb.x, rb.y);
      var ctrl = this._routeGeom(route, p1, p2);
      var raw = (mv.offset + this.flowTime * mv.speed) % 1;
      if (raw < 0) raw += 1;
      var t = mv.dir > 0 ? raw : 1 - raw;
      var fade = Math.min(1, Math.min(t, 1 - t) / 0.07);
      if (fade <= 0.03) continue;
      var srcId = mv.dir > 0 ? route.a : route.b;
      var srcState = stateById[srcId];
      var infected = !!(srcState && srcState.I > 0);
      var col = infected ? 'rgba(178,59,42,' : 'rgba(43,38,32,';

      if (mv.type === 'land') {
        // 陆路：三连行旅足迹（前大后小）
        for (var d = 0; d < 3; d++) {
          var td = t - mv.dir * d * 0.012;
          if (td <= 0 || td >= 1) continue;
          var pd = quadAt(p1.x, p1.y, ctrl.cx, ctrl.cy, p2.x, p2.y, td);
          var rr = (1.45 - d * 0.32) * ms;
          ctx.beginPath();
          ctx.arc(pd.x, pd.y, rr, 0, TAU);
          ctx.fillStyle = col + ((fade * (0.85 - d * 0.22)).toFixed(3)) + ')';
          ctx.fill();
        }
      } else {
        var pt = quadAt(p1.x, p1.y, ctrl.cx, ctrl.cy, p2.x, p2.y, t);
        var tx = 2 * (1 - t) * (ctrl.cx - p1.x) + 2 * t * (p2.x - ctrl.cx);
        var ty = 2 * (1 - t) * (ctrl.cy - p1.y) + 2 * t * (p2.y - ctrl.cy);
        var len = Math.sqrt(tx * tx + ty * ty) || 1;
        var nx = -ty / len, ny = tx / len;
        var lane = mv.lane * 1.7 * ms;
        var px = pt.x + nx * lane, py = pt.y + ny * lane;
        var ang = Math.atan2(ty, tx);
        if (mv.dir < 0) ang += Math.PI;
        ctx.save();
        ctx.translate(px, py);
        if (mv.type === 'sea') {
          // 海路：小帆船
          ctx.rotate(ang);
          ctx.scale(ms, ms);
          ctx.beginPath();
          ctx.moveTo(-3.8, 0.2);
          ctx.quadraticCurveTo(0, 3.3, 3.8, 0.2);
          ctx.closePath();
          ctx.fillStyle = col + (fade * 0.88).toFixed(3) + ')';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-0.3, -4.6);
          ctx.lineTo(2.7, -0.7);
          ctx.lineTo(-0.3, -0.7);
          ctx.closePath();
          ctx.fillStyle = 'rgba(246,240,223,' + (fade * 0.95).toFixed(3) + ')';
          ctx.fill();
          ctx.strokeStyle = col + (fade * 0.85).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-0.3, -4.8);
          ctx.lineTo(-0.3, 0.4);
          ctx.stroke();
        } else {
          // 空路：展翅飞鸟
          ctx.rotate(ang);
          var flap = Math.sin(this.flowTime * 7 + mv.phase) * 1.5;
          ctx.beginPath();
          ctx.moveTo(-4.6 * ms, -0.4 * ms - flap * ms);
          ctx.quadraticCurveTo(-2.2 * ms, -2.8 * ms + flap * ms, 0, 0);
          ctx.quadraticCurveTo(2.2 * ms, -2.8 * ms + flap * ms, 4.6 * ms, -0.4 * ms - flap * ms);
          ctx.strokeStyle = col + (fade * 0.82).toFixed(3) + ')';
          ctx.lineWidth = 1.5 * ms;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  };

  // 现存感染占人口比例分四档：<0.2% / <2% / <12% / ≥12%
  MapRenderer.prototype._infectionTier = function (st, reg) {
    if (!st || !(st.I > 0)) return 0;
    var ratio = st.I / Math.max(1, reg.pop);
    if (ratio >= 0.12) return 4;
    if (ratio >= 0.02) return 3;
    if (ratio >= 0.002) return 2;
    return 1;
  };

  // 跟踪感染状态跃迁，为新感染地区登记扩散脉冲
  MapRenderer.prototype._trackInfection = function (stateById) {
    var now = nowSec();
    if (!this._prevInfected) {
      this._prevInfected = {};
      for (var id in stateById) {
        if (Object.prototype.hasOwnProperty.call(stateById, id)) {
          this._prevInfected[id] = !!(stateById[id] && stateById[id].I > 0);
        }
      }
      return;
    }
    var reduced = this._reducedMotion();
    for (var rid in stateById) {
      if (!Object.prototype.hasOwnProperty.call(stateById, rid)) continue;
      var inf = !!(stateById[rid] && stateById[rid].I > 0);
      var was = !!this._prevInfected[rid];
      if (inf && !was && !reduced) this._pulses[rid] = now;
      if (!inf) delete this._pulses[rid];
      this._prevInfected[rid] = inf;
    }
    if (reduced) { this._pulses = {}; return; }
    for (var pid in this._pulses) {
      if (Object.prototype.hasOwnProperty.call(this._pulses, pid) && now - this._pulses[pid] > PULSE_DUR) {
        delete this._pulses[pid];
      }
    }
  };

  MapRenderer.prototype.render = function () {
    var ctx = this.ctx;
    var w = this.cssW, h = this.cssH;
    var scale = this.scale;
    if (!ctx) return;

    // 绢底衬色（底图加载前/失败时兜底）
    ctx.fillStyle = '#E5DCC7';
    ctx.fillRect(0, 0, w, h);

    // 青绿山水底图：与节点共用同一 contain 变换，确保坐标严格对应
    var bg = this._bg;
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, this.offX, this.offY, MAP_W * scale, MAP_H * scale);
    }

    if (!this.state) return;

    var stateById = {};
    for (var s = 0; s < this.state.regions.length; s++) stateById[this.state.regions[s].id] = this.state.regions[s];
    var groupColor = {};
    for (var g = 0; g < this.data.GROUPS.length; g++) groupColor[this.data.GROUPS[g].id] = this.data.GROUPS[g].color;

    this._trackInfection(stateById);
    var now = nowSec();
    var focusId = this.hoverId || this.selectedId;

    // 航线：常态墨色 30-40%；悬停/选中节点时其全部航线加粗加深，并在中点标注陆/海/空类型
    var routes = this.data.ROUTES;
    var routeList = [];
    for (var k = 0; k < routes.length; k++) {
      var route = routes[k];
      var ra = this.data.byId[route.a], rb = this.data.byId[route.b];
      if (!ra || !rb) continue;
      var p1 = this.toScreen(ra.x, ra.y), p2 = this.toScreen(rb.x, rb.y);
      var ctrl = this._routeGeom(route, p1, p2);
      routeList.push({
        route: route,
        p1: p1,
        p2: p2,
        ctrl: ctrl,
        highlight: !!focusId && (route.a === focusId || route.b === focusId),
        closed: this._isRouteClosed(route, stateById)
      });
    }

    function strokeRoute(item, hi) {
      var route = item.route, p1 = item.p1, p2 = item.p2, ctrl = item.ctrl;
      ctx.save();
      ctx.beginPath();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (route.type === 'land') {
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      } else {
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, p2.x, p2.y);
      }
      if (item.closed) {
        ctx.setLineDash([1, 5]);
        ctx.strokeStyle = hi ? 'rgba(76,70,60,0.78)' : 'rgba(76,70,60,0.26)';
        ctx.lineWidth = hi ? 1.7 : 1.1;
      } else if (route.type === 'land') {
        ctx.setLineDash([]);
        ctx.strokeStyle = hi ? 'rgba(28,25,21,0.92)' : 'rgba(43,38,32,0.38)';
        ctx.lineWidth = hi ? 2.6 : 1.3;
      } else if (route.type === 'air') {
        ctx.setLineDash(hi ? [3, 5] : [2, 5]);
        ctx.strokeStyle = hi ? 'rgba(58,52,42,0.92)' : 'rgba(43,38,32,0.32)';
        ctx.lineWidth = hi ? 2.3 : 1.25;
      } else {
        ctx.setLineDash(hi ? [8, 5] : [7, 5]);
        ctx.strokeStyle = hi ? 'rgba(38,92,100,0.95)' : 'rgba(43,38,32,0.34)';
        ctx.lineWidth = hi ? 2.5 : 1.35;
      }
      ctx.stroke();
      ctx.restore();
    }

    for (var r1 = 0; r1 < routeList.length; r1++) {
      if (!routeList[r1].highlight) strokeRoute(routeList[r1], false);
    }

    // 人员流动（减少动效开关打开时停用）
    if (!this._reducedMotion()) this._drawFlows(stateById);

    // 高亮航线（第二遍压在上层）+ 类型标注
    var hiCount = 0;
    for (var r2 = 0; r2 < routeList.length; r2++) {
      if (!routeList[r2].highlight) continue;
      hiCount++;
      strokeRoute(routeList[r2], true);
    }
    if (hiCount > 0) {
      var hiLabels = [];
      ctx.font = '700 13px "LXGW WenKai", "FangSong", "Microsoft YaHei", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var r3 = 0; r3 < routeList.length; r3++) {
        var item = routeList[r3];
        if (!item.highlight) continue;
        var mid;
        if (item.route.type === 'land') {
          mid = { x: (item.p1.x + item.p2.x) / 2, y: (item.p1.y + item.p2.y) / 2 };
        } else {
          mid = quadAt(item.p1.x, item.p1.y, item.ctrl.cx, item.ctrl.cy, item.p2.x, item.p2.y, 0.5);
        }
        var txt = ROUTE_LABELS[item.route.type] || '';
        var tw = ctx.measureText(txt).width;
        var bw = Math.ceil(tw) + 12;
        var bh = 20;
        var cands = [[0, -10], [0, 10], [-bw * 0.5 - 6, 0], [bw * 0.5 + 6, 0], [0, -22], [0, 22]];
        var placed = null;
        for (var ci = 0; ci < cands.length; ci++) {
          var bx = mid.x + cands[ci][0] - bw / 2;
          var by = mid.y + cands[ci][1] - bh / 2;
          var clash = false;
          for (var li = 0; li < hiLabels.length; li++) {
            var lb = hiLabels[li];
            if (bx < lb.x + lb.w && bx + bw > lb.x && by < lb.y + lb.h && by + bh > lb.y) { clash = true; break; }
          }
          if (clash) continue;
          placed = { x: bx, y: by, w: bw, h: bh };
          break;
        }
        if (!placed) placed = { x: mid.x - bw / 2, y: mid.y - bh / 2 - 10, w: bw, h: bh };
        hiLabels.push(placed);
        roundRectPath(ctx, placed.x, placed.y, placed.w, placed.h, 4);
        ctx.fillStyle = 'rgba(245,239,224,0.95)';
        ctx.fill();
        ctx.strokeStyle = item.closed ? 'rgba(76,70,60,0.55)' : (item.route.type === 'sea' ? 'rgba(38,92,100,0.72)' : 'rgba(43,38,32,0.62)');
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = item.closed ? '#4C463C' : (item.route.type === 'sea' ? '#1F4A52' : '#2B2620');
        ctx.fillText(txt, placed.x + placed.w / 2, placed.y + placed.h / 2 + 0.5);
      }
    }

    // 地区节点（名称徽记图标）
    var fontPx = Math.max(this.coarse ? 11.5 : 12.5, Math.min(13.5, 12.8 * scale + 3.8));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var drawnLabels = [];
    var order = this.data.REGIONS.slice().sort(function (a, b) { return b.pop - a.pop; });

    for (var n = 0; n < order.length; n++) {
      var reg = order[n];
      var st = stateById[reg.id];
      var pos = this.toScreen(reg.x, reg.y);
      var color = groupColor[reg.group] || '#8C8678';
      var rad = this._nodeRadius(reg);
      var selected = this.selectedId === reg.id;
      var hovered = this.hoverId === reg.id;
      var tier = this._infectionTier(st, reg);
      var infected = tier > 0;
      var tierMeta = INF_TIERS[tier];

      // 外扩墨晕：档位越高半径越大、颜色越沉
      if (tier > 0) {
        var haloR = rad + tierMeta.halo + 3;
        var hg = ctx.createRadialGradient(pos.x, pos.y, rad * 0.55, pos.x, pos.y, haloR);
        hg.addColorStop(0, 'rgba(156,38,26,' + tierMeta.haloA.toFixed(3) + ')');
        hg.addColorStop(0.62, 'rgba(156,38,26,' + (tierMeta.haloA * 0.62).toFixed(3) + ')');
        hg.addColorStop(1, 'rgba(156,38,26,0)');
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, haloR, 0, TAU);
        ctx.fillStyle = hg;
        ctx.fill();
      }
      if (selected || hovered) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + (selected ? 7 : 4), 0, TAU);
        ctx.fillStyle = hexToRgba(color, 0.2);
        ctx.fill();
      }

      // 徽记底盘（纸色圆牌）+ 按档位叠加朱砂红填充
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad, 0, TAU);
      var grad = ctx.createRadialGradient(pos.x - rad * 0.35, pos.y - rad * 0.4, rad * 0.12, pos.x, pos.y, rad);
      if (infected) {
        grad.addColorStop(0, '#FDF6EF');
        grad.addColorStop(1, '#F0DDD0');
      } else {
        grad.addColorStop(0, '#FDF9EF');
        grad.addColorStop(1, '#EEE4CE');
      }
      ctx.fillStyle = grad;
      ctx.fill();
      if (tier > 0) {
        var ov = ctx.createRadialGradient(pos.x - rad * 0.3, pos.y - rad * 0.35, rad * 0.08, pos.x, pos.y, rad);
        ov.addColorStop(0, 'rgba(196,54,40,' + (tierMeta.fill * 0.72).toFixed(3) + ')');
        ov.addColorStop(1, 'rgba(136,28,18,' + tierMeta.fill.toFixed(3) + ')');
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad, 0, TAU);
        ctx.fillStyle = ov;
        ctx.fill();
      }
      ctx.lineWidth = infected ? tierMeta.ringW : 1.7;
      ctx.strokeStyle = infected ? tierMeta.ring : color;
      ctx.stroke();

      // 名称对应图标
      var icon = this.icons[reg.id];
      if (icon) {
        var box = rad * 1.48;
        var ik = box / 24;
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.scale(ik, ik);
        ctx.translate(-12, -12);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        var ii, ip;
        if (icon.f) {
          ctx.fillStyle = color;
          for (ii = 0; ii < icon.f.length; ii++) { ip = this._getPath(icon.f[ii]); ctx.fill(ip); }
        }
        if (icon.p) {
          ctx.fillStyle = '#FBF6E8';
          for (ii = 0; ii < icon.p.length; ii++) { ip = this._getPath(icon.p[ii]); ctx.fill(ip); }
        }
        if (icon.s) {
          ctx.strokeStyle = '#2B2620';
          ctx.lineWidth = 1.8;
          for (ii = 0; ii < icon.s.length; ii++) { ip = this._getPath(icon.s[ii]); ctx.stroke(ip); }
        }
        if (icon.ps) {
          ctx.strokeStyle = '#FBF6E8';
          ctx.lineWidth = 1.5;
          for (ii = 0; ii < icon.ps.length; ii++) { ip = this._getPath(icon.ps[ii]); ctx.stroke(ip); }
        }
        ctx.restore();
      }

      // 防疫等级弧环：1 级 1/3 圈，满级整圈
      if (st && st.protectionLevel > 0) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 3, -Math.PI / 2, -Math.PI / 2 + TAU * (st.protectionLevel / 3));
        ctx.strokeStyle = 'rgba(94,127,90,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (selected) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 4.5, 0, TAU);
        ctx.strokeStyle = '#1C1915';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // 新感染扩散脉冲：墨晕外扩 + 双圈朱砂波纹（仅新晋感染地区触发）
      var pulseStart = this._pulses[reg.id];
      if (pulseStart != null && !this._reducedMotion()) {
        var age = now - pulseStart;
        if (age >= 0 && age <= PULSE_DUR) {
          var prog = age / PULSE_DUR;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, rad + 2 + prog * (rad + 18), 0, TAU);
          ctx.fillStyle = 'rgba(170,42,30,' + ((1 - prog) * 0.13).toFixed(3) + ')';
          ctx.fill();
          for (var ph = 0; ph < 2; ph++) {
            var rp = prog - ph * 0.3;
            if (rp <= 0 || rp >= 1) continue;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, rad + 2 + rp * (rad + 22), 0, TAU);
            ctx.strokeStyle = 'rgba(196,54,40,' + ((1 - rp) * 0.78).toFixed(3) + ')';
            ctx.lineWidth = 2.8 * (1 - rp * 0.55);
            ctx.stroke();
          }
        }
      }

      // 标签（按人口优先级避让）
      var label = reg.name;
      ctx.font = '500 ' + fontPx.toFixed(1) + 'px "LXGW WenKai", "FangSong", "Microsoft YaHei", serif';
      var tw = ctx.measureText(label).width;
      var lx = pos.x, ly = pos.y + rad + 3;
      var boxRect = { x: lx - tw / 2 - 3, y: ly - 1, w: tw + 6, h: fontPx + 4 };
      var overlap = false;
      for (var q = 0; q < drawnLabels.length; q++) {
        var o = drawnLabels[q];
        if (boxRect.x < o.x + o.w && boxRect.x + boxRect.w > o.x && boxRect.y < o.y + o.h && boxRect.y + boxRect.h > o.y) { overlap = true; break; }
      }
      if (!overlap || selected || hovered) {
        drawnLabels.push(boxRect);
        ctx.fillStyle = 'rgba(245,239,224,0.9)';
        ctx.fillRect(boxRect.x, boxRect.y, boxRect.w, boxRect.h);
        ctx.fillStyle = selected ? '#1C1915' : (infected ? '#8E241A' : '#2E2A23');
        ctx.fillText(label, lx, ly);
      }
    }

    // 起点标记
    if (this.state.startRegion) {
      var sr = this.data.byId[this.state.startRegion];
      if (sr) {
        var sp = this.toScreen(sr.x, sr.y);
        var rr = this._nodeRadius(sr) + 11;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rr, 0, TAU);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(196,54,40,0.85)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  };

  root.MapRenderer = MapRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
