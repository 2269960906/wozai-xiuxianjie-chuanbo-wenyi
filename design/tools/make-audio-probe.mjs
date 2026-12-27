// 一次性探针：验证 src/audio.js 在无头 Chrome 里可解锁、可切场景、可放全部音效且无异常
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '../../wozai-xiuxianjie-chuanbo-wenyi');
const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
const out = join(gameDir, '_probe_audio.html');

const probe = `<script>
window.addEventListener('load', function(){
  var results = [];
  function done(line) {
    var d = document.getElementById('probe-out');
    if (!d) { d = document.createElement('div'); d.id = 'probe-out'; document.body.appendChild(d); }
    d.textContent = 'PROBE ' + line;
  }
  setTimeout(function(){
    try {
      results.push('api=' + (typeof window.AudioFX));
      results.push('unlock=' + window.AudioFX.unlock());
      ['menu','mortal','choice','heaven','underworld','epilogue'].forEach(function(m){ window.AudioFX.setMood(m); });
      var names = ['click','select','buy','deny','news','boonEvent','baneEvent','boonOffer','omen','realmChoice','gate','win','lose'];
      names.forEach(function(n){ window.AudioFX.sfx(n); });
      window.AudioFX.setMuted(true);
      window.AudioFX.setMuted(false);
      setTimeout(function(){
        results.push('debug=' + JSON.stringify(window.AudioFX.debug()));
        var t = document.getElementById('audioToggle');
        results.push('toggle0=' + (t ? t.textContent + '/' + t.className : 'MISSING'));
        if (t) { t.click(); }
        results.push('toggle1=' + t.textContent + '/' + t.className + '/muted=' + window.AudioFX.debug().muted);
        t.click();
        results.push('toggle2=' + t.textContent + '/muted=' + window.AudioFX.debug().muted);
        done('OK|' + results.join('|'));
      }, 1600);
    } catch (e) {
      done('ERR|' + results.join('|') + '|' + (e && (e.stack || e.message) || e));
    }
  }, 300);
});
</script>`;

writeFileSync(out, html.replace('</body>', probe + '\n</body>'), 'utf8');
console.log('written:', out);
