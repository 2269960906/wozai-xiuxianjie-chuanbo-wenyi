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
  var boonHint = document.getElementById('boonHint');
  var boonsModal = document.getElementById('boonsModal');
  var closeBoonsBtn = document.getElementById('closeBoons');
  var boonsStatus = document.getElementById('boonsStatus');
  var boonsBody = document.getElementById('boonsBody');
  var endingQi = document.getElementById('endingQi');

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
  var REALM_FOCUS = { heaven: 'heaven', underworld: 'underworld', mortal_end: 'mortal' };
  var realmConfirmTimer = null;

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
    var phase = state.phase;
    if (state.status !== 'playing' || phase === 'mortal') {
      realmLayer.hidden = true;
      delete realmLayer.dataset.focus;
      delete realmLayer.dataset.chosen;
      disarmRealmConfirm();
      return;
    }
    realmLayer.hidden = false;
    if (phase === 'choice') {
      delete realmLayer.dataset.chosen;
      realmLayer.dataset.focus = 'none';
      disarmRealmConfirm();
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
    disarmRealmConfirm();
    if (!game.chooseRealm(realm)) return;
    setSpeed(0);
    writeAutosave();
    updateNews();
    renderInfoPanel();
    syncRealmLayer();
    if (state.status !== 'playing') {
      clearAutosave();
      showEnding();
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
    } else if (state.boonOffer) {
      mapHint.textContent = '机缘临身 · 先作抉择';
    } else if (countAffordable() > 0) {
      mapHint.textContent = '有可解锁的进化 · 点「三系进化」或按 E';
    } else if (state.cureStarted) {
      mapHint.textContent = '联合解药已启动 · 全力竞速 · E 三系进化 · B 机缘';
    } else {
      mapHint.textContent = '空格暂停 · 1/2/3 调速 · E 三系进化 · B 机缘 · S 存档 · H 帮助';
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
    updateBoonBadge();
    updateHint();
    syncSpeedLock();
  }

  function isSpeedLocked() {
    return state.status === 'playing' && (!state.startRegion || state.phase !== 'mortal' || !!state.boonOffer);
  }

  function syncSpeedLock() {
    var locked = isSpeedLocked();
    var buttons = speedBox.querySelectorAll('button');
    for (var b = 0; b < buttons.length; b++) {
      var sp = Number(buttons[b].getAttribute('data-speed'));
      buttons[b].disabled = locked && sp > 0;
      buttons[b].title = (locked && sp > 0)
        ? (state.boonOffer ? '机缘临身，先作抉择' : (state.phase !== 'mortal' ? '三界抉择之时不可推演' : '请先在地图上选择零号疫区'))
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
  var NEWS_KIND = { milestone: '里程碑', event: '突发事件', ending: '终局', boon: '机缘' };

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
    boonsModal.hidden = true;
    hideBoonLayer();
    hideOmenLayer();
    omenPrevSpeed = 0;
    prevSpeedBeforeModal = 0;
    var meta = window.Engine.ENDINGS[state.ending];
    if (!meta) return;
    endingModal.classList.toggle('won', meta.status === 'won');
    endingModal.classList.toggle('lost', meta.status === 'lost');
    endingLabel.textContent = meta.label + ' · 第 ' + state.day + ' 天';
    endingTitle.textContent = meta.title;
    endingText.textContent = meta.text;
    if (endingArt) {
      var endingArtFile = state.ending === 'mortal_end' ? 'ending-purge.jpg' : ('ending-' + state.ending + '.jpg');
      endingArt.src = 'assets/' + endingArtFile;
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
    renderEndingQi();
    endingModal.hidden = false;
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
    hideBoonLayer();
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
    if (state.status === 'playing' && state.boonOffer) showBoonOffer(0);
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
    var prev = omenPrevSpeed || 0;
    omenPrevSpeed = 0;
    if (state.status === 'playing' && state.phase === 'mortal') {
      writeAutosave();
      if (state.boonOffer) {
        showBoonOffer(prev);
        return;
      }
      setSpeed(prev);
    }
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
  var BOON_RARITY_COLOR = { fan: '#8C8678', ling: '#1F6FA8', xian: '#B08D3C' };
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
    if (fx.dnaMult) parts.push('DNA 获取 ' + pct(fx.dnaMult));
    if (fx.envFlat) parts.push('全环境传播 ' + pct(fx.envFlat));
    if (fx.wealthBonus) parts.push('富庶地区传播 ' + pct(fx.wealthBonus));
    if (fx.cureSlow) parts.push('解药研究 -' + Math.round(fx.cureSlow * scale * 100) + '%');
    if (fx.waning) parts.push('免疫逃逸 每日 ' + (fx.waning * scale * 100).toFixed(1) + '%');
    if (fx.cultivationSlow) parts.push('修士修行 -' + Math.round(fx.cultivationSlow * scale * 100) + '%');
    if (fx.waivePlus) parts.push('本局放弃机缘上限 +' + fx.waivePlus);
    return { text: parts.join(' · '), scale: scale, reduced: scale < 1 };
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
        '<button type="button" class="boon-reroll" data-reroll="' + index + '"' + (canReroll ? '' : ' disabled') + ' title="重掷此卡一次，不消耗放弃机会">' + (canReroll ? '换一张' : '已换') + '</button>' +
      '</div>' +
      '<div class="boon-art">' + boonArtSvg(def.art || cat.art, cat.color) + '</div>' +
      '<div class="boon-text">' +
        '<h3 class="boon-name">' + def.name + '</h3>' +
        '<p class="boon-desc">' + def.desc + '</p>' +
        '<p class="boon-effect">' + eff.text + '</p>' +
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
    boonSub.textContent = sub;
    boonWaiveLeft.textContent = '放弃机会 ' + state.boonWaiveUsed + ' / ' + state.boonWaiveMax;
    boonStashCount.textContent = '暂存 ' + state.boonStash.length + ' / ' + stashCap;
    var waiveLeft = state.boonWaiveMax - state.boonWaiveUsed;
    boonWaiveBtn.disabled = waiveLeft <= 0;
    boonWaiveBtn.textContent = waiveLeft > 0 ? '放弃（余 ' + waiveLeft + '）' : '放弃机会已尽';
    if (fromStash) {
      boonStashBtn.hidden = true;
    } else {
      boonStashBtn.hidden = false;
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
  }

  function syncAfterBoonAction() {
    writeAutosave();
    updateStats();
    updateTracker();
    updateNews();
    renderer.render();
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
    if (state.status === 'playing' && state.phase === 'mortal') setSpeed(prev);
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
      if (!res.ok) { setBoonHint(res.message || '无法刷新'); return; }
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
      if (!cres.ok) { setBoonHint(cres.message || '无法选择'); return; }
      resolveBoonLayer();
    }
  });

  boonStashBtn.addEventListener('click', function () {
    if (boonView.source === 'stash') return;
    var res = game.stashBoon();
    if (!res.ok) { setBoonHint(res.message || '无法暂存'); return; }
    resolveBoonLayer();
  });

  boonWaiveBtn.addEventListener('click', function () {
    var stashRef = boonView.source === 'stash' ? boonView.stashIndex : undefined;
    var res = game.waiveBoon(stashRef);
    if (!res.ok) { setBoonHint(res.message || '无法放弃'); return; }
    resolveBoonLayer();
  });

  boonBackBtn.addEventListener('click', backFromBoonLayer);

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
          '<div class="boon-owned-top"><b>' + def.name + '</b><span class="boon-owned-rar">' + rar.name + '</span><span class="boon-owned-cat">' + cat.name + '</span>' + (item.count > 1 ? '<span class="boon-owned-x">×' + item.count + '</span>' : '') + '</div>' +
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
    if (menuLayerOpen() || !endingModal.hidden || !evolveModal.hidden || !boonLayer.hidden) return;
    if (state.boonOffer) {
      showBoonOffer(speed);
      return;
    }
    if (!boonsModal.hidden) return;
    prevSpeedBeforeModal = speed;
    setSpeed(0);
    renderBoonsModal();
    boonsModal.hidden = false;
  }

  function closeBoonsModal() {
    boonsModal.hidden = true;
    if (!boonLayer.hidden) return;
    setSpeed(prevSpeedBeforeModal || 0);
    prevSpeedBeforeModal = 0;
  }

  boonsBody.addEventListener('click', function (e) {
    var pend = e.target.closest('button[data-boon-pending]');
    if (pend) {
      if (state.boonOffer) {
        boonsModal.hidden = true;
        showBoonOffer(prevSpeedBeforeModal || 0);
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
      html += '<button type="button" role="radio" aria-checked="' + (setupPick.difficulty === d.id) + '" data-diff="' + d.id + '" class="' + (setupPick.difficulty === d.id ? 'active' : '') + '"><b>' + d.name + '</b><span>' + (DIFF_NOTES[d.id] || '') + '</span></button>';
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
    dnaMult: function (v) { return 'DNA 获取 ' + (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; },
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
    if (fx.type === 'startDna') return '开局 DNA +' + value;
    if (fx.type === 'dnaMult') return '局内 DNA 获取 +' + Math.round(value * 100) + '%';
    if (fx.type === 'qiGainMult') return '对局结算灵气 +' + Math.round(value * 100) + '%（首通不另乘）';
    if (fx.type === 'modifier') return metaModifierText(fx, lv);
    return '';
  }
  function itemRarityName(id) { return (BOON.RARITIES[id] && BOON.RARITIES[id].name) || id; }
  function syncMetaUi() {
    var qi = metaRecord.qi || 0;
    if (menuQiEl) menuQiEl.textContent = '灵气 ' + qi;
    if (shopQiEl) shopQiEl.textContent = String(qi);
    if (vaultQiEl) vaultQiEl.textContent = String(qi);
    if (setupBonusEl) {
      var summary = META.summarizeBonuses(META.computeBonuses(metaRecord));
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
          '<p class="meta-desc">' + item.desc + '</p>' +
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
    var summary = META.summarizeBonuses(bonuses);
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
          '<p class="meta-desc">' + item.desc + '</p>' +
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
      var reason = res.reason === 'qi' ? ('灵气不足（需要 ' + res.price + '）') : (res.message || '无法兑换');
      shopMsgEl.textContent = reason;
      shopMsgEl.className = 'save-msg err';
      return;
    }
    writeMeta();
    renderShop();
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
  document.getElementById('clearDataBtn').addEventListener('click', function () {
    var btn = document.getElementById('clearDataBtn');
    if (!clearArmed) { clearArmed = true; btn.textContent = '再点一次确认清除'; return; }
    disarmMenuBtns();
    clearAutosave();
    try { window.localStorage.removeItem(PREFS_KEY); } catch (e) { /* 忽略 */ }
    try { window.localStorage.removeItem(META_KEY); } catch (e) { /* 忽略 */ }
    metaRecord = META.sanitize(null);
    prefs = {};
    reduceMotionChk.checked = false;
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
    upgradeList.style.setProperty('--branch-color', BRANCH_COLORS[activeBranch] || '#5E7F5A');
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
      mapHint.textContent = state.boonOffer
        ? '机缘临身，先作抉择'
        : (state.phase !== 'mortal'
          ? '三界抉择之时，天机暂驻'
          : '尚未择定零号疫区 · 请先点击地图上的地区并设为起点');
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
    if (menuLayerOpen()) {
      if (!gateScreen.hidden && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        showMenuScreen(menuScreen);
      }
      return;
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
      if (e.key === 'Escape' && boonView.source === 'stash') {
        e.preventDefault();
        backFromBoonLayer();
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
    if (speed > 0 && state.status === 'playing' && state.startRegion && state.phase === 'mortal' && !state.boonOffer) {
      accumulator += dt * daysPerSecondAt1x * (speed === 1 ? 1 : speed === 2 ? 2 : 3.5);
      var advanced = false;
      var whileGuard = 0;
      while (accumulator >= 1 && whileGuard++ < 24) {
        accumulator -= 1;
        game.tick();
        advanced = true;
        if (state.status !== 'playing' || state.phase !== 'mortal') break;
        if (state.omenSeen && !lastOmenSeen) break;
        if (state.boonOffer) break;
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
        } else if (state.boonOffer) {
          writeAutosave();
          showBoonOffer();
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
