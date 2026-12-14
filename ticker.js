/* Barra de resultados do BUBA: lê os jogos do Worker (que protege a chave da API) e os exibe em rolagem contínua. */
(function () {
  'use strict';
  var cfg = (window.SCOUTING_CONFIG || {}).ticker || {}, root = document.getElementById('ticker');
  if (!root) return;
  if (!cfg.endpoint) { root.hidden = true; return; }
  root.hidden = false;
  var view = root.querySelector('.tk-view'), track = root.querySelector('.tk-track'), stamp = root.querySelector('.tk-stamp');
  var REFRESH = (+cfg.refreshSeconds || 60) * 1000, SPEED = +cfg.speed || (innerWidth < 640 ? 40 : 55), KEY = 'buba-ticker';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var x = 0, w = 0, running = false, paused = false, last = 0, raf = 0, html = '', lastLoad = 0;
  document.documentElement.classList.add('has-ticker');

  var AB = { flamengo: 'FLA', palmeiras: 'PAL', corinthians: 'COR', 'sao paulo': 'SAO', santos: 'SAN', fluminense: 'FLU', botafogo: 'BOT', 'vasco da gama': 'VAS', vasco: 'VAS', gremio: 'GRE', internacional: 'INT', 'atletico-mg': 'CAM', 'atletico mineiro': 'CAM', cruzeiro: 'CRU', bahia: 'BAH', 'fortaleza ec': 'FOR', fortaleza: 'FOR', bragantino: 'RBB', 'red bull bragantino': 'RBB', vitoria: 'VIT', 'sport recife': 'SPO', ceara: 'CEA', mirassol: 'MIR', juventude: 'JUV', 'athletico-pr': 'CAP', 'atletico paranaense': 'CAP', coritiba: 'CFC', remo: 'REM', chapecoense: 'CHA', 'chapecoense-sc': 'CHA', novorizontino: 'NOV', 'ponte preta': 'PON', guarani: 'GUA', 'botafogo sp': 'BOS', 'ferroviaria': 'FER', 'agua santa': 'AGU', 'velo clube': 'VEL', 'sao bernardo': 'SBE', portuguesa: 'POR', 'america mineiro': 'AME', 'goias': 'GOI', 'cuiaba': 'CUI', 'avai': 'AVA', 'criciuma': 'CRI', 'operario-pr': 'OPE', 'vila nova': 'VNO', 'crb': 'CRB', 'csa': 'CSA', 'paysandu': 'PAY', 'amazonas': 'AMA', 'athletic club': 'ATH', 'brusque': 'BRU', 'volta redonda': 'VRE', 'ituano': 'ITU' };
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var abbr = function (n) { var k = norm(n).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); return AB[k] || k.replace(/\b(ec|fc|sc|cf|ac|ltda)\b/g, '').replace(/[^a-z ]/g, '').trim().slice(0, 3).toUpperCase() || '---'; };
  var hhmm = function (ts) { return new Date(ts * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  function dia(ts) {
    var d = new Date(ts * 1000), n = new Date(), a = new Date(n.getFullYear(), n.getMonth(), n.getDate()), b = new Date(d.getFullYear(), d.getMonth(), d.getDate()), diff = Math.round((b - a) / 864e5);
    if (diff === 0) return 'HOJE';
    if (diff === 1) return 'AMANHÃ';
    return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '').toUpperCase();
  }
  var OUTROS = { SUSP: 'SUSPENSO', INT: 'INTERROMPIDO', ABD: 'ABANDONADO', TBD: 'A DEFINIR' };
  function situacao(m) {
    var s = m.status, k = s.kind, min = s.elapsed != null ? s.elapsed + (s.extra ? '+' + s.extra : '') + "'" : '';
    if (k === 'live') return { c: 'live', t: s.short === 'P' ? 'PÊNALTIS' : (s.short === 'ET' ? 'PRORROGAÇÃO ' : 'AO VIVO ') + (s.short === 'P' ? '' : min) };
    if (k === 'ht') return { c: 'ht', t: 'INTERVALO' };
    if (k === 'ft') return { c: 'ft', t: 'ENCERRADO' + (s.short === 'PEN' ? ' (PÊNALTIS)' : s.short === 'AET' ? ' (PRORROG.)' : s.short === 'WO' || s.short === 'AWD' ? ' (W.O.)' : '') };
    if (k === 'ns') return { c: 'ns', t: dia(m.ts) };
    if (k === 'pst') return { c: 'ns', t: 'ADIADO' };
    if (k === 'canc') return { c: 'ns', t: 'CANCELADO' };
    return { c: 'ns', t: OUTROS[s.short] || 'AGUARDANDO' };
  }
  function crest(u) { return /^https:\/\//.test(u || '') ? '<img src="' + esc(u) + '" alt="" width="20" height="20" decoding="async" referrerpolicy="no-referrer">' : '<span style="width:20px"></span>'; }
  function item(m) {
    var st = situacao(m), k = m.status.kind, g = m.goals || {}, hasScore = (k === 'live' || k === 'ht' || k === 'ft' || k === 'other') && g.home != null && g.away != null;
    var mid = hasScore ? '<span class="tk-score"><b>' + g.home + '</b><i>x</i><b>' + g.away + '</b></span>' : k === 'ns' ? '<span class="tk-score time">' + hhmm(m.ts) + '</span>' : '<span class="tk-score"><i>x</i></span>';
    return '<article class="tk-item' + (st.c === 'live' ? ' live' : '') + '"><span class="tk-comp">' + esc(m.league.name) + '</span><span class="tk-team">' + crest(m.home.logo) + '<b>' + esc(abbr(m.home.name)) + '</b></span>' + mid + '<span class="tk-team"><b>' + esc(abbr(m.away.name)) + '</b>' + crest(m.away.logo) + '</span><span class="tk-st ' + st.c + '" title="' + esc(m.home.name + ' x ' + m.away.name) + '">' + esc(st.t) + '</span></article>';
  }
  var grupo = function (m) { var k = m.status.kind; return k === 'live' || k === 'ht' ? 0 : k === 'ns' ? 1 : 2; };

  function paint(d, offline) {
    var list = (d.matches || []).slice().sort(function (a, b) { var ga = grupo(a), gb = grupo(b); return ga !== gb ? ga - gb : ga === 2 ? b.ts - a.ts : a.ts - b.ts; });
    var notas = (d.leagues || []).filter(function (l) { return l.status === 'error' && !list.some(function (m) { return m.league.id === l.id; }); }).map(function (l) { return '<article class="tk-item tk-note">' + esc(l.name) + ': dados indisponíveis na API</article>'; });
    var h = list.map(item).join('') + notas.join('');
    if (!h) h = '<article class="tk-item tk-note">Sem jogos de times brasileiros nesta semana nas competições acompanhadas.</article>';
    root.classList.toggle('has-live', list.some(function (m) { return m.status.kind === 'live'; }));
    stamp.textContent = d.updatedAt ? (offline ? 'Sem conexão. Dados de ' : 'Atualizado ') + hhmm(Date.parse(d.updatedAt) / 1000) : '';
    mount(h);
  }
  function msg(t) { stamp.textContent = ''; root.classList.remove('has-live'); mount('<article class="tk-item tk-note">' + esc(t) + '</article>'); }

  function mount(h) {
    html = h; var keep = x;
    track.innerHTML = h;
    if (!view.clientWidth) { stop(); return; } // barra ainda escondida (tela de login): mede de novo quando aparecer
    if (reduce || track.scrollWidth <= view.clientWidth) { stop(); track.style.transform = ''; x = 0; return; }
    track.innerHTML = h + h;
    var n = track.children.length / 2;
    for (var i = n; i < 2 * n; i++) track.children[i].setAttribute('aria-hidden', 'true');
    w = track.children[n].offsetLeft - track.children[0].offsetLeft;
    x = -(((-keep) % w + w) % w);
    track.style.transform = 'translate3d(' + x + 'px,0,0)';
    start();
  }
  function tick(t) {
    if (!running) return;
    var dt = Math.min(t - last, 50); last = t;
    if (!paused) { x -= SPEED * dt / 1000; if (x <= -w) x += w; track.style.transform = 'translate3d(' + x + 'px,0,0)'; }
    raf = requestAnimationFrame(tick);
  }
  function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function cached() { try { var c = JSON.parse(localStorage.getItem(KEY)); return c && Date.now() - c.at < 12 * 3600e3 ? c.d : null; } catch (e) { return null; } }
  function load() {
    lastLoad = Date.now();
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    fetch(cfg.endpoint, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      if (!d || !Array.isArray(d.matches)) throw 0;
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), d: d })); } catch (e) {}
      paint(d, false);
    }).catch(function () {
      var c = cached(); if (c) paint(c, true); else if (!html) msg('Resultados indisponíveis no momento.');
    }).then(function () { clearTimeout(to); });
  }

  view.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') paused = true; });
  view.addEventListener('pointerleave', function () { paused = false; });
  view.addEventListener('touchstart', function () { paused = true; }, { passive: true });
  view.addEventListener('touchend', function () { setTimeout(function () { paused = false; }, 1200); }, { passive: true });
  track.addEventListener('error', function (e) { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
  var rz, re = function () { clearTimeout(rz); rz = setTimeout(function () { if (html) mount(html); }, 150); };
  if (window.ResizeObserver) new ResizeObserver(re).observe(view); else addEventListener('resize', re);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastLoad > 20000) load(); });

  var c0 = cached(); if (c0) paint(c0, true);
  load(); setInterval(function () { if (!document.hidden) load(); }, REFRESH);
})();
