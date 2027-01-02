// Daily Papers — topic filter, search, language memory
// [local] category chips: any number can be on (a paper in any of them matches); the chip with an
// empty data-topic ("all") clears the choice
function dpPickTopic(topics, b, filters) {
  var t = b.dataset.topic || '', i = topics.indexOf(t);
  if (!t) topics.length = 0; else if (i >= 0) topics.splice(i, 1); else topics.push(t);
  filters.forEach(function (x) {
    var on = x.dataset.topic ? topics.indexOf(x.dataset.topic) >= 0 : !topics.length;
    x.classList.toggle('on', on);
    x.setAttribute('aria-pressed', on);
  });
}
// [local] search ignores notation: "$η_0$", "η₀", "η0" and "eta0" all match (subscripts and
// superscripts become plain digits, math marks go, Greek letters also match their names)
var dpGreek = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ϵ': 'epsilon', 'ζ': 'zeta',
  'η': 'eta', 'θ': 'theta', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'π': 'pi', 'ρ': 'rho',
  'σ': 'sigma', 'τ': 'tau', 'φ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega' };
function dpNorm(s) {
  return String(s || '').normalize('NFKC').toLowerCase().replace(/[$^_{}\\]/g, '').replace(/\s+/g, ' ');
}
function dpNormText(s) {
  var n = dpNorm(s);
  return /[α-ωϵ]/.test(n) ? n + ' ' + n.replace(/[α-ωϵ]/g, function (c) { return dpGreek[c] || c; }) : n;
}
(function () {
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  document.querySelectorAll('.lang a[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () { store('dp-lang', a.dataset.lang); });
  });

  if (document.getElementById('cards-index')) return;  // [local] all-papers page: see below
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  if (!cards.length) return;
  var filters = document.querySelectorAll('.filter');
  var search = document.querySelector('.search');
  var topics = [];

  var sections = document.querySelectorAll('.topic-sec');
  var otherItems = document.querySelectorAll('.others li[data-topics]');

  function hasTopic(el) {
    return !topics.length || (el.dataset.topics || '').split('|').some(function (t) { return topics.indexOf(t) >= 0; });
  }
  function apply() {
    var q = dpNorm(search && search.value).trim();
    cards.forEach(function (c) {
      if (c.dpText === undefined) c.dpText = dpNormText(c.dataset.search);
      var okText = !q || c.dpText.indexOf(q) >= 0;
      var okFav = !document.body.classList.contains('fav-only') || c.classList.contains('is-fav');
      c.hidden = !(hasTopic(c) && okText && okFav);
    });
    sections.forEach(function (s) {
      s.hidden = !s.querySelector('.card:not([hidden])');
    });
    otherItems.forEach(function (li) { li.hidden = !hasTopic(li); });
  }
  filters.forEach(function (b) {
    b.addEventListener('click', function () {
      dpPickTopic(topics, b, filters);
      apply();
    });
  });
  if (search) search.addEventListener('input', apply);
  window.dpApply = apply;  // [local] re-run after the favorites filter or favorites change
})();

// ---------------------------------------------------------------- all-papers page [local]
// The cards are text in <script type="text/html" id="cards-html"> and are drawn 50 at a time; the
// JSON index [topics, detailed, deep, key, search text, title, date] drives filters, search and the
// suggestions under the search box. Default view: detailed + deep + ♥ (♥ known once the token loads);
// the "전체" view button adds the brief cards.
(function () {
  var idxEl = document.getElementById('cards-index'), htmlEl = document.getElementById('cards-html');
  if (!idxEl || !htmlEl) return;
  var IDX = JSON.parse(idxEl.textContent);
  IDX.forEach(function (c) { c[4] = dpNormText(c[4]); });
  var HTML = htmlEl.textContent.split('\n<!--§-->\n');
  var ko = document.documentElement.lang === 'ko';
  var list = document.getElementById('all-cards'), more = document.getElementById('all-more');
  var filters = document.querySelectorAll('.filter[data-topic]'), views = document.querySelectorAll('.view'), search = document.querySelector('.search');
  var sug = document.querySelector('.suggest'), sortSel = document.querySelector('.sort');
  var topics = [], showBrief = false, picked = null, shown = 0, matches = [], STEP = 50;
  function favs() { return window.dpFavSet ? window.dpFavSet() : {}; }
  function query() { return dpNorm(search && search.value).trim(); }

  function compute() {
    var q = query(), fo = document.body.classList.contains('fav-only'), F = favs();
    var counts = {}, total = { main: 0, all: 0, fav: 0 };
    matches = [];
    if (picked !== null) { matches = [picked]; return; }
    for (var i = 0; i < IDX.length; i++) {
      var c = IDX[i];
      if (q && c[4].indexOf(q) < 0) continue;
      var main = c[1] || c[2] || F[c[3]];
      total.all++;
      if (main) total.main++;
      if (F[c[3]]) total.fav++;
      if (fo ? !F[c[3]] : !main && !showBrief) continue;
      for (var j = 0; j < c[0].length; j++) counts[c[0][j]] = (counts[c[0][j]] || 0) + 1;
      if (topics.length && !c[0].some(function (t) { return topics.indexOf(t) >= 0; })) continue;
      matches.push(i);
    }
    filters.forEach(function (b) {
      var t = b.dataset.topic, n = counts[t] || 0;
      if (!t) return;  // "all categories"
      b.querySelector('b').textContent = n;
      b.hidden = !n && topics.indexOf(t) < 0;
    });
    views.forEach(function (b) { b.querySelector('b').textContent = total[b.dataset.view]; });
    // [local] sort: index rows are newest first; [6] posted date, [7] citations, [8] HF upvotes
    var mode = sortSel ? sortSel.value : 'new';
    if (mode === 'old') matches.reverse();
    else if (mode === 'cites' || mode === 'hf') {
      var col = mode === 'cites' ? 7 : 8;
      matches.sort(function (a, b) { return (IDX[b][col] || 0) - (IDX[a][col] || 0) || a - b; });
    }
  }
  function status() {
    if (!more) return;
    more.textContent = picked !== null ? '' : !matches.length ? (ko ? '조건에 맞는 논문이 없어요.' : 'No papers match.')
      : shown < matches.length ? (ko ? '스크롤하면 더 보여요 · ' : 'Scroll for more · ') + shown + ' / ' + matches.length
      : (ko ? '모두 ' : 'All ') + matches.length + (ko ? '편' : '');
  }
  function renderMore() {
    var chunk = matches.slice(shown, shown + STEP);
    if (chunk.length) {
      var tmp = document.createElement('div');
      tmp.innerHTML = chunk.map(function (i) { return HTML[i]; }).join('');
      var nodes = Array.prototype.slice.call(tmp.children);
      nodes.forEach(function (n) { list.appendChild(n); });
      shown += chunk.length;
      nodes.forEach(function (n) {
        if (window.dpLoadImgs) window.dpLoadImgs(n);
        if (window.renderMathInElement) {
          try { renderMathInElement(n, { delimiters: [{ left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }], throwOnError: false }); } catch (e) {}
        }
      });
      if (window.dpPaint) window.dpPaint();
    }
    status();
  }
  function apply() {
    compute();
    list.innerHTML = '';
    shown = 0;
    renderMore();
  }
  if (sortSel) sortSel.addEventListener('change', function () { picked = null; apply(); window.scrollTo({ top: list.offsetTop - 140 }); });
  window.dpApply = apply;
  window.dpCounts = function () { var m = matches; compute(); matches = m; };  // numbers only, keeps the list
  if (more && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && shown < matches.length) renderMore();
    }, { rootMargin: '1200px 0px' }).observe(more);
  }
  filters.forEach(function (b) {
    b.addEventListener('click', function () {
      dpPickTopic(topics, b, filters);
      picked = null;
      apply();
    });
  });
  views.forEach(function (b) {  // one view at a time; the chosen category stays
    b.addEventListener('click', async function () {
      var v = b.dataset.view;
      if (v === 'fav' && window.dpFavReady && !(await window.dpFavReady())) return;
      showBrief = v === 'all';
      document.body.classList.toggle('fav-only', v === 'fav');
      views.forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      picked = null;
      apply();
    });
  });

  // suggestions: papers of the whole list (brief included) whose title, then text, has the query
  var timer = null, active = -1, items = [];
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function suggest() {
    var q = query();
    items = [];
    if (q.length >= 2) {
      var a = [], b = [], c = [];
      for (var i = 0; i < IDX.length && a.length < 8; i++) {
        var t = dpNormText(IDX[i][5]), pos = t.indexOf(q);
        if (pos === 0) a.push(i); else if (pos > 0) b.push(i); else if (c.length < 8 && IDX[i][4].indexOf(q) >= 0) c.push(i);
      }
      items = a.concat(b, c).slice(0, 8);
    }
    active = -1;
    if (!items.length) { sug.hidden = true; sug.innerHTML = ''; return; }
    sug.innerHTML = items.map(function (i, n) {
      var c = IDX[i], t = c[5].replace(/[$^_{}\\]/g, ''), lo = t.toLowerCase().indexOf(q);
      var title = lo >= 0 ? esc(t.slice(0, lo)) + '<mark>' + esc(t.slice(lo, lo + q.length)) + '</mark>' + esc(t.slice(lo + q.length)) : esc(t);
      var kind = c[2] ? 'Deep' : c[1] ? (ko ? '상세 요약' : 'Summary') : (ko ? '짧은 카드' : 'Brief');
      return '<li data-n="' + n + '"><span class="sg-title">' + title + '</span><span class="sg-meta">' + esc(c[6]) + ' · ' + kind + '</span></li>';
    }).join('');
    sug.hidden = false;
  }
  function pick(n) {
    var i = items[n];
    if (i === undefined) return;
    picked = i;
    search.value = IDX[i][5];
    sug.hidden = true;
    apply();
    list.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  if (search) {
    search.addEventListener('input', function () {
      picked = null;
      clearTimeout(timer);
      timer = setTimeout(function () { suggest(); apply(); }, 150);
    });
    search.addEventListener('keydown', function (e) {
      if (sug.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
        sug.querySelectorAll('li').forEach(function (li, n) { li.classList.toggle('on', n === active); });
      } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape') sug.hidden = true;
    });
    search.addEventListener('focus', function () { if (items.length && picked === null) sug.hidden = false; });
    sug.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-n]');
      if (li) { e.preventDefault(); pick(+li.getAttribute('data-n')); }
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search-wrap')) sug.hidden = true; });
  }
  apply();
})();

// ---------------------------------------------------------------- 👍 / 👎, ♡ favorites, deep requests
// Everything goes straight from this browser to a private GitHub repo through api.github.com (no
// other server is involved). The repo name comes from <meta name="dp-feedback"> inside the page
// (which the published site encrypts). The reader's fine-grained token (Contents read/write on that
// one repo) is kept only in this browser's localStorage, AES-GCM-encrypted with the site key when
// the page was unlocked with the password, and is only ever sent to api.github.com.
//   votes/<date>__<key>.(up|down).json   👍 / 👎
//   favs/<key>.json                      ♡ favorites                    [local]
//   deep-requests/<key>.json             deep-paper requests; the server runs deep-paper, then
//                                        deletes the file (or marks it "failed")   [local]
//   paper-requests/<key>.json            "add a paper" box: the server adds it to the day's issue
//                                        with a summary, ♥s it, then deletes the file   [local]
(function () {
  var meta = document.querySelector('meta[name="dp-feedback"]');
  // [local] cards can be added later (all-papers page draws them in chunks): always query live
  var ALL = !!document.getElementById('cards-index');
  var voteBoxes = { forEach: function (f) { document.querySelectorAll('.vote[data-key]').forEach(f); } };
  var actBoxes = { forEach: function (f) { document.querySelectorAll('.acts[data-key]').forEach(f); } };
  var favFilter = document.querySelector('.fav-filter');
  var addBox = document.querySelector('.add-paper');
  function hideAll() {
    document.body.classList.add('fb-off');  // hides .vote/.acts, also on cards drawn later
    if (addBox) addBox.hidden = true;
  }
  if (!ALL && !addBox && !document.querySelector('.vote[data-key], .acts[data-key]')) return;
  // Without the repo, crypto, or the site key (plain local site) the buttons would do nothing:
  // hide them instead of showing dead buttons, and never store a token in clear text.
  if (!meta || !window.crypto || !crypto.subtle || !siteKeyRaw()) { hideAll(); return; }

  var REPO = 'https://api.github.com/repos/' + meta.content;
  var API = REPO + '/contents/';
  var TK = 'dp-fb-token';
  var votes = {}, favs = {}, reqs = {}, adds = {}, loaded = false;

  function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function utf8b64(str) { return b64(new TextEncoder().encode(str)); }
  function siteKeyRaw() {
    try {
      var stores = [sessionStorage, localStorage];
      for (var i = 0; i < stores.length; i++) {
        var ks = Object.keys(stores[i]);
        for (var j = 0; j < ks.length; j++) if (ks[j].indexOf('rn-key-') === 0) return stores[i].getItem(ks[j]);
      }
    } catch (e) {}
    return null;
  }
  function aesKey() {
    var raw = siteKeyRaw();
    return raw ? crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
               : Promise.resolve(null);
  }
  async function saveToken(tok) {
    var key = await aesKey();
    if (!key) return false;  // never store the token unencrypted
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(tok));
    try { localStorage.setItem(TK, JSON.stringify({ v: 1, iv: b64(iv), ct: b64(ct) })); } catch (e) { return false; }
    return true;
  }
  async function loadToken() {
    var rec;
    try { rec = JSON.parse(localStorage.getItem(TK) || 'null'); } catch (e) { rec = null; }
    if (!rec || !rec.ct) return null;
    var key = await aesKey();
    if (!key) return null;
    try {
      var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, key, unb64(rec.ct));
      return new TextDecoder().decode(pt);
    } catch (e) { return null; }  // site password changed: ask again
  }
  function forgetToken() { try { localStorage.removeItem(TK); } catch (e) {} }

  function askToken() {
    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.className = 'fb-modal';
      wrap.innerHTML =
        '<form class="fb-box"><h3>피드백 토큰</h3>' +
        '<p>👍/👎, ♡ 즐겨찾기, Deep 요청을 저장하려면 피드백 repo 전용 GitHub fine-grained 토큰이 필요해요. ' +
        '이 브라우저에만 암호화되어 저장되고 api.github.com 외에는 보내지 않아요.</p>' +
        '<input type="password" autocomplete="off" spellcheck="false" placeholder="fine-grained 토큰 붙여넣기" required>' +
        '<p class="fb-err" hidden>토큰을 확인할 수 없어요. repo 접근 권한(Contents 읽기/쓰기)을 확인해 주세요.</p>' +
        '<div class="fb-row"><button type="button" class="fb-cancel">취소</button>' +
        '<button type="submit">저장</button></div></form>';
      document.body.appendChild(wrap);
      var input = wrap.querySelector('input'), err = wrap.querySelector('.fb-err');
      input.focus();
      wrap.querySelector('.fb-cancel').onclick = function () { wrap.remove(); resolve(null); };
      wrap.querySelector('form').onsubmit = async function (ev) {
        ev.preventDefault();
        var tok = input.value.trim();
        var r = await fetch(REPO, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } });
        if (!r.ok) { err.hidden = false; return; }
        input.value = '';
        await saveToken(tok);
        wrap.remove();
        resolve(tok);
      };
    });
  }

  function gh(method, url, tok, body) {
    return fetch(url, { method: method, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' },
      body: body ? JSON.stringify(body) : undefined });
  }
  async function list(dir, tok) {  // {name: sha}; null when the token is rejected
    var r = await gh('GET', API + dir + '?per_page=1000', tok);
    if (r.status === 401 || r.status === 403) return null;
    var out = {};
    if (r.ok) (await r.json()).forEach(function (f) { if (f.type === 'file') out[f.name] = f.sha; });
    return out;  // 404: folder not created yet
  }
  async function readJson(path, tok) {
    var r = await gh('GET', API + path, tok);
    if (!r.ok) return null;
    try { return JSON.parse(new TextDecoder().decode(unb64((await r.json()).content.replace(/\n/g, '')))); }
    catch (e) { return null; }
  }

  // remember the server's order so un-voting puts a card back where it was
  document.querySelectorAll('.topic-sec .cards').forEach(function (l) {
    Array.prototype.forEach.call(l.children, function (c, i) { c.setAttribute('data-order', i); });
  });
  function reorder() {  // within each topic: 👍 first, 👎 last, the rest in the server's order
    if (ALL) return;
    document.querySelectorAll('.topic-sec .cards').forEach(function (l) {
      var cards = Array.prototype.slice.call(l.children);
      var rank = function (c) {
        var box = c.querySelector('.vote[data-key]'), v = box && votes[box.getAttribute('data-key')];
        return v ? (v.vote === 'up' ? 0 : 2) : 1;
      };
      cards.sort(function (a, b) {
        return rank(a) - rank(b) || (+a.getAttribute('data-order')) - (+b.getAttribute('data-order'));
      }).forEach(function (c) { l.appendChild(c); });
    });
  }
  function paintBoxes() {
    voteBoxes.forEach(function (box) {
      var v = votes[box.getAttribute('data-key')];
      box.querySelectorAll('.vote-btn').forEach(function (b) {
        b.classList.toggle('on', !!v && v.vote === b.getAttribute('data-vote'));
      });
    });
    actBoxes.forEach(function (box) {
      var key = box.getAttribute('data-key');
      var f = box.querySelector('.fav-btn'), d = box.querySelector('.deep-btn:not(.locked)'), card = box.closest('.card');
      if (f) { f.classList.toggle('on', !!favs[key]); f.textContent = favs[key] ? '♥' : '♡'; }
      if (card) card.classList.toggle('is-fav', !!favs[key]);
      if (d) {
        var q = reqs[key];
        d.classList.toggle('on', !!q);
        d.classList.toggle('failed', !!q && q.status === 'failed');
        d.textContent = !q ? 'Deep' : q.status === 'failed' ? 'Deep 실패 · 다시' : 'Deep 대기 중';
        d.title = !q ? 'deep-paper로 깊게 읽기 요청' : q.status === 'failed'
          ? '서버에서 실패했어요' + (q.error ? ': ' + q.error : '') + ' · 누르면 다시 요청'
          : '요청됨 · 서버가 30분마다 처리해요 · 누르면 취소';
      }
    });
    if (favFilter) {
      var n = Object.keys(favs).length;
      favFilter.hidden = false;
      if (!ALL) favFilter.querySelector('b').textContent = n;  // the all-papers page counts its own tabs
    }
  }
  window.dpPaint = paintBoxes;
  window.dpFavSet = function () { return favs; };
  function paint() {
    paintBoxes();
    paintAdds();
    reorder();
    // the all-papers list is rebuilt only when the favorites filter is on (keeps the scroll)
    if (window.dpApply && (!ALL || document.body.classList.contains('fav-only'))) window.dpApply();
    else if (window.dpCounts) window.dpCounts();
  }
  function paintAdds() {
    if (!addBox) return;
    var ul = addBox.querySelector('.add-list');
    ul.innerHTML = '';
    Object.keys(adds).sort(function (a, b) { return (adds[b].at || '').localeCompare(adds[a].at || ''); })
      .forEach(function (k) {
        var q = adds[k], li = document.createElement('li');
        var label = document.createElement(/^https?:/.test(q.input || '') ? 'a' : 'span');
        label.textContent = q.input || k;
        if (label.tagName === 'A') { label.href = q.input; label.target = '_blank'; label.rel = 'noopener'; }
        var st = document.createElement('span');
        st.className = 'add-status' + (q.status === 'failed' ? ' failed' : '');
        st.textContent = q.status === 'failed' ? '실패' + (q.error ? ': ' + q.error : '')
          : q.status === 'running' ? '처리 중' : '대기 중';
        li.appendChild(label);
        if (q.deep) li.appendChild(document.createTextNode(' · Deep'));
        if (q.note) { var n = document.createElement('em'); n.textContent = ' — ' + q.note; li.appendChild(n); }
        li.appendChild(document.createTextNode(' '));
        li.appendChild(st);
        var x = document.createElement('button');
        x.type = 'button'; x.className = 'add-del'; x.textContent = '✕'; x.title = '요청 지우기';
        x.addEventListener('click', function () { removeAdd(k); });
        li.appendChild(x);
        ul.appendChild(li);
      });
  }
  async function refresh(tok) {
    var all = await Promise.all([list('votes', tok), list('favs', tok), list('deep-requests', tok),
                                 addBox ? list('paper-requests', tok) : Promise.resolve({})]);
    if (all.some(function (x) { return x === null; })) { forgetToken(); return false; }
    votes = {}; favs = {}; reqs = {}; adds = {};
    await Promise.all(Object.keys(all[3]).filter(function (n) { return /\.json$/.test(n); }).map(async function (n) {
      var j = await readJson('paper-requests/' + n, tok) || {};
      adds[n.slice(0, -5)] = { name: n, sha: all[3][n], input: j.input, note: j.note, deep: j.deep,
                               status: j.status, error: j.error, at: j.at };
    }));
    Object.keys(all[0]).forEach(function (n) {
      var m = /^(\d{4}-\d{2}-\d{2})__([A-Za-z0-9._-]+)\.(up|down)\.json$/.exec(n);
      if (m) votes[m[2]] = { vote: m[3], name: n, sha: all[0][n] };
    });
    Object.keys(all[1]).forEach(function (n) {
      if (/\.json$/.test(n)) favs[n.slice(0, -5)] = { name: n, sha: all[1][n] };
    });
    var keys = Object.keys(all[2]).filter(function (n) { return /\.json$/.test(n); });
    keys.forEach(function (n) { reqs[n.slice(0, -5)] = { name: n, sha: all[2][n] }; });
    // the status of each request lives in its file (the server marks failures)
    await Promise.all(keys.map(async function (n) {
      var j = await readJson('deep-requests/' + n, tok);
      if (j) { reqs[n.slice(0, -5)].status = j.status; reqs[n.slice(0, -5)].error = j.error; }
    }));
    loaded = true;
    paint();
    if (ALL && window.dpApply && !document.body.classList.contains('fav-only')) window.dpApply();  // ♥ joins the default view
    return true;
  }
  async function token() {
    var tok = await loadToken() || await askToken();
    if (!tok) return null;
    if (!loaded && !(await refresh(tok))) { tok = await askToken(); if (!tok || !(await refresh(tok))) return null; }
    return tok;
  }
  async function put(path, tok, obj, sha) {
    var body = { message: path, content: utf8b64(JSON.stringify(obj)) };
    if (sha) body.sha = sha;
    var p = await gh('PUT', API + path, tok, body);
    if (!p.ok) throw p.status;
    return (await p.json()).content.sha;
  }
  async function del(path, tok, sha) {
    var d = await gh('DELETE', API + path, tok, { message: 'remove ' + path, sha: sha });
    if (!d.ok && d.status !== 404) throw d.status;
  }
  async function guarded(box, tok, fn) {
    box.classList.add('busy');
    try { await fn(); } catch (status) {
      if (status === 401 || status === 403) forgetToken();
      alert('저장하지 못했어요 (' + status + '). 잠시 후 다시 시도해 주세요.');
      await refresh(tok);
    }
    box.classList.remove('busy');
    paint();
  }

  async function vote(box, want) {
    var tok = await token(); if (!tok) return;
    var key = box.getAttribute('data-key'), date = box.getAttribute('data-date'), cur = votes[key];
    await guarded(box, tok, async function () {
      if (cur) { await del('votes/' + cur.name, tok, cur.sha); delete votes[key]; }
      if (!cur || cur.vote !== want) {
        var name = date + '__' + key + '.' + want + '.json';
        var sha = await put('votes/' + name, tok, { id: key, date: date, vote: want, at: new Date().toISOString() });
        votes[key] = { vote: want, name: name, sha: sha };
      }
    });
  }
  function info(box) {
    return { id: box.getAttribute('data-key'), date: box.getAttribute('data-date'),
             title: box.getAttribute('data-title'), abs: box.getAttribute('data-abs'),
             at: new Date().toISOString() };
  }
  async function toggleFav(box) {
    var tok = await token(); if (!tok) return;
    var key = box.getAttribute('data-key'), cur = favs[key];
    await guarded(box, tok, async function () {
      if (cur) { await del('favs/' + cur.name, tok, cur.sha); delete favs[key]; }
      else favs[key] = { name: key + '.json', sha: await put('favs/' + key + '.json', tok, info(box)) };
    });
  }
  async function toggleDeep(box) {
    var tok = await token(); if (!tok) return;
    var key = box.getAttribute('data-key'), cur = reqs[key];
    await guarded(box, tok, async function () {
      if (cur && cur.status !== 'failed') { await del('deep-requests/' + cur.name, tok, cur.sha); delete reqs[key]; return; }
      var o = info(box); o.status = 'pending';
      reqs[key] = { name: key + '.json', status: 'pending',
                    sha: await put('deep-requests/' + key + '.json', tok, o, cur && cur.sha) };
    });
  }

  function addKey(q) {  // arXiv id when there is one, else a stable hash of the input
    var m = /(\d{4}\.\d{4,5})(v\d+)?/.exec(q);
    if (m && (/^\s*(arxiv:)?\d{4}\.\d{4,5}(v\d+)?\s*$/i.test(q) || /arxiv\.org\//i.test(q))) return m[1];
    var h = 2166136261;
    for (var i = 0; i < q.length; i++) { h ^= q.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'u' + (h >>> 0).toString(16);
  }
  async function removeAdd(k) {
    var tok = await token(); if (!tok) return;
    var cur = adds[k]; if (!cur) return;
    await guarded(addBox, tok, async function () { await del('paper-requests/' + cur.name, tok, cur.sha); delete adds[k]; });
  }
  if (addBox) {
    addBox.hidden = false;
    addBox.addEventListener('toggle', function () { if (addBox.open && !loaded) token(); });
    addBox.querySelector('.add-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var f = ev.target, q = f.q.value.trim();
      if (!q) return;
      var tok = await token(); if (!tok) return;
      var k = addKey(q), cur = adds[k];
      if (cur && cur.status !== 'failed') { alert('이미 저장된 요청이에요.'); return; }
      var o = { input: q, note: f.note.value.trim(), deep: f.deep.checked, status: 'pending',
                at: new Date().toISOString() };
      await guarded(addBox, tok, async function () {
        var sha = await put('paper-requests/' + k + '.json', tok, o, cur && cur.sha);
        adds[k] = Object.assign({ name: k + '.json', sha: sha }, o);
        f.reset();
      });
    });
  }

  document.addEventListener('click', function (e) {  // delegated: works for cards drawn later
    var b = e.target.closest && e.target.closest('.vote-btn, .fav-btn, .deep-btn');
    if (!b || b.classList.contains('locked')) return;  // a done deep read is a plain link
    if (b.classList.contains('vote-btn')) { var vb = b.closest('.vote[data-key]'); if (vb) vote(vb, b.getAttribute('data-vote')); return; }
    var box = b.closest('.acts[data-key]');
    if (!box) return;
    if (b.classList.contains('fav-btn')) toggleFav(box); else toggleDeep(box);
  });
  if (favFilter) {
    favFilter.hidden = false;
    window.dpFavReady = async function () { return loaded || !!(await token()); };
  }
  loadToken().then(function (tok) { if (tok) refresh(tok); });

  var foot = document.querySelector('.foot');
  if (foot) {
    var a = document.createElement('a');
    a.href = '#'; a.className = 'fb-forget'; a.textContent = '피드백 토큰 지우기';
    a.onclick = function (ev) {
      ev.preventDefault(); forgetToken(); votes = {}; favs = {}; reqs = {}; adds = {}; loaded = false; paint();
      alert('이 브라우저에서 토큰을 지웠어요.');
    };
    foot.appendChild(document.createElement('br')); foot.appendChild(a);
  }
})();

// ---------------------------------------------------------------- large preview on hover [local]
// Resting the mouse on a card's thumbnail shows the figure large beside it. Mouse only; the preview
// ignores the pointer, so a click on the thumbnail still opens the summary.
(function () {
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var box = null, cur = null, timer = null;
  function hide() { clearTimeout(timer); cur = null; if (box) box.classList.remove('on'); }
  function show(thumb) {
    var img = thumb.querySelector('img');
    if (thumb !== cur || !img || !img.naturalWidth) return;
    if (!box) {
      box = document.createElement('div');
      box.className = 'fig-zoom';
      box.setAttribute('aria-hidden', 'true');
      box.appendChild(new Image());
      document.body.appendChild(box);
    }
    var r = thumb.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight;
    var pad = 12, gap = 14, edge = 12, nw = img.naturalWidth, nh = img.naturalHeight;
    var right = W - r.right, left = r.left, side = Math.max(right, left) - gap - edge, beside = side >= 420;
    var maxW = (beside ? side : W - 2 * edge) - 2 * pad, maxH = H * 0.88 - 2 * pad;
    var k = Math.min(maxW / nw, maxH / nh, Math.max(2, 700 / nw));  // small figures grow, but not into a blur
    var w = Math.round(nw * k), h = Math.round(nh * k), bw = w + 2 * pad, bh = h + 2 * pad;
    var x = !beside ? (W - bw) / 2 : right >= left ? r.right + gap : r.left - gap - bw;
    var y = Math.max(edge, Math.min(H - bh - edge, r.top + r.height / 2 - bh / 2));
    var big = box.firstChild;
    big.src = img.currentSrc || img.src;
    big.width = w; big.height = h;
    box.style.left = x + 'px'; box.style.top = y + 'px';
    box.classList.add('on');
  }
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest ? e.target.closest('.card .thumb') : null;
    if (t === cur) return;
    hide();
    if (t && t.querySelector('img')) { cur = t; timer = setTimeout(function () { show(t); }, 180); }
  });
  document.documentElement.addEventListener('mouseleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
  document.addEventListener('click', hide, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
})();
