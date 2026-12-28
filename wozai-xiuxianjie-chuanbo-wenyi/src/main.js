// 界面与主循环：时间控制、选择地区、三系进化面板、数据刷新
(function () {
  'use strict';

  var DATA = window.WorldData;
  var UPG = window.UpgradeData;
  var BOON = window.BoonData;
  var META = window.MetaData;
  var SAVE_KEY = 'pandemic-web-autosave';
  var META_KEY = META.STORAGE_KEY;
  function loadMetaRecord() {
    try {
      var raw = window.localStorage.getItem(META.STORAGE_KEY);
      return META.sanitize(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return META.sanitize(null);
    }
  }
  function writeMeta() {
    try { window.localStorage.setItem(META_KEY, JSON.stringify(metaRecord)); } catch (e) { /* 本地存储不可用时忽略 */ }
  }
  var metaRecord = loadMetaRecord();
  var game = window.Engine.createGame({ seed: 20261224, difficulty: 'normal', meta: metaRecord });
  var state = game.state;
  var autoSavedAt = null;

  // 启动时尝试恢复本机自动存档（只接受进行中的对局，损坏或已结束的自动档直接丢弃）
  (function restoreAutosave() {
    var raw = readSaveRaw();
    if (!raw) return;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.state || parsed.state.status !== 'playing') {
        removeSaveRaw();
        return;
      }
      game.loadState(parsed);
      autoSavedAt = parsed.savedAt || '';
    } catch (e) {
      removeSaveRaw();
    }
  })();

  var canvas = document.getElementById('map');
  var dayEl = document.getElementById('dayNum');
  function uiDna(text) {
    return String(text == null ? '' : text).replace(/DNA/g, '进化点');
  }
  var statDna = document.getElementById('statDna');
  var statDnaSub = document.getElementById('statDnaSub');
  var statInfected = document.getElementById('statInfected');
  var statDead = document.getElementById('statDead');
  var statCure = document.getElementById('statCure');
  var speedBox = document.getElementById('speedBox');
  var infoPanel = document.getElementById('infoPanel');
  var legend = document.getElementById('legend');
  var openEvolveBtn = document.getElementById('openEvolve');
  var evolveBadge = document.getElementById('evolveBadge');
  var evolveModal = document.getElementById('evolveModal');
  var closeEvolveBtn = document.getElementById('closeEvolve');
  var modalDna = document.getElementById('modalDna');
  var treeBranchNav = document.getElementById('treeBranchNav');
  var upgradeTree = document.getElementById('upgradeTree');
  var upgradeWorld = document.getElementById('upgradeWorld');
  var upgradeEdges = document.getElementById('upgradeEdges');
  var upgradeNodes = document.getElementById('upgradeNodes');
  var upgradeDetail = document.getElementById('upgradeDetail');
  var evolveZoomIn = document.getElementById('evolveZoomIn');
  var evolveZoomOut = document.getElementById('evolveZoomOut');
  var evolveZoomReset = document.getElementById('evolveZoomReset');
  var evolveZoomRoot = document.getElementById('evolveZoomRoot');
  var alertTrack = document.getElementById('alertTrack');
  var alertVal = document.getElementById('alertVal');
  var alertBar = document.getElementById('alertBar');
  var alertMark = document.getElementById('alertMark');
  var alertSub = document.getElementById('alertSub');
  var cureTrack = document.getElementById('cureTrack');
  var cureVal = document.getElementById('cureVal');
  var cureBar = document.getElementById('cureBar');
  var cureSub = document.getElementById('cureSub');
  var newsBadge = document.getElementById('newsBadge');
  var newsDay = document.getElementById('newsDay');
  var newsText = document.getElementById('newsText');
  var eventToast = document.getElementById('eventToast');
  var eventToastTag = document.getElementById('eventToastTag');
  var eventToastDay = document.getElementById('eventToastDay');
  var eventToastTitle = document.getElementById('eventToastTitle');
  var eventToastText = document.getElementById('eventToastText');
  var endingModal = document.getElementById('endingModal');
  var endingArt = document.getElementById('endingArt');
  var endingLabel = document.getElementById('endingLabel');
  var endingTitle = document.getElementById('endingTitle');
  var endingText = document.getElementById('endingText');
  var endingStats = document.getElementById('endingStats');
  var endingNote = document.getElementById('endingNote');
  var restartBtn = document.getElementById('restartBtn');
  var openHelpBtn = document.getElementById('openHelp');
  var openSaveBtn = document.getElementById('openSave');
  var openIntelBtn = document.getElementById('openIntel');
  var intelModal = document.getElementById('intelModal');
  var closeIntelBtn = document.getElementById('closeIntel');
  var intelStatus = document.getElementById('intelStatus');
  var trendLegend = document.getElementById('trendLegend');
  var trendCanvas = document.getElementById('trendCanvas');
  var trendNote = document.getElementById('trendNote');
  var intelFilter = document.getElementById('intelFilter');
  var intelSort = document.getElementById('intelSort');
  var intelRegionList = document.getElementById('intelRegionList');
  var mapWrapEl = document.getElementById('mapWrap');
  var tutLayer = document.getElementById('tutLayer');
  var tutMask = document.getElementById('tutMask');
  var tutCard = document.getElementById('tutCard');
  var tutStep = document.getElementById('tutStep');
  var tutTitle = document.getElementById('tutTitle');
  var tutText = document.getElementById('tutText');
  var tutSkipBtn = document.getElementById('tutSkipBtn');
  var tutNextBtn = document.getElementById('tutNextBtn');
  var mapHint = document.getElementById('mapHint');
  var pathogenChip = document.getElementById('pathogenChip');
  var saveModal = document.getElementById('saveModal');
  var closeSaveBtn = document.getElementById('closeSave');
  var pathogenInput = document.getElementById('pathogenInput');
  var applyNameBtn = document.getElementById('applyNameBtn');
  var autosaveInfo = document.getElementById('autosaveInfo');
  var saveNowBtn = document.getElementById('saveNowBtn');
  var exportBtn = document.getElementById('exportBtn');
  var importFile = document.getElementById('importFile');
  var newGameBtn = document.getElementById('newGameBtn');
  var saveText = document.getElementById('saveText');
  var importTextBtn = document.getElementById('importTextBtn');
  var saveMsgEl = document.getElementById('saveMsg');
  var helpModal = document.getElementById('helpModal');
  var closeHelpBtn = document.getElementById('closeHelp');

  // ---- §5.8A3 修士境界与天象异象 ----
  var openCultivatorsBtn = document.getElementById('openCultivators');
  var cultivatorsModal = document.getElementById('cultivatorsModal');
  var closeCultivatorsBtn = document.getElementById('closeCultivators');
  var cultivatorsTopEl = document.getElementById('cultivatorsTop');
  var cultivatorsBody = document.getElementById('cultivatorsBody');
  var omenLayer = document.getElementById('omenLayer');
  var omenTitleEl = document.getElementById('omenTitle');
  var omenRegionEl = document.getElementById('omenRegion');

  // ---- §5.8C 机缘 / §5.8A2 灵气 ----
  var openBoonsBtn = document.getElementById('openBoons');
  var boonBadge = document.getElementById('boonBadge');
  var boonLayer = document.getElementById('boonLayer');
  var boonKicker = document.getElementById('boonKicker');
  var boonTitle = document.getElementById('boonTitle');
  var boonSub = document.getElementById('boonSub');
  var boonCards = document.getElementById('boonCards');
  var boonWaiveLeft = document.getElementById('boonWaiveLeft');
  var boonStashCount = document.getElementById('boonStashCount');
  var boonStashBtn = document.getElementById('boonStashBtn');
  var boonWaiveBtn = document.getElementById('boonWaiveBtn');
  var boonBackBtn = document.getElementById('boonBackBtn');
  var boonLaterBtn = document.getElementById('boonLaterBtn');
  var boonToast = document.getElementById('boonToast');
  var boonToastText = document.getElementById('boonToastText');
  var boonHint = document.getElementById('boonHint');
  var boonsModal = document.getElementById('boonsModal');
  var closeBoonsBtn = document.getElementById('closeBoons');
  var boonsStatus = document.getElementById('boonsStatus');
  var boonsBody = document.getElementById('boonsBody');
  var endingQi = document.getElementById('endingQi');

  // ---- 两界（天庭 / 地府）界面挂点 ----
  var realmMapCanvas = document.getElementById('realmMap');
  var realmMech = document.getElementById('realmMech');
  var realmBanner = document.getElementById('realmBanner');
  var lblInf = document.getElementById('lblInf');
  var lblDead = document.getElementById('lblDead');
  var lblCure = document.getElementById('lblCure');
  var lblAlert = document.getElementById('lblAlert');
  var lblCureTrack = document.getElementById('lblCureTrack');

  // ---- §5.8B 三界抉择 ----
  var realmLayer = document.getElementById('realmLayer');
  var realmHead = document.getElementById('realmHead');
  var realmChoices = document.getElementById('realmChoices');
  var realmRestartBtn = document.getElementById('realmRestartBtn');
  var realmMenuBtn = document.getElementById('realmMenuBtn');
  var realmFoot = document.getElementById('realmFoot');
  var REALM_FOCUS = { heaven: 'heaven', underworld: 'underworld', mortal_end: 'mortal' };
  var realmConfirmTimer = null;

  function isRealmPhase() {
    return state.phase === 'heaven' || state.phase === 'underworld';
  }

  function disarmRealmConfirm() {
    if (realmConfirmTimer) { clearTimeout(realmConfirmTimer); realmConfirmTimer = null; }
    delete realmLayer.dataset.confirm;
    if (!realmChoices) return;
    var armed = realmChoices.querySelectorAll('.realm-option.arming');
    for (var k = 0; k < armed.length; k++) armed[k].classList.remove('arming');
  }

  function setRealmFocus(realm) {
    if (state.phase !== 'choice') return;
    var focus = REALM_FOCUS[realm] || 'none';
    realmLayer.dataset.focus = focus;
    if (focus === 'heaven' || focus === 'underworld') disarmRealmConfirm();
  }

  function syncRealmLayer() {
    var show = state.status === 'playing' && state.phase === 'choice';
    if (!show) {
      realmLayer.hidden = true;
      delete realmLayer.dataset.focus;
      delete realmLayer.dataset.chosen;
      disarmRealmConfirm();
      return;
    }
    realmLayer.hidden = false;
    delete realmLayer.dataset.chosen;
    realmLayer.dataset.focus = 'none';
    disarmRealmConfirm();
    realmHead.hidden = false;
    realmChoices.hidden = false;
    realmFoot.hidden = false;
  }

  function pickRealm(realm) {
    if (state.phase !== 'choice') return;
    disarmRealmConfirm();
    if (!game.chooseRealm(realm)) return;
    FX.sfx('realmChoice');
    setSpeed(0);
    selectedId = null;
    renderer.setSelected(null);
    realmView.selectedId = null;
    realmView.hoverId = null;
    realmView.lastDraw = 0;
    if (realmMapCanvas) realmMapCanvas.style.cursor = 'default';
    realmLayer.hidden = true;
    delete realmLayer.dataset.focus;
    delete realmLayer.dataset.chosen;
    writeAutosave();
    updateStats();
    updateTracker();
    updateNews();
    renderInfoPanel();
    syncRealmLayer();
    if (state.status !== 'playing') {
      clearAutosave();
      showEnding();
      return;
    }
    if (isRealmPhase()) {
      renderRealm();
      setSpeed(1);
    }
  }

  function activateRealmOption(btn, realm) {
    if (state.phase !== 'choice') return;
    if (realm === 'mortal_end') {
      if (realmLayer.dataset.confirm === realm) { pickRealm(realm); return; }
      disarmRealmConfirm();
      realmLayer.dataset.confirm = realm;
      btn.classList.add('arming');
      setRealmFocus(realm);
      realmConfirmTimer = setTimeout(disarmRealmConfirm, 3600);
      return;
    }
    pickRealm(realm);
  }

  (function bindRealmLayer() {
    var opts = realmChoices.querySelectorAll('.realm-option');
    for (var i = 0; i < opts.length; i++) {
      (function (btn) {
        var realm = btn.getAttribute('data-realm');
        btn.addEventListener('pointerenter', function () { setRealmFocus(realm); });
        btn.addEventListener('pointerleave', function () {
          if (realmLayer.dataset.focus === REALM_FOCUS[realm]) setRealmFocus('none');
        });
        btn.addEventListener('focus', function () { setRealmFocus(realm); });
        btn.addEventListener('blur', function () {
          if (realmLayer.dataset.focus === REALM_FOCUS[realm]) setRealmFocus('none');
        });
        btn.addEventListener('click', function () { activateRealmOption(btn, realm); });
      })(opts[i]);
    }
    realmRestartBtn.addEventListener('click', function () { startNewGame(); });
    realmMenuBtn.addEventListener('click', function () { showMenuScreen(menuScreen); });
  })();

  var CLIMATE_LABEL = { cold: '寒冷', hot: '炎热', arid: '干旱', humid: '潮湿', temperate: '温带' };
  var BRANCH_COLORS = { spread: '#5E7F5A', symptom: '#C43628', ability: '#2E9BE6' };
  alertMark.style.left = window.Engine.constants.CURE_START_AWARENESS + '%';

  var selectedId = null;
  var speed = 0; // 0 暂停，1/2/3 倍速
  var daysPerSecondAt1x = 2;
  var accumulator = 0;
  var lastTs = 0;
  var selectedUpgradeId = null;
  var prevSpeedBeforeModal = 0;
  var modalPausedTime = false;
  var justBoughtId = null;
  var lastNewsKey = '';
  var lastEventKey = '';
  var toastTimer = null;
  var endingShown = false;
  var newGameArmed = false;
  var newGameTimer = null;
  var omenTimer = null;
  var omenPrevSpeed = 0;
  var omenQueue = [];
  var lastOmenCount = state.omens.length;
  var OMEN_DURATION = 3600;
  var OMEN_DURATIONS = { 4: 3600, 5: 3900, 6: 4200, 7: 4500, 8: 4800, 9: 5200, 10: 5600 };
  var NEWS_IDLE_TEXT = newsText.textContent;

  var groupById = {};
  for (var i = 0; i < DATA.GROUPS.length; i++) groupById[DATA.GROUPS[i].id] = DATA.GROUPS[i];

  DATA.GROUPS.forEach(function (g) {
    var item = document.createElement('span');
    item.innerHTML = '<i style="background:' + g.color + '"></i>' + g.name;
    legend.appendChild(item);
  });

  var renderer = new window.MapRenderer(canvas, DATA, {
    onSelect: function (id) {
      selectedId = id;
      renderer.setSelected(id);
      renderInfoPanel();
      FX.sfx('select');
    }
  });
  renderer.setState(state);

  // ---- 两界（天庭九重天 / 地府十殿）渲染与机制 UI ----
  var REALM_MAP_W = 1000;
  var REALM_MAP_H = 1000 * 1024 / 1792;
  var realmCoarse = false;
  try { realmCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { realmCoarse = false; }
  var realmView = {
    ctx: null,
    cssW: 0,
    cssH: 0,
    scale: 1,
    offX: 0,
    offY: 0,
    selectedId: null,
    hoverId: null,
    bg: {},
    lastDraw: 0,
    legendIsRealm: false,
    mortalLegendHtml: legend ? legend.innerHTML : ''
  };

  function realmNodeList(info) {
    if (!info) return [];
    return info.realm === 'heaven' ? info.palaces : info.nodes;
  }

  function findRealmEntry(info, id) {
    if (!info || !id) return null;
    var list = realmNodeList(info);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function countTrue(arr) {
    var n = 0;
    for (var i = 0; i < arr.length; i++) if (arr[i]) n++;
    return n;
  }

  function ensureRealmBg(realm) {
    if (realmView.bg[realm]) return;
    var img = new Image();
    img.onload = function () { renderRealm(); };
    img.src = realm === 'heaven' ? 'assets/heaven-map.jpg' : 'assets/underworld-map.jpg';
    realmView.bg[realm] = img;
  }

  function realmToScreen(x, y) {
    return { x: realmView.offX + x * realmView.scale, y: realmView.offY + y * realmView.scale };
  }

  function realmResize() {
    if (!realmMapCanvas || !isRealmPhase()) return;
    var host = realmMapCanvas.parentElement || realmMapCanvas;
    var rect = host.getBoundingClientRect();
    var boxW = host.clientWidth || Math.floor(rect.width);
    var boxH = host.clientHeight || Math.floor(rect.height);
    if (boxW < 2 || boxH < 2) return;
    var w = Math.max(160, Math.floor(boxW));
    var h = Math.max(140, Math.floor(boxH));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    realmView.cssW = w;
    realmView.cssH = h;
    realmMapCanvas.width = Math.floor(w * dpr);
    realmMapCanvas.height = Math.floor(h * dpr);
    realmMapCanvas.style.width = w + 'px';
    realmMapCanvas.style.height = h + 'px';
    var ctx = realmMapCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    realmView.ctx = ctx;
    var pad = 10;
    realmView.scale = Math.min((w - pad * 2) / REALM_MAP_W, (h - pad * 2) / REALM_MAP_H);
    realmView.offX = (w - REALM_MAP_W * realmView.scale) / 2;
    realmView.offY = (h - REALM_MAP_H * realmView.scale) / 2;
    renderRealm();
  }

  function realmNodeRadius(node) {
    var base = 7.4 + Math.sqrt(Math.max(0, node.pop || 0) / 9000) * 2.4;
    if (node.kind === 'hall') base += 0.8;
    if (node.daluo) base += 1.2;
    return Math.max(realmCoarse ? 9 : 8, base * Math.max(realmView.scale, 0.62) + 0.4);
  }

  function realmHitTest(clientX, clientY, isTouch) {
    if (!isRealmPhase()) return null;
    var rect = realmMapCanvas.getBoundingClientRect();
    var px = clientX - rect.left;
    var py = clientY - rect.top;
    var list = realmNodeList(game.getRealmInfo());
    var touch = !!(isTouch || realmCoarse);
    var extra = touch ? 14 : 6;
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < list.length; i++) {
      var s = realmToScreen(list[i].x, list[i].y);
      var dx = px - s.x;
      var dy = py - s.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var hitR = realmNodeRadius(list[i]) + extra;
      if (touch && hitR < 22) hitR = 22;
      if (d <= hitR && d < bestDist) { best = list[i].id; bestDist = d; }
    }
    return best;
  }

  function selectRealmNode(id) {
    realmView.selectedId = id || null;
    renderInfoPanel();
    renderRealm();
    if (id) FX.sfx('select');
  }

  if (realmMapCanvas) {
    realmMapCanvas.addEventListener('pointermove', function (e) {
      if (!isRealmPhase()) return;
      var hit = realmHitTest(e.clientX, e.clientY, e.pointerType === 'touch');
      if (hit !== realmView.hoverId) {
        realmView.hoverId = hit;
        realmMapCanvas.style.cursor = hit ? 'pointer' : 'default';
        renderRealm();
      }
    });
    realmMapCanvas.addEventListener('pointerleave', function () {
      if (realmView.hoverId) {
        realmView.hoverId = null;
        realmMapCanvas.style.cursor = 'default';
        renderRealm();
      }
    });
    realmMapCanvas.addEventListener('click', function (e) {
      if (!isRealmPhase()) return;
      selectRealmNode(realmHitTest(e.clientX, e.clientY, e.pointerType === 'touch'));
    });
  }
  window.addEventListener('resize', function () { if (isRealmPhase()) realmResize(); });
  if (window.ResizeObserver && realmMapCanvas && realmMapCanvas.parentElement) {
    var realmRO = new ResizeObserver(function () { if (isRealmPhase()) realmResize(); });
    realmRO.observe(realmMapCanvas.parentElement);
  }

  function realmGlyphFont(px) {
    return '700 ' + px.toFixed(1) + 'px "LXGW WenKai", "Ma Shan Zheng", "FangSong", "STSong", serif';
  }

  function realmLabelFont(px) {
    return '500 ' + px.toFixed(1) + 'px "LXGW WenKai", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  }

  function drawSealMark(ctx, x, y, ch, bg, fg, size) {
    var s = size || 13;
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.strokeStyle = 'rgba(251,246,232,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - s / 2 + 1, y - s / 2 + 1, s - 2, s - 2);
    ctx.fillStyle = fg;
    ctx.font = '700 ' + (s - 5) + 'px "LXGW WenKai", "FangSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, x, y + 0.5);
    ctx.restore();
  }

  function drawRealmRoutes(ctx, info) {
    var realm = info.realm;
    var routes = realm === 'heaven' ? DATA.HEAVEN_ROUTES : DATA.UNDERWORLD_ROUTES;
    var byId = realm === 'heaven' ? DATA.HEAVEN_BY_ID : DATA.UNDERWORLD_BY_ID;
    var sel = realmView.selectedId;
    var hover = realmView.hoverId;
    for (var i = 0; i < routes.length; i++) {
      var rt = routes[i];
      var a = byId[rt.a];
      var b = byId[rt.b];
      if (!a || !b) continue;
      var sa = realmToScreen(a.x, a.y);
      var sb = realmToScreen(b.x, b.y);
      var mx = (sa.x + sb.x) / 2;
      var my = (sa.y + sb.y) / 2;
      var hot = sel && (rt.a === sel || rt.b === sel);
      var warm = hover && (rt.a === hover || rt.b === hover);
      ctx.save();
      ctx.lineCap = 'round';
      if (realm === 'heaven') {
        if (rt.type === 'cloud') {
          ctx.strokeStyle = hot || warm ? 'rgba(46,155,230,0.95)' : 'rgba(46,155,230,0.5)';
          ctx.lineWidth = hot || warm ? 1.9 : 1.2;
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
        } else if (info.gates[rt.gate - 1]) {
          ctx.strokeStyle = hot || warm ? 'rgba(46,155,230,1)' : 'rgba(46,155,230,0.85)';
          ctx.lineWidth = hot || warm ? 2.6 : 1.8;
          ctx.shadowColor = 'rgba(46,155,230,0.65)';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          ctx.shadowBlur = 0;
          drawSealMark(ctx, mx, my, '启', '#C43628', '#FBF6E8', 12);
        } else {
          ctx.strokeStyle = 'rgba(90,83,71,0.45)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else if (rt.type === 'path') {
        ctx.strokeStyle = hot || warm ? 'rgba(232,220,196,0.75)' : 'rgba(214,200,172,0.36)';
        ctx.lineWidth = hot || warm ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
        ctx.stroke();
      } else if (rt.type === 'door') {
        if (info.doors[rt.door - 1]) {
          ctx.strokeStyle = hot || warm ? 'rgba(214,82,64,0.98)' : 'rgba(196,54,40,0.9)';
          ctx.lineWidth = hot || warm ? 2.5 : 1.9;
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          drawSealMark(ctx, mx, my, '渡', '#C43628', '#FBF6E8', 12);
        } else {
          ctx.strokeStyle = 'rgba(120,108,90,0.5)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(120,108,90,0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mx - 3.5, my - 3.5);
          ctx.lineTo(mx + 3.5, my + 3.5);
          ctx.moveTo(mx + 3.5, my - 3.5);
          ctx.lineTo(mx - 3.5, my + 3.5);
          ctx.stroke();
        }
      } else if (rt.type === 'backdoor') {
        if (info.backdoor) {
          ctx.strokeStyle = hot || warm ? 'rgba(214,82,64,0.95)' : 'rgba(196,54,40,0.82)';
          ctx.lineWidth = hot || warm ? 2.2 : 1.6;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          ctx.setLineDash([]);
          drawSealMark(ctx, mx, my, '后', '#8E241A', '#FBF6E8', 12);
        } else {
          ctx.strokeStyle = 'rgba(120,108,90,0.32)';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sb.x, sb.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    }
  }

  function drawRealmNodes(ctx, info, ts) {
    var realm = info.realm;
    var list = realmNodeList(info);
    var sel = realmView.selectedId;
    var hover = realmView.hoverId;
    var time = ts || 0;
    var layerThunder = realm === 'heaven' && info.thunder.daysLeft > 0 ? info.thunder.layer : 0;
    var strikeTarget = realm === 'underworld' && info.strike.daysLeft > 0 ? info.strike.node : null;
    for (var i = 0; i < list.length; i++) {
      var node = list[i];
      var s = realmToScreen(node.x, node.y);
      var rad = realmNodeRadius(node);
      var infected = node.I > 0.5 || node.ratio > 0.001;
      var ever = !!node.ever;
      var lockedDaluo = realm === 'heaven' && !!node.daluo && !info.daosway;
      var isSel = node.id === sel;
      var isHover = node.id === hover;
      if (isSel || isHover) {
        ctx.save();
        ctx.strokeStyle = isSel ? 'rgba(196,54,40,0.85)' : 'rgba(196,54,40,0.45)';
        ctx.lineWidth = isSel ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad + (isSel ? 5.5 : 4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // 节点形体（§9.2）：天庭十六宫=方印（朱砂印泥白文，大罗双廓）；地府十殿=大殿方印+洇朱光晕，地标=圆墉（纸底墨廓，莲花池天青）
      var squareNode = realm === 'heaven' || node.kind === 'hall';
      ctx.save();
      var glyphColor = '#2E2A23';
      var strokeColor = '#5B5548';
      var strokeW = 1.7;
      if (lockedDaluo) { strokeColor = '#B08D3C'; strokeW = 1.8; }
      else if (realm === 'underworld' && node.azure) { strokeColor = '#2E9BE6'; strokeW = 2.1; }
      else if (realm === 'heaven' && node.daluo) { strokeColor = '#C43628'; strokeW = 2.3; }
      else if (infected) { strokeColor = '#C43628'; strokeW = 2.1; }
      else if (ever) { strokeColor = '#9A4A3A'; strokeW = 1.9; }
      else if (realm === 'underworld' && node.kind === 'hall') { strokeColor = '#8A6E2C'; strokeW = 1.8; }
      var grad;
      if (squareNode && infected) {
        grad = ctx.createLinearGradient(s.x, s.y - rad, s.x, s.y + rad);
        grad.addColorStop(0, '#CD4A38');
        grad.addColorStop(1, '#A82C1E');
        glyphColor = '#FBF6E8';
        strokeColor = '#571309';
        strokeW = 1.5;
        ctx.shadowColor = realm === 'underworld' ? 'rgba(196,54,40,0.75)' : 'rgba(196,54,40,0.5)';
        ctx.shadowBlur = realm === 'underworld' ? 10 : 7;
      } else {
        if (lockedDaluo) grad = null;
        else if (infected) glyphColor = '#8E241A';
        else if (realm === 'underworld' && node.azure) glyphColor = '#1F5F91';
        if (squareNode) {
          grad = ctx.createLinearGradient(s.x, s.y - rad, s.x, s.y + rad);
          if (lockedDaluo) { grad.addColorStop(0, '#FDFBF4'); grad.addColorStop(1, '#F3EDDC'); }
          else if (realm === 'underworld' && !infected) {
            grad.addColorStop(0, '#EFE7D4');
            grad.addColorStop(1, '#DDD1B6');
            if (!ever) glyphColor = '#3D382E';
          } else { grad.addColorStop(0, '#FDFAF2'); grad.addColorStop(1, '#ECE3CD'); }
        } else {
          grad = ctx.createRadialGradient(s.x - rad * 0.35, s.y - rad * 0.4, rad * 0.2, s.x, s.y, rad * 1.08);
          if (lockedDaluo) { grad.addColorStop(0, '#FDFBF4'); grad.addColorStop(1, '#EFE9D9'); }
          else if (infected) { grad.addColorStop(0, '#FDF3EC'); grad.addColorStop(1, '#EFD5C9'); }
          else if (realm === 'underworld' && node.azure) { grad.addColorStop(0, '#F4FAFE'); grad.addColorStop(1, '#D5EAF7'); }
          else { grad.addColorStop(0, '#FDFAF2'); grad.addColorStop(1, '#ECE3CD'); }
        }
      }
      if (squareNode) {
        var half = rad * 0.92;
        var rx = Math.min(3.5, half * 0.28);
        if (lockedDaluo) ctx.setLineDash([3, 3]);
        if (grad) ctx.fillStyle = grad;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(s.x - half, s.y - half, half * 2, half * 2, rx);
        else ctx.rect(s.x - half, s.y - half, half * 2, half * 2);
        if (grad) ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW;
        ctx.stroke();
        ctx.setLineDash([]);
        if (realm === 'heaven' && node.daluo) {
          ctx.strokeStyle = lockedDaluo ? 'rgba(176,141,60,0.8)' : 'rgba(196,54,40,0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(s.x - half - 3.4, s.y - half - 3.4, (half + 3.4) * 2, (half + 3.4) * 2, rx + 1.4);
          else ctx.rect(s.x - half - 3.4, s.y - half - 3.4, (half + 3.4) * 2, (half + 3.4) * 2);
          ctx.stroke();
        }
      } else {
        if (grad) ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
        if (grad) ctx.fill();
        if (lockedDaluo) ctx.setLineDash([3, 3]);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = lockedDaluo ? '#8C8678' : glyphColor;
      ctx.font = realmGlyphFont(Math.max(9.5, rad * (squareNode ? 1.06 : 1.02)));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.glyph || String(node.name || '').charAt(0), s.x, s.y + 0.5);
      ctx.restore();

      if (realm === 'heaven') {
        if (node.eye) {
          var eyeHot = node.ratio >= 0.20;
          ctx.save();
          ctx.strokeStyle = eyeHot ? '#C43628' : 'rgba(176,141,60,0.92)';
          ctx.lineWidth = eyeHot ? 2 : 1.4;
          ctx.setLineDash([2.5, 2.5]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 3.6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (node.thunder) {
          ctx.save();
          ctx.fillStyle = '#2E9BE6';
          ctx.beginPath();
          ctx.arc(s.x + rad * 0.82, s.y - rad * 0.82, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (node.daluo && info.daosway) {
          ctx.save();
          ctx.strokeStyle = 'rgba(46,155,230,0.95)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 4.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (layerThunder && node.layer === layerThunder) {
          ctx.save();
          ctx.strokeStyle = '#2E9BE6';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 6.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (var k = 0; k < 4; k++) {
            var ang = Math.PI / 4 + k * Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(s.x + Math.cos(ang) * (rad + 6.5), s.y + Math.sin(ang) * (rad + 6.5));
            ctx.lineTo(s.x + Math.cos(ang) * (rad + 10.5), s.y + Math.sin(ang) * (rad + 10.5));
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        if (ever) {
          ctx.save();
          ctx.fillStyle = '#C43628';
          ctx.beginPath();
          ctx.arc(s.x + rad * 0.76, s.y - rad * 0.76, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (node.azure) {
          ctx.save();
          ctx.strokeStyle = 'rgba(46,155,230,0.9)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (node.dizang) {
          ctx.save();
          ctx.fillStyle = '#2E9BE6';
          ctx.beginPath();
          ctx.arc(s.x + rad * 0.76, s.y - rad * 0.76, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (strikeTarget === node.id) {
          var angBase = time / 520;
          ctx.save();
          ctx.strokeStyle = 'rgba(46,155,230,0.9)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 6.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#2E9BE6';
          for (var q = 0; q < 2; q++) {
            var qa = angBase + q * Math.PI;
            ctx.beginPath();
            ctx.arc(s.x + Math.cos(qa) * (rad + 6.5), s.y + Math.sin(qa) * (rad + 6.5), 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        if (info.reorder && node.id === 'lunhui') {
          ctx.save();
          ctx.strokeStyle = 'rgba(46,155,230,0.9)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.lineDashOffset = -(time / 90) % 9;
          ctx.beginPath();
          ctx.arc(s.x, s.y, rad + 6.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawRealmLabels(ctx, info) {
    var realm = info.realm;
    var list = realmNodeList(info).slice();
    var sel = realmView.selectedId;
    var hover = realmView.hoverId;
    var fontPx = Math.max(realmCoarse ? 10 : 9.5, Math.min(13, 10 + realmView.scale * 2.6));
    var placed = [];
    list.sort(function (a, b) {
      var pa = (a.id === sel ? 1e9 : 0) + (a.id === hover ? 5e8 : 0) + (a.pop || 0);
      var pb = (b.id === sel ? 1e9 : 0) + (b.id === hover ? 5e8 : 0) + (b.pop || 0);
      return pb - pa;
    });
    ctx.save();
    ctx.font = realmLabelFont(fontPx);
    ctx.textBaseline = 'middle';
    for (var i = 0; i < list.length; i++) {
      var node = list[i];
      var s = realmToScreen(node.x, node.y);
      var rad = realmNodeRadius(node);
      var text = realm === 'heaven' ? node.name : (node.short || node.name);
      var tw = ctx.measureText(text).width;
      var padX = 4;
      var boxW = tw + padX * 2;
      var boxH = fontPx + 4;
      var bx, by;
      if (node.labelPos === 'left') {
        bx = s.x - rad - 5 - boxW;
        by = s.y - boxH / 2;
      } else {
        bx = s.x - boxW / 2;
        by = s.y + rad + 3.5;
      }
      if (bx < 2) bx = 2;
      if (bx + boxW > realmView.cssW - 2) bx = realmView.cssW - 2 - boxW;
      if (by < 2) by = 2;
      var priority = node.id === sel || node.id === hover;
      var overlap = false;
      for (var p = 0; p < placed.length; p++) {
        var r = placed[p];
        if (bx < r.x + r.w && bx + boxW > r.x && by < r.y + r.h && by + boxH > r.y) { overlap = true; break; }
      }
      if (overlap && !priority) continue;
      placed.push({ x: bx, y: by, w: boxW, h: boxH });
      var infected = node.I > 0.5 || node.ratio > 0.001;
      ctx.fillStyle = priority ? 'rgba(251,246,232,0.97)' : 'rgba(245,239,224,0.88)';
      ctx.fillRect(bx, by, boxW, boxH);
      if (priority) {
        ctx.strokeStyle = 'rgba(196,54,40,0.75)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
      }
      ctx.fillStyle = infected ? '#8E241A' : '#1C1915';
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + padX, by + boxH / 2 + 0.5);
    }
    ctx.restore();
  }

  function drawRealmCallouts(ctx, info) {
    var realm = info.realm;
    var list = realmNodeList(info);
    var fontPx = 10.5;
    ctx.save();
    ctx.font = realmLabelFont(fontPx);
    ctx.textBaseline = 'middle';
    function callout(node, text, color, bg) {
      if (!node) return;
      var s = realmToScreen(node.x, node.y);
      var rad = realmNodeRadius(node);
      var tw = ctx.measureText(text).width;
      var w = tw + 10;
      var h = fontPx + 6;
      var x = s.x - w / 2;
      var y = s.y - rad - 6 - h;
      if (y < 4) y = s.y + rad + 18;
      if (x < 2) x = 2;
      if (x + w > realmView.cssW - 2) x = realmView.cssW - 2 - w;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
    }
    if (realm === 'heaven' && info.thunder.daysLeft > 0) {
      var target = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].layer === info.thunder.layer && (!target || list[i].y < target.y)) target = list[i];
      }
      callout(target, '天雷 ' + info.thunder.daysLeft + ' 日', '#1F5F91', 'rgba(226,241,252,0.96)');
    }
    if (realm === 'underworld' && info.strike.daysLeft > 0 && info.strike.node) {
      var sn = findRealmEntry(info, info.strike.node);
      callout(sn, '缉疫 ' + info.strike.daysLeft + ' 日', '#1F5F91', 'rgba(226,241,252,0.96)');
    }
    ctx.restore();
  }

  function renderRealm(ts) {
    if (!isRealmPhase()) return;
    var ctx = realmView.ctx;
    if (!ctx) {
      if (realmMapCanvas && !realmMapCanvas.hidden) realmResize();
      ctx = realmView.ctx;
      if (!ctx) return;
    }
    var info = game.getRealmInfo();
    if (!info) return;
    var realm = info.realm;
    if (realmView.selectedId && !findRealmEntry(info, realmView.selectedId)) realmView.selectedId = null;
    var w = realmView.cssW;
    var h = realmView.cssH;
    var scale = realmView.scale;
    ensureRealmBg(realm);
    ctx.save();
    ctx.fillStyle = realm === 'heaven' ? '#EFE8D8' : '#171410';
    ctx.fillRect(0, 0, w, h);
    var bg = realmView.bg[realm];
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, realmView.offX, realmView.offY, REALM_MAP_W * scale, REALM_MAP_H * scale);
    } else {
      ctx.fillStyle = realm === 'heaven' ? 'rgba(70,62,50,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(realmView.offX, realmView.offY, REALM_MAP_W * scale, REALM_MAP_H * scale);
    }
    drawRealmRoutes(ctx, info);
    drawRealmNodes(ctx, info, ts);
    drawRealmLabels(ctx, info);
    drawRealmCallouts(ctx, info);
    ctx.restore();
  }

  var REALM_LEGEND = {
    heaven: '<span><i style="background:#1F6FA8"></i>天门云桥</span><span><i style="background:#C43628"></i>染疫宫阙</span><span><i style="background:#B08D3C"></i>阵眼宫</span><span><i style="background:#2E9BE6"></i>天雷</span>',
    underworld: '<span><i style="background:#C43628"></i>染疫殿宇</span><span><i style="background:#1F6FA8"></i>莲花池</span><span><i style="background:#8A6E2C"></i>殿门</span><span><i style="background:#8C8678"></i>冥途</span>'
  };

  function syncRealmUi() {
    var inRealm = isRealmPhase() && state.status === 'playing';
    var realm = inRealm ? state.phase : '';
    if (!inRealm) {
      if (realmMapCanvas) {
        realmMapCanvas.hidden = true;
        realmMapCanvas.style.display = 'none';
      }
      if (canvas) canvas.style.display = '';
      if (realmMech) {
        realmMech.hidden = true;
        realmMech.innerHTML = '';
      }
      if (realmBanner) {
        realmBanner.hidden = true;
        realmBanner.textContent = '';
      }
      if (legend && realmView.legendIsRealm) {
        legend.innerHTML = realmView.mortalLegendHtml;
        realmView.legendIsRealm = false;
      }
      if (lblInf) lblInf.textContent = '感染';
      if (lblDead) lblDead.textContent = '死亡';
      if (lblCure) lblCure.textContent = '解药';
      if (lblAlert) lblAlert.textContent = '全球警觉';
      if (lblCureTrack) lblCureTrack.textContent = '联合解药';
      if (openCultivatorsBtn) {
        var baseLabel = openCultivatorsBtn.getAttribute('data-base-label');
        openCultivatorsBtn.textContent = baseLabel || '修士';
        openCultivatorsBtn.title = '修士境界（C）';
      }
      return;
    }
    if (realmMapCanvas) {
      if (realmMapCanvas.hidden || realmMapCanvas.style.display === 'none') {
        realmMapCanvas.hidden = false;
        realmMapCanvas.style.display = 'block';
        realmResize();
      }
    }
    if (canvas) canvas.style.display = 'none';
    if (realmMech) realmMech.hidden = false;
    if (legend && !realmView.legendIsRealm) {
      legend.innerHTML = REALM_LEGEND[realm] || '';
      realmView.legendIsRealm = true;
    }
    if (lblInf) lblInf.textContent = realm === 'heaven' ? '染疫仙神' : '染疫鬼众';
    if (lblDead) lblDead.textContent = '病亡';
    if (lblCure) lblCure.textContent = realm === 'heaven' ? '净世' : '度化';
    if (lblAlert) lblAlert.textContent = realm === 'heaven' ? '全庭染疫' : '全府染疫';
    if (lblCureTrack) lblCureTrack.textContent = realm === 'heaven' ? '周天净世' : '莲花池度化';
    if (openCultivatorsBtn) {
      if (!openCultivatorsBtn.getAttribute('data-base-label')) {
        openCultivatorsBtn.setAttribute('data-base-label', openCultivatorsBtn.textContent);
      }
      openCultivatorsBtn.textContent = realm === 'heaven' ? '仙谱' : '鬼簿';
      openCultivatorsBtn.title = (realm === 'heaven' ? '仙谱' : '鬼簿') + '（C）';
    }
  }

  function updateRealmMech(info) {
    if (!realmMech) return;
    if (!info) {
      realmMech.innerHTML = '';
      if (realmBanner) realmBanner.hidden = true;
      return;
    }
    var html = '';
    if (info.realm === 'heaven') {
      var starCount = 10;
      var litStars = Math.floor(info.purge / 10);
      var stars = '<span class="rm-stars" aria-hidden="true">';
      for (var s = 0; s < starCount; s++) stars += '<span class="rm-star' + (s < litStars ? ' on' : '') + '"></span>';
      stars += '</span>';
      html += '<span class="rm-pill">' + stars + '周天净世 ' + Math.floor(info.purge) + '% · ' + info.purgeRate.toFixed(2) + '/日</span>';
      if (info.eyeHot > 0) {
        html += '<span class="rm-pill rm-warn">阵眼受损 ×' + info.eyeHot + '（速率 −' + Math.round(info.eyeSlow * 100) + '%）</span>';
      }
      html += '<span class="rm-pill rm-incense">香尽 ' + info.incenseNext + '/' + 45 + ' 日</span>';
      if (info.thunder.daysLeft > 0) {
        html += '<span class="rm-pill rm-thunder active">天雷诛邪 · 第' + info.thunder.layer + '重天 ' + info.thunder.daysLeft + ' 日</span>';
      } else {
        html += '<span class="rm-pill rm-meta">天雷待发 ' + info.strikeTimer + '/' + info.strikeInterval + ' 日</span>';
      }
      if (info.weakened) html += '<span class="rm-pill">雷部雷池皆染 · 间隔 ×2</span>';
      if (info.daosway) html += '<span class="rm-pill rm-daosway">大道动摇 · 一重天已启</span>';
      html += '<span class="rm-pill rm-meta">全庭染疫 ' + (info.ratio * 100).toFixed(1) + '%</span>';
    } else {
      var petals = '<span class="rm-petals" aria-hidden="true">';
      var litPetals = Math.floor(info.lotus / 100 * 12);
      for (var p = 0; p < 12; p++) {
        var cls = 'rm-petal';
        if (p < litPetals) cls += ' on';
        if (p < info.lotusBlocks) cls += ' crack';
        petals += '<span class="' + cls + '"></span>';
      }
      petals += '</span>';
      html += '<span class="rm-pill">' + petals + '莲花池 ' + Math.floor(info.lotus) + '% · ' + info.lotusRate.toFixed(2) + '/日</span>';
      if (info.lotusBlocks > 0) {
        html += '<span class="rm-pill rm-warn">度化受阻 ×' + info.lotusBlocks + '（速率 −' + Math.round((1 - info.lotusSlow) * 100) + '%）</span>';
      }
      var seals = '<span class="rm-zhenhun" aria-hidden="true">';
      for (var z = 0; z < 10; z++) {
        seals += '<span class="rm-zhenhun-seal' + (info.yanwangEver[z] ? ' off' : '') + '"></span>';
      }
      seals += '</span>';
      html += '<span class="rm-pill">' + seals + '阎王蒙疫 ' + info.yanwangEverCount + '/10 · 镇魂 ×' + info.zhenhunForce.toFixed(2) + '</span>';
      if (info.strike.daysLeft > 0 && info.strike.node) {
        var sn = findRealmEntry(info, info.strike.node);
        html += '<span class="rm-pill rm-strike active">阴差缉疫 · ' + (sn ? (sn.short || sn.name) : info.strike.node) + ' ' + info.strike.daysLeft + ' 日</span>';
      } else {
        html += '<span class="rm-pill rm-meta">阴差待发 ' + info.strikeTimer + '/' + info.strikeInterval + ' 日</span>';
      }
      if (info.weakened) html += '<span class="rm-pill">一殿十殿皆染 · 间隔 ×2</span>';
      if (info.reorder) html += '<span class="rm-pill rm-warn">轮回失序 · 已愈还尘 0.5%/日</span>';
      html += '<span class="rm-pill rm-meta">全府染疫 ' + (info.ratio * 100).toFixed(1) + '%</span>';
    }
    realmMech.innerHTML = html;
    if (realmBanner) {
      if (info.realm === 'heaven' && info.daosway) {
        realmBanner.textContent = '大道动摇 · 一重天云桥已开';
        realmBanner.dataset.tone = 'heaven';
        realmBanner.hidden = false;
      } else if (info.realm === 'underworld' && info.reorder) {
        realmBanner.textContent = '轮回失序 · 六道倒转';
        realmBanner.dataset.tone = 'underworld';
        realmBanner.hidden = false;
      } else {
        realmBanner.hidden = true;
        realmBanner.textContent = '';
      }
    }
  }

  function fmtNum(n) {
    return Math.round(n).toLocaleString('zh-CN');
  }

  function pctTxt(v, total) {
    if (!total) return '0.0%';
    return (v / total * 100).toFixed(1) + '%';
  }

  function mortalTotals() {
    var sumI = 0, sumR = 0, sumD = 0, sumS = 0, pop = 0, everRegions = 0;
    for (var r = 0; r < state.regions.length; r++) {
      var rr = state.regions[r];
      sumI += rr.I; sumR += rr.R; sumD += rr.D; sumS += rr.S;
      pop += rr.pop;
      if (rr.infectedEver) everRegions++;
    }
    var ever = typeof state.mortalEverTotal === 'number' ? state.mortalEverTotal : (state.totalInfectedEver || 0);
    return { I: sumI, R: sumR, D: sumD, S: sumS, pop: pop, everRegions: everRegions, ever: ever };
  }

  function globalStripHtml() {
    var t = mortalTotals();
    var label = '人界数据';
    if (state.status !== 'playing') {
      label = (isRealmPhase() || state.heaven || state.underworld) ? '人界终局数据（进两界时定格）' : '人界终局数据';
    } else if (isRealmPhase()) {
      label = '人界数据（进两界时定格）';
    }
    var tip = '口径：总人口取人界 37 地区之和 ' + fmtNum(t.pop) + '。当前感染、治愈、病亡为现存仓室（÷总人口）；累计感染为历染人次（含已愈与病亡）÷总人口。' +
      (isRealmPhase() || state.heaven || state.underworld ? '进入两界后人界数据定格，两界胜负另以两界战局结算。' : '');
    return '<div class="global-strip" title="' + tip + '">' +
      '<span class="gs-title">' + label + '</span>' +
      '<span class="gs-item">当前感染 <b>' + fmtNum(t.I) + '</b> <em>' + pctTxt(t.I, t.pop) + '</em></span>' +
      '<span class="gs-item">累计感染 <b>' + fmtNum(t.ever) + '</b> <em>' + pctTxt(t.ever, t.pop) + '</em></span>' +
      '<span class="gs-item">治愈 <b>' + fmtNum(t.R) + '</b> <em>' + pctTxt(t.R, t.pop) + '</em></span>' +
      '<span class="gs-item">病亡 <b>' + fmtNum(t.D) + '</b> <em>' + pctTxt(t.D, t.pop) + '</em></span>' +
      '<span class="gs-note">当前/治愈/病亡 ÷ 总人口 · 累计为历染人次 ÷ 总人口</span>' +
    '</div>';
  }

  function dnaFormulaText() {
    var K = window.Engine.constants;
    var gain = Number(state.dnaLastGain) || 0;
    var diff = window.Engine.DIFFICULTIES[state.difficulty];
    var floor = K.DNA_TRICKLE_BASE + Math.min(K.DNA_TRICKLE_CAP, Math.max(0, state.day) * K.DNA_TRICKLE_DAY);
    var parts = [];
    if (state.status !== 'playing' || !state.startRegion) {
      parts.push('未设零号疫区时不产出进化点。');
    } else {
      parts.push('昨日实收 +' + gain.toFixed(2) + ' 进化点（距下一点 ' + Math.max(0, Math.floor(state.dna) + 1 - state.dna).toFixed(2) + '）。');
    }
    parts.push('公式：日收入 =（保底滴流 + 病例收入）×(1+机缘加成)×难度获取系数' + (diff ? '（当前 ×' + diff.dnaGain + '）' : '') + '。');
    parts.push('保底滴流 = ' + K.DNA_TRICKLE_BASE + ' + 天数×' + K.DNA_TRICKLE_DAY + '，上限 ' + K.DNA_TRICKLE_CAP + '（第 ' + Math.max(0, state.day) + ' 天为 ' + floor.toFixed(2) + '）。');
    parts.push('病例收入 = ' + K.DNA_CASE_MAX + ' × 当日新增 ÷ (当日新增 + ' + fmtNum(K.DNA_CASE_HALF) + ')，前期慢而可见、后期趋近上限 ' + K.DNA_CASE_MAX + '。');
    if (isRealmPhase()) parts.push('进入两界后仍按此公式发放。');
    return parts.join(' ');
  }

  function updateDnaFeedback() {
    var active = state.status === 'playing' && !!state.startRegion && state.phase !== 'choice';
    var gain = Number(state.dnaLastGain) || 0;
    if (statDnaSub) statDnaSub.textContent = active ? ('+' + gain.toFixed(2) + '/日') : '—';
    var box = statDna.parentElement;
    if (box) box.title = dnaFormulaText();
  }

  function climateLabel(c) {
    return CLIMATE_LABEL[c] || c;
  }

  function findStateRegion(id) {
    for (var k = 0; k < state.regions.length; k++) if (state.regions[k].id === id) return state.regions[k];
    return null;
  }

  // ---- M5：自动存档与界面同步 ----
  function readSaveRaw() {
    try { return window.localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
  }

  function removeSaveRaw() {
    try { window.localStorage.removeItem(SAVE_KEY); } catch (e) { /* 本地存储不可用时忽略 */ }
  }

  function writeAutosave() {
    if (state.status !== 'playing') return false;
    try {
      var save = game.exportSave();
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      autoSavedAt = save.savedAt;
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearAutosave() {
    autoSavedAt = null;
    removeSaveRaw();
  }

  function makeSeed() {
    var s = (Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0;
    return s > 0 ? s : 1;
  }

  function fmtClock(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function countAffordable() {
    var count = 0;
    for (var u = 0; u < UPG.UPGRADES.length; u++) {
      if (game.canBuyUpgrade(UPG.UPGRADES[u].id).ok) count++;
    }
    return count;
  }

  function syncPathogenChip() {
    var name = state.pathogenName || '';
    if (name) {
      pathogenChip.textContent = '疫种 · ' + name;
      pathogenChip.title = '疫种名：' + name;
      pathogenChip.hidden = false;
    } else {
      pathogenChip.hidden = true;
      pathogenChip.textContent = '';
    }
  }

  function updateHint() {
    if (state.status !== 'playing') {
      mapHint.textContent = '本局已终 · 可点结算页「重开一局」，或顶栏「存档」/ 返回山门另开新局';
    } else if (isRealmPhase()) {
      var code = state.phase === 'heaven' ? '仙谱' : '鬼簿';
      if (countAffordable() > 0) {
        mapHint.textContent = '有可解锁的进化 · E 三系进化 · C ' + code;
      } else if (state.phase === 'heaven') {
        mapHint.textContent = '点击宫阙查看详情 · 空格暂停 · 1/2/3 调速 · E 进化 · C 仙谱 · T 战况';
      } else {
        mapHint.textContent = '点击殿宇与地标查看详情 · 空格暂停 · 1/2/3 调速 · E 进化 · C 鬼簿 · T 战况';
      }
    } else if (state.phase === 'choice') {
      mapHint.textContent = '三界抉择 · 请选择天庭、地府或留驻人界';
    } else if (!state.startRegion) {
      mapHint.textContent = '先在图上点选地区设为起点 · 方可开始推演';
    } else if (state.boonOffer) {
      mapHint.textContent = '机缘临身 · 点「机缘」或按 B 择一（可稍后处理，不阻推演）';
    } else if (countAffordable() > 0) {
      mapHint.textContent = '有可解锁的进化 · 点「三系进化」或按 E';
    } else if (state.cureStarted) {
      mapHint.textContent = '联合解药已启动 · 全力竞速 · E 三系进化 · B 机缘 · T 战况';
    } else {
      mapHint.textContent = '空格暂停 · 1/2/3 调速 · E 三系进化 · B 机缘 · T 战况 · S 存档 · H 帮助';
    }
  }

  function saveMsg(text, tone) {
    saveMsgEl.textContent = text || '';
    saveMsgEl.className = 'save-msg' + (tone ? ' ' + tone : '');
  }

  function updateSavePanel() {
    var diff = window.Engine.DIFFICULTIES[state.difficulty];
    var parts = ['第 ' + state.day + ' 天', diff ? diff.name : state.difficulty, '种子 ' + state.seed];
    parts.push(autoSavedAt ? '自动存档于 ' + fmtClock(autoSavedAt) : '尚未写入自动存档');
    autosaveInfo.textContent = parts.join(' · ');
    if (document.activeElement !== pathogenInput) pathogenInput.value = state.pathogenName || '';
  }

  function resetNewsDom() {
    newsBadge.textContent = '快报';
    newsBadge.className = 'news-badge';
    newsDay.textContent = '';
    newsText.textContent = NEWS_IDLE_TEXT;
    lastNewsKey = '';
  }

  function updateStats() {
    if (state.status === 'playing' && isRealmPhase()) {
      var info = game.getRealmInfo();
      if (info) {
        dayEl.textContent = String(info.day);
        statDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');
        statInfected.textContent = fmtNum(info.totalI);
        statDead.textContent = fmtNum(info.totalD);
        statCure.textContent = Math.round(info.realm === 'heaven' ? info.purge : info.lotus) + '%';
        syncRealmUi();
        updateRealmMech(info);
        updateEvolveBadge();
        updateBoonBadge();
        updateDnaFeedback();
        updateHint();
        syncSpeedLock();
        return;
      }
    }
    var infected = 0, dead = 0;
    for (var r = 0; r < state.regions.length; r++) {
      infected += state.regions[r].I;
      dead += state.regions[r].D;
    }
    syncRealmUi();
    dayEl.textContent = String(state.day);
    statDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');
    statInfected.textContent = fmtNum(infected);
    statDead.textContent = fmtNum(dead);
    statCure.textContent = cureLabel();
    updateEvolveBadge();
    updateBoonBadge();
    updateDnaFeedback();
    updateHint();
    syncSpeedLock();
  }

  function isSpeedLocked() {
    return state.status === 'playing' && (!state.startRegion || state.phase === 'choice');
  }

  function syncSpeedLock() {
    var locked = isSpeedLocked();
    var buttons = speedBox.querySelectorAll('button');
    var lockTitle = state.phase === 'choice' ? '三界抉择之时不可推演' : '请先在地图上选择零号疫区';
    for (var b = 0; b < buttons.length; b++) {
      var sp = Number(buttons[b].getAttribute('data-speed'));
      buttons[b].disabled = locked && sp > 0;
      buttons[b].title = (locked && sp > 0) ? lockTitle : '';
    }
  }

  function cureLabel() {
    if (state.cureProgress >= 100) return '解药问世';
    if (state.cureStarted) return Math.round(state.cureProgress) + '%';
    return '未启动';
  }

  function updateTracker() {
    if (state.status === 'playing' && isRealmPhase()) {
      var info = game.getRealmInfo();
      if (info) {
        var ratioPct = Math.max(0, Math.min(100, info.ratio * 100));
        var progress = info.realm === 'heaven' ? info.purge : info.lotus;
        var progressTxt = Math.round(progress) + '%';
        alertVal.textContent = ratioPct.toFixed(1) + '%';
        alertBar.style.width = ratioPct + '%';
        alertMark.style.display = 'none';
        cureVal.textContent = progressTxt;
        cureBar.style.width = Math.max(0, Math.min(100, progress)) + '%';
        statCure.textContent = progressTxt;
        if (alertSub) alertSub.textContent = info.realm === 'heaven' ? '全庭染疫占比 · 动摇线 40%' : '全府染疫占比';
        if (cureSub) cureSub.textContent = info.realm === 'heaven'
          ? ('周天净世 ' + info.purge.toFixed(1) + '% / 100%')
          : ('莲花池 ' + info.lotus.toFixed(1) + '% / 100%');
        if (alertTrack) alertTrack.title = info.realm === 'heaven'
          ? '天庭警觉：以全庭染疫占比计，达 40% 且十五宫曾染即大道动摇。'
          : '地府警觉：以全府染疫占比计。';
        if (cureTrack) cureTrack.title = info.realm === 'heaven'
          ? '周天净世：天庭解药进度，达 100% 即败。'
          : '莲花池：地藏王苏醒进度，达 100% 即败。';
        return;
      }
    }
    var K = window.Engine.constants;
    var aw = Number(state.awareness) || 0;
    var delta = Number(state.awarenessDelta) || 0;
    alertMark.style.display = '';
    alertVal.textContent = String(Math.round(aw));
    alertBar.style.width = Math.max(0, Math.min(100, aw)) + '%';
    var startLine = K.CURE_START_AWARENESS;
    var deltaTxt = (delta >= 0 ? '+' : '') + delta.toFixed(1);
    if (alertSub) alertSub.textContent = '日变 ' + deltaTxt + ' · 启动线 ' + startLine;
    var etaAw = (delta > 0.01 && aw < startLine) ? Math.max(1, Math.ceil((startLine - aw) / delta)) : null;
    var totals = mortalTotals();
    var iRatio = totals.pop ? (totals.I / totals.pop * 100) : 0;
    var dRatio = totals.pop ? (totals.D / totals.pop * 100) : 0;
    if (alertTrack) {
      alertTrack.title = '全球警觉：每日向目标值平滑靠拢（走完当日差额的 3.5%）；现存病例越多、严重性越高，目标值与上升越快；现存减少或安抚类事件会使其回落。' +
        '今日变动 ' + deltaTxt + (delta < 0 ? '（回落，原因见天下快报）' : '') + '。警觉达 ' + startLine + ' 即启动联合解药，并推动各地防疫升级。';
    }
    if (!state.cureStarted) {
      cureVal.textContent = cureLabel();
      cureBar.style.width = Math.max(0, Math.min(100, state.cureProgress)) + '%';
      statCure.textContent = cureLabel();
      if (cureSub) cureSub.textContent = etaAw ? ('警觉启动约 ' + etaAw + ' 日') : '三条件待发';
      if (cureTrack) {
        cureTrack.title = '联合解药尚未启动，满足任一条件即启动：' +
          '① 警觉 ≥ ' + startLine + '（当前 ' + aw.toFixed(1) + '，日变 ' + deltaTxt + (etaAw ? '，按此速度约 ' + etaAw + ' 日' : '') + '）；' +
          '② 现存感染率 ≥ ' + (K.CURE_WAKE_I_RATIO * 100).toFixed(1) + '%（当前 ' + iRatio.toFixed(2) + '%）；' +
          '③ 病亡率 ≥ ' + (K.CURE_WAKE_D_RATIO * 100).toFixed(1) + '%（当前 ' + dRatio.toFixed(2) + '%）。';
      }
    } else {
      var rate = Number(state.cureDaily) || 0;
      var remain = Math.max(0, 100 - state.cureProgress);
      var cureEta = rate > 0.001 ? Math.ceil(remain / rate) : null;
      cureVal.textContent = cureLabel();
      cureBar.style.width = Math.max(0, Math.min(100, state.cureProgress)) + '%';
      statCure.textContent = cureLabel();
      if (cureSub) cureSub.textContent = '日进 ' + rate.toFixed(2) + '%' + (cureEta ? (' · 约 ' + cureEta + ' 天') : '');
      if (cureTrack) {
        cureTrack.title = '联合解药已启动（第 ' + (state.cureStartDay || '—') + ' 天）· 当前 ' + state.cureProgress.toFixed(1) + '% · 日进 ' + rate.toFixed(2) + '%' +
          (cureEta ? ('（约 ' + cureEta + ' 天圆满）') : '') + '。日增速 = 基础 ' + K.CURE_BASE_RATE + ' × 严重性 × 染疫地区 × 警觉 × 抗药减速 × 难度系数。圆满 100% 即本局告败。';
      }
    }
  }

  function updateEvolveBadge() {
    var count = countAffordable();
    if (count > 0) {
      evolveBadge.textContent = String(count);
      evolveBadge.hidden = false;
    } else {
      evolveBadge.hidden = true;
      evolveBadge.textContent = '';
    }
    evolveBadge.title = count > 0
      ? '当前可领悟 ' + count + ' 项升级（进化点足够且前置已满）'
      : '当前没有可领悟的升级（进化点不足或前置未满）';
  }

  function difficultyReadonlyHtml() {
    var diff = window.Engine.DIFFICULTIES[state.difficulty];
    return '<span class="difficulty diff-readonly" title="难度在举疫旗时选定，入局后不可更改">难度 · <b>' + (diff ? diff.name : state.difficulty) + '</b></span>';
  }

  function canStartHere() {
    return state.status === 'playing' && !state.startRegion && state.phase === 'mortal';
  }

  function renderInfoPanel() {
    if (isRealmPhase() && game.getRealmInfo()) {
      renderRealmInfoPanel();
      return;
    }
    var meta = DATA.byId[selectedId];
    var st = findStateRegion(selectedId);
    if (!meta || !st) {
      var emptyText;
      if (state.status !== 'playing') {
        var em = window.Engine.ENDINGS[state.ending];
        emptyText = '本局已终 · ' + (em ? em.title : '终局') + '（第 ' + state.day + ' 天）。可点结算页「重开一局」，或顶栏「存档」/ 返回山门另开新局。';
      } else if (state.phase === 'choice') {
        emptyText = '三界抉择 · 请在天庭、地府或留驻人界中择一。';
      } else if (!state.startRegion) {
        emptyText = '点击地图上的地区查看信息，选一个地方作为零号疫区。';
      } else {
        emptyText = '点击地图上的地区查看信息。';
      }
      infoPanel.innerHTML = globalStripHtml() + '<div class="info-empty"><span class="empty">' + emptyText + '</span>' + difficultyReadonlyHtml() + '</div>';
      return;
    }
    var grp = groupById[meta.group];
    var canStart = canStartHere();
    var html = globalStripHtml();
    html += '<div class="region-main">';
    html += '<div class="region-name"><span class="dot" style="background:' + grp.color + '"></span>' + meta.name +
            '<span class="group">' + grp.name + '</span></div>';
    html += '<div class="region-meta">';
    html += '<span>人口 <b>' + fmtNum(st.pop) + '</b></span>';
    html += '<span>气候 <b>' + climateLabel(meta.climate) + '</b></span>';
    html += '<span>经济 <b>' + Math.round(meta.wealth * 100) + '</b></span>';
    html += '<span>医疗 <b>' + Math.round(meta.healthcare * 100) + '</b></span>';
    html += '<span>防疫 <b>' + st.protectionLevel + ' 级</b></span>';
    html += '<span>陆路 <b>' + st.land.length + (st.closedLand && st.land.length ? '（关）' : '') + '</b> · 空运 <b>' + st.air.length + (st.closedAir && st.air.length ? '（关）' : '') + '</b> · 海运 <b>' + st.sea.length + (st.closedSea && st.sea.length ? '（关）' : '') + '</b></span>';
    html += '<span>已感染 <b>' + fmtNum(st.I) + '</b></span>';
    var diffName = window.Engine.DIFFICULTIES[state.difficulty] ? window.Engine.DIFFICULTIES[state.difficulty].name : state.difficulty;
    html += '<span>难度 <b>' + diffName + '</b></span>';
    html += '</div></div>';
    if (canStart) {
      html += '<div class="info-side"><button type="button" class="btn-primary" id="startBtn">设为起点</button></div>';
    } else if (state.startRegion === selectedId) {
      html += '<button type="button" class="btn-primary" disabled>零号疫区</button>';
    }
    infoPanel.innerHTML = html;
    var btn = document.getElementById('startBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        if (game.start(selectedId)) {
          FX.sfx('omen');
          resetTrend();
          updateStats();
          renderer.render();
          renderInfoPanel();
          writeAutosave();
          setSpeed(1);
        }
      });
    }
  }

  function renderRealmInfoPanel() {
    var info = game.getRealmInfo();
    if (!info) {
      infoPanel.innerHTML = globalStripHtml() + '<div class="info-empty"><span class="empty">两界战局尚未开启。</span></div>';
      return;
    }
    var realm = info.realm;
    var entry = findRealmEntry(info, realmView.selectedId);
    var diffName = window.Engine.DIFFICULTIES[state.difficulty] ? window.Engine.DIFFICULTIES[state.difficulty].name : state.difficulty;
    if (realm === 'heaven') {
      if (!entry) {
        var ever15 = 0;
        for (var p = 0; p < info.palaces.length; p++) {
          if (info.palaces[p].layer >= 2 && info.palaces[p].ever) ever15++;
        }
        infoPanel.innerHTML =
          globalStripHtml() +
          '<div class="region-main">' +
            '<div class="region-name">天庭 · 九重天<span class="group">第 ' + info.day + ' 日 · 难度 ' + diffName + '</span></div>' +
            '<div class="region-meta">' +
              '<span>全庭人口 <b>' + fmtNum(info.totalPop) + '</b></span>' +
              '<span>染疫 <b>' + fmtNum(info.totalI) + '</b>（' + (info.ratio * 100).toFixed(1) + '%）</span>' +
              '<span>已愈 <b>' + fmtNum(info.totalR) + '</b></span>' +
              '<span>病亡 <b>' + fmtNum(info.totalD) + '</b></span>' +
              '<span>周天净世 <b>' + info.purge.toFixed(1) + '%</b></span>' +
              '<span>天门已启 <b>' + countTrue(info.gates) + ' / 8</b></span>' +
              '<span>大道 <b>' + (info.daosway ? '已动摇' : '未动摇') + '</b></span>' +
            '</div>' +
          '</div>' +
          '<div class="realm-brief">疫气自九重天接引云台而起；下层重天染疫达一成开启相邻天门，不足 3% 重封。' +
            '二至九重十五宫尽曾染疫且全庭染疫 ≥40% 即 <b>大道动摇</b>，一重天大罗宫开放；昊天染疫即胜「大罗染劫」，周天净世 100% 即败「周天荡疫」。点击宫阙查看详情。</div>' +
          '<div class="realm-quest">动摇进度：十五宫曾染 <b>' + ever15 + ' / 15</b> · 全庭染疫 <b>' + (info.ratio * 100).toFixed(1) + '%</b> · 香尽 <b>' + info.incenseCount + '</b> 次 · 天雷 <b>' + info.strikeCount + '</b> 次</div>';
        return;
      }
      var layerBase = DATA.HEAVEN_LAYERS[entry.layer - 1] || { short: '', name: '', suscept: 1 };
      var tags = '';
      if (entry.id === 'jieyin') tags += '<em class="realm-tag first">首染入口</em>';
      if (entry.eye) tags += '<em class="realm-tag eye' + (entry.ratio >= 0.20 ? ' hot' : '') + '">阵眼宫' + (entry.ratio >= 0.20 ? ' · 受损' : '') + '</em>';
      if (entry.thunder) tags += '<em class="realm-tag thunder">天雷之源</em>';
      if (entry.daluo) tags += '<em class="realm-tag daluo' + (info.daosway ? ' open' : '') + '">大罗 · ' + (DATA.HEAVEN_BY_ID[entry.id].daluoName || '昊天') + (info.daosway ? '已动摇' : '未动摇') + '</em>';
      var routeParts = [];
      for (var r = 0; r < DATA.HEAVEN_ROUTES.length; r++) {
        var rt = DATA.HEAVEN_ROUTES[r];
        if (rt.a !== entry.id && rt.b !== entry.id) continue;
        var other = DATA.HEAVEN_BY_ID[rt.a === entry.id ? rt.b : rt.a];
        if (!other) continue;
        if (rt.type === 'cloud') routeParts.push('云路 · ' + other.name);
        else routeParts.push('天门（通' + other.name + '）' + (info.gates[rt.gate - 1] ? '启' : '闭'));
      }
      infoPanel.innerHTML =
        globalStripHtml() +
        '<div class="region-main">' +
          '<div class="region-name"><span class="dot" style="background:' + (entry.eye ? '#B08D3C' : entry.daluo ? '#C43628' : '#1F6FA8') + '"></span>' + entry.name +
            '<span class="group">' + layerBase.short + ' · ' + layerBase.name + '</span>' +
            (tags ? '<span class="realm-badges">' + tags + '</span>' : '') +
          '</div>' +
          '<div class="region-meta">' +
            '<span>易感系数 <b>' + layerBase.suscept.toFixed(2) + '</b></span>' +
            '<span>人口 <b>' + fmtNum(entry.pop) + '</b></span>' +
            '<span>染疫 <b>' + fmtNum(entry.I) + '</b>（' + (entry.ratio * 100).toFixed(1) + '%）</span>' +
            '<span>已愈 <b>' + fmtNum(entry.R) + '</b></span>' +
            '<span>病亡 <b>' + fmtNum(entry.D) + '</b></span>' +
            '<span>状态 <b>' + (entry.ever ? (entry.I > 0.5 ? '染疫中' : '曾染疫') : '未染') + '</b></span>' +
          '</div>' +
        '</div>' +
        '<div class="realm-detail-line">位格：' +
          (entry.zhen.pop ? '<span>真仙 <b>' + fmtNum(entry.zhen.I) + '</b> / ' + fmtNum(entry.zhen.pop) + '</span>　' : '') +
          (entry.jin.pop ? '<span>金仙 <b>' + fmtNum(entry.jin.I) + '</b> / ' + fmtNum(entry.jin.pop) + '</span>' : '') +
          (entry.daluo.pop ? '<span>大罗（昊天）<b>' + (entry.daluo.I > 0 ? '染疫' : (entry.ever ? '已愈' : (info.daosway ? '未染' : '大道封闭 · 不染'))) + '</b></span>' : '') +
        '</div>' +
        '<div class="realm-detail-line">连通：' + (routeParts.length ? routeParts.join('　') : '无') + '</div>' +
        (entry.eye ? '<div class="realm-detail-line">阵眼：本宫染疫率 ≥20% 时周天净世减速 12%（当前' + (entry.ratio >= 0.20 ? '<span class="warn">已受损</span>' : '未受损') + '）。</div>' : '') +
        (entry.thunder ? '<div class="realm-detail-line">雷源：雷部与雷池皆曾染疫后，天雷间隔加倍。</div>' : '') +
        (entry.daluo ? '<div class="realm-detail-line">' + (info.daosway ? '大道已动摇，一重天云桥已开；昊天一旦染疫即达成胜利「大罗染劫」。' : '大道未动摇：二至九重 15 宫全部曾染疫、且全庭染疫 ≥40% 方开一重天云桥。') + '</div>' : '');
      return;
    }
    if (!entry) {
      infoPanel.innerHTML =
        globalStripHtml() +
        '<div class="region-main">' +
          '<div class="region-name">地府 · 十殿幽冥<span class="group">第 ' + info.day + ' 日 · 难度 ' + diffName + '</span></div>' +
          '<div class="region-meta">' +
            '<span>全府人口 <b>' + fmtNum(info.totalPop) + '</b></span>' +
            '<span>染疫 <b>' + fmtNum(info.totalI) + '</b>（' + (info.ratio * 100).toFixed(1) + '%）</span>' +
            '<span>已愈 <b>' + fmtNum(info.totalR) + '</b></span>' +
            '<span>病亡 <b>' + fmtNum(info.totalD) + '</b></span>' +
            '<span>莲花池 <b>' + info.lotus.toFixed(1) + '%</b></span>' +
            '<span>阎王蒙疫 <b>' + info.yanwangEverCount + ' / 10</b></span>' +
            '<span>殿门已启 <b>' + countTrue(info.doors) + ' / 9</b></span>' +
          '</div>' +
        '</div>' +
        '<div class="realm-brief">疫气自鬼门关沿黄泉路扩散；十殿成链，前殿染疫达一成开启后一殿门、不足 3% 重封，九殿曾染疫则后门直通轮回台。' +
          '十殿阎王全部曾染疫即胜「十殿蒙疫」；莲花池 100% 地藏王苏醒即败「地藏苏醒」。点击殿宇或地标查看详情。</div>' +
        '<div class="realm-quest">当前：莲花池 <b>' + info.lotus.toFixed(1) + '%</b>（' + info.lotusRate.toFixed(2) + '/日）· 度化受阻 <b>×' + info.lotusBlocks + '</b> · 镇魂 <b>×' + info.zhenhunForce.toFixed(2) + '</b> · ' + (info.backdoor ? '<b>后门已开</b>' : '后门未开') + ' · ' + (info.reorder ? '<b>轮回失序</b>' : '轮回安定') + '</div>';
      return;
    }
    var tags2 = '';
    if (entry.kind === 'hall') tags2 += '<em class="realm-tag">第 ' + entry.hall + ' 殿 · ' + entry.king + '</em>';
    else tags2 += '<em class="realm-tag">地标</em>';
    if (entry.id === 'guimen') tags2 += '<em class="realm-tag first">首染入口</em>';
    if (entry.azure) tags2 += '<em class="realm-tag azure">莲花池 · 地藏王道场</em>';
    if (info.reorder && entry.id === 'lunhui') tags2 += '<em class="realm-tag first">轮回失序</em>';
    if (info.strike.daysLeft > 0 && info.strike.node === entry.id) tags2 += '<em class="realm-tag thunder">阴差缉疫 · ' + info.strike.daysLeft + ' 日</em>';
    var routes2 = [];
    for (var r2 = 0; r2 < DATA.UNDERWORLD_ROUTES.length; r2++) {
      var rt2 = DATA.UNDERWORLD_ROUTES[r2];
      if (rt2.a !== entry.id && rt2.b !== entry.id) continue;
      var other2 = DATA.UNDERWORLD_BY_ID[rt2.a === entry.id ? rt2.b : rt2.a];
      if (!other2) continue;
      var oname = other2.short || other2.name;
      if (rt2.type === 'path') routes2.push('冥途 · ' + oname);
      else if (rt2.type === 'door') routes2.push('殿门 · ' + oname + '（' + (info.doors[rt2.door - 1] ? '启' : '闭') + '）');
      else routes2.push('后门 · ' + oname + '（' + (info.backdoor ? '启' : '闭') + '）');
    }
    var classLine = '';
    if (entry.kind === 'hall') {
      if (entry.yanwang && entry.yanwang.pop) classLine += '阎王 <b>' + (info.yanwangEver[entry.hall - 1] ? '已染疫' : '未染 · 镇魂中') + '</b>　';
      if (entry.panguan && entry.panguan.pop) classLine += '判官 <b>' + fmtNum(entry.panguan.I) + '</b> / ' + fmtNum(entry.panguan.pop) + '　';
      if (entry.yinchai && entry.yinchai.pop) classLine += '阴差 <b>' + fmtNum(entry.yinchai.I) + '</b> / ' + fmtNum(entry.yinchai.pop) + '　';
      if (entry.guizu && entry.guizu.pop) classLine += '鬼卒游魂 <b>' + fmtNum(entry.guizu.I) + '</b> / ' + fmtNum(entry.guizu.pop);
    } else if (entry.suscept !== undefined) {
      classLine += '易感系数 <b>' + entry.suscept.toFixed(2) + '</b>';
    }
    infoPanel.innerHTML =
      globalStripHtml() +
      '<div class="region-main">' +
        '<div class="region-name"><span class="dot" style="background:' + (entry.azure ? '#2E9BE6' : entry.kind === 'hall' ? '#C43628' : '#8C8678') + '"></span>' + entry.name +
          (tags2 ? '<span class="realm-badges">' + tags2 + '</span>' : '') +
        '</div>' +
        '<div class="region-meta">' +
          '<span>人口 <b>' + fmtNum(entry.pop) + '</b></span>' +
          '<span>染疫 <b>' + fmtNum(entry.I) + '</b>（' + (entry.ratio * 100).toFixed(1) + '%）</span>' +
          '<span>已愈 <b>' + fmtNum(entry.R) + '</b></span>' +
          '<span>病亡 <b>' + fmtNum(entry.D) + '</b></span>' +
          '<span>状态 <b>' + (entry.ever ? (entry.I > 0.5 ? '染疫中' : '曾染疫') : '未染') + '</b></span>' +
        '</div>' +
      '</div>' +
      (classLine ? '<div class="realm-detail-line">' + classLine + '</div>' : '') +
      (entry.dizang ? '<div class="realm-detail-line">地藏王：不染疫，常驻莲花池；池满 100% 即苏醒，本局告败（当前 <b>' + info.lotus.toFixed(1) + '%</b>）。</div>' : '') +
      (entry.kind === 'hall' && info.lotusBlocks > 0 ? '<div class="realm-detail-line">度化受阻：同时有 ' + info.hotHalls + ' 殿染疫率 ≥20%，莲花池减速至 ' + Math.round(info.lotusSlow * 100) + '%。</div>' : '') +
      '<div class="realm-detail-line">连通：' + (routes2.length ? routes2.join('　') : '无') + '</div>' +
      (entry.kind === 'hall' ? '<div class="realm-detail-line">链位：第 ' + entry.hall + ' 殿（' + entry.king + '）；本殿染疫率达一成开启下一殿门，不足 3% 重封。' + (entry.hall === 9 ? '九殿曾染疫后后门直通轮回台。' : '') + '</div>' : '');
  }

  // ---- M4：快报、突发事件、结局 ----
  var NEWS_KIND = { milestone: '里程碑', event: '突发事件', ending: '终局', boon: '机缘' };
  var ENDING_ART = {
    purge: 'ending-purge.jpg',
    cure: 'ending-cure.jpg',
    collapse: 'ending-collapse.jpg',
    timeout: 'ending-timeout.jpg',
    hedao: 'ending-hedao.jpg',
    mortal_end: 'ending-purge.jpg',
    heaven_win: 'ending-heaven-win.jpg',
    heaven_purge: 'ending-heaven-purge.jpg',
    underworld_win: 'ending-underworld-win.jpg',
    underworld_awaken: 'ending-underworld-awaken.jpg'
  };


  function updateNews() {
    var list = state.news;
    if (!list.length) {
      if (lastNewsKey !== '') resetNewsDom();
      return;
    }
    var latest = list[list.length - 1];
    var key = latest.day + '|' + latest.kind + '|' + latest.text;
    if (key === lastNewsKey) return;
    lastNewsKey = key;
    newsBadge.textContent = NEWS_KIND[latest.kind] || '快报';
    newsBadge.className = 'news-badge ' + latest.kind;
    newsDay.textContent = '第 ' + latest.day + ' 天';
    newsText.textContent = latest.text;
    FX.sfx('news');
  }

  function hideEventToast() {
    eventToast.hidden = true;
    eventToast.classList.remove('show');
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function showEventToast(entry) {
    eventToast.dataset.tone = entry.tone || 'boon';
    eventToastTag.textContent = entry.tone === 'boon' ? '天时 · 助疫' : '人世 · 反制';
    eventToastTag.className = 'et-tag ' + entry.tone;
    eventToastDay.textContent = '第 ' + entry.day + ' 天';
    eventToastTitle.textContent = entry.name;
    eventToastText.textContent = entry.desc || entry.text;
    eventToast.hidden = false;
    eventToast.classList.remove('show');
    void eventToast.offsetWidth;
    eventToast.classList.add('show');
    FX.sfx(entry.tone === 'boon' ? 'boonEvent' : 'baneEvent');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideEventToast, 6500);
  }

  function updateEventToast() {
    var log = state.eventLog;
    if (!log.length) return;
    var latest = log[log.length - 1];
    var key = latest.day + '|' + latest.id;
    if (key === lastEventKey) return;
    lastEventKey = key;
    showEventToast(latest);
  }

  eventToast.addEventListener('click', hideEventToast);

  function showEnding() {
    if (endingShown) return;
    endingShown = true;
    clearAutosave();
    setSpeed(0);
    hideEventToast();
    evolveModal.hidden = true;
    saveModal.hidden = true;
    helpModal.hidden = true;
    cultivatorsModal.hidden = true;
    boonsModal.hidden = true;
    intelModal.hidden = true;
    hideTutorialSilently();
    hideBoonLayer();
    hideOmenLayer();
    omenQueue = [];
    omenPrevSpeed = 0;
    prevSpeedBeforeModal = 0;
    modalPausedTime = false;
    syncBoonToast();
    var meta = window.Engine.ENDINGS[state.ending];
    if (!meta) return;
    endingModal.classList.toggle('won', meta.status === 'won');
    endingModal.classList.toggle('lost', meta.status === 'lost');
    endingLabel.textContent = meta.label + ' · 第 ' + state.day + ' 天';
    endingTitle.textContent = meta.title;
    endingText.textContent = meta.text;
    if (endingArt) {
      var endingArtFile = ENDING_ART[state.ending] || ('ending-' + state.ending + '.jpg');
      endingArt.src = 'assets/' + endingArtFile;
      endingArt.alt = meta.title + ' 插画';
    }
    var totals = mortalTotals();
    var infectedRegions = totals.everRegions;
    var worldPop = totals.pop;
    var everTotal = totals.ever;
    var diff = window.Engine.DIFFICULTIES[state.difficulty];
    var extraStats = '';
    var realmInfo = (isRealmPhase() || !!state.heaven || !!state.underworld) ? game.getRealmInfo() : null;
    if (realmInfo && realmInfo.realm === 'heaven') {
      extraStats += '<div class="es-item"><span>天庭历时</span><b>' + realmInfo.day + ' 日</b></div>' +
        '<div class="es-item"><span>周天净世</span><b>' + Math.round(realmInfo.purge) + '%</b></div>' +
        '<div class="es-item"><span>大罗</span><b>' + (realmInfo.daluoEver ? '昊天染疫' : '未染') + '</b></div>';
    } else if (realmInfo && realmInfo.realm === 'underworld') {
      extraStats += '<div class="es-item"><span>地府历时</span><b>' + realmInfo.day + ' 日</b></div>' +
        '<div class="es-item"><span>莲花池</span><b>' + Math.round(realmInfo.lotus) + '%</b></div>' +
        '<div class="es-item"><span>十殿阎王</span><b>蒙疫 ' + realmInfo.yanwangEverCount + ' / 10</b></div>';
    }
    endingStats.innerHTML =
      '<div class="es-item"><span>难度</span><b>' + (diff ? diff.name : state.difficulty) + '</b></div>' +
      '<div class="es-item"><span>疫区</span><b>' + infectedRegions + ' / ' + state.regions.length + '</b></div>' +
      '<div class="es-item"><span>累计感染率</span><b>' + pctTxt(everTotal, worldPop) + '（' + fmtNum(everTotal) + '）</b></div>' +
      '<div class="es-item"><span>当前感染率</span><b>' + pctTxt(totals.I, worldPop) + '（' + fmtNum(totals.I) + '）</b></div>' +
      '<div class="es-item"><span>死亡率</span><b>' + pctTxt(totals.D, worldPop) + '（' + fmtNum(totals.D) + '）</b></div>' +
      '<div class="es-item"><span>治愈率</span><b>' + pctTxt(totals.R, worldPop) + '（' + fmtNum(totals.R) + '）</b></div>' +
      '<div class="es-item"><span>种子</span><b>' + state.seed + '</b></div>' +
      extraStats;
    if (endingNote) {
      var noteParts = [];
      noteParts.push('人界口径：分母为人界 37 地区总人口 ' + fmtNum(worldPop) + '；累计感染率=历染人次÷总人口（含已愈与病亡）；当前感染率=现存病例÷总人口；死亡率=病亡÷总人口；治愈率=已愈÷总人口。');
      if (state.ending === 'mortal_end') {
        noteParts.push('你选择留驻人界：本局按人界终局「人界独尊」结算，未入天庭与地府。');
      } else if (realmInfo) {
        var realmName = realmInfo.realm === 'heaven' ? '天庭' : '地府';
        var realmRule = realmInfo.realm === 'heaven' ? '周天净世 100% 即败，昊天染疫即胜' : '莲花池 100% 即败，十殿阎王皆曾染疫即胜';
        noteParts.push('人界数据为进入' + realmName + '时的定格值；进入两界后胜负以两界战局为准（' + realmRule + '），上方另列两界统计。');
      } else {
        noteParts.push('本局在人界阶段结算。');
      }
      endingNote.textContent = noteParts.join(' ');
    }
    renderEndingQi();
    endingModal.hidden = false;
    FX.sfx(meta.status === 'won' ? 'win' : 'lose');
  }

  // §5.8A2 终局灵气结算：写回 localStorage（幂等），并在结局卡展示明细
  function renderEndingQi() {
    if (!endingQi) return;
    var res = window.Engine.computeQiSettlement(state, metaRecord);
    var credited = false;
    if (state.status !== 'playing' && !state.qiSettled) {
      if (game.markQiSettled()) {
        if (res.qi > 0) metaRecord.qi += res.qi;
        if (res.won) {
          metaRecord.wins = (metaRecord.wins || 0) + 1;
          metaRecord.firstWins[state.difficulty] = true;
        }
        metaRecord.runs = (metaRecord.runs || 0) + 1;
        writeMeta();
        credited = true;
      }
    }
    if (!res || !res.breakdown) {
      endingQi.hidden = true;
      endingQi.innerHTML = '';
      return;
    }
    var b = res.breakdown;
    var detail = [];
    if (res.won) {
      detail.push('基础 ' + b.base);
      detail.push('疫区 ' + b.everCount + ' ×2');
      if (b.dayPart > 0) detail.push('疾速推演 +' + Math.round(b.dayPart));
      detail.push('难度 ×' + b.diffMult);
    } else {
      detail.push('基础 ' + b.base);
      detail.push('疫区 ' + b.everCount + ' ×1');
      detail.push('残余系数 ×' + b.lossFactor);
      detail.push('难度 ×' + b.diffMult);
    }
    if (b.qiGainMult > 0) detail.push('聚灵玉壶 +' + Math.round(b.qiGainMult * 100) + '%');
    if (res.won && b.realmMult > 1) detail.push('两界通关 ×' + b.realmMult);
    if (res.won && b.firstWinBonus > 0) detail.push('首通 +' + b.firstWinBonus);
    endingQi.innerHTML =
      '<div class="eq-line"><span>' + (res.won ? '收夺灵气' : '残余灵气') + '</span><b>+' + res.qi + '</b></div>' +
      '<p class="eq-detail">' + detail.join(' · ') + '</p>' +
      '<p class="eq-note">' + (credited ? '已入账（现有灵气 ' + metaRecord.qi + '）· 可在山门商店兑换。' : '此局灵气已入账 · 现有灵气 ' + metaRecord.qi + '。') + '</p>';
    endingQi.hidden = false;
  }

  // ---- M5：新开一局、存档与帮助弹层 ----
  function disarmNewGame() {
    newGameArmed = false;
    newGameBtn.textContent = '新开一局';
    newGameBtn.classList.remove('arming');
    if (newGameTimer) { clearTimeout(newGameTimer); newGameTimer = null; }
  }

  function armNewGame() {
    newGameArmed = true;
    newGameBtn.textContent = '再点一次确认';
    newGameBtn.classList.add('arming');
    if (newGameTimer) clearTimeout(newGameTimer);
    newGameTimer = setTimeout(disarmNewGame, 3000);
  }

  function resetUiAfterLoad(keepSaveOpen) {
    disarmNewGame();
    hideEventToast();
    evolveModal.hidden = true;
    endingModal.hidden = true;
    helpModal.hidden = true;
    cultivatorsModal.hidden = true;
    boonsModal.hidden = true;
    intelModal.hidden = true;
    hideTutorialSilently();
    hideBoonLayer();
    hideOmenLayer();
    omenQueue = [];
    omenPrevSpeed = 0;
    lastOmenCount = state.omens.length;
    if (!keepSaveOpen) saveModal.hidden = true;
    saveText.value = '';
    prevSpeedBeforeModal = 0;
    modalPausedTime = false;
    resetTreePointerState();
    suppressTreeClick = false;
    selectedUpgradeId = null;
    endingShown = false;
    selectedId = null;
    renderer.setSelected(null);
    realmView.selectedId = null;
    realmView.hoverId = null;
    realmView.lastDraw = 0;
    if (realmMapCanvas) realmMapCanvas.style.cursor = 'default';
    lastEventKey = '';
    var log = state.eventLog;
    if (log.length) {
      var last = log[log.length - 1];
      lastEventKey = last.day + '|' + last.id;
    }
    resetNewsDom();
    renderer.setState(state);
    syncPathogenChip();
    setSpeed(0);
    updateStats();
    updateTracker();
    updateNews();
    updateEventToast();
    renderInfoPanel();
    renderer.render();
    if (isRealmPhase() && state.status === 'playing') renderRealm();
    if (state.status !== 'playing') showEnding();
    syncRealmLayer();
    resetTrend();
    syncBoonToast();
  }

  function startNewGame(opts) {
    opts = opts || {};
    var fresh = window.Engine.createGame({ seed: opts.seed || makeSeed(), difficulty: opts.difficulty || 'normal', meta: metaRecord });
    game.loadState(fresh.exportSave());
    if (opts.name) game.setPathogenName(opts.name);
    clearAutosave();
    resetUiAfterLoad(false);
    writeAutosave();
  }

  restartBtn.addEventListener('click', function () { startNewGame(); });

  function applyPathogenName() {
    var name = game.setPathogenName(pathogenInput.value);
    pathogenInput.value = name;
    syncPathogenChip();
    var saved = writeAutosave();
    if (name) {
      saveMsg('疫种已定名「' + name + '」' + (saved ? '，并写入自动存档。' : '。'), 'ok');
    } else {
      saveMsg('已清空疫种名。', 'ok');
    }
    updateSavePanel();
  }

  function panelsPauseTime() {
    return prefs.pauseOnPanels !== false;
  }

  function pauseForPanel() {
    if (panelsPauseTime()) {
      prevSpeedBeforeModal = speed;
      modalPausedTime = true;
      setSpeed(0);
    } else {
      modalPausedTime = false;
      prevSpeedBeforeModal = 0;
    }
  }

  function resumeAfterPanel() {
    if (!modalPausedTime) return;
    modalPausedTime = false;
    var resume = prevSpeedBeforeModal || 0;
    prevSpeedBeforeModal = 0;
    setSpeed(resume);
  }

  function openSaveModal() {
    if (!helpModal.hidden || !cultivatorsModal.hidden || !intelModal.hidden) return;
    pauseForPanel();
    saveMsg('');
    disarmNewGame();
    updateSavePanel();
    saveModal.hidden = false;
  }

  function closeSaveModal() {
    saveModal.hidden = true;
    resumeAfterPanel();
  }

  function openHelpModal() {
    if (!saveModal.hidden || !cultivatorsModal.hidden || !intelModal.hidden) return;
    pauseForPanel();
    helpModal.hidden = false;
  }

  function closeHelpModal() {
    helpModal.hidden = true;
    resumeAfterPanel();
  }

  // ---- §5.8A3 修士境界面板 / 化神异象层 ----
  function specRowHtml(opts) {
    return '<div class="realm-spec-row ' + opts.cls + '" role="listitem">' +
      '<span class="realm-spec-seal" aria-hidden="true">' + opts.seal + '</span>' +
      '<span class="realm-spec-name">' + opts.name + (opts.em ? '<em>' + opts.em + '</em>' : '') + '</span>' +
      '<span class="realm-spec-nums"><b>' + opts.count + '</b><span class="rs-meta">' + opts.meta + '</span></span>' +
      (opts.note ? '<span class="realm-spec-note">' + opts.note + '</span>' : '') +
    '</div>';
  }

  function renderHeavenRoster() {
    var info = game.getRealmInfo();
    if (!info || info.realm !== 'heaven') { cultivatorsBody.innerHTML = ''; return; }
    var c = info.classes;
    var ever15 = 0;
    for (var p = 0; p < info.palaces.length; p++) {
      if (info.palaces[p].layer >= 2 && info.palaces[p].ever) ever15++;
    }
    cultivatorsTopEl.textContent = '大道动摇 ' + (info.daosway ? '已动摇' : '未动摇') + ' · 全庭染疫 ' + (info.ratio * 100).toFixed(1) + '%';
    var html = '<p class="cult-intro">天庭九重天共十六宫，位格自真仙、金仙而至大罗。位格越高越不易染疫：真仙抗染、金仙次之，大罗唯昊天一位；大道未动摇时大罗宫封闭不染，二至九重十五宫尽曾染疫且全庭染疫达四成，大道动摇，一重天云桥方开。</p>';
    html += '<div class="realm-spec-list" role="list">';
    html += specRowHtml({
      cls: 'zhen', seal: '真', name: '真仙', count: fmtNum(c.zhen.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.zhen.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.zhen.R) + '</span>',
      note: '位格抗染 · 常驻各宫清修'
    });
    html += specRowHtml({
      cls: 'jin', seal: '金', name: '金仙', count: fmtNum(c.jin.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.jin.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.jin.R) + '</span>',
      note: '位格抗染更甚 · 各宫金仙'
    });
    var daluo = c.daluo;
    var daluoMeta;
    if (daluo.I > 0) daluoMeta = '<span class="rs-i">染疫中</span>';
    else if (daluo.ever) daluoMeta = '<span class="rs-r">已愈</span>';
    else if (info.daosway) daluoMeta = '<span class="rs-zero">未染</span>';
    else daluoMeta = '<span class="rs-zero">大道封闭</span>';
    html += specRowHtml({
      cls: 'daluo ' + (info.daosway ? 'unlocked' : 'locked'), seal: '罗', name: '大罗', em: '唯一 · 昊天', count: fmtNum(daluo.pop),
      meta: daluoMeta,
      note: info.daosway ? '大道已动摇 · 一重天大罗宫开放，昊天染疫即胜「大罗染劫」' : '大道未动摇 · 大罗宫封闭；需二至九重十五宫尽曾染疫且全庭染疫 ≥40%'
    });
    html += '</div>';
    html += '<p class="realm-roster-foot">动摇进度：十五宫曾染 <b>' + ever15 + ' / 15</b> · 全庭染疫 <b>' + (info.ratio * 100).toFixed(1) + '%</b> · 周天净世 <b>' + info.purge.toFixed(1) + '%</b></p>';
    cultivatorsBody.innerHTML = html;
  }

  function renderUnderworldRoster() {
    var info = game.getRealmInfo();
    if (!info || info.realm !== 'underworld') { cultivatorsBody.innerHTML = ''; return; }
    var c = info.classes;
    cultivatorsTopEl.textContent = '阎王蒙疫 ' + info.yanwangEverCount + ' / 10 · 全府染疫 ' + (info.ratio * 100).toFixed(1) + '%';
    var html = '<p class="cult-intro">地府无修为，只有鬼：十殿阎王为首领，其下判官、阴差与鬼卒游魂；地藏王常驻莲花池，不染疫。未染疫的阎王各以「十殿镇魂」压制全府感染力，却也令莲花池涨得更快；十殿阎王全部曾染疫即胜，莲花池满 100% 地藏王苏醒即败。</p>';
    html += '<div class="realm-spec-list" role="list">';
    html += specRowHtml({
      cls: 'yanwang', seal: '王', name: '十殿阎王', em: '蒙疫 ' + info.yanwangEverCount + ' / 10', count: fmtNum(c.yanwang.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.yanwang.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.yanwang.R) + '</span>',
      note: '各殿之首 · 未染者镇魂：全府感染力 ×0.98/名、莲花池速率 +2%/名'
    });
    html += '<details class="realm-kings"><summary>十殿名录（点击展开）</summary><div class="realm-king-list">';
    for (var h = 0; h < info.halls.length; h++) {
      var hall = info.halls[h];
      html += '<span class="realm-king' + (hall.yanwangEver ? ' ever' : '') + '">' + hall.king + '<i>' + (hall.yanwangEver ? '✓' : '') + '</i></span>';
    }
    html += '</div></details>';
    html += specRowHtml({
      cls: 'panguan', seal: '判', name: '判官', count: fmtNum(c.panguan.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.panguan.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.panguan.R) + '</span>',
      note: '轮回台染疫（≥20%）后：已愈判官每日 0.5% 返归易感'
    });
    html += specRowHtml({
      cls: 'yinchai', seal: '差', name: '阴差', em: '牛头马面 · 黑白无常 · 孟婆', count: fmtNum(c.yinchai.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.yinchai.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.yinchai.R) + '</span>',
      note: '行走各域的拘魂使者'
    });
    html += specRowHtml({
      cls: 'guizu', seal: '卒', name: '鬼卒 · 游魂', count: fmtNum(c.guizu.pop),
      meta: '<span class="rs-i">染 ' + fmtNum(c.guizu.I) + '</span><span class="rs-r">愈 ' + fmtNum(c.guizu.R) + '</span>',
      note: '数量最众 · 轮回失序后已愈者每日 0.5% 返归易感'
    });
    var dz = c.dizang;
    html += specRowHtml({
      cls: 'dizang', seal: '藏', name: '地藏王', em: '不染疫', count: fmtNum(dz.pop),
      meta: info.lotus >= 100 ? '<span class="rs-i">已苏醒</span>' : '<span class="rs-zero">池 ' + info.lotus.toFixed(1) + '%</span>',
      note: '常驻莲花池 · 莲花池进度满 100% 即苏醒，本局告败'
    });
    html += '</div>';
    html += '<p class="realm-roster-foot">莲花池 <b>' + info.lotus.toFixed(1) + '%</b>（' + info.lotusRate.toFixed(2) + '/日）· 度化受阻 <b>×' + info.lotusBlocks + '</b> · 十殿镇魂 <b>×' + info.zhenhunForce.toFixed(2) + '</b> · ' + (info.backdoor ? '<b>后门已启</b>' : '后门未启') + ' · ' + (info.reorder ? '<b>轮回失序</b>' : '轮回安定') + '</p>';
    cultivatorsBody.innerHTML = html;
  }

  function renderCultivators() {
    if (state.phase === 'heaven') { renderHeavenRoster(); return; }
    if (state.phase === 'underworld') { renderUnderworldRoster(); return; }
    var counts = game.getRealmCounts();
    var highest = game.getHighestRealm();
    var realms = window.Engine.REALMS;
    var total = 0;
    var maxCount = 0;
    for (var t = 1; t < counts.length; t++) {
      total += counts[t];
      if ((counts[t] || 0) > maxCount) maxCount = counts[t] || 0;
    }
    cultivatorsTopEl.textContent = '最高境界 · ' + highest.name + '（' + fmtNum(highest.count) + ' 人）';
    var html = '<p class="cult-intro">修士隐于诸域，自练气苦修至合道。境界越高，染疫与陨落之险越低；一旦有人合道，便会出手镇压瘟疫，本局即败。疫势愈盛，修士修行愈受压制。</p>';
    html += '<div class="cult-list" role="list">';
    for (var r = 0; r < realms.length; r++) {
      var realm = realms[r];
      var count = counts[r] || 0;
      if (r > 0 && count === 0) continue;
      var isTop = highest.realm > 0 && r === highest.realm;
      var isWarn = r === 5 || r === 10;
      var warnNote = r === 5 ? '冲刺合道 · 需重压' : (r === 10 ? '已合道 · 苍生之劫' : '');
      var barPct = r === 0 ? 100 : (maxCount > 0 ? Math.min(100, Math.max(count > 0 ? 3 : 0, Math.round((count / maxCount) * 100))) : 0);
      html += '<div class="cult-row' + (isTop ? ' top' : '') + (isWarn ? ' warn' : '') + '" role="listitem">' +
              '<span class="cult-name">' + (realm.label || realm.name) + (isTop ? '<em>当今最高</em>' : '') + '</span>' +
              '<span class="cult-bar" aria-hidden="true"><i style="width:' + barPct + '%"></i></span>' +
              '<span class="cult-count">' + fmtNum(count) + '</span>' +
              (isWarn ? '<span class="cult-warn-note">' + warnNote + '</span>' : '') +
              '</div>';
    }
    html += '</div>';
    html += '<p class="cult-foot">修士总数 ' + fmtNum(total) + ' 人 · 凡人 ' + fmtNum(counts[0] || 0) + ' 人</p>';
    cultivatorsBody.innerHTML = html;
  }

  function openCultivatorsModal() {
    if (!helpModal.hidden || !saveModal.hidden || !evolveModal.hidden || !intelModal.hidden) return;
    pauseForPanel();
    var titleEl = document.getElementById('cultivatorsTitle');
    if (titleEl) titleEl.textContent = state.phase === 'heaven' ? '仙谱' : state.phase === 'underworld' ? '鬼簿' : '修士境界';
    renderCultivators();
    cultivatorsModal.hidden = false;
  }

  function closeCultivatorsModal() {
    cultivatorsModal.hidden = true;
    resumeAfterPanel();
  }

  function isReducedMotion() {
    if (document.body.classList.contains('reduce-motion')) return true;
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function hideOmenLayer() {
    if (omenTimer) {
      clearTimeout(omenTimer);
      omenTimer = null;
    }
    omenLayer.hidden = true;
    omenLayer.classList.remove('show', 'static');
    omenLayer.removeAttribute('data-realm');
  }

  function setOmenTitle(title) {
    if (!omenTitleEl) return;
    omenTitleEl.textContent = '';
    var parts = String(title || '').split('，');
    for (var i = 0; i < parts.length; i++) {
      var chunk = parts[i] + (i < parts.length - 1 ? '，' : '');
      if (!chunk) continue;
      var span = document.createElement('span');
      span.className = 'omen-clause';
      span.textContent = chunk;
      omenTitleEl.appendChild(span);
    }
  }

  function playOmen(entry) {
    var realm = entry.realm || 4;
    var title = window.Engine.omenTitleFor(realm);
    if (title) setOmenTitle(title);
    var reg = entry.region ? DATA.byId[entry.region] : null;
    omenRegionEl.textContent = reg ? '（' + reg.name + '）' : '';
    omenLayer.setAttribute('data-realm', String(realm));
    omenLayer.classList.toggle('static', isReducedMotion());
    omenLayer.hidden = false;
    omenLayer.classList.remove('show');
    void omenLayer.offsetWidth;
    omenLayer.classList.add('show');
    FX.sfx('omen', realm);
    if (omenTimer) clearTimeout(omenTimer);
    omenTimer = setTimeout(finishOmen, OMEN_DURATIONS[realm] || OMEN_DURATION);
  }

  function queueOmens(entries, resumeSpeed) {
    if (!entries || !entries.length) return;
    omenPrevSpeed = resumeSpeed;
    setSpeed(0);
    omenQueue = entries.slice();
    playOmen(omenQueue.shift());
  }

  function finishOmen() {
    if (omenLayer.hidden) return;
    hideOmenLayer();
    if (omenQueue.length) {
      playOmen(omenQueue.shift());
      return;
    }
    var prev = omenPrevSpeed || 0;
    omenPrevSpeed = 0;
    if (state.status !== 'playing') {
      showEnding();
      return;
    }
    if (state.phase === 'choice') {
      setSpeed(0);
      writeAutosave();
      syncRealmLayer();
      updateHint();
      return;
    }
    if (state.status === 'playing' && state.phase === 'mortal') {
      writeAutosave();
      if (state.boonOffer) {
        showBoonOffer(prev);
        return;
      }
      setSpeed(prev);
    }
  }

  function exportSaveFile() {
    var save = game.exportSave();
    var text = JSON.stringify(save);
    saveText.value = text;
    if (state.status === 'playing') writeAutosave();
    updateSavePanel();
    var name = 'pandemic-save-' + state.seed + '-d' + state.day + '.json';
    var downloaded = false;
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      downloaded = true;
    } catch (e) {
      downloaded = false;
    }
    saveMsg(downloaded ? ('已导出 ' + name + '；存档文本也已填入下方，可复制备份。') : '已生成存档文本，请复制保存。', 'ok');
  }

  function importSaveText() {
    var text = saveText.value.trim();
    if (!text) { saveMsg('请先粘贴存档文本或选择存档文件。', 'err'); return; }
    try {
      game.loadState(text);
    } catch (e) {
      saveMsg(e && e.message ? e.message : '存档无效，未能载入。', 'err');
      return;
    }
    if (state.status === 'playing') writeAutosave();
    resetUiAfterLoad(true);
    updateSavePanel();
    saveMsg(state.status === 'playing'
      ? ('已载入存档：第 ' + state.day + ' 天，已同步为自动存档。')
      : ('已载入终局存档：第 ' + state.day + ' 天。'), 'ok');
  }

  openSaveBtn.addEventListener('click', openSaveModal);
  closeSaveBtn.addEventListener('click', closeSaveModal);
  saveModal.addEventListener('pointerdown', function (e) {
    if (e.target === saveModal) closeSaveModal();
  });
  applyNameBtn.addEventListener('click', applyPathogenName);
  pathogenInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyPathogenName();
    }
  });
  saveNowBtn.addEventListener('click', function () {
    if (state.status !== 'playing') { saveMsg('本局已终，无需保存进行中进度。', 'err'); return; }
    if (writeAutosave()) {
      updateSavePanel();
      saveMsg('已保存到本机自动存档（' + fmtClock(autoSavedAt) + '）。', 'ok');
    } else {
      saveMsg('保存失败：浏览器禁用了本地存储。', 'err');
    }
  });
  exportBtn.addEventListener('click', exportSaveFile);
  importFile.addEventListener('change', function () {
    var file = importFile.files && importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      saveText.value = String(reader.result || '');
      importFile.value = '';
      importSaveText();
    };
    reader.onerror = function () {
      importFile.value = '';
      saveMsg('文件读取失败。', 'err');
    };
    reader.readAsText(file);
  });
  importTextBtn.addEventListener('click', importSaveText);
  newGameBtn.addEventListener('click', function () {
    if (!newGameArmed) { armNewGame(); return; }
    disarmNewGame();
    startNewGame();
  });

  openHelpBtn.addEventListener('click', openHelpModal);
  closeHelpBtn.addEventListener('click', closeHelpModal);
  helpModal.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-help-target]') : null;
    if (!a) return;
    e.preventDefault();
    var sec = document.getElementById(a.getAttribute('data-help-target'));
    if (!sec) return;
    sec.open = true;
    if (sec.scrollIntoView) sec.scrollIntoView({ block: 'start', behavior: isReducedMotion() ? 'auto' : 'smooth' });
  });
  helpModal.addEventListener('pointerdown', function (e) {
    if (e.target === helpModal) closeHelpModal();
  });
  openCultivatorsBtn.addEventListener('click', openCultivatorsModal);
  closeCultivatorsBtn.addEventListener('click', closeCultivatorsModal);
  cultivatorsModal.addEventListener('pointerdown', function (e) {
    if (e.target === cultivatorsModal) closeCultivatorsModal();
  });
  omenLayer.addEventListener('click', finishOmen);

  // ---- §5.8C 机缘：卡牌图案、卡牌层、回看弹层 ----
  var BOON_ART = {
    dew: '<path d="M32 13c8 12 13 19 13 26a13 13 0 0 1-26 0c0-7 5-14 13-26Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M27 38a6 6 0 0 0 5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    wind: '<path d="M11 23h24a6 6 0 1 0-5.6-8M11 33h36a6 6 0 1 1-5.6 8M15 43h19a5 5 0 1 1-4.6 7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
    spark: '<path d="M32 10l4.2 17.8L54 32l-17.8 4.2L32 54l-4.2-17.8L10 32l17.8-4.2Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="32" cy="32" r="4.5" fill="currentColor"/>',
    flame: '<path d="M32 10c8 12 16 18 16 28a16 16 0 0 1-32 0c0-8 6-12 10-20 1 6 4 8 6 8-1-6-1-11 0-16Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M32 34c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12Z" fill="currentColor" fill-opacity=".55"/>',
    blade: '<path d="M32 8l6 14-2 18h-8l-2-18Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M22 42h20M32 42v12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="32" cy="55" r="2.2" fill="currentColor"/>',
    moon: '<path d="M40 12a21 21 0 1 0 12 32A17 17 0 1 1 40 12Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M45 20l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="currentColor"/>',
    talisman: '<path d="M20 12h24v40l-6-5-6 5-6-5-6 5Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M26 22h12M32 22v18M26 32h12M28 40l8-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    seal: '<rect x="18" y="18" width="28" height="28" rx="4" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M25 26h14M25 32h14M25 38h9M36 24v18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    orb: '<circle cx="32" cy="32" r="15" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M20 32a12 12 0 0 1 24 0M32 17v5M32 42v5M17 32h5M42 32h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="currentColor" fill-opacity=".5"/>',
    cloud: '<path d="M18 41a8 8 0 0 1 1.5-15.8A11 11 0 0 1 41 23a8 8 0 0 1 5 18Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M16 49c6-3 10 3 16 0s10 3 16 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    mist: '<path d="M12 24c5-6 9 6 14 0s9 6 14 0 9 6 12 1M12 34c5-6 9 6 14 0s9 6 14 0 9 6 12 1M16 44c5-5 8 5 13 0s8 5 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    gourd: '<path d="M32 13a6 6 0 0 1 5 9c8 4 12 11 12 18a17 17 0 0 1-34 0c0-7 4-14 12-18a6 6 0 0 1 5-9Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M23 35h18M32 13V8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    array: '<path d="M32 10l20 34H12ZM32 54L12 20h40Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="32" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="32" cy="32" r="2.4" fill="currentColor"/>',
    river: '<path d="M18 12c10 12-4 20 6 30s-2 12 6 14M40 12c-10 12 4 20-6 30" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M12 20h5M46 32h6M15 46h5M44 16h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    tide: '<path d="M8 42c8-12 18-12 24-4s16 8 24-4M8 52c8-10 18-10 24-3s16 7 24-2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M30 26c2-8 12-12 18-6-6 0-9 3-10 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    star: '<path d="M32 10l5 17 17 5-17 5-5 17-5-17-17-5 17-5Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="15" cy="16" r="2" fill="currentColor"/><circle cx="50" cy="49" r="2" fill="currentColor"/>',
    thunder: '<path d="M37 8L18 36h12l-4 20 20-30H34Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>',
    scroll: '<rect x="18" y="14" width="28" height="36" rx="3" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M14 10h36M14 54h36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M25 24h14M25 31h14M25 38h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    lotus: '<path d="M32 50C20 44 14 32 20 20c8 4 12 12 12 20 0-8 4-16 12-20 6 12 0 24-12 30Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M32 50c-6-10-6-20 0-28 6 8 6 18 0 28ZM14 46c8 2 14 4 18 6 4-2 10-4 18-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    eye: '<path d="M8 32c8-12 16-16 24-16s16 4 24 16c-8 12-16 16-24 16s-16-4-24-16Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="32" cy="32" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="32" cy="32" r="3.2" fill="currentColor"/><path d="M32 8v4M32 52v4M12 14l3 3M49 47l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  var BOON_RARITY_COLOR = { fan: '#8C8678', ling: '#4A6469', xian: '#9A7A34' };
  var boonView = { source: 'offer', stashIndex: -1, prevSpeed: 0 };

  function boonArtSvg(key, color) {
    var body = BOON_ART[key] || BOON_ART.scroll;
    return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" style="color:' + (color || '#4C463C') + '">' +
      '<circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-opacity=".28" stroke-width="1.4"/>' +
      '<circle cx="32" cy="32" r="24" fill="currentColor" fill-opacity=".07"/>' + body + '</svg>';
  }
  function rarityMeta(id) { return BOON.RARITIES[id] || { name: id, tier: 1, weight: 10 }; }
  function categoryMeta(id) { return BOON.CATEGORIES[id] || { name: id, color: '#4C463C', art: 'scroll' }; }
  function activePhase() {
    return (state.phase === 'heaven' || state.phase === 'underworld') ? state.phase : 'mortal';
  }
  function phaseName(phase) {
    return phase === 'heaven' ? '天庭' : phase === 'underworld' ? '地府' : '人界';
  }
  function boonOwnedCount(id) {
    var n = 0;
    for (var i = 0; i < state.boons.length; i++) if (state.boons[i].id === id) n++;
    return n;
  }
  function boonDecayScale(def, phase) {
    if (!phase || phase === 'mortal' || phase === 'choice') return 1;
    if (def.decay && typeof def.decay[phase] === 'number' && isFinite(def.decay[phase])) return def.decay[phase];
    return 1;
  }
  function boonEffectText(def, phase) {
    var fx = def.effects || {};
    var scale = boonDecayScale(def, phase);
    var parts = [];
    function pct(v) { var x = v * scale; return (x >= 0 ? '+' : '') + Math.round(x * 100) + '%'; }
    function num(v) { var r = Math.round(v * scale * 1000) / 1000; return (r >= 0 ? '+' : '') + String(r); }
    if (fx.infectivity) parts.push('传染性 ' + num(fx.infectivity));
    if (fx.severity) parts.push('严重性 ' + num(fx.severity));
    if (fx.lethality) parts.push('致死性 ' + num(fx.lethality));
    if (fx.recoveryMult) parts.push('康复率 ' + pct(fx.recoveryMult));
    if (fx.deathMult) parts.push('死亡率 ' + pct(fx.deathMult));
    if (fx.landSpreadMult) parts.push('陆路传播 ' + pct(fx.landSpreadMult));
    if (fx.airSpreadMult) parts.push('空运传播 ' + pct(fx.airSpreadMult));
    if (fx.seaSpreadMult) parts.push('海运传播 ' + pct(fx.seaSpreadMult));
    if (fx.dnaMult) parts.push('进化点获取 ' + pct(fx.dnaMult));
    if (fx.envFlat) parts.push('全环境传播 ' + pct(fx.envFlat));
    if (fx.wealthBonus) parts.push('富庶地区传播 ' + pct(fx.wealthBonus));
    if (fx.cureSlow) { var cs = fx.cureSlow * scale; parts.push('解药研究 ' + (cs > 0 ? '-' : '+') + Math.round(Math.abs(cs) * 100) + '%'); }
    if (fx.waning) parts.push('免疫逃逸 每日 ' + (fx.waning * scale * 100).toFixed(1) + '%');
    if (fx.cultivationSlow) { var cu = fx.cultivationSlow * scale; parts.push('修士修行 ' + (cu > 0 ? '-' : '+') + Math.round(Math.abs(cu) * 100) + '%'); }
    if (fx.waivePlus) parts.push('本局放弃机缘上限 +' + fx.waivePlus);
    return { text: parts.join(' · '), scale: scale, reduced: scale < 1, hasCost: !!(def.role && (def.role === '代价' || def.role === '风险' || def.role === '险招')) };
  }

  function boonCardHtml(opt, index) {
    var def = BOON.byId[opt.id];
    if (!def) return '';
    var rar = rarityMeta(def.rarity);
    var cat = categoryMeta(def.category);
    var eff = boonEffectText(def, activePhase());
    var owned = boonOwnedCount(def.id);
    var stack = BOON.isStackable(def);
    var tagParts = [stack ? ('可叠加' + (owned ? ' · 已持有 ×' + owned : '')) : '唯一'];
    if (def.decay) {
      var dParts = [];
      if (def.decay.heaven < 1) dParts.push('天庭 ×' + def.decay.heaven);
      if (def.decay.underworld < 1) dParts.push('地府 ×' + def.decay.underworld);
      if (dParts.length) tagParts.push('位面折减：' + dParts.join(' · '));
    }
    var canReroll = opt.rerollsLeft > 0;
    return '<article class="boon-card rar-' + def.rarity + '" data-slot="' + index + '" style="--accent:' + cat.color + ';--rarity:' + (BOON_RARITY_COLOR[def.rarity] || '#4C463C') + '">' +
      '<div class="boon-card-top">' +
        '<span class="boon-rarity">' + rar.name + '</span>' +
        '<span class="boon-cat">' + cat.name + '</span>' +
        (def.role ? '<span class="boon-role" data-role="' + treeEsc(def.role) + '">' + treeEsc(def.role) + '</span>' : '') +
        '<button type="button" class="boon-reroll" data-reroll="' + index + '"' + (canReroll ? '' : ' disabled') + ' title="重掷此卡一次，不消耗放弃机会">' + (canReroll ? '换一张' : '已换') + '</button>' +
      '</div>' +
      '<div class="boon-art">' + boonArtSvg(def.art || cat.art, cat.color) + '</div>' +
      '<div class="boon-text">' +
        '<h3 class="boon-name">' + def.name + '</h3>' +
        '<p class="boon-desc">' + def.desc + '</p>' +
        '<p class="boon-effect' + (eff.hasCost ? ' has-cost' : '') + '">' + eff.text + '</p>' +
        (eff.reduced ? '<p class="boon-decay">已折减 · ' + phaseName(activePhase()) + ' 位面 ×' + eff.scale + '</p>' : '') +
        '<p class="boon-tags">' + tagParts.join(' · ') + '</p>' +
      '</div>' +
      '<button type="button" class="boon-choose" data-choose="' + index + '">择此机缘</button>' +
    '</article>';
  }

  function currentBoonOfferRef() {
    if (boonView.source === 'stash') {
      if (boonView.stashIndex < 0 || boonView.stashIndex >= state.boonStash.length) return null;
      return state.boonStash[boonView.stashIndex];
    }
    return state.boonOffer || null;
  }
  function setBoonHint(text) { boonHint.textContent = text || ''; }

  function syncBoonToast() {
    if (!boonToast) return;
    var show = state.status === 'playing' && !!state.boonOffer && boonLayer.hidden &&
      endingModal.hidden && !menuLayerOpen() &&
      helpModal.hidden && saveModal.hidden && cultivatorsModal.hidden &&
      boonsModal.hidden && evolveModal.hidden && intelModal.hidden &&
      omenLayer.hidden && realmLayer.hidden;
    if (show) {
      var stashN = state.boonStash ? state.boonStash.length : 0;
      boonToastText.textContent = '机缘临身 · 待择 1 项' + (stashN > 0 ? ' · 暂存 ' + stashN : '');
    }
    boonToast.hidden = !show;
  }

  function updateBoonBadge() {
    var n = state.status === 'playing' ? ((state.boonOffer ? 1 : 0) + (state.boonStash ? state.boonStash.length : 0)) : 0;
    if (n > 0) {
      boonBadge.textContent = String(n);
      boonBadge.hidden = false;
      openBoonsBtn.title = '机缘（B）：' + n + ' 项待择';
    } else {
      boonBadge.hidden = true;
      boonBadge.textContent = '';
      openBoonsBtn.title = '机缘（B）';
    }
    syncBoonToast();
  }

  function renderBoonLayer() {
    var ref = currentBoonOfferRef();
    if (!ref) { hideBoonLayer(); return; }
    var fromStash = boonView.source === 'stash';
    var phase = activePhase();
    var html = '';
    for (var i = 0; i < ref.options.length; i++) html += boonCardHtml(ref.options[i], i);
    boonCards.innerHTML = html;
    boonKicker.textContent = fromStash ? '暂存机缘 · 补择其一' : '机缘临身 · 三选一';
    boonTitle.textContent = fromStash ? '补择机缘' : '择一机缘';
    var rerollsPerCard = BOON.REROLLS_PER_OPTION + (state.boonRerollBonus || 0);
    var stashCap = state.boonStashMax || BOON.STASH_MAX;
    var sub = '曾染疫地区达 ' + ref.milestone + ' 处所赐 · 每张卡可单独刷新 ' + rerollsPerCard + ' 次（不耗放弃机会）';
    if (phase !== 'mortal') sub += ' · 当前' + phaseName(phase) + '位面，效果已折减';
    if (!fromStash) sub += ' · 可稍后处理（不阻推演），冷却 ' + window.Engine.constants.BOON_COOLDOWN_DAYS + ' 日';
    boonSub.textContent = sub;
    boonWaiveLeft.textContent = '放弃机会 ' + state.boonWaiveUsed + ' / ' + state.boonWaiveMax;
    boonStashCount.textContent = '暂存 ' + state.boonStash.length + ' / ' + stashCap;
    var waiveLeft = state.boonWaiveMax - state.boonWaiveUsed;
    boonWaiveBtn.disabled = waiveLeft <= 0;
    boonWaiveBtn.textContent = waiveLeft > 0 ? '放弃（余 ' + waiveLeft + '）' : '放弃机会已尽';
    if (fromStash) {
      boonStashBtn.hidden = true;
      if (boonLaterBtn) boonLaterBtn.hidden = true;
    } else {
      boonStashBtn.hidden = false;
      if (boonLaterBtn) boonLaterBtn.hidden = false;
      var full = state.boonStash.length >= stashCap;
      boonStashBtn.disabled = full;
      boonStashBtn.textContent = full ? '暂存已满' : '暂存此机缘';
    }
    boonBackBtn.hidden = !fromStash;
    setBoonHint('');
  }

  function showBoonOffer(prevOverride) {
    if (!state.boonOffer || state.status !== 'playing') return;
    if (!boonLayer.hidden) return;
    boonView.source = 'offer';
    boonView.stashIndex = -1;
    boonView.prevSpeed = typeof prevOverride === 'number' ? prevOverride : speed;
    setSpeed(0);
    boonLayer.dataset.source = 'offer';
    boonLayer.hidden = false;
    renderBoonLayer();
    void boonLayer.offsetWidth;
    boonLayer.classList.add('show');
    updateBoonBadge();
    FX.sfx('boonOffer');
  }

  function openBoonStashLayer(index) {
    if (!state.boonStash[index]) return;
    boonView.source = 'stash';
    boonView.stashIndex = index;
    boonView.prevSpeed = 0;
    boonLayer.dataset.source = 'stash';
    boonLayer.hidden = false;
    renderBoonLayer();
    void boonLayer.offsetWidth;
    boonLayer.classList.add('show');
  }

  function hideBoonLayer() {
    boonLayer.hidden = true;
    boonLayer.classList.remove('show');
    delete boonLayer.dataset.source;
    boonView.source = 'offer';
    boonView.stashIndex = -1;
    syncBoonToast();
  }

  function laterBoonLayer() {
    if (boonLayer.hidden) return;
    if (boonView.source === 'stash') { backFromBoonLayer(); return; }
    var prev = boonView.prevSpeed || 0;
    hideBoonLayer();
    if (!boonsModal.hidden) renderBoonsModal();
    syncBoonToast();
    if (state.status === 'playing' && state.phase !== 'choice') setSpeed(prev);
  }

  function syncAfterBoonAction() {
    writeAutosave();
    updateStats();
    updateTracker();
    updateNews();
    if (isRealmPhase()) renderRealm(); else renderer.render();
    renderInfoPanel();
    syncRealmLayer();
    if (state.status !== 'playing') {
      hideBoonLayer();
      clearAutosave();
      showEnding();
    }
  }

  function resolveBoonLayer() {
    var fromStash = boonView.source === 'stash';
    var prev = boonView.prevSpeed || 0;
    hideBoonLayer();
    syncAfterBoonAction();
    if (fromStash) {
      if (!boonsModal.hidden) renderBoonsModal();
      return;
    }
    if (state.status === 'playing' && state.phase !== 'choice') setSpeed(prev);
  }

  function backFromBoonLayer() {
    if (boonLayer.hidden) return;
    hideBoonLayer();
    if (!boonsModal.hidden) renderBoonsModal();
  }

  boonCards.addEventListener('click', function (e) {
    var rerollBtn = e.target.closest('button[data-reroll]');
    if (rerollBtn) {
      var idx = Number(rerollBtn.getAttribute('data-reroll'));
      var stashRef = boonView.source === 'stash' ? boonView.stashIndex : undefined;
      var res = game.rerollBoon(idx, stashRef);
      if (!res.ok) { setBoonHint(uiDna(res.message) || '无法刷新'); return; }
      renderBoonLayer();
      writeAutosave();
      updateBoonBadge();
      if (!boonsModal.hidden) renderBoonsModal();
      return;
    }
    var chooseBtn = e.target.closest('button[data-choose]');
    if (chooseBtn) {
      var cidx = Number(chooseBtn.getAttribute('data-choose'));
      var stashRef2 = boonView.source === 'stash' ? boonView.stashIndex : undefined;
      var cres = game.chooseBoon(cidx, stashRef2);
      if (!cres.ok) { setBoonHint(uiDna(cres.message) || '无法选择'); FX.sfx('deny'); return; }
      FX.sfx('buy');
      resolveBoonLayer();
    }
  });

  boonStashBtn.addEventListener('click', function () {
    if (boonView.source === 'stash') return;
    var res = game.stashBoon();
    if (!res.ok) { setBoonHint(uiDna(res.message) || '无法暂存'); FX.sfx('deny'); return; }
    FX.sfx('gate');
    resolveBoonLayer();
  });

  boonWaiveBtn.addEventListener('click', function () {
    var stashRef = boonView.source === 'stash' ? boonView.stashIndex : undefined;
    var res = game.waiveBoon(stashRef);
    if (!res.ok) { setBoonHint(uiDna(res.message) || '无法放弃'); FX.sfx('deny'); return; }
    FX.sfx('deny');
    resolveBoonLayer();
  });

  boonBackBtn.addEventListener('click', backFromBoonLayer);
  if (boonLaterBtn) boonLaterBtn.addEventListener('click', laterBoonLayer);
  if (boonToast) boonToast.addEventListener('click', function () {
    if (state.boonOffer) showBoonOffer(speed);
  });

  function ownedBoonsSummaryHtml() {
    if (!state.boons.length) {
      return '<p class="meta-empty">尚未获得机缘。曾染疫地区达到 1、5、10、15、20、25、30、35 时会触发三选一。</p>';
    }
    var counts = {};
    var order = [];
    for (var i = 0; i < state.boons.length; i++) {
      var b = state.boons[i];
      if (!counts[b.id]) {
        counts[b.id] = { def: BOON.byId[b.id], count: 0, day: b.day, phase: b.phase };
        order.push(b.id);
      }
      counts[b.id].count++;
      counts[b.id].day = b.day;
      counts[b.id].phase = b.phase;
    }
    var phase = activePhase();
    var html = '<div class="boon-owned">';
    for (var k = 0; k < order.length; k++) {
      var item = counts[order[k]];
      var def = item.def;
      if (!def) continue;
      var cat = categoryMeta(def.category);
      var eff = boonEffectText(def, phase);
      var rar = rarityMeta(def.rarity);
      html += '<div class="boon-owned-row" style="--accent:' + cat.color + '">' +
        '<span class="boon-owned-art">' + boonArtSvg(def.art || cat.art, cat.color) + '</span>' +
        '<div class="boon-owned-info">' +
          '<div class="boon-owned-top"><b>' + def.name + '</b><span class="boon-owned-rar">' + rar.name + '</span><span class="boon-owned-cat">' + cat.name + '</span>' + (def.role ? '<span class="boon-role" data-role="' + treeEsc(def.role) + '">' + treeEsc(def.role) + '</span>' : '') + (item.count > 1 ? '<span class="boon-owned-x">×' + item.count + '</span>' : '') + '</div>' +
          '<p class="boon-owned-eff">' + eff.text + (eff.reduced ? ' <em>已折减（' + phaseName(phase) + ' ×' + eff.scale + '）</em>' : '') + '</p>' +
          '<p class="boon-owned-meta">初得于第 ' + item.day + ' 天 · ' + phaseName(item.phase) + '</p>' +
        '</div></div>';
    }
    return html + '</div>';
  }

  function renderBoonsModal() {
    var stashCap = state.boonStashMax || BOON.STASH_MAX;
    boonsStatus.textContent = '已得 ' + state.boons.length + ' · 放弃 ' + state.boonWaiveUsed + '/' + state.boonWaiveMax + ' · 暂存 ' + state.boonStash.length + '/' + stashCap;
    var html = '';
    if (state.boonOffer) {
      html += '<section><h3>待选机缘</h3><div class="boon-stash-list"><button type="button" class="btn-line" data-boon-pending="1">打开本次三选一</button></div></section>';
    }
    html += '<section><h3>暂存机缘（' + state.boonStash.length + '/' + stashCap + '）</h3>';
    if (!state.boonStash.length) {
      html += '<p class="meta-empty">暂存队列为空。机缘触发时若一时难决，可先暂存，之后回来补择。</p>';
    } else {
      html += '<div class="boon-stash-list">';
      for (var i = 0; i < state.boonStash.length; i++) {
        var offer = state.boonStash[i];
        var names = [];
        for (var o = 0; o < offer.options.length; o++) {
          var d = BOON.byId[offer.options[o].id];
          if (d) names.push(d.name + '（' + rarityMeta(d.rarity).name + '）');
        }
        html += '<div class="boon-stash-row"><div class="boon-stash-info"><b>第 ' + offer.milestone + ' 域机缘</b><span>' + names.join(' / ') + '</span></div>' +
          '<button type="button" class="btn-line" data-boon-open="' + i + '">补择</button></div>';
      }
      html += '</div>';
    }
    html += '</section>';
    html += '<section><h3>已获机缘</h3>' + ownedBoonsSummaryHtml() + '</section>';
    boonsBody.innerHTML = html;
  }

  function openBoonsFlow() {
    if (menuLayerOpen() || !endingModal.hidden || !evolveModal.hidden || !boonLayer.hidden || !intelModal.hidden) return;
    if (state.boonOffer) {
      showBoonOffer(speed);
      return;
    }
    if (!boonsModal.hidden) return;
    pauseForPanel();
    renderBoonsModal();
    boonsModal.hidden = false;
  }

  function closeBoonsModal() {
    boonsModal.hidden = true;
    if (!boonLayer.hidden) return;
    resumeAfterPanel();
  }

  boonsBody.addEventListener('click', function (e) {
    var pend = e.target.closest('button[data-boon-pending]');
    if (pend) {
      if (state.boonOffer) {
        var pendingPrev = modalPausedTime ? (prevSpeedBeforeModal || 0) : speed;
        modalPausedTime = false;
        prevSpeedBeforeModal = 0;
        boonsModal.hidden = true;
        showBoonOffer(pendingPrev);
      }
      return;
    }
    var btn = e.target.closest('button[data-boon-open]');
    if (!btn) return;
    openBoonStashLayer(Number(btn.getAttribute('data-boon-open')));
  });
  openBoonsBtn.addEventListener('click', openBoonsFlow);
  closeBoonsBtn.addEventListener('click', closeBoonsModal);
  boonsModal.addEventListener('pointerdown', function (e) {
    if (e.target === boonsModal) closeBoonsModal();
  });

  // ---- 启动页 / 主菜单 / 举疫旗页（§5.8） ----
  var gateScreen = document.getElementById('gateScreen');
  var menuScreen = document.getElementById('menuScreen');
  var setupScreen = document.getElementById('setupScreen');
  var savesScreen = document.getElementById('savesScreen');
  var settingsScreen = document.getElementById('settingsScreen');
  var shopScreen = document.getElementById('shopScreen');
  var vaultScreen = document.getElementById('vaultScreen');
  var noticeModal = document.getElementById('noticeModal');
  var menuQiEl = document.getElementById('menuQi');
  var setupBonusEl = document.getElementById('setupBonus');
  var shopQiEl = document.getElementById('shopQi');
  var shopListEl = document.getElementById('shopList');
  var shopMsgEl = document.getElementById('shopMsg');
  var vaultQiEl = document.getElementById('vaultQi');
  var vaultSummaryEl = document.getElementById('vaultSummary');
  var vaultListEl = document.getElementById('vaultList');
  var setupDiffEl = document.getElementById('setupDiff');
  var setupNameEl = document.getElementById('setupName');
  var setupSeedEl = document.getElementById('setupSeed');
  var menuSavesInfo = document.getElementById('menuSavesInfo');
  var menuSavesMsg = document.getElementById('menuSavesMsg');
  var menuSettingsMsg = document.getElementById('menuSettingsMsg');
  var menuResumeBtn = document.getElementById('menuResumeBtn');
  var menuDelBtn = document.getElementById('menuDelBtn');
  var noticeTitleEl = document.getElementById('noticeTitle');
  var noticeTextEl = document.getElementById('noticeText');
  var reduceMotionChk = document.getElementById('reduceMotionChk');
  var pauseOnPanelChk = document.getElementById('pauseOnPanelChk');
  var PREFS_KEY = 'pandemic-web-prefs';
  var NAME_IDEAS = ['黑风疫', '赤雾瘴', '白骨晦', '幽息蛊', '蚀仙尘', '六垢腐', '阴火疴', '道殇瘟'];
  var DIFF_NOTES = { easy: '疫路顺风', normal: '世事均衡', hard: '天网恢恢' };
  var setupPick = { difficulty: 'normal' };
  var delArmed = false;
  var clearArmed = false;

  function readPrefs() {
    try { return JSON.parse(window.localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { return {}; }
  }
  function writePrefs(p) {
    try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) { /* 存储不可用时忽略 */ }
  }
  var prefs = readPrefs();
  if (prefs.reduceMotion) document.body.classList.add('reduce-motion');
  reduceMotionChk.checked = !!prefs.reduceMotion;
  pauseOnPanelChk.checked = prefs.pauseOnPanels !== false;

  // ---- 音频层（src/audio.js 程序化合成，首次交互解锁，M 键或顶栏「音」开关）----
  var FX = window.AudioFX || {
    unlock: function () {}, setMood: function () {}, sfx: function () {},
    setMuted: function () {}, isMuted: function () { return true; }, setActive: function () {}
  };
  var audioToggle = document.getElementById('audioToggle');
  var lastAudioMood = '';

  function applyAudioToggleUI() {
    var off = !!prefs.muted;
    audioToggle.textContent = off ? '静音' : '音效';
    audioToggle.classList.toggle('off', off);
    audioToggle.title = (off ? '恢复音乐与音效' : '静音音乐与音效') + '（M）';
  }
  function toggleAudio() {
    prefs.muted = !prefs.muted;
    writePrefs(prefs);
    FX.setMuted(prefs.muted);
    applyAudioToggleUI();
    if (!prefs.muted) FX.sfx('click');
  }
  function computeAudioMood() {
    if (menuLayerOpen()) return 'menu';
    if (state.status !== 'playing') return 'epilogue';
    if (state.phase === 'choice') return 'choice';
    if (state.phase === 'heaven') return 'heaven';
    if (state.phase === 'underworld') return 'underworld';
    return 'mortal';
  }
  function unlockAudioOnce() {
    document.removeEventListener('pointerdown', unlockAudioOnce, true);
    document.removeEventListener('keydown', unlockAudioOnce, true);
    FX.unlock();
  }
  document.addEventListener('pointerdown', unlockAudioOnce, true);
  document.addEventListener('keydown', unlockAudioOnce, true);
  audioToggle.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleAudio();
  });
  // 全局按钮点击轻音（audioToggle 自带反馈，排除避免叠音）
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b || b.disabled || b === audioToggle) return;
    if (typeof tutActive !== 'undefined' && tutActive && (b.id === 'openEvolve' || b.classList.contains('top-btn'))) hideTutorialSilently();
    FX.sfx('click');
  });
  FX.setMuted(!!prefs.muted);
  applyAudioToggleUI();
  FX.setMood(computeAudioMood());

  function menuLayerOpen() {
    return !gateScreen.hidden || !menuScreen.hidden || !setupScreen.hidden ||
           !savesScreen.hidden || !settingsScreen.hidden || !noticeModal.hidden ||
           !shopScreen.hidden || !vaultScreen.hidden;
  }
  function closeMenuScreens() {
    gateScreen.hidden = true;
    menuScreen.hidden = true;
    setupScreen.hidden = true;
    savesScreen.hidden = true;
    settingsScreen.hidden = true;
    noticeModal.hidden = true;
    shopScreen.hidden = true;
    vaultScreen.hidden = true;
  }
  function showMenuScreen(el) {
    closeMenuScreens();
    el.hidden = false;
    syncMetaUi();
  }
  function pendingSave() {
    var raw = readSaveRaw();
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      return (parsed && parsed.state && parsed.state.status === 'playing') ? parsed : null;
    } catch (e) {
      return null;
    }
  }
  function fmtSavedAt(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function disarmMenuBtns() {
    delArmed = false;
    clearArmed = false;
    menuDelBtn.textContent = '删除存档';
    document.getElementById('clearDataBtn').textContent = '清除';
  }
  function updateSavesView() {
    menuSavesMsg.textContent = '';
    disarmMenuBtns();
    var p = pendingSave();
    var hasPlaying = !!p || state.status === 'playing';
    if (p) {
      var s = p.state;
      var diff = window.Engine.DIFFICULTIES[s.difficulty];
      var parts = ['进行中：第 ' + s.day + ' 天 · 难度 ' + (diff ? diff.name : s.difficulty)];
      if (s.pathogenName) parts.push('疫种「' + s.pathogenName + '」');
      parts.push('种子 ' + s.seed);
      var when = fmtSavedAt(p.savedAt);
      if (when) parts.push('存于 ' + when);
      menuSavesInfo.textContent = parts.join(' · ');
    } else if (state.status === 'playing' && state.day > 0) {
      var diff2 = window.Engine.DIFFICULTIES[state.difficulty];
      menuSavesInfo.textContent = '本局未存档：第 ' + state.day + ' 天 · 难度 ' + (diff2 ? diff2.name : state.difficulty) + ' · 种子 ' + state.seed;
    } else {
      menuSavesInfo.textContent = '本机暂无存档。';
    }
    menuResumeBtn.disabled = !hasPlaying;
    menuDelBtn.disabled = !p;
  }
  function renderSetupDiff() {
    var html = '';
    var order = ['easy', 'normal', 'hard'];
    for (var i = 0; i < order.length; i++) {
      var d = window.Engine.DIFFICULTIES[order[i]];
      var active = setupPick.difficulty === d.id;
      var tip = '初始进化点 ' + d.startDna + ' · 进化点获取 ×' + d.dnaGain + ' · 警觉 ×' + d.awarenessMult + ' · 解药 ×' + d.cureMult + ' · 修士 ×' + d.cultivationMult;
      html += '<button type="button" role="radio" aria-checked="' + active + '" data-diff="' + d.id + '" class="diff-card' + (active ? ' active' : '') + '" title="' + tip + '"><i class="diff-check" aria-hidden="true">✓</i><b>' + d.name + '</b><span>' + (DIFF_NOTES[d.id] || '') + '</span></button>';
    }
    setupDiffEl.innerHTML = html;
  }
  function openSetup() {
    setupPick.difficulty = 'normal';
    setupNameEl.value = state.pathogenName || '';
    setupSeedEl.value = String(makeSeed());
    syncMetaUi();
    renderSetupDiff();
    showMenuScreen(setupScreen);
  }

  // ---- §5.8A2 灵气：商店 / 仓库 ----
  var META_MOD_TEXT = {
    infectivity: function (v) { return '局内传染性 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    severity: function (v) { return '局内严重性 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    lethality: function (v) { return '局内致死性 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    recoveryMult: function (v) { return '康复率 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    deathMult: function (v) { return '死亡率 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    landSpreadMult: function (v) { return '陆路传播 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    airSpreadMult: function (v) { return '空运传播 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    seaSpreadMult: function (v) { return '海运传播 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    dnaMult: function (v) { return '进化点获取 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
    envFlat: function (v) { return '环境传播 ' + (v >= 0 ? '+' : '') + (Math.round(v * 100) / 100); },
    wealthBonus: function (v) { return '富庶地区传播 ' + (v >= 0 ? '+' : '') + (Math.round(v * 100) / 100); },
    cureSlow: function (v) { return '解药推进 ' + (v > 0 ? '-' : '+') + Math.round(Math.abs(v) * 100) + '%'; },
    waning: function (v) { return '免疫逃逸 +' + v + '/日'; },
    cultivationSlow: function (v) { return '修士修行速度 ' + (v > 0 ? '-' : '+') + Math.round(Math.abs(v) * 100) + '%'; }
  };
  function metaModifierText(fx, lv) {
    var parts = [];
    for (var k in fx) {
      if (k === 'type' || !Object.prototype.hasOwnProperty.call(fx, k)) continue;
      if (typeof fx[k] !== 'number' || !isFinite(fx[k])) continue;
      var fn = META_MOD_TEXT[k];
      var val = fx[k] * (lv || 1);
      parts.push(fn ? fn(val) : (k + ' ' + val));
    }
    return parts.join('，');
  }
  function metaEffectText(item, lv) {
    var fx = item.effect || {};
    var value = (fx.value || 0) * (lv || 1);
    if (fx.type === 'boonWaiveMax') return '机缘放弃机会上限 +' + value + ' / 每局';
    if (fx.type === 'boonStashMax') return '机缘暂存队列上限 +' + value;
    if (fx.type === 'boonRerollPlus') return '机缘每卡刷新次数 +' + value;
    if (fx.type === 'startDna') return '开局进化点 +' + value;
    if (fx.type === 'dnaMult') return '局内进化点获取 +' + Math.round(value * 100) + '%';
    if (fx.type === 'qiGainMult') return '对局结算灵气 +' + Math.round(value * 100) + '%（首通不另乘）';
    if (fx.type === 'modifier') return metaModifierText(fx, lv);
    return '';
  }
  function itemRarityName(id) { return (BOON.RARITIES[id] && BOON.RARITIES[id].name) || id; }
  function syncMetaUi() {
    var qi = metaRecord.qi || 0;
    if (menuQiEl) menuQiEl.textContent = '局外灵气 ' + qi;
    if (shopQiEl) shopQiEl.textContent = String(qi);
    if (vaultQiEl) vaultQiEl.textContent = String(qi);
    if (setupBonusEl) {
      var summary = uiDna(META.summarizeBonuses(META.computeBonuses(metaRecord)));
      setupBonusEl.textContent = summary ? ('仓库加成 · ' + summary) : '仓库暂无装备加成 · 可在山门商店兑换';
      setupBonusEl.hidden = false;
    }
  }
  function renderShop() {
    var html = '';
    for (var i = 0; i < META.SHOP_ITEMS.length; i++) {
      var item = META.SHOP_ITEMS[i];
      var lv = META.getLevel(metaRecord, item.id);
      var maxLv = item.prices.length;
      var check = META.canBuy(metaRecord, item.id);
      var color = BOON_RARITY_COLOR[item.rarity] || '#4C463C';
      var effectNow = lv > 0 ? metaEffectText(item, lv) : '';
      var effectNext = check.ok ? metaEffectText(item, lv + 1) : '';
      var btnLabel, btnDisabled = false;
      if (check.ok) btnLabel = '兑换 · 灵气 ' + check.price;
      else if (check.reason === 'maxed') { btnLabel = '已至上限'; btnDisabled = true; }
      else if (check.reason === 'qi') { btnLabel = '灵气不足（需 ' + check.price + '）'; btnDisabled = true; }
      else { btnLabel = '不可兑换'; btnDisabled = true; }
      html += '<div class="meta-card' + (lv > 0 ? ' owned' : '') + '" style="--accent:' + color + '">' +
        '<span class="meta-art">' + boonArtSvg(item.art || 'scroll', color) + '</span>' +
        '<div class="meta-info">' +
          '<div class="meta-top"><span class="meta-name">' + item.name + '</span>' +
            '<span class="meta-rar">' + itemRarityName(item.rarity) + '</span>' +
            '<span class="meta-cat">' + (META.ITEM_CATEGORIES[item.category] || item.category) + '</span>' +
            '<span class="meta-lv">Lv.' + lv + ' / ' + maxLv + '</span></div>' +
          '<p class="meta-desc">' + uiDna(item.desc) + '</p>' +
          '<p class="meta-effect">' + (effectNow ? ('当前：' + effectNow + (effectNext ? ' → ' + effectNext : '')) : ('首层：' + metaEffectText(item, 1))) + '</p>' +
        '</div>' +
        '<div class="meta-side"><button type="button" class="buy-btn' + (check.ok ? '' : ' maxed') + '" data-shop-buy="' + item.id + '"' + (btnDisabled ? ' disabled' : '') + '>' + btnLabel + '</button></div>' +
      '</div>';
    }
    shopListEl.innerHTML = html;
    syncMetaUi();
  }
  function renderVault() {
    var bonuses = META.computeBonuses(metaRecord);
    var summary = uiDna(META.summarizeBonuses(bonuses));
    vaultSummaryEl.textContent = '装备加成：' + (summary || '暂无') + ' · 已通关 ' + (metaRecord.wins || 0) + ' 次 · 对局 ' + (metaRecord.runs || 0) + ' 局';
    var html = '';
    var ownedCount = 0;
    for (var i = 0; i < META.SHOP_ITEMS.length; i++) {
      var item = META.SHOP_ITEMS[i];
      var lv = META.getLevel(metaRecord, item.id);
      if (lv <= 0) continue;
      ownedCount++;
      var on = META.isEquipped(metaRecord, item.id);
      var color = BOON_RARITY_COLOR[item.rarity] || '#4C463C';
      html += '<div class="meta-card vault-card' + (on ? ' equipped' : ' off') + '" style="--accent:' + color + '">' +
        '<span class="meta-art">' + boonArtSvg(item.art || 'scroll', color) + '</span>' +
        '<div class="meta-info">' +
          '<div class="meta-top"><span class="meta-name">' + item.name + '</span>' +
            '<span class="meta-rar">' + itemRarityName(item.rarity) + '</span>' +
            '<span class="meta-lv">Lv.' + lv + ' / ' + item.prices.length + '</span></div>' +
          '<p class="meta-desc">' + uiDna(item.desc) + '</p>' +
          '<p class="meta-effect">' + metaEffectText(item, lv) + '</p>' +
        '</div>' +
        '<div class="meta-side"><button type="button" class="btn-line" data-vault-toggle="' + item.id + '">' + (on ? '卸下' : '装备') + '</button></div>' +
      '</div>';
    }
    if (!ownedCount) html = '<p class="meta-empty">仓库空虚。先在商店以灵气兑换商品，再回来装备；装备的永久被动会在下次开局时生效。</p>';
    vaultListEl.innerHTML = html;
    syncMetaUi();
  }
  function openShop() {
    shopMsgEl.textContent = '';
    renderShop();
    showMenuScreen(shopScreen);
  }
  function openVault() {
    renderVault();
    showMenuScreen(vaultScreen);
  }
  function openNotice(title, text) {
    noticeTitleEl.textContent = title;
    noticeTextEl.textContent = text;
    showMenuScreen(noticeModal);
  }

  gateScreen.addEventListener('click', function () {
    showMenuScreen(menuScreen);
  });
  document.getElementById('menuStartBtn').addEventListener('click', openSetup);
  document.getElementById('menuSaveBtn').addEventListener('click', function () {
    updateSavesView();
    showMenuScreen(savesScreen);
  });
  document.getElementById('menuSettingsBtn').addEventListener('click', function () {
    menuSettingsMsg.textContent = '';
    disarmMenuBtns();
    showMenuScreen(settingsScreen);
  });
  document.getElementById('menuShopBtn').addEventListener('click', openShop);
  document.getElementById('menuVaultBtn').addEventListener('click', openVault);
  document.getElementById('shopBackBtn').addEventListener('click', function () { showMenuScreen(menuScreen); });
  document.getElementById('vaultBackBtn').addEventListener('click', function () { showMenuScreen(menuScreen); });
  shopListEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-shop-buy]');
    if (!btn) return;
    var id = btn.getAttribute('data-shop-buy');
    var item = META.getItem(id);
    var res = META.buy(metaRecord, id);
    if (!res.ok) {
      FX.sfx('deny');
      var reason = res.reason === 'qi' ? ('灵气不足（需要 ' + res.price + '）') : (uiDna(res.message) || '无法兑换');
      shopMsgEl.textContent = reason;
      shopMsgEl.className = 'save-msg err';
      return;
    }
    writeMeta();
    renderShop();
    FX.sfx('buy');
    var okText = '已兑换「' + (item ? item.name : id) + '」至 Lv.' + res.level + '，已收入仓库并自动装备，下次开局生效。';
    shopMsgEl.textContent = okText;
    shopMsgEl.className = 'save-msg ok';
  });
  vaultListEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-vault-toggle]');
    if (!btn) return;
    var id = btn.getAttribute('data-vault-toggle');
    var cur = META.isEquipped(metaRecord, id);
    if (!META.setEquipped(metaRecord, id, !cur)) return;
    writeMeta();
    renderVault();
  });
  document.getElementById('noticeOkBtn').addEventListener('click', function () {
    showMenuScreen(menuScreen);
  });
  document.getElementById('setupBackBtn').addEventListener('click', function () {
    showMenuScreen(menuScreen);
  });
  document.getElementById('savesBackBtn').addEventListener('click', function () {
    showMenuScreen(menuScreen);
  });
  document.getElementById('settingsBackBtn').addEventListener('click', function () {
    showMenuScreen(menuScreen);
  });
  setupDiffEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-diff]');
    if (!btn) return;
    setupPick.difficulty = btn.getAttribute('data-diff');
    renderSetupDiff();
  });
  document.getElementById('setupNameRoll').addEventListener('click', function () {
    setupNameEl.value = NAME_IDEAS[Math.floor(Math.random() * NAME_IDEAS.length)];
  });
  document.getElementById('setupSeedRoll').addEventListener('click', function () {
    setupSeedEl.value = String(makeSeed());
  });
  document.getElementById('setupGoBtn').addEventListener('click', function () {
    var seedNum = parseInt(setupSeedEl.value, 10);
    startNewGame({
      seed: isFinite(seedNum) && seedNum > 0 ? seedNum : makeSeed(),
      difficulty: setupPick.difficulty,
      name: setupNameEl.value
    });
    closeMenuScreens();
    syncBoonToast();
    maybeStartTutorial();
  });
  menuResumeBtn.addEventListener('click', function () {
    var p = pendingSave();
    if (state.status !== 'playing' && p) {
      try {
        game.loadState(p);
        autoSavedAt = p.savedAt || '';
        resetUiAfterLoad(false);
      } catch (e) {
        menuSavesMsg.textContent = '存档读取失败，可能已损坏。';
        return;
      }
    }
    if (state.status !== 'playing') {
      menuSavesMsg.textContent = '没有可继续的对局。';
      return;
    }
    closeMenuScreens();
    syncBoonToast();
  });
  menuDelBtn.addEventListener('click', function () {
    if (!delArmed) { delArmed = true; menuDelBtn.textContent = '再点一次确认删除'; return; }
    disarmMenuBtns();
    clearAutosave();
    var fresh = window.Engine.createGame({ seed: makeSeed(), difficulty: 'normal', meta: metaRecord });
    game.loadState(fresh.exportSave());
    resetUiAfterLoad(false);
    menuSavesInfo.textContent = '本机暂无存档。';
    menuSavesMsg.textContent = '已删除本机存档。';
    menuResumeBtn.disabled = true;
    menuDelBtn.disabled = true;
  });
  reduceMotionChk.addEventListener('change', function () {
    prefs.reduceMotion = reduceMotionChk.checked;
    writePrefs(prefs);
    document.body.classList.toggle('reduce-motion', reduceMotionChk.checked);
    menuSettingsMsg.textContent = '设置已保存。';
  });
  pauseOnPanelChk.addEventListener('change', function () {
    prefs.pauseOnPanels = pauseOnPanelChk.checked;
    writePrefs(prefs);
    menuSettingsMsg.textContent = '设置已保存。';
  });
  document.getElementById('clearDataBtn').addEventListener('click', function () {
    var btn = document.getElementById('clearDataBtn');
    if (!clearArmed) { clearArmed = true; btn.textContent = '再点一次确认清除'; return; }
    disarmMenuBtns();
    clearAutosave();
    try { window.localStorage.removeItem(PREFS_KEY); } catch (e) { /* 忽略 */ }
    try { window.localStorage.removeItem(META_KEY); } catch (e) { /* 忽略 */ }
    metaRecord = META.sanitize(null);
    prefs = {};
    hideTutorialSilently();
    reduceMotionChk.checked = false;
    pauseOnPanelChk.checked = true;
    document.body.classList.remove('reduce-motion');
    var fresh = window.Engine.createGame({ seed: makeSeed(), difficulty: 'normal', meta: metaRecord });
    game.loadState(fresh.exportSave());
    resetUiAfterLoad(false);
    syncMetaUi();
    menuSettingsMsg.textContent = '本机存档、设置与灵气已清除。';
  });
  document.getElementById('menuFromEndingBtn').addEventListener('click', function () {
    endingModal.hidden = true;
    showMenuScreen(menuScreen);
  });

  // ---- 三系进化 UI ----
  var BRANCH_ICONS = {
    spread: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 8h10.5a2.5 2.5 0 1 0-2.4-3.2M3 12h15a2.8 2.8 0 1 1-2.7 3.6M3 16h8.5a2.2 2.2 0 1 1-2.1 2.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="18.4" cy="7.6" r="1" fill="currentColor"/><circle cx="6.4" cy="20.2" r="1" fill="currentColor"/></svg>',
    symptom: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2c.9 2.7 3.8 4.4 3.8 8a3.8 3.8 0 0 1-7.6 0c0-1.5.7-2.7 1.6-3.7.3.9.8 1.5 1.4 1.9.1-2.5.5-4.5.8-6.2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 12.4c.5 1 1.4 1.6 1.4 2.9a1.4 1.4 0 0 1-2.8 0c0-1.3.9-1.9 1.4-2.9Z" fill="currentColor"/></svg>',
    ability: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4c1.9 2.2 2.7 4.8 2.2 7.4-.3 1.3-1.1 2.5-2.2 3.3-1.1-.8-1.9-2-2.2-3.3C9.3 8.8 10.1 6.2 12 4ZM4.8 9.6c2.2.1 4.1 1.1 5.4 2.8 1 1.3 1.6 2.7 1.8 4.1-2.4-.2-4.5-1.2-5.9-2.9-.9-1.1-1.3-2.5-1.3-4ZM19.2 9.6c-2.2.1-4.1 1.1-5.4 2.8-1 1.3-1.6 2.7-1.8 4.1 2.4-.2 4.5-1.2 5.9-2.9.9-1.1 1.3-2.5 1.3-4Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>'
  };
  var SEAL_GLYPHS = {
    zhangqi: '瘴', wuyuan: '泉', yidao: '驿', guchong: '蛊', hansui: '寒', lihuo: '离', hanba: '旱', shizhang: '尸', yiling: '灵',
    xiere: '热', xuanluo: '络', shigu: '骨', xuesha: '血', wuxiang: '潜', lieyi: '燎', mengyan: '梦', yuanpo: '魄', wensha: '煞', yifen: '氛',
    yijing: '脉', shiyuan: '噬', xuanbing: '蛰', yinyang: '易', fulu: '符', danlu: '丹', fenhun: '魂', huoxin: '惑', taichu: '初'
  };

  function effectText(fx) {
    var parts = [];
    function pct(v) { return (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; }
    function num(v) { return (v >= 0 ? '+' : '') + v.toFixed(2); }
    if (fx.infectivity) parts.push('传染性 ' + num(fx.infectivity));
    if (fx.severity) parts.push('严重性 ' + num(fx.severity));
    if (fx.lethality) parts.push('致死性 ' + num(fx.lethality));
    if (fx.recoveryMult) parts.push('康复率 ' + pct(fx.recoveryMult));
    if (fx.deathMult) parts.push('死亡率 ' + pct(fx.deathMult));
    if (fx.landSpreadMult) parts.push('陆路传播 ' + pct(fx.landSpreadMult));
    if (fx.airSpreadMult) parts.push('空运传播 ' + pct(fx.airSpreadMult));
    if (fx.seaSpreadMult) parts.push('海运传播 ' + pct(fx.seaSpreadMult));
    if (fx.dnaMult) parts.push('进化点获取 ' + pct(fx.dnaMult));
    if (fx.envFlat) parts.push('全环境传播 ' + pct(fx.envFlat));
    if (fx.wealthBonus) parts.push('富庶地区传播 ' + pct(fx.wealthBonus));
    if (fx.cureSlow) parts.push('解药研究 ' + pct(-fx.cureSlow));
    if (fx.waning) parts.push('免疫逃逸 每日 ' + (fx.waning * 100).toFixed(1) + '%');
    if (fx.climate) {
      for (var c in fx.climate) {
        parts.push(climateLabel(c) + '传播 ' + pct(fx.climate[c]));
      }
    }
    return parts.join(' · ');
  }

  // ---- 三系合一网状技能树（SVG 连线 + 节点图，可拖拽平移与缩放） ----
  var TREE_W = 1346;
  var TREE_H = 620;
  var TREE_NODE_W = 125;
  var TREE_NODE_H = 75;
  var TREE_BRANCH_X = { spread: 195.5, symptom: 673, ability: 1150.5 };
  var TREE_SEPS = [401, 945];
  var TREE_POS = {
    zhangqi: { x: 195.5, y: 48 }, wuyuan: { x: 62.5, y: 166 }, yidao: { x: 195.5, y: 166 }, guchong: { x: 328.5, y: 166 },
    hansui: { x: 62.5, y: 284 }, hanba: { x: 195.5, y: 284 }, lihuo: { x: 328.5, y: 284 },
    shizhang: { x: 62.5, y: 402 }, yiling: { x: 328.5, y: 520 },
    xiere: { x: 606.5, y: 48 }, xuanluo: { x: 473.5, y: 166 }, wuxiang: { x: 606.5, y: 166 }, lieyi: { x: 739.5, y: 166 }, yifen: { x: 872.5, y: 166 },
    shigu: { x: 473.5, y: 284 }, xuesha: { x: 606.5, y: 284 }, mengyan: { x: 872.5, y: 284 },
    yuanpo: { x: 872.5, y: 402 }, wensha: { x: 739.5, y: 520 },
    yijing: { x: 1150.5, y: 48 }, xuanbing: { x: 1017.5, y: 166 }, shiyuan: { x: 1150.5, y: 166 }, yinyang: { x: 1283.5, y: 166 },
    fulu: { x: 1017.5, y: 284 }, danlu: { x: 1150.5, y: 284 }, fenhun: { x: 1283.5, y: 284 },
    huoxin: { x: 1017.5, y: 402 }, taichu: { x: 1150.5, y: 402 }
  };
  var treeView = { tx: 0, ty: 0, scale: 1 };
  var treePointers = {};
  var treeDrag = null;
  var treePinch = null;
  var treeMoved = false;
  var suppressTreeClick = false;

  function treeEsc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function treePos(id) {
    return TREE_POS[id] || { x: TREE_W / 2, y: TREE_H / 2 };
  }

  function isTreeNarrow() {
    return window.innerWidth < 700;
  }

  function upgradeStateInfo(u) {
    var lvl = game.getUpgradeLevel(u.id);
    var maxLvl = u.costs.length;
    var maxed = lvl >= maxLvl;
    var check = game.canBuyUpgrade(u.id);
    var nextCost = maxed ? null : u.costs[lvl];
    var state = 'locked';
    var stateText = '前置未满';
    if (maxed) {
      state = 'maxed';
      stateText = '已满级';
    } else if (check.ok) {
      state = 'available';
      stateText = (lvl > 0 ? '可升' : '可悟') + ' · ' + nextCost;
    } else if (check.reason === 'dna') {
      state = 'ready';
      stateText = '需 ' + nextCost;
    } else if (check.reason === 'excluded') {
      state = 'excluded';
      stateText = '互斥';
    }
    return { lvl: lvl, maxLvl: maxLvl, maxed: maxed, check: check, nextCost: nextCost, state: state, stateText: stateText };
  }

  function pickDefaultUpgrade() {
    var best = null;
    var bestRank = 99;
    for (var i = 0; i < UPG.UPGRADES.length; i++) {
      var u = UPG.UPGRADES[i];
      var info = upgradeStateInfo(u);
      var rank = 99;
      if (info.check.ok) rank = 0;
      else if (info.check.reason === 'dna') rank = 1;
      else if (info.lvl > 0 && !info.maxed) rank = 2;
      if (rank < bestRank) { bestRank = rank; best = u.id; }
      if (bestRank === 0) break;
    }
    return best;
  }

  function pickBranchUpgrade(branchId) {
    var list = UPG.UPGRADES.filter(function (u) { return u.branch === branchId; });
    var i, info;
    for (i = 0; i < list.length; i++) {
      info = upgradeStateInfo(list[i]);
      if (info.check.ok) return list[i].id;
    }
    for (i = 0; i < list.length; i++) {
      info = upgradeStateInfo(list[i]);
      if (info.lvl > 0 && !info.maxed) return list[i].id;
    }
    for (i = 0; i < list.length; i++) {
      info = upgradeStateInfo(list[i]);
      if (!info.maxed && info.check.reason === 'dna') return list[i].id;
    }
    for (i = 0; i < list.length; i++) {
      if (!list[i].requires) return list[i].id;
    }
    return list.length ? list[0].id : null;
  }

  function updateBranchNav() {
    var cur = selectedUpgradeId && UPG.byId[selectedUpgradeId] ? UPG.byId[selectedUpgradeId].branch : '';
    var btns = treeBranchNav.querySelectorAll('button[data-tree-branch]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-tree-branch') === cur;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function treeEdgePath(fromId, toId) {
    var p = treePos(fromId);
    var c = treePos(toId);
    var x1 = p.x;
    var y1 = p.y + TREE_NODE_H;
    var x2 = c.x;
    var y2 = c.y;
    var my = (y1 + y2) / 2;
    return 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + my + ', ' + x2 + ' ' + my + ', ' + x2 + ' ' + y2;
  }

  function renderUpgradeTree(justBought) {
    if (justBought) justBoughtId = justBought;
    if (!selectedUpgradeId || !UPG.byId[selectedUpgradeId]) selectedUpgradeId = pickDefaultUpgrade();
    modalDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');

    var nodesHtml = '';
    for (var sp = 0; sp < TREE_SEPS.length; sp++) {
      nodesHtml += '<span class="tree-col-sep" style="left:' + TREE_SEPS[sp] + 'px" aria-hidden="true"></span>';
    }
    for (var b = 0; b < UPG.BRANCHES.length; b++) {
      var br = UPG.BRANCHES[b];
      var totalCount = 0;
      var ownedCount = 0;
      for (var ci = 0; ci < UPG.UPGRADES.length; ci++) {
        var cu = UPG.UPGRADES[ci];
        if (cu.branch !== br.id) continue;
        totalCount++;
        if (game.getUpgradeLevel(cu.id) > 0) ownedCount++;
      }
      nodesHtml += '<div class="tree-branch-label" data-branch="' + br.id + '" style="left:' + TREE_BRANCH_X[br.id] + 'px" aria-hidden="true">' +
        '<span class="tbl-ico">' + (BRANCH_ICONS[br.id] || '') + '</span>' +
        '<span class="tbl-name">' + br.name + '</span>' +
        '<span class="tbl-count">' + ownedCount + '/' + totalCount + '</span>' +
      '</div>';
    }

    var edgesHtml = '';
    for (var ei = 0; ei < UPG.UPGRADES.length; ei++) {
      var eu = UPG.UPGRADES[ei];
      if (!eu.requires) continue;
      for (var rid in eu.requires) {
        if (!Object.prototype.hasOwnProperty.call(eu.requires, rid)) continue;
        var reqLv = eu.requires[rid];
        var haveLv = game.getUpgradeLevel(rid);
        var targetLv = game.getUpgradeLevel(eu.id);
        var es = haveLv < reqLv ? 'locked' : (targetLv > 0 ? 'owned' : 'open');
        edgesHtml += '<path class="tree-edge" data-from="' + rid + '" data-to="' + eu.id + '" data-need="' + reqLv + '" data-branch="' + eu.branch + '" data-state="' + es + '" d="' + treeEdgePath(rid, eu.id) + '"/>';
      }
    }
    upgradeEdges.innerHTML = edgesHtml;

    for (var ni = 0; ni < UPG.UPGRADES.length; ni++) {
      var node = UPG.UPGRADES[ni];
      var pos = treePos(node.id);
      var info = upgradeStateInfo(node);
      var cls = 'tree-node';
      if (justBoughtId === node.id) cls += ' just-bought';
      if (selectedUpgradeId === node.id) cls += ' selected';
      var pips = '';
      for (var pl = 0; pl < info.maxLvl; pl++) pips += '<span class="tn-pip' + (pl < info.lvl ? ' on' : '') + '"></span>';
      var aria = node.name + '，' + node.tier + ' 阶，等级 ' + info.lvl + '/' + info.maxLvl + '，' + info.stateText;
      nodesHtml += '<button type="button" class="' + cls + '" data-upgrade="' + node.id + '" data-branch="' + node.branch + '" data-state="' + info.state + '" data-owned="' + (info.lvl > 0 ? 'true' : 'false') + '" style="left:' + (pos.x - TREE_NODE_W / 2) + 'px;top:' + pos.y + 'px" title="' + treeEsc(node.name + '：' + node.desc) + '" aria-label="' + treeEsc(aria) + '">' +
        '<span class="tn-seal" aria-hidden="true">' + (SEAL_GLYPHS[node.id] || node.name.charAt(0)) + '</span>' +
        '<span class="tn-main">' +
          '<span class="tn-name">' + node.name + '</span>' +
          '<span class="tn-pips">' + pips + '<span class="tn-lvl">' + info.lvl + '/' + info.maxLvl + '</span></span>' +
          '<span class="tn-state">' + info.stateText + '</span>' +
        '</span>' +
      '</button>';
    }
    upgradeNodes.innerHTML = nodesHtml;
    justBoughtId = null;
    renderUpgradeDetail();
    updateBranchNav();
  }

  function renderUpgradeDetail() {
    if (!selectedUpgradeId || !UPG.byId[selectedUpgradeId]) {
      upgradeDetail.innerHTML = '<div class="ud-empty">点击图中节点查看详情；基础节点升至指定等级后，会向支脉解锁后继节点。</div>';
      return;
    }
    var u = UPG.byId[selectedUpgradeId];
    var info = upgradeStateInfo(u);
    var branch = null;
    for (var b = 0; b < UPG.BRANCHES.length; b++) {
      if (UPG.BRANCHES[b].id === u.branch) branch = UPG.BRANCHES[b];
    }
    var bc = BRANCH_COLORS[u.branch] || '#5E7F5A';

    var reqHtml = '';
    if (u.requires) {
      for (var rid in u.requires) {
        if (!Object.prototype.hasOwnProperty.call(u.requires, rid)) continue;
        var ru = UPG.byId[rid];
        var okReq = game.getUpgradeLevel(rid) >= u.requires[rid];
        reqHtml += '<span class="ud-chip ' + (okReq ? 'ok' : 'warn') + '">' + (ru ? ru.name : rid) + ' Lv.' + u.requires[rid] + '</span>';
      }
    } else {
      reqHtml = '<span class="ud-chip ok">根基节点 · 无前置</span>';
    }
    var excHtml = '';
    if (u.excludes) {
      for (var ex = 0; ex < u.excludes.length; ex++) {
        var eu = UPG.byId[u.excludes[ex]];
        excHtml += '<span class="ud-chip exc">与「' + (eu ? eu.name : u.excludes[ex]) + '」互斥</span>';
      }
    }

    var buyLabel = '不可用';
    var btnDisabled = true;
    var costHtml = '';
    if (info.maxed) {
      buyLabel = '已满级';
      costHtml = '<span class="ud-cost maxed">已满级</span>';
    } else {
      costHtml = '<span class="ud-cost' + (info.check.reason === 'dna' ? ' short' : '') + '">进化点 ' + info.nextCost + '</span>';
      if (info.check.ok) {
        buyLabel = info.lvl > 0 ? '升至 Lv.' + (info.lvl + 1) : '解锁 Lv.1';
        btnDisabled = false;
      } else if (info.check.reason === 'dna') {
        buyLabel = '进化点不足';
      } else if (info.check.reason === 'requires') {
        buyLabel = '前置未满';
      } else if (info.check.reason === 'excluded') {
        buyLabel = '互斥';
      }
    }
    var statusText;
    if (info.maxed) statusText = '此节点已修至圆满。';
    else if (info.check.ok) statusText = info.lvl > 0 ? '已悟 ' + info.lvl + ' 级，可继续参悟下一级。' : '条件已满足，可立即参悟。';
    else statusText = uiDna(info.check.message) || '当前不可参悟。';

    upgradeDetail.innerHTML =
      '<div class="ud-top">' +
        '<span class="ud-seal" data-branch="' + u.branch + '" aria-hidden="true">' + (SEAL_GLYPHS[u.id] || u.name.charAt(0)) + '</span>' +
        '<div class="ud-title">' +
          '<div class="ud-name-row"><b>' + u.name + '</b><span class="tier-badge">T' + u.tier + '</span><span class="ud-branch" style="color:' + bc + '">' + (branch ? branch.name : '') + '系</span><span class="ud-lvl">Lv.' + info.lvl + '/' + info.maxLvl + '</span></div>' +
          '<div class="ud-effect">每级效果：' + treeEsc(effectText(u.effects)) + '</div>' +
        '</div>' +
        '<div class="ud-action">' + costHtml + '<button type="button" class="buy-btn" id="upgradeBuyBtn" data-buy-upgrade="' + u.id + '"' + (btnDisabled ? ' disabled' : '') + '>' + buyLabel + '</button></div>' +
      '</div>' +
      '<p class="ud-desc">' + treeEsc(u.desc) + '</p>' +
      '<div class="ud-meta">' +
        '<div class="ud-req"><span class="ud-label">前置</span>' + reqHtml + '</div>' +
        (excHtml ? '<div class="ud-req"><span class="ud-label">互斥</span>' + excHtml + '</div>' : '') +
        '<div class="ud-status' + (info.check.ok ? ' ok' : (info.check.reason === 'requires' || info.check.reason === 'excluded' ? ' warn' : '')) + '">' + treeEsc(statusText) + '</div>' +
      '</div>';
  }

  function refreshUpgradeTreeLive() {
    if (evolveModal.hidden) return;
    modalDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');
    var nodes = upgradeNodes.querySelectorAll('.tree-node');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var id = el.getAttribute('data-upgrade');
      var u = UPG.byId[id];
      if (!u) continue;
      var info = upgradeStateInfo(u);
      el.setAttribute('data-state', info.state);
      el.setAttribute('data-owned', info.lvl > 0 ? 'true' : 'false');
      var stEl = el.querySelector('.tn-state');
      if (stEl) stEl.textContent = info.stateText;
      el.setAttribute('aria-label', u.name + '，' + u.tier + ' 阶，等级 ' + info.lvl + '/' + info.maxLvl + '，' + info.stateText);
    }
    if (!selectedUpgradeId || !UPG.byId[selectedUpgradeId]) return;
    var su = UPG.byId[selectedUpgradeId];
    var sinfo = upgradeStateInfo(su);
    var buyBtn = document.getElementById('upgradeBuyBtn');
    var costEl = upgradeDetail.querySelector('.ud-cost');
    var statusEl = upgradeDetail.querySelector('.ud-status');
    if (costEl) {
      costEl.classList.toggle('short', !sinfo.maxed && sinfo.check.reason === 'dna');
      costEl.classList.toggle('maxed', sinfo.maxed);
      costEl.textContent = sinfo.maxed ? '已满级' : ('进化点 ' + sinfo.nextCost);
    }
    if (buyBtn) {
      var lbl = '不可用';
      var dis = true;
      if (sinfo.maxed) lbl = '已满级';
      else if (sinfo.check.ok) {
        lbl = sinfo.lvl > 0 ? '升至 Lv.' + (sinfo.lvl + 1) : '解锁 Lv.1';
        dis = false;
      } else if (sinfo.check.reason === 'dna') lbl = '进化点不足';
      else if (sinfo.check.reason === 'requires') lbl = '前置未满';
      else if (sinfo.check.reason === 'excluded') lbl = '互斥';
      buyBtn.disabled = dis;
      buyBtn.textContent = lbl;
    }
    if (statusEl) {
      var stxt;
      if (sinfo.maxed) stxt = '此节点已修至圆满。';
      else if (sinfo.check.ok) stxt = sinfo.lvl > 0 ? '已悟 ' + sinfo.lvl + ' 级，可继续参悟下一级。' : '条件已满足，可立即参悟。';
      else stxt = uiDna(sinfo.check.message) || '当前不可参悟。';
      statusEl.textContent = stxt;
      statusEl.classList.toggle('ok', !!sinfo.check.ok);
      statusEl.classList.toggle('warn', !sinfo.check.ok && (sinfo.check.reason === 'requires' || sinfo.check.reason === 'excluded'));
    }
  }

  function treeViewportSize() {
    var r = upgradeTree.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }

  function applyTreeView() {
    clampTreePan();
    upgradeWorld.style.transform = 'translate(' + treeView.tx.toFixed(2) + 'px,' + treeView.ty.toFixed(2) + 'px) scale(' + treeView.scale.toFixed(4) + ')';
  }

  // 平移边界：整图小于视口时强制居中；大于视口时至少保留 pad 内边距在视口内，拖不出画
  function clampTreePan() {
    var size = treeViewportSize();
    if (!size.w || !size.h) return;
    var tw = TREE_W * treeView.scale;
    var th = TREE_H * treeView.scale;
    var padX = Math.max(20, Math.min(64, size.w * 0.12));
    var padY = Math.max(20, Math.min(56, size.h * 0.10));
    if (tw <= size.w) treeView.tx = (size.w - tw) / 2;
    else treeView.tx = Math.max(size.w - tw - padX, Math.min(padX, treeView.tx));
    if (th <= size.h) treeView.ty = (size.h - th) / 2;
    else treeView.ty = Math.max(size.h - th - padY, Math.min(padY, treeView.ty));
  }

  // 回根：选中当前分支的根节点，并把根节点移回视口内可见位置
  function focusTreeRoot() {
    var branch = (selectedUpgradeId && UPG.byId[selectedUpgradeId]) ? UPG.byId[selectedUpgradeId].branch : 'symptom';
    var list = UPG.UPGRADES.filter(function (u) { return u.branch === branch; });
    var rootId = null;
    for (var i = 0; i < list.length; i++) {
      if (!list[i].requires) { rootId = list[i].id; break; }
    }
    if (!rootId) rootId = pickBranchUpgrade(branch);
    if (rootId) {
      selectedUpgradeId = rootId;
      renderUpgradeTree();
      selectUpgrade(rootId);
    }
    var size = treeViewportSize();
    if (!size.w || !size.h) return;
    if (isTreeNarrow()) { centerOnBranch(branch); return; }
    var s = treeView.scale;
    var rootPos = treePos(rootId || pickDefaultUpgrade());
    treeView.tx = size.w / 2 - rootPos.x * s;
    treeView.ty = size.h * 0.34 - rootPos.y * s;
    applyTreeView();
  }

  function clampTreeScale(s) {
    return Math.max(0.32, Math.min(1.8, s));
  }

  function fitTreeView() {
    var size = treeViewportSize();
    if (!size.w || !size.h) return;
    if (isTreeNarrow()) {
      var branch = (selectedUpgradeId && UPG.byId[selectedUpgradeId]) ? UPG.byId[selectedUpgradeId].branch : 'symptom';
      treeView.scale = 0.96;
      treeView.tx = size.w / 2 - TREE_BRANCH_X[branch] * treeView.scale;
      treeView.ty = 0;
    } else {
      treeView.scale = clampTreeScale(Math.min(1, (size.w - 8) / TREE_W, (size.h - 8) / TREE_H));
      treeView.tx = (size.w - TREE_W * treeView.scale) / 2;
      treeView.ty = (size.h - TREE_H * treeView.scale) / 2;
    }
    applyTreeView();
  }

  function zoomTreeAt(factor, cx, cy) {
    var old = treeView.scale;
    var ns = clampTreeScale(old * factor);
    if (ns === old) return;
    var wx = (cx - treeView.tx) / old;
    var wy = (cy - treeView.ty) / old;
    treeView.scale = ns;
    treeView.tx = cx - wx * ns;
    treeView.ty = cy - wy * ns;
    applyTreeView();
  }

  function zoomTreeCenter(factor) {
    var size = treeViewportSize();
    zoomTreeAt(factor, size.w / 2, size.h / 2);
  }

  function centerOnBranch(branchId) {
    var size = treeViewportSize();
    if (!size.w) return;
    var narrow = isTreeNarrow();
    var s = treeView.scale;
    if (narrow && s < 0.7) s = 0.86;
    if (!narrow && TREE_W * s <= size.w + 2) return;
    var cx = TREE_BRANCH_X[branchId] || (TREE_W / 2);
    treeView.scale = s;
    treeView.tx = size.w / 2 - cx * s;
    treeView.ty = narrow ? 0 : Math.max(0, (size.h - TREE_H * s) / 2);
    applyTreeView();
  }

  function resetTreePointerState() {
    treePointers = {};
    treeDrag = null;
    treePinch = null;
    treeMoved = false;
  }

  function beginTreePinch() {
    var ids = Object.keys(treePointers);
    if (ids.length < 2) { treePinch = null; return; }
    var a = treePointers[ids[0]];
    var b = treePointers[ids[1]];
    var rect = upgradeTree.getBoundingClientRect();
    var mx = (a.x + b.x) / 2 - rect.left;
    var my = (a.y + b.y) / 2 - rect.top;
    treePinch = {
      dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      scale: treeView.scale,
      tx: treeView.tx,
      ty: treeView.ty,
      mx: mx,
      my: my
    };
  }

  function selectUpgrade(id) {
    if (!UPG.byId[id]) return;
    selectedUpgradeId = id;
    var nodes = upgradeNodes.querySelectorAll('.tree-node');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('selected', nodes[i].getAttribute('data-upgrade') === id);
    }
    updateBranchNav();
    renderUpgradeDetail();
  }

  function buySelectedUpgrade(id) {
    if (!id) return;
    var res = game.buyUpgrade(id);
    if (!res.ok) {
      FX.sfx('deny');
      refreshUpgradeTreeLive();
      return;
    }
    FX.sfx('buy');
    writeAutosave();
    updateStats();
    if (isRealmPhase()) renderRealm(); else renderer.render();
    renderUpgradeTree(id);
    renderInfoPanel();
  }

  upgradeTree.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = upgradeTree.getBoundingClientRect();
    var factor = Math.exp(-e.deltaY * 0.0015);
    zoomTreeAt(factor, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  upgradeTree.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var had = Object.keys(treePointers).length;
    treePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (had === 0) {
      treeMoved = false;
      treeDrag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, tx: treeView.tx, ty: treeView.ty };
    } else if (Object.keys(treePointers).length === 2) {
      treeMoved = true;
      treeDrag = null;
      beginTreePinch();
      if (e.cancelable) e.preventDefault();
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (!treePointers[e.pointerId]) return;
    treePointers[e.pointerId].x = e.clientX;
    treePointers[e.pointerId].y = e.clientY;
    if (treePinch) {
      var ids = Object.keys(treePointers);
      if (ids.length < 2) return;
      var a = treePointers[ids[0]];
      var b = treePointers[ids[1]];
      var dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      var rect = upgradeTree.getBoundingClientRect();
      var midX = (a.x + b.x) / 2 - rect.left;
      var midY = (a.y + b.y) / 2 - rect.top;
      var ns = clampTreeScale(treePinch.scale * (dist / treePinch.dist));
      var wx = (treePinch.mx - treePinch.tx) / treePinch.scale;
      var wy = (treePinch.my - treePinch.ty) / treePinch.scale;
      treeView.scale = ns;
      treeView.tx = midX - wx * ns;
      treeView.ty = midY - wy * ns;
      applyTreeView();
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (!treeDrag || treeDrag.id !== e.pointerId) return;
    var dx = e.clientX - treeDrag.startX;
    var dy = e.clientY - treeDrag.startY;
    if (!treeMoved && Math.hypot(dx, dy) > 5) treeMoved = true;
    if (treeMoved) {
      treeView.tx = treeDrag.tx + dx;
      treeView.ty = treeDrag.ty + dy;
      applyTreeView();
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  function endTreePointer(e) {
    if (!treePointers[e.pointerId]) return;
    delete treePointers[e.pointerId];
    var ids = Object.keys(treePointers);
    if (treePinch) {
      treePinch = null;
      if (ids.length >= 2) {
        beginTreePinch();
        return;
      }
      if (ids.length === 1) {
        var p = treePointers[ids[0]];
        treeDrag = { id: ids[0], startX: p.x, startY: p.y, tx: treeView.tx, ty: treeView.ty };
        treeMoved = true;
        return;
      }
      treeDrag = null;
      treeMoved = false;
      suppressTreeClick = true;
      setTimeout(function () { suppressTreeClick = false; }, 80);
      return;
    }
    if (treeDrag && treeDrag.id === e.pointerId) {
      var moved = treeMoved;
      treeDrag = null;
      treeMoved = false;
      if (moved) {
        suppressTreeClick = true;
        setTimeout(function () { suppressTreeClick = false; }, 80);
      }
    }
  }
  window.addEventListener('pointerup', endTreePointer);
  window.addEventListener('pointercancel', endTreePointer);

  upgradeTree.addEventListener('click', function (e) {
    if (suppressTreeClick) {
      suppressTreeClick = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    var node = e.target.closest('.tree-node[data-upgrade]');
    if (!node) return;
    selectUpgrade(node.getAttribute('data-upgrade'));
  }, true);

  upgradeDetail.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-buy-upgrade]');
    if (!btn || btn.disabled) return;
    buySelectedUpgrade(btn.getAttribute('data-buy-upgrade'));
  });

  treeBranchNav.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-tree-branch]');
    if (!btn) return;
    var branch = btn.getAttribute('data-tree-branch');
    var cur = selectedUpgradeId && UPG.byId[selectedUpgradeId] ? UPG.byId[selectedUpgradeId].branch : null;
    if (cur !== branch) {
      var pick = pickBranchUpgrade(branch);
      if (pick) {
        selectedUpgradeId = pick;
        renderUpgradeTree();
      }
    }
    centerOnBranch(branch);
  });

  evolveZoomIn.addEventListener('click', function () { zoomTreeCenter(1.18); });
  evolveZoomOut.addEventListener('click', function () { zoomTreeCenter(1 / 1.18); });
  evolveZoomReset.addEventListener('click', function () { fitTreeView(); });
  if (evolveZoomRoot) evolveZoomRoot.addEventListener('click', focusTreeRoot);

  function openEvolve() {
    if (!evolveModal.hidden || !intelModal.hidden) return;
    pauseForPanel();
    resetTreePointerState();
    suppressTreeClick = false;
    if (!selectedUpgradeId || !UPG.byId[selectedUpgradeId]) selectedUpgradeId = pickDefaultUpgrade();
    evolveModal.hidden = false;
    renderUpgradeTree();
    fitTreeView();
  }

  function closeEvolve() {
    if (evolveModal.hidden) return;
    resetTreePointerState();
    suppressTreeClick = false;
    evolveModal.hidden = true;
    resumeAfterPanel();
  }

  openEvolveBtn.addEventListener('click', openEvolve);
  closeEvolveBtn.addEventListener('click', closeEvolve);
  evolveModal.addEventListener('pointerdown', function (e) {
    if (e.target === evolveModal) closeEvolve();
  });

  // ---- 时间控制 ----
  function setSpeed(s) {
    if (s > 0 && isSpeedLocked()) {
      s = 0;
      mapHint.textContent = state.phase === 'choice'
        ? '三界抉择之时，天机暂驻'
        : '尚未择定零号疫区 · 请先点击地图上的地区并设为起点';
    }
    speed = s;
    if (renderer) renderer.setFlowSpeed(s === 0 ? 0.35 : s === 1 ? 1 : s === 2 ? 1.75 : 2.7);
    var buttons = speedBox.querySelectorAll('button');
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].classList.toggle('active', Number(buttons[b].getAttribute('data-speed')) === s);
    }
    accumulator = 0;
  }

  speedBox.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-speed]');
    if (!btn) return;
    setSpeed(Number(btn.getAttribute('data-speed')));
  });

  window.addEventListener('keydown', function (e) {
    var target = e.target || {};
    var tag = target.tagName ? String(target.tagName).toLowerCase() : '';
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    if (typing) {
      if (e.key === 'Escape') target.blur();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleAudio();
      return;
    }
    if (menuLayerOpen()) {
      if (!gateScreen.hidden && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        showMenuScreen(menuScreen);
      }
      return;
    }
    if (tutLayer && !tutLayer.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        endTutorial(true);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        tutAdvance();
        return;
      }
      // 其它按键放行：调速、暂停与弹层快捷键照常可用；开弹层前收起引导
      if (e.key === 'e' || e.key === 'E' || e.key === 't' || e.key === 'T' || e.key === 'b' || e.key === 'B' ||
          e.key === 'c' || e.key === 'C' || e.key === 'h' || e.key === 'H' || e.key === 's' || e.key === 'S') {
        hideTutorialSilently();
      }
    }
    if (!realmLayer.hidden) {
      if (e.key === 'Escape') disarmRealmConfirm();
      return;
    }
    if (!endingModal.hidden) return;
    if (!omenLayer.hidden) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        finishOmen();
      }
      return;
    }
    if (!boonLayer.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (boonView.source === 'stash') backFromBoonLayer();
        else laterBoonLayer();
      }
      return;
    }
    if (!intelModal.hidden) {
      if (e.key === 'Escape' || e.key === 't' || e.key === 'T') {
        e.preventDefault();
        closeIntelModal();
      }
      return;
    }
    if (!boonsModal.hidden) {
      if (e.key === 'Escape' || e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        closeBoonsModal();
      }
      return;
    }
    if (!helpModal.hidden) {
      if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        closeHelpModal();
      }
      return;
    }
    if (!saveModal.hidden) {
      if (e.key === 'Escape' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        closeSaveModal();
      }
      return;
    }
    if (!cultivatorsModal.hidden) {
      if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        closeCultivatorsModal();
      }
      return;
    }
    if (!evolveModal.hidden) {
      if (e.key === 'Escape' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        closeEvolve();
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      setSpeed(speed === 0 ? 1 : 0);
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      setSpeed(Number(e.key));
    } else if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      openEvolve();
    } else if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      openBoonsFlow();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      openCultivatorsModal();
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      openSaveModal();
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      openHelpModal();
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      openIntelModal();
    } else if (e.key === 'Escape') {
      hideEventToast();
    }
  });

  window.addEventListener('pagehide', function () { writeAutosave(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) writeAutosave();
    FX.setActive(!document.hidden);
  });

  function frame(ts) {
    var am = computeAudioMood();
    if (am !== lastAudioMood) {
      lastAudioMood = am;
      FX.setMood(am);
    }
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.25, (ts - lastTs) / 1000);
    lastTs = ts;
    if (speed > 0 && state.status === 'playing' && state.startRegion && state.phase !== 'choice') {
      accumulator += dt * daysPerSecondAt1x * (speed === 1 ? 1 : speed === 2 ? 2 : 3.5);
      var advanced = false;
      var whileGuard = 0;
      while (accumulator >= 1 && whileGuard++ < 24) {
        accumulator -= 1;
        game.tick();
        advanced = true;
        if (state.status !== 'playing' || state.phase === 'choice') break;
        if (state.omens.length > lastOmenCount) break;
      }
      if (advanced) {
        updateStats();
        updateTracker();
        updateNews();
        updateEventToast();
        recordTrendPoint();
        if (isRealmPhase()) renderRealm(ts); else renderer.render();
        renderInfoPanel();
        if (!evolveModal.hidden) refreshUpgradeTreeLive();
        if (!cultivatorsModal.hidden) renderCultivators();
        if (!intelModal.hidden) renderIntelModal();
        var newOmens = state.omens.slice(lastOmenCount);
        lastOmenCount = state.omens.length;
        if (state.status !== 'playing') {
          clearAutosave();
          if (state.ending === 'hedao' && newOmens.length) {
            queueOmens(newOmens, speed);
          } else {
            setSpeed(0);
            hideOmenLayer();
            omenQueue = [];
            showEnding();
          }
        } else if (state.phase === 'choice') {
          if (!evolveModal.hidden) closeEvolve();
          if (!saveModal.hidden) closeSaveModal();
          if (!helpModal.hidden) closeHelpModal();
          if (!cultivatorsModal.hidden) closeCultivatorsModal();
          if (!boonsModal.hidden) closeBoonsModal();
          if (!intelModal.hidden) closeIntelModal();
          setSpeed(0);
          hideOmenLayer();
          omenQueue = [];
          writeAutosave();
          syncRealmLayer();
          updateHint();
        } else if (newOmens.length) {
          writeAutosave();
          syncBoonToast();
          queueOmens(newOmens, speed);
        } else if (state.boonOffer) {
          writeAutosave();
          syncBoonToast();
        } else {
          writeAutosave();
        }
      }
    }
    if (isRealmPhase() && state.status === 'playing' && realmMapCanvas && !realmMapCanvas.hidden) {
      if (!realmView.lastDraw || ts - realmView.lastDraw >= 120) {
        realmView.lastDraw = ts;
        renderRealm(ts);
      }
    }
    requestAnimationFrame(frame);
  }

  // ---- 战况：趋势图 + 地区排行（T） ----
  var TREND_COLORS = { ever: '#8A6A3A', I: '#C43628', D: '#4C463C', cure: '#3D6B78', aw: '#5E7F5A' };
  var trendPoints = [];
  var intelFilterMode = 'all';
  var intelSortDesc = true;

  function recordTrendPoint() {
    if (state.status !== 'playing' || !state.startRegion || state.phase !== 'mortal') return;
    var t = mortalTotals();
    var pop = t.pop || 1;
    var pt = {
      day: state.day,
      I: t.I / pop * 100,
      ever: t.ever / pop * 100,
      D: t.D / pop * 100,
      aw: state.awareness,
      cure: state.cureStarted ? state.cureProgress : null
    };
    var last = trendPoints[trendPoints.length - 1];
    if (last && last.day === pt.day) trendPoints[trendPoints.length - 1] = pt;
    else trendPoints.push(pt);
    if (trendPoints.length > 1200) trendPoints.splice(0, trendPoints.length - 1200);
  }

  function resetTrend() {
    trendPoints = [];
    recordTrendPoint();
    if (!intelModal.hidden) renderIntelModal();
  }

  function renderTrendLegend() {
    if (!trendLegend) return;
    var last = trendPoints.length ? trendPoints[trendPoints.length - 1] : null;
    var items = [
      ['ever', '累计感染率', last ? last.ever.toFixed(1) + '%' : '—'],
      ['I', '当前感染率', last ? last.I.toFixed(1) + '%' : '—'],
      ['D', '病亡率', last ? last.D.toFixed(1) + '%' : '—'],
      ['cure', '解药进度', last ? (last.cure == null ? '未启动' : last.cure.toFixed(1) + '%') : '—'],
      ['aw', '全球警觉', last ? last.aw.toFixed(1) : '—']
    ];
    var html = '';
    for (var i = 0; i < items.length; i++) {
      html += '<span class="tl-item"><i style="background:' + TREND_COLORS[items[i][0]] + '"></i>' + items[i][1] + ' <b>' + items[i][2] + '</b></span>';
    }
    trendLegend.innerHTML = html;
  }

  function renderTrendChart() {
    if (!trendCanvas) return;
    var wrap = trendCanvas.parentElement;
    var w = wrap ? wrap.clientWidth : 0;
    if (!w) return;
    var h = w < 480 ? 200 : 244;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    trendCanvas.width = Math.round(w * dpr);
    trendCanvas.height = Math.round(h * dpr);
    trendCanvas.style.width = w + 'px';
    trendCanvas.style.height = h + 'px';
    var ctx = trendCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var pts = trendPoints;
    var gridC = 'rgba(76,70,60,0.14)';
    var textC = 'rgba(76,70,60,0.68)';
    ctx.font = '10px sans-serif';
    if (!pts.length) {
      ctx.fillStyle = textC;
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('尚无采样：选好零号疫区并开始推进后，此处逐日绘制曲线。', w / 2, h / 2);
      return;
    }
    var padL = 36, padR = 10, padT = 10, gap = 20, padB = 20;
    var plotW = Math.max(10, w - padL - padR);
    var topH = Math.round((h - padT - padB - gap) * 0.64);
    var botH = h - padT - padB - gap - topH;
    var topY = padT;
    var botY = padT + topH + gap;
    var d0 = pts[0].day;
    var d1 = pts[pts.length - 1].day;
    if (d1 <= d0) d1 = d0 + 1;
    function xOf(day) { return padL + (day - d0) / (d1 - d0) * plotW; }
    function yOf(v, top, hh) { return top + hh - Math.max(0, Math.min(100, v)) / 100 * hh; }
    var ticks = [0, 25, 50, 75, 100];
    for (var ti = 0; ti < ticks.length; ti++) {
      var yy = yOf(ticks[ti], topY, topH);
      ctx.strokeStyle = gridC;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, yy + 0.5); ctx.lineTo(padL + plotW, yy + 0.5); ctx.stroke();
      ctx.fillStyle = textC;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(ticks[ti] + '%', padL - 5, yy);
    }
    var bticks = [0, 50, 100];
    for (var bi = 0; bi < bticks.length; bi++) {
      var by = yOf(bticks[bi], botY, botH);
      ctx.strokeStyle = gridC;
      ctx.beginPath(); ctx.moveTo(padL, by + 0.5); ctx.lineTo(padL + plotW, by + 0.5); ctx.stroke();
      ctx.fillStyle = textC;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(bticks[bi]), padL - 5, by);
    }
    var K = window.Engine.constants || {};
    var cumGate = (K.CHOICE_CUM_RATIO != null ? K.CHOICE_CUM_RATIO : 0.5) * 100;
    var awGate = K.CURE_START_AWARENESS != null ? K.CURE_START_AWARENESS : 20;
    function dashed(y, color, label) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y + 0.5); ctx.lineTo(padL + plotW, y + 0.5); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.font = '10px sans-serif';
      ctx.fillText(label, padL + 4, y - 2);
    }
    dashed(yOf(cumGate, topY, topH), 'rgba(138,106,58,0.8)', '三界抉择门槛 ' + Math.round(cumGate) + '%');
    dashed(yOf(awGate, botY, botH), 'rgba(61,107,120,0.8)', '解药启动线 ' + awGate);
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    function series(getter, color) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      var started = false;
      var lx = null, ly = null;
      for (var i = 0; i < pts.length; i++) {
        var v = getter(pts[i]);
        if (v == null || !isFinite(v)) { started = false; continue; }
        var x = xOf(pts[i].day), y = yOf(v, topY, topH);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        lx = x; ly = y;
      }
      ctx.stroke();
      if (lx != null) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    series(function (p) { return p.ever; }, TREND_COLORS.ever);
    series(function (p) { return p.I; }, TREND_COLORS.I);
    series(function (p) { return p.D; }, TREND_COLORS.D);
    series(function (p) { return p.cure; }, TREND_COLORS.cure);
    ctx.strokeStyle = TREND_COLORS.aw;
    ctx.beginPath();
    var sw = false;
    var ax = null, ay = null;
    for (var ai = 0; ai < pts.length; ai++) {
      var axv = xOf(pts[ai].day), ayv = yOf(pts[ai].aw, botY, botH);
      if (!sw) { ctx.moveTo(axv, ayv); sw = true; } else ctx.lineTo(axv, ayv);
      ax = axv; ay = ayv;
    }
    ctx.stroke();
    if (ax != null) {
      ctx.fillStyle = TREND_COLORS.aw;
      ctx.beginPath(); ctx.arc(ax, ay, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = textC;
    ctx.font = '10px sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('第 ' + d0 + ' 天', padL, botY + botH + 4);
    ctx.textAlign = 'right';
    ctx.fillText('第 ' + d1 + ' 天', padL + plotW, botY + botH + 4);
    ctx.textAlign = 'left';
    ctx.fillText('上：占比 / 解药进度', padL + 4, topY + 2);
    ctx.fillText('下：全球警觉', padL + 4, botY + 2);
  }

  function intelRegionRowsHtml() {
    var frozen = isRealmPhase() || state.phase === 'choice';
    var rows = [];
    var cleanN = 0, activeN = 0;
    for (var i = 0; i < state.regions.length; i++) {
      var r = state.regions[i];
      var meta = DATA.byId[r.id];
      if (!meta) continue;
      var grp = groupById[meta.group];
      var pop = r.pop || 1;
      var rate = r.I / pop * 100;
      var stKey, stTxt;
      if (r.I > 0.5) { stKey = 'active'; stTxt = '染疫中'; activeN++; }
      else if (r.infectedEver) { stKey = 'recovered'; stTxt = '曾染已愈'; }
      else { stKey = 'clean'; stTxt = '未染疫'; cleanN++; }
      rows.push({ id: r.id, name: meta.name, color: grp ? grp.color : '#666', rate: rate, I: r.I, pop: pop, stKey: stKey, stTxt: stTxt, prot: r.protectionLevel || 0 });
    }
    if (intelFilterMode === 'clean') rows = rows.filter(function (x) { return x.stKey === 'clean'; });
    else if (intelFilterMode === 'active') rows = rows.filter(function (x) { return x.stKey === 'active'; });
    rows.sort(function (a, b) {
      var d = intelSortDesc ? (b.rate - a.rate) : (a.rate - b.rate);
      if (d !== 0) return d;
      return b.pop - a.pop;
    });
    var html = '<div class="ir-summary">' + (frozen ? '人界地区（进入两界时定格） · ' : '') +
      '共 ' + state.regions.length + ' 地区 · 未染疫 ' + cleanN + ' · 染疫中 ' + activeN + '</div>';
    if (!rows.length) {
      var empty = intelFilterMode === 'clean' ? '所有地区都曾被疫气波及。' : intelFilterMode === 'active' ? '当前没有仍在染疫的地区。' : '暂无地区数据。';
      html += '<p class="meta-empty">' + empty + '</p>';
      return html;
    }
    html += '<div class="ir-list">';
    for (var k = 0; k < rows.length; k++) {
      var x = rows[k];
      if (frozen) {
        html += '<div class="intel-row is-frozen">' +
          '<span class="ir-dot" style="background:' + x.color + '"></span>' +
          '<span class="ir-name">' + treeEsc(x.name) + '</span>' +
          '<span class="ir-state st-' + x.stKey + '">' + x.stTxt + '</span>' +
          '<span class="ir-rate">' + x.rate.toFixed(1) + '%</span>' +
          '<span class="ir-pop">' + fmtNum(Math.round(x.I)) + ' / ' + fmtNum(x.pop) + '</span>' +
          '<span class="ir-prot">防疫 ' + x.prot + '</span>' +
        '</div>';
      } else {
        html += '<button type="button" class="intel-row" data-intel-region="' + x.id + '" title="点击在地图上查看 ' + treeEsc(x.name) + '">' +
          '<span class="ir-dot" style="background:' + x.color + '"></span>' +
          '<span class="ir-name">' + treeEsc(x.name) + '</span>' +
          '<span class="ir-state st-' + x.stKey + '">' + x.stTxt + '</span>' +
          '<span class="ir-rate">' + x.rate.toFixed(1) + '%</span>' +
          '<span class="ir-pop">' + fmtNum(Math.round(x.I)) + ' / ' + fmtNum(x.pop) + '</span>' +
          '<span class="ir-prot">防疫 ' + x.prot + '</span>' +
        '</button>';
      }
    }
    html += '</div>';
    return html;
  }

  function syncIntelControls() {
    if (intelFilter) {
      var btns = intelFilter.querySelectorAll('button[data-intel-filter]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-intel-filter') === intelFilterMode);
      }
    }
    if (intelSort) intelSort.textContent = '感染率 ' + (intelSortDesc ? '↓' : '↑');
  }

  function renderIntelModal() {
    if (intelStatus) {
      var t = mortalTotals();
      if (isRealmPhase()) {
        intelStatus.textContent = '两界战局 · 第 ' + state.day + ' 天 · 人界地区已定格';
      } else if (state.phase === 'choice') {
        intelStatus.textContent = '三界抉择 · 第 ' + state.day + ' 天 · 人界数据已定格';
      } else {
        intelStatus.textContent = '第 ' + state.day + ' 天 · 当前感染率 ' + pctTxt(t.I, t.pop) + ' · 累计 ' + pctTxt(t.ever, t.pop) + ' · 解药 ' + (state.cureStarted ? state.cureProgress.toFixed(1) + '%' : '未启动');
      }
    }
    renderTrendLegend();
    renderTrendChart();
    if (trendNote) {
      trendNote.textContent = (isRealmPhase() || state.phase === 'choice')
        ? '自本局载入起逐日采样（不写入存档）· 进入两界/抉择后人界数据定格，不再新增采样点。'
        : '自本局载入起逐日采样（不写入存档）· 口径：累计感染率 = 历染人次 ÷ 人界总人口；当前感染率、病亡率 ÷ 人界总人口；解药未启动时该线留空。';
    }
    syncIntelControls();
    if (intelRegionList) intelRegionList.innerHTML = intelRegionRowsHtml();
  }

  function openIntelModal() {
    if (menuLayerOpen() || !intelModal.hidden) return;
    if (!endingModal.hidden || !helpModal.hidden || !saveModal.hidden || !cultivatorsModal.hidden ||
        !boonsModal.hidden || !evolveModal.hidden || !boonLayer.hidden || !omenLayer.hidden || !realmLayer.hidden) return;
    if (tutLayer && !tutLayer.hidden) return;
    pauseForPanel();
    renderIntelModal();
    intelModal.hidden = false;
    syncBoonToast();
  }

  function closeIntelModal() {
    if (intelModal.hidden) return;
    intelModal.hidden = true;
    resumeAfterPanel();
    syncBoonToast();
  }

  if (openIntelBtn) openIntelBtn.addEventListener('click', openIntelModal);
  if (closeIntelBtn) closeIntelBtn.addEventListener('click', closeIntelModal);
  if (intelModal) intelModal.addEventListener('pointerdown', function (e) {
    if (e.target === intelModal) closeIntelModal();
  });
  if (intelFilter) intelFilter.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-intel-filter]');
    if (!btn) return;
    intelFilterMode = btn.getAttribute('data-intel-filter');
    syncIntelControls();
    if (intelRegionList) intelRegionList.innerHTML = intelRegionRowsHtml();
  });
  if (intelSort) intelSort.addEventListener('click', function () {
    intelSortDesc = !intelSortDesc;
    syncIntelControls();
    if (intelRegionList) intelRegionList.innerHTML = intelRegionRowsHtml();
  });
  if (intelRegionList) intelRegionList.addEventListener('click', function (e) {
    var row = e.target.closest('button[data-intel-region]');
    if (!row || isRealmPhase()) return;
    var id = row.getAttribute('data-intel-region');
    closeIntelModal();
    if (DATA.byId[id]) {
      selectedId = id;
      renderer.setSelected(id);
      renderer.render();
      renderInfoPanel();
      FX.sfx('select');
    }
  });

  // ---- 新手引导（首次从举疫旗开局出现一次，可跳过） ----
  var tutActive = false;
  var tutIdx = 0;
  var tutSpot = null;
  var tutSteps = [
    { sel: '#mapWrap', id: 'map', title: '择一处零号疫区', text: '在左侧地图上点选任意地区，再点信息面板里的「设为起点」。选定后推演才会开始；开局前还可改选。', pos: 'bottom' },
    { sel: '#speedBox', id: 'speed', title: '掌控推演快慢', text: '按「1× / 2× / 3×」推进天数，空格可随时暂停。推演每推进一日，疫情就演化一日。', pos: 'bottom' },
    { sel: '.stat.dna', id: 'dna', title: '攒进化点', text: '设为起点后每日自动进账保底滴流与病例收入，进化点下方会显示「+x/日」；悬停可看真实公式。', pos: 'bottom' },
    { sel: '#openEvolve', id: 'evolve', title: '三系进化', text: '点「进化」或按 E 打开技能树：传播、症状、能力。进化点足够且前置已满时，按钮上会出现可买数量角标。', pos: 'right' },
    { sel: '.tracker', id: 'cure', title: '警觉与解药', text: '感染与病亡会推高全球警觉；警觉到 20、或现存感染率达 0.3%、或病亡率达 0.1% 时联合解药启动，进度到 100% 即失败。按 T 可看趋势图与地区排行。', pos: 'bottom' }
  ];

  function ensureTutSpot() {
    if (tutSpot || !tutLayer) return;
    tutSpot = document.createElement('div');
    tutSpot.className = 'tut-spot';
    tutSpot.setAttribute('aria-hidden', 'true');
    if (tutCard && tutCard.parentNode === tutLayer) tutLayer.insertBefore(tutSpot, tutCard);
    else tutLayer.appendChild(tutSpot);
  }

  function positionTutorial() {
    if (!tutActive || !tutLayer || tutLayer.hidden) return;
    var step = tutSteps[tutIdx];
    if (!step) return;
    var el = document.querySelector(step.sel);
    if (!el) return;
    var r = el.getBoundingClientRect();
    var pad = 6;
    var vw = window.innerWidth, vh = window.innerHeight;
    var sl = Math.max(3, r.left - pad);
    var st = Math.max(3, r.top - pad);
    var sw = Math.max(0, Math.min(vw - 6, r.width + pad * 2));
    var sh = Math.max(0, Math.min(vh - 6, r.height + pad * 2));
    ensureTutSpot();
    if (tutSpot) {
      tutSpot.style.left = sl + 'px';
      tutSpot.style.top = st + 'px';
      tutSpot.style.width = sw + 'px';
      tutSpot.style.height = sh + 'px';
    }
    if (!tutCard) return;
    var cw = tutCard.offsetWidth || Math.min(360, vw - 24);
    var ch = tutCard.offsetHeight || 190;
    var left, top;
    if (vw <= 680) {
      left = (vw - cw) / 2;
      top = st + sh + 12;
      if (top + ch > vh - 10) top = Math.max(10, st - ch - 12);
    } else if (step.pos === 'left') {
      left = sl - cw - 14;
      top = st + sh / 2 - ch / 2;
    } else if (step.pos === 'right') {
      left = sl + sw + 14;
      top = st + sh / 2 - ch / 2;
    } else {
      left = sl + sw / 2 - cw / 2;
      top = st + sh + 14;
      if (top + ch > vh - 10) top = Math.max(10, st - ch - 14);
    }
    left = Math.max(12, Math.min(vw - cw - 12, left));
    top = Math.max(12, Math.min(vh - ch - 12, top));
    tutCard.style.left = left + 'px';
    tutCard.style.top = top + 'px';
  }

  function renderTutorial() {
    var step = tutSteps[tutIdx];
    if (!step) { endTutorial(true); return; }
    if (tutStep) tutStep.textContent = '新手指引 ' + (tutIdx + 1) + ' / ' + tutSteps.length;
    if (tutTitle) tutTitle.textContent = step.title;
    if (tutText) tutText.textContent = step.text;
    if (tutNextBtn) tutNextBtn.textContent = tutIdx === tutSteps.length - 1 ? '开始推演' : '下一步';
    positionTutorial();
  }

  function startTutorial() {
    if (tutActive || !tutLayer || prefs.tutorialDone) return;
    tutActive = true;
    tutIdx = 0;
    tutLayer.hidden = false;
    renderTutorial();
  }

  function endTutorial(markDone) {
    tutActive = false;
    if (tutLayer) tutLayer.hidden = true;
    if (markDone) {
      prefs.tutorialDone = true;
      writePrefs(prefs);
    }
  }

  function hideTutorialSilently() {
    tutActive = false;
    if (tutLayer) tutLayer.hidden = true;
  }

  function tutAdvance() {
    if (!tutActive) return;
    tutIdx += 1;
    if (tutIdx >= tutSteps.length) { endTutorial(true); return; }
    renderTutorial();
  }

  function maybeStartTutorial() {
    if (prefs.tutorialDone) return;
    if (state.status !== 'playing' || isRealmPhase() || state.phase !== 'mortal') return;
    startTutorial();
  }

  if (tutNextBtn) tutNextBtn.addEventListener('click', tutAdvance);
  if (tutSkipBtn) tutSkipBtn.addEventListener('click', function () { endTutorial(true); });
  if (tutMask) tutMask.addEventListener('click', function (e) { e.stopPropagation(); });
  window.addEventListener('resize', function () {
    if (tutActive) positionTutorial();
    if (intelModal && !intelModal.hidden) renderTrendChart();
  });

  resetUiAfterLoad(false);
  if (!autoSavedAt) writeAutosave();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      renderer.render();
      if (isRealmPhase() && realmView.ctx) renderRealm();
    });
  }
  requestAnimationFrame(frame);
})();
