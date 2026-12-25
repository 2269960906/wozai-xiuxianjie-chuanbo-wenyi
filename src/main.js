// 界面与主循环：时间控制、选择地区、三系进化面板、数据刷新
(function () {
  'use strict';

  var DATA = window.WorldData;
  var UPG = window.UpgradeData;
  var SAVE_KEY = 'pandemic-web-autosave';
  var game = window.Engine.createGame({ seed: 20261224, difficulty: 'normal' });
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
  var statDna = document.getElementById('statDna');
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
  var branchTabsEl = document.getElementById('branchTabs');
  var branchSub = document.getElementById('branchSub');
  var upgradeList = document.getElementById('upgradeList');
  var alertVal = document.getElementById('alertVal');
  var alertBar = document.getElementById('alertBar');
  var alertMark = document.getElementById('alertMark');
  var cureVal = document.getElementById('cureVal');
  var cureBar = document.getElementById('cureBar');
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
  var restartBtn = document.getElementById('restartBtn');
  var openHelpBtn = document.getElementById('openHelp');
  var openSaveBtn = document.getElementById('openSave');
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

  // ---- §5.8A3 修士境界与化神异象 ----
  var openCultivatorsBtn = document.getElementById('openCultivators');
  var cultivatorsModal = document.getElementById('cultivatorsModal');
  var closeCultivatorsBtn = document.getElementById('closeCultivators');
  var cultivatorsTopEl = document.getElementById('cultivatorsTop');
  var cultivatorsBody = document.getElementById('cultivatorsBody');
  var omenLayer = document.getElementById('omenLayer');
  var omenRegionEl = document.getElementById('omenRegion');

  // ---- §5.8B 三界抉择 ----
  var realmLayer = document.getElementById('realmLayer');
  var realmHead = document.getElementById('realmHead');
  var realmChoices = document.getElementById('realmChoices');
  var realmChosen = document.getElementById('realmChosen');
  var realmChosenTag = document.getElementById('realmChosenTag');
  var realmChosenTitle = document.getElementById('realmChosenTitle');
  var realmChosenText = document.getElementById('realmChosenText');
  var realmChosenNote = document.getElementById('realmChosenNote');
  var realmRestartBtn = document.getElementById('realmRestartBtn');
  var realmMenuBtn = document.getElementById('realmMenuBtn');
  var realmFoot = document.getElementById('realmFoot');
  var REALM_META = {
    heaven: {
      tag: '上界 · 云海台阁',
      title: '疫旗已指天庭',
      text: '金阶在望，云海将开。仙人免疫强横，雷罚可清染区；窃取仙籍，方有可乘之机。',
      note: '天庭战局将于后续开放 · 人界战果已封存'
    },
    underworld: {
      tag: '下界 · 黄泉冥途',
      title: '疫旗已沉地府',
      text: '黄泉奔涌，十八域环链隐约可见。鬼口流动极速，判官簿化作勾魂册；与勾魂册竞逐生死。',
      note: '地府战局将于后续开放 · 人界战果已封存'
    }
  };

  function setRealmFocus(realm) {
    if (state.phase !== 'choice') return;
    realmLayer.dataset.focus = REALM_META[realm] ? realm : 'none';
  }

  function syncRealmLayer() {
    var phase = state.phase;
    if (state.status !== 'playing' || phase === 'mortal') {
      realmLayer.hidden = true;
      delete realmLayer.dataset.focus;
      delete realmLayer.dataset.chosen;
      return;
    }
    realmLayer.hidden = false;
    if (phase === 'choice') {
      delete realmLayer.dataset.chosen;
      realmLayer.dataset.focus = 'none';
      realmHead.hidden = false;
      realmChoices.hidden = false;
      realmChosen.hidden = true;
      realmFoot.hidden = false;
    } else {
      delete realmLayer.dataset.focus;
      realmLayer.dataset.chosen = phase;
      var meta = REALM_META[phase];
      realmHead.hidden = true;
      realmChoices.hidden = true;
      realmFoot.hidden = true;
      realmChosen.hidden = false;
      realmChosenTag.textContent = meta.tag;
      realmChosenTitle.textContent = meta.title;
      realmChosenText.textContent = meta.text;
      realmChosenNote.textContent = meta.note;
    }
  }

  function pickRealm(realm) {
    if (state.phase !== 'choice') return;
    if (!game.chooseRealm(realm)) return;
    setSpeed(0);
    writeAutosave();
    updateNews();
    renderInfoPanel();
    syncRealmLayer();
  }

  (function bindRealmLayer() {
    var opts = realmChoices.querySelectorAll('.realm-option');
    for (var i = 0; i < opts.length; i++) {
      (function (btn) {
        var realm = btn.getAttribute('data-realm');
        btn.addEventListener('pointerenter', function () { setRealmFocus(realm); });
        btn.addEventListener('pointerleave', function () {
          if (realmLayer.dataset.focus === realm) setRealmFocus('none');
        });
        btn.addEventListener('focus', function () { setRealmFocus(realm); });
        btn.addEventListener('blur', function () {
          if (realmLayer.dataset.focus === realm) setRealmFocus('none');
        });
        btn.addEventListener('click', function () { pickRealm(realm); });
      })(opts[i]);
    }
    realmRestartBtn.addEventListener('click', function () { startNewGame(); });
    realmMenuBtn.addEventListener('click', function () { showMenuScreen(menuScreen); });
  })();

  var CLIMATE_LABEL = { cold: '寒冷', hot: '炎热', arid: '干旱', humid: '潮湿', temperate: '温带' };
  var BRANCH_COLORS = { spread: '#4E93A6', symptom: '#BC5B45', ability: '#6B5B95' };
  alertMark.style.left = window.Engine.constants.CURE_START_AWARENESS + '%';

  var selectedId = null;
  var speed = 0; // 0 暂停，1/2/3 倍速
  var daysPerSecondAt1x = 2;
  var accumulator = 0;
  var lastTs = 0;
  var activeBranch = 'spread';
  var prevSpeedBeforeModal = 0;
  var justBoughtId = null;
  var lastNewsKey = '';
  var lastEventKey = '';
  var toastTimer = null;
  var endingShown = false;
  var newGameArmed = false;
  var newGameTimer = null;
  var omenTimer = null;
  var omenPrevSpeed = 0;
  var lastOmenSeen = !!state.omenSeen;
  var OMEN_DURATION = 3600;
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
    }
  });
  renderer.setState(state);

  function fmtNum(n) {
    return Math.round(n).toLocaleString('zh-CN');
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
      mapHint.textContent = '本局已终 · 可在「存档」新开一局';
    } else if (!state.startRegion) {
      mapHint.textContent = '先在图上点选地区设为起点 · 方可开始推演';
    } else if (countAffordable() > 0) {
      mapHint.textContent = '有可解锁的进化 · 点「三系进化」或按 E';
    } else if (state.cureStarted) {
      mapHint.textContent = '联合解药已启动 · 全力竞速 · E 三系进化';
    } else {
      mapHint.textContent = '空格暂停 · 1/2/3 调速 · E 三系进化 · S 存档 · H 帮助';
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
    var infected = 0, dead = 0;
    for (var r = 0; r < state.regions.length; r++) {
      infected += state.regions[r].I;
      dead += state.regions[r].D;
    }
    dayEl.textContent = String(state.day);
    statDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');
    statInfected.textContent = fmtNum(infected);
    statDead.textContent = fmtNum(dead);
    statCure.textContent = cureLabel();
    updateEvolveBadge();
    updateHint();
    syncSpeedLock();
  }

  function isSpeedLocked() {
    return state.status === 'playing' && (!state.startRegion || state.phase !== 'mortal');
  }

  function syncSpeedLock() {
    var locked = isSpeedLocked();
    var buttons = speedBox.querySelectorAll('button');
    for (var b = 0; b < buttons.length; b++) {
      var sp = Number(buttons[b].getAttribute('data-speed'));
      buttons[b].disabled = locked && sp > 0;
      buttons[b].title = (locked && sp > 0)
        ? (state.phase !== 'mortal' ? '三界抉择之时不可推演' : '请先在地图上选择零号疫区')
        : '';
    }
  }

  function cureLabel() {
    if (state.cureProgress >= 100) return '解药问世';
    if (state.cureStarted) return Math.round(state.cureProgress) + '%';
    return '未启动';
  }

  function updateTracker() {
    alertVal.textContent = String(Math.round(state.awareness));
    alertBar.style.width = Math.max(0, Math.min(100, state.awareness)) + '%';
    cureVal.textContent = cureLabel();
    cureBar.style.width = Math.max(0, Math.min(100, state.cureProgress)) + '%';
    statCure.textContent = cureLabel();
  }

  function updateEvolveBadge() {
    var count = countAffordable();
    if (count > 0) {
      evolveBadge.textContent = String(count);
      evolveBadge.hidden = false;
    } else {
      evolveBadge.hidden = true;
    }
  }

  function difficultyHtml() {
    var html = '<div class="difficulty" role="group" aria-label="选择难度"><span class="diff-label">难度</span>';
    var order = ['easy', 'normal', 'hard'];
    for (var d = 0; d < order.length; d++) {
      var diff = window.Engine.DIFFICULTIES[order[d]];
      if (!diff) continue;
      var active = diff.id === state.difficulty;
      html += '<button type="button" data-difficulty="' + diff.id + '" class="' + (active ? 'active' : '') + '"' +
              ' title="初始 DNA ' + diff.startDna + ' · DNA 获取 ' + Math.round(diff.dnaGain * 100) + '% · 警觉 ' + Math.round(diff.awarenessMult * 100) + '% · 解药 ' + Math.round(diff.cureMult * 100) + '%"' +
              (active ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + diff.name + '</button>';
    }
    return html + '</div>';
  }

  function canPickDifficulty() {
    return state.status === 'playing' && !state.startRegion && state.phase === 'mortal';
  }

  function renderInfoPanel() {
    var meta = DATA.byId[selectedId];
    var st = findStateRegion(selectedId);
    if (!meta || !st) {
      infoPanel.innerHTML = '<div class="info-empty"><span class="empty">点击地图上的地区查看信息，选一个地方作为零号疫区。</span>' + (canPickDifficulty() ? difficultyHtml() : '') + '</div>';
      return;
    }
    var grp = groupById[meta.group];
    var canStart = canPickDifficulty();
    var html = '';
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
      html += '<div class="info-side">' + difficultyHtml() +
              '<button type="button" class="btn-primary" id="startBtn">设为起点</button></div>';
    } else if (state.startRegion === selectedId) {
      html += '<button type="button" class="btn-primary" disabled>零号疫区</button>';
    }
    infoPanel.innerHTML = html;
    var btn = document.getElementById('startBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        if (game.start(selectedId)) {
          updateStats();
          renderer.render();
          renderInfoPanel();
          writeAutosave();
          setSpeed(1);
        }
      });
    }
  }

  infoPanel.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-difficulty]');
    if (!btn) return;
    if (game.setDifficulty(btn.getAttribute('data-difficulty'))) {
      updateStats();
      renderInfoPanel();
      writeAutosave();
    }
  });

  // ---- M4：快报、突发事件、结局 ----
  var NEWS_KIND = { milestone: '里程碑', event: '突发事件', ending: '终局' };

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
    hideOmenLayer();
    omenPrevSpeed = 0;
    var meta = window.Engine.ENDINGS[state.ending];
    if (!meta) return;
    endingModal.classList.toggle('won', meta.status === 'won');
    endingModal.classList.toggle('lost', meta.status === 'lost');
    endingLabel.textContent = meta.label + ' · 第 ' + state.day + ' 天';
    endingTitle.textContent = meta.title;
    endingText.textContent = meta.text;
    if (endingArt) {
      endingArt.src = 'assets/ending-' + state.ending + '.jpg';
      endingArt.alt = meta.title + ' 插画';
    }
    var infectedRegions = 0, dead = 0, worldPop = 0;
    for (var r = 0; r < state.regions.length; r++) {
      var rr = state.regions[r];
      if (rr.infectedEver) infectedRegions++;
      dead += rr.D;
      worldPop += rr.pop;
    }
    var diff = window.Engine.DIFFICULTIES[state.difficulty];
    endingStats.innerHTML =
      '<div class="es-item"><span>难度</span><b>' + (diff ? diff.name : state.difficulty) + '</b></div>' +
      '<div class="es-item"><span>疫区</span><b>' + infectedRegions + ' / ' + state.regions.length + '</b></div>' +
      '<div class="es-item"><span>病亡</span><b>' + fmtNum(dead) + '（' + (worldPop ? (dead / worldPop * 100).toFixed(1) : '0.0') + '%）</b></div>' +
      '<div class="es-item"><span>种子</span><b>' + state.seed + '</b></div>';
    endingModal.hidden = false;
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
    hideOmenLayer();
    omenPrevSpeed = 0;
    lastOmenSeen = !!state.omenSeen;
    if (!keepSaveOpen) saveModal.hidden = true;
    saveText.value = '';
    prevSpeedBeforeModal = 0;
    endingShown = false;
    selectedId = null;
    renderer.setSelected(null);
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
    if (state.status !== 'playing') showEnding();
    syncRealmLayer();
  }

  function startNewGame(opts) {
    opts = opts || {};
    var fresh = window.Engine.createGame({ seed: opts.seed || makeSeed(), difficulty: opts.difficulty || 'normal' });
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

  function openSaveModal() {
    if (!helpModal.hidden || !cultivatorsModal.hidden) return;
    prevSpeedBeforeModal = speed;
    setSpeed(0);
    saveMsg('');
    disarmNewGame();
    updateSavePanel();
    saveModal.hidden = false;
  }

  function closeSaveModal() {
    saveModal.hidden = true;
    setSpeed(prevSpeedBeforeModal || 0);
    prevSpeedBeforeModal = 0;
  }

  function openHelpModal() {
    if (!saveModal.hidden || !cultivatorsModal.hidden) return;
    prevSpeedBeforeModal = speed;
    setSpeed(0);
    helpModal.hidden = false;
  }

  function closeHelpModal() {
    helpModal.hidden = true;
    setSpeed(prevSpeedBeforeModal || 0);
    prevSpeedBeforeModal = 0;
  }

  // ---- §5.8A3 修士境界面板 / 化神异象层 ----
  function renderCultivators() {
    var counts = game.getRealmCounts();
    var highest = game.getHighestRealm();
    var realms = window.Engine.REALMS;
    var total = 0;
    for (var t = 1; t < counts.length; t++) total += counts[t];
    cultivatorsTopEl.textContent = '最高境界 · ' + highest.name + '（' + fmtNum(highest.count) + ' 人）';
    var html = '<p class="cult-intro">修士隐于诸域，自练气苦修至合道。境界越高，染疫与陨落之险越低；一旦有人合道，便会出手镇压瘟疫，本局即败。疫势愈盛，修士修行愈受压制。</p>';
    html += '<div class="cult-list" role="list">';
    for (var r = 0; r < realms.length; r++) {
      var realm = realms[r];
      var isTop = highest.realm > 0 && r === highest.realm;
      html += '<div class="cult-row' + (isTop ? ' top' : '') + '" role="listitem">' +
              '<span class="cult-name">' + (realm.label || realm.name) + (isTop ? '<em>当今最高</em>' : '') + '</span>' +
              '<span class="cult-count">' + fmtNum(counts[r] || 0) + '</span></div>';
    }
    html += '</div>';
    html += '<p class="cult-foot">修士总数 ' + fmtNum(total) + ' 人 · 凡人 ' + fmtNum(counts[0] || 0) + ' 人</p>';
    cultivatorsBody.innerHTML = html;
  }

  function openCultivatorsModal() {
    if (!helpModal.hidden || !saveModal.hidden || !evolveModal.hidden) return;
    prevSpeedBeforeModal = speed;
    setSpeed(0);
    renderCultivators();
    cultivatorsModal.hidden = false;
  }

  function closeCultivatorsModal() {
    cultivatorsModal.hidden = true;
    setSpeed(prevSpeedBeforeModal || 0);
    prevSpeedBeforeModal = 0;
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
  }

  function finishOmen() {
    if (omenLayer.hidden) return;
    hideOmenLayer();
    if (state.status === 'playing' && state.phase === 'mortal') {
      setSpeed(omenPrevSpeed || 0);
      writeAutosave();
    }
    omenPrevSpeed = 0;
  }

  function showOmen() {
    var reg = state.omenRegion ? DATA.byId[state.omenRegion] : null;
    omenRegionEl.textContent = reg ? '（' + reg.name + '）' : '';
    omenLayer.classList.toggle('static', isReducedMotion());
    omenLayer.hidden = false;
    omenLayer.classList.remove('show');
    void omenLayer.offsetWidth;
    omenLayer.classList.add('show');
    omenPrevSpeed = speed;
    setSpeed(0);
    if (omenTimer) clearTimeout(omenTimer);
    omenTimer = setTimeout(finishOmen, OMEN_DURATION);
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
  helpModal.addEventListener('pointerdown', function (e) {
    if (e.target === helpModal) closeHelpModal();
  });
  openCultivatorsBtn.addEventListener('click', openCultivatorsModal);
  closeCultivatorsBtn.addEventListener('click', closeCultivatorsModal);
  cultivatorsModal.addEventListener('pointerdown', function (e) {
    if (e.target === cultivatorsModal) closeCultivatorsModal();
  });
  omenLayer.addEventListener('click', finishOmen);

  // ---- 启动页 / 主菜单 / 举疫旗页（§5.8） ----
  var gateScreen = document.getElementById('gateScreen');
  var menuScreen = document.getElementById('menuScreen');
  var setupScreen = document.getElementById('setupScreen');
  var savesScreen = document.getElementById('savesScreen');
  var settingsScreen = document.getElementById('settingsScreen');
  var noticeModal = document.getElementById('noticeModal');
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

  function menuLayerOpen() {
    return !gateScreen.hidden || !menuScreen.hidden || !setupScreen.hidden ||
           !savesScreen.hidden || !settingsScreen.hidden || !noticeModal.hidden;
  }
  function closeMenuScreens() {
    gateScreen.hidden = true;
    menuScreen.hidden = true;
    setupScreen.hidden = true;
    savesScreen.hidden = true;
    settingsScreen.hidden = true;
    noticeModal.hidden = true;
  }
  function showMenuScreen(el) {
    closeMenuScreens();
    el.hidden = false;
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
      html += '<button type="button" role="radio" aria-checked="' + (setupPick.difficulty === d.id) + '" data-diff="' + d.id + '" class="' + (setupPick.difficulty === d.id ? 'active' : '') + '"><b>' + d.name + '</b><span>' + (DIFF_NOTES[d.id] || '') + '</span></button>';
    }
    setupDiffEl.innerHTML = html;
  }
  function openSetup() {
    setupPick.difficulty = 'normal';
    setupNameEl.value = state.pathogenName || '';
    setupSeedEl.value = String(makeSeed());
    renderSetupDiff();
    showMenuScreen(setupScreen);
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
  document.getElementById('menuShopBtn').addEventListener('click', function () {
    openNotice('商店', '以灵气为本的仙市尚在开辟之中，道具体系待定，敬请期待。');
  });
  document.getElementById('menuVaultBtn').addEventListener('click', function () {
    openNotice('仓库', '法器与丹药的库藏仍在营建，整理规约未定，敬请期待。');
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
  });
  menuDelBtn.addEventListener('click', function () {
    if (!delArmed) { delArmed = true; menuDelBtn.textContent = '再点一次确认删除'; return; }
    disarmMenuBtns();
    clearAutosave();
    var fresh = window.Engine.createGame({ seed: makeSeed(), difficulty: 'normal' });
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
  document.getElementById('clearDataBtn').addEventListener('click', function () {
    var btn = document.getElementById('clearDataBtn');
    if (!clearArmed) { clearArmed = true; btn.textContent = '再点一次确认清除'; return; }
    disarmMenuBtns();
    clearAutosave();
    try { window.localStorage.removeItem(PREFS_KEY); } catch (e) { /* 忽略 */ }
    prefs = {};
    reduceMotionChk.checked = false;
    document.body.classList.remove('reduce-motion');
    var fresh = window.Engine.createGame({ seed: makeSeed(), difficulty: 'normal' });
    game.loadState(fresh.exportSave());
    resetUiAfterLoad(false);
    menuSettingsMsg.textContent = '本机存档与设置已清除。';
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
    if (fx.dnaMult) parts.push('DNA 获取 ' + pct(fx.dnaMult));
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

  function branchHasAffordable(branchId) {
    for (var u = 0; u < UPG.UPGRADES.length; u++) {
      var upg = UPG.UPGRADES[u];
      if (upg.branch !== branchId) continue;
      if (game.canBuyUpgrade(upg.id).ok) return true;
    }
    return false;
  }

  function renderTabs() {
    var html = '';
    for (var b = 0; b < UPG.BRANCHES.length; b++) {
      var br = UPG.BRANCHES[b];
      var active = br.id === activeBranch;
      html += '<button type="button" role="tab" data-branch="' + br.id + '" class="' + (active ? 'active' : '') + '" aria-selected="' + active + '">' +
              '<span class="branch-ico" aria-hidden="true">' + (BRANCH_ICONS[br.id] || '') + '</span>' +
              br.name + (branchHasAffordable(br.id) ? '<span class="tab-dot"></span>' : '') + '</button>';
    }
    branchTabsEl.innerHTML = html;
    var cur = null;
    for (var i = 0; i < UPG.BRANCHES.length; i++) if (UPG.BRANCHES[i].id === activeBranch) cur = UPG.BRANCHES[i];
    branchSub.textContent = cur ? cur.tagline + ' · 点击解锁，可多次升级' : '';
  }

  function renderUpgradeList(justBought) {
    if (justBought) justBoughtId = justBought;
    upgradeList.style.setProperty('--branch-color', BRANCH_COLORS[activeBranch] || '#4E93A6');
    upgradeList.setAttribute('data-branch', activeBranch);
    modalDna.textContent = Math.floor(state.dna).toLocaleString('zh-CN');
    var list = UPG.UPGRADES.filter(function (u) { return u.branch === activeBranch; });
    list.sort(function (a, b) { return a.tier - b.tier; });

    var html = '';
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      var lvl = game.getUpgradeLevel(u.id);
      var maxLvl = u.costs.length;
      var maxed = lvl >= maxLvl;
      var check = game.canBuyUpgrade(u.id);
      var nextCost = maxed ? null : u.costs[lvl];

      var cardClass = 'upgrade-card';
      if (lvl > 0) cardClass += ' owned';
      if (!check.ok && (check.reason === 'requires' || check.reason === 'excluded')) cardClass += ' locked';
      if (justBoughtId === u.id) cardClass += ' just-bought';

      var pips = '';
      for (var l = 0; l < maxLvl; l++) pips += '<span class="pip' + (l < lvl ? ' on' : '') + '"></span>';

      var metaParts = ['<span>效果：' + effectText(u.effects) + '</span>'];
      if (u.requires) {
        var reqs = [];
        for (var rid in u.requires) {
          var rU = UPG.byId[rid];
          var okReq = game.getUpgradeLevel(rid) >= u.requires[rid];
          reqs.push('<span class="' + (okReq ? '' : 'warn') + '">' + (rU ? rU.name : rid) + ' Lv.' + u.requires[rid] + '</span>');
        }
        metaParts.push('<span>前置：' + reqs.join('、') + '</span>');
      }
      if (u.excludes) {
        var excNames = u.excludes.map(function (eid) { return UPG.byId[eid] ? UPG.byId[eid].name : eid; });
        metaParts.push('<span>互斥：' + excNames.join('、') + '</span>');
      }

      var btnLabel = '解锁';
      var btnDisabled = false;
      var btnExtra = '';
      var costClass = 'cost-badge';
      if (maxed) {
        btnLabel = '已满级';
        btnDisabled = true;
        btnExtra = ' maxed';
      } else if (check.ok) {
        btnLabel = '解锁 Lv.' + (lvl + 1);
      } else {
        btnDisabled = true;
        if (check.reason === 'dna') {
          btnLabel = 'DNA 不足';
          costClass += ' short';
        } else if (check.reason === 'requires') {
          btnLabel = '未解锁';
        } else if (check.reason === 'excluded') {
          btnLabel = '互斥';
        } else {
          btnLabel = '不可用';
        }
      }

      html += '<div class="' + cardClass + '">';
      html += '<span class="upgrade-icon" aria-hidden="true">' + (SEAL_GLYPHS[u.id] || u.name.charAt(0)) + '</span>';
      html += '<div class="upgrade-info">';
      html += '<div class="upgrade-top"><span class="upgrade-name">' + u.name + '</span>' +
              '<span class="tier-badge">T' + u.tier + '</span>' +
              '<span class="lvl-pips">' + pips + '</span></div>';
      html += '<div class="upgrade-desc">' + u.desc + '</div>';
      html += '<div class="upgrade-meta">' + metaParts.join('') + '</div>';
      html += '</div>';
      html += '<div class="upgrade-side">';
      if (!maxed) html += '<span class="' + costClass + '">DNA ' + nextCost + '</span>';
      html += '<button type="button" class="buy-btn' + btnExtra + '" data-upgrade="' + u.id + '"' + (btnDisabled ? ' disabled' : '') + '>' + btnLabel + '</button>';
      html += '</div></div>';
    }
    upgradeList.innerHTML = html;
    justBoughtId = null;
  }

  branchTabsEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-branch]');
    if (!btn) return;
    activeBranch = btn.getAttribute('data-branch');
    renderTabs();
    renderUpgradeList();
  });

  upgradeList.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-upgrade]');
    if (!btn) return;
    var id = btn.getAttribute('data-upgrade');
    var res = game.buyUpgrade(id);
    if (!res.ok) return;
    writeAutosave();
    updateStats();
    renderer.render();
    renderTabs();
    renderUpgradeList(id);
    renderInfoPanel();
  });

  function openEvolve() {
    prevSpeedBeforeModal = speed;
    setSpeed(0);
    evolveModal.hidden = false;
    renderTabs();
    renderUpgradeList();
  }

  function closeEvolve() {
    evolveModal.hidden = true;
    setSpeed(prevSpeedBeforeModal || 0);
    prevSpeedBeforeModal = 0;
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
      mapHint.textContent = state.phase !== 'mortal'
        ? '三界抉择之时，天机暂驻'
        : '尚未择定零号疫区 · 请先点击地图上的地区并设为起点';
    }
    speed = s;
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
    if (menuLayerOpen()) {
      if (!gateScreen.hidden && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        showMenuScreen(menuScreen);
      }
      return;
    }
    if (!realmLayer.hidden) return;
    if (!endingModal.hidden) return;
    if (!omenLayer.hidden) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        finishOmen();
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
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      openCultivatorsModal();
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      openSaveModal();
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      openHelpModal();
    } else if (e.key === 'Escape') {
      hideEventToast();
    }
  });

  window.addEventListener('pagehide', function () { writeAutosave(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) writeAutosave();
  });

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.25, (ts - lastTs) / 1000);
    lastTs = ts;
    if (speed > 0 && state.status === 'playing' && state.startRegion && state.phase === 'mortal') {
      accumulator += dt * daysPerSecondAt1x * (speed === 1 ? 1 : speed === 2 ? 2 : 3.5);
      var advanced = false;
      while (accumulator >= 1) {
        accumulator -= 1;
        game.tick();
        advanced = true;
        if (state.status !== 'playing' || state.phase !== 'mortal') break;
        if (state.omenSeen && !lastOmenSeen) break;
      }
      if (advanced) {
        updateStats();
        updateTracker();
        updateNews();
        updateEventToast();
        renderer.render();
        renderInfoPanel();
        var omenNew = state.omenSeen && !lastOmenSeen;
        lastOmenSeen = !!state.omenSeen;
        if (state.status !== 'playing') {
          clearAutosave();
          setSpeed(0);
          hideOmenLayer();
          showEnding();
        } else if (state.phase !== 'mortal') {
          setSpeed(0);
          hideOmenLayer();
          writeAutosave();
          syncRealmLayer();
        } else if (omenNew) {
          writeAutosave();
          showOmen();
        } else {
          writeAutosave();
        }
      }
    }
    requestAnimationFrame(frame);
  }

  resetUiAfterLoad(false);
  if (!autoSavedAt) writeAutosave();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { renderer.render(); });
  }
  requestAnimationFrame(frame);
})();
