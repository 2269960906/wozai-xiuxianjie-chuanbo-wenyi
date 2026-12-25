// Canvas 2D 地图渲染：虚构世界、航线、地区节点
(function (root) {
  'use strict';

  var MAP_W = 1000;
  var MAP_H = 551;

  function hexToRgba(hex, alpha) {
    var h = hex.replace('#', '');
    var n = parseInt(h, 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function MapRenderer(canvas, data, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.data = data;
    this.callbacks = callbacks || {};
    this.cssW = 1;
    this.cssH = 1;
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.hoverId = null;
    this.selectedId = null;
    this.state = null;
    this.coarse = !!(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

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
  }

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
    var base = 4.5 + Math.sqrt(r.pop / 1e6) * 1.45;
    return Math.max(this.coarse ? 7 : 5.5, base * Math.max(this.scale, 0.55));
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

  MapRenderer.prototype.render = function () {
    var ctx = this.ctx;
    var w = this.cssW, h = this.cssH;
    var scale = this.scale;
    if (!ctx) return;

    // 绢底衬色（底图加载前/失败时兜底）
    ctx.fillStyle = '#EFE8D6';
    ctx.fillRect(0, 0, w, h);

    // 青绿山水底图：cover 铺满画布
    var bg = this._bg;
    if (bg && bg.complete && bg.naturalWidth > 0) {
      var s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
      var dw = bg.naturalWidth * s, dh = bg.naturalHeight * s;
      ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }

    if (!this.state) return;

    var stateById = {};
    for (var s = 0; s < this.state.regions.length; s++) stateById[this.state.regions[s].id] = this.state.regions[s];
    var groupColor = {};
    for (var g = 0; g < this.data.GROUPS.length; g++) groupColor[this.data.GROUPS[g].id] = this.data.GROUPS[g].color;

    // 航线
    var routes = this.data.ROUTES;
    for (var k = 0; k < routes.length; k++) {
      var route = routes[k];
      var ra = this.data.byId[route.a], rb = this.data.byId[route.b];
      if (!ra || !rb) continue;
      var p1 = this.toScreen(ra.x, ra.y), p2 = this.toScreen(rb.x, rb.y);
      var highlight = this.selectedId && (route.a === this.selectedId || route.b === this.selectedId);
      var sa = stateById[route.a], sb = stateById[route.b];
      var closed = false;
      if (sa && sb) {
        if (route.type === 'land') closed = !!(sa.closedLand || sb.closedLand);
        else if (route.type === 'air') closed = !!(sa.closedAir || sb.closedAir);
        else closed = !!(sa.closedSea || sb.closedSea);
      }
      ctx.save();
      ctx.beginPath();
      // 轻微弧线，避免与陆路重合
      if (route.type === 'air') {
        var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        var dx = p2.x - p1.x, dy = p2.y - p1.y;
        var bend = 0.16;
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(mx - dy * bend, my + dx * bend, p2.x, p2.y);
      } else if (route.type === 'sea') {
        var mx2 = (p1.x + p2.x) / 2, my2 = (p1.y + p2.y) / 2;
        var dx2 = p2.x - p1.x, dy2 = p2.y - p1.y;
        var bend2 = -0.14;
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(mx2 - dy2 * bend2, my2 + dx2 * bend2, p2.x, p2.y);
      } else {
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
      if (closed) {
        ctx.setLineDash([1, 5]);
        ctx.strokeStyle = highlight ? 'rgba(66,95,64,0.45)' : 'rgba(66,95,64,0.18)';
        ctx.lineWidth = 1;
      } else if (route.type === 'land') {
        ctx.setLineDash([]);
        ctx.strokeStyle = highlight ? 'rgba(126,98,36,0.85)' : 'rgba(126,98,36,0.25)';
        ctx.lineWidth = highlight ? 1.6 : 1;
      } else if (route.type === 'air') {
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = highlight ? 'rgba(78,147,166,0.9)' : 'rgba(78,147,166,0.22)';
        ctx.lineWidth = highlight ? 1.5 : 1;
      } else {
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = highlight ? 'rgba(95,138,92,0.9)' : 'rgba(95,138,92,0.22)';
        ctx.lineWidth = highlight ? 1.5 : 1;
      }
      ctx.stroke();
      ctx.restore();
    }

    // 地区节点
    var fontPx = Math.max(this.coarse ? 10 : 9, Math.min(12.5, 11.5 * scale + 3.4));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var drawnLabels = [];
    var order = this.data.REGIONS.slice().sort(function (a, b) { return b.pop - a.pop; });

    for (var n = 0; n < order.length; n++) {
      var reg = order[n];
      var st = stateById[reg.id];
      var pos = this.toScreen(reg.x, reg.y);
      var color = groupColor[reg.group] || '#7FA3AF';
      var rad = this._nodeRadius(reg);
      var selected = this.selectedId === reg.id;
      var hovered = this.hoverId === reg.id;
      var infected = st && st.I > 0;

      // 外光晕
      if (selected || hovered || infected) {
        var glowColor = infected ? 'rgba(168,75,54,0.25)' : hexToRgba(color, 0.22);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + (selected ? 7 : 4), 0, Math.PI * 2);
        ctx.fillStyle = glowColor;
        ctx.fill();
      }

      // 节点主体
      var grad = ctx.createRadialGradient(pos.x - rad * 0.3, pos.y - rad * 0.35, rad * 0.15, pos.x, pos.y, rad);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, color);
      grad.addColorStop(1, hexToRgba(color, 0.75));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = infected ? 2 : 1.2;
      ctx.strokeStyle = infected ? '#A84B36' : 'rgba(18,44,54,0.35)';
      ctx.stroke();

      // 防疫等级弧环：1 级 1/3 圈，满级整圈
      if (st && st.protectionLevel > 0) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (st.protectionLevel / 3));
        ctx.strokeStyle = 'rgba(95,138,92,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (selected) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#122C36';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // 标签（按人口优先级避让）
      var label = reg.name;
      ctx.font = '500 ' + fontPx.toFixed(1) + 'px "LXGW WenKai", "FangSong", "Microsoft YaHei", serif';
      var tw = ctx.measureText(label).width;
      var lx = pos.x, ly = pos.y + rad + 3;
      var box = { x: lx - tw / 2 - 3, y: ly - 1, w: tw + 6, h: fontPx + 4 };
      var overlap = false;
      for (var q = 0; q < drawnLabels.length; q++) {
        var o = drawnLabels[q];
        if (box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y) { overlap = true; break; }
      }
      if (!overlap || selected || hovered) {
        drawnLabels.push(box);
        ctx.fillStyle = 'rgba(247,243,232,0.85)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.fillStyle = selected ? '#122C36' : (infected ? '#8F3A28' : '#31424C');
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
        ctx.arc(sp.x, sp.y, rr, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(168,75,54,0.85)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  };

  root.MapRenderer = MapRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
