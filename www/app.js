// 문의를 화면 이동 없이 보낸다. 실패하면 쓴 내용이 그대로 남는다.
(function () {
  var form = document.getElementById('form'), say = document.getElementById('say'), done = document.getElementById('done');
  if (!form || !window.fetch || !window.AbortController) return;
  var button = form.querySelector('button'), label = button.textContent, busy = false;

  // 같은 문의를 다시 눌러도 메일이 두 통 가지 않게 하는 표. 내용을 고치면 새로 만든다.
  function newToken() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    form.elements.token.value = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  newToken();
  form.addEventListener('input', function () { if (!busy) newToken(); });

  function fail(message) {
    say.textContent = message + ' 쓰신 내용은 그대로 있습니다.';
    say.hidden = false;
    say.scrollIntoView({ block: 'nearest' });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) return;
    var body = new FormData(form), stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 80000);
    busy = true; button.disabled = true; button.textContent = '보내는 중입니다'; say.hidden = true;
    form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = true; });
    fetch(form.getAttribute('action'), { method: 'POST', body: body, headers: { Accept: 'application/json' }, signal: stop.signal })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok !== true || !data.number) { fail(data.message || '보내지 못했습니다.'); return; }
        document.getElementById('number').textContent = data.number;
        form.reset(); newToken(); form.hidden = true; done.hidden = false; done.focus();
      })
      .catch(function () { fail('접수됐는지 확인하지 못했습니다. 다시 보내기를 눌러주세요. 이미 접수됐다면 두 번 가지 않습니다.'); })
      .finally(function () {
        clearTimeout(timer); busy = false; button.disabled = false; button.textContent = say.hidden ? label : '다시 보내기';
        form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = false; });
      });
  });
  document.getElementById('again').addEventListener('click', function () { done.hidden = true; form.hidden = false; form.elements.name.focus(); });
})();

// 회 고르기와 3D 횟집. 글자를 먼저 보여준 뒤에 3D를 불러오고, 문제가 생기면 사진으로 바꾼다.
(function () {
  var STATE = { net: '뜰채로 건지는 중', cut: '회를 뜨는 중', plate: '접시에 담는 중', done: '접시에 담았습니다' }, SOUP = { red: '매운탕', clear: '맑은탕' }, COUNT = { 2: '두 명', 3: '세 명', 4: '네 명' };
  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var scene = null, want = { fish: 1, people: 4, soup: 'red' }, list = {}, pot = { red: 0, clear: 0 }, filled = '';

  // 차림표에서 사진 번호가 있는 생선의 이름과 값을 읽는다. 첫 화면에는 1번부터 4번까지 쓴다.
  window.refreshPicks = function () {
    list = {}; document.querySelectorAll('#plates article').forEach(function (a) { list[a.dataset.n] = { name: a.querySelector('h3').textContent, price: Number(a.dataset.price) || 0 }; });
    pot = { red: 0, clear: 0 }; document.querySelectorAll('#side li').forEach(function (l) { var name = l.querySelector('b').textContent.trim(), n = Number(l.querySelector('span').textContent.replace(/\D/g, '')); Object.keys(SOUP).forEach(function (k) { if (n && name === SOUP[k]) pot[k] = n; }); });
    var on = Object.keys(list).filter(function (n) { return n <= 4 && list[n].price; }).map(Number), box = $('fish');
    $('pick').hidden = !on.length; if (!on.length) return;
    if (on.indexOf(want.fish) < 0) want.fish = on[0];
    box.textContent = '';
    on.forEach(function (n) { var b = document.createElement('button'), i = document.createElement('img'), s = document.createElement('span'); b.type = 'button'; b.dataset.fish = n; i.src = 'hoe-' + n + '.jpg'; i.alt = ''; s.textContent = list[n].name; b.appendChild(i); b.appendChild(s); box.appendChild(b); });
    draw(); serve(true);
  };
  function won(n) { return n.toLocaleString('ko-KR') + '원'; }
  function name() { return list[want.fish].name + ' ' + COUNT[want.people] + (want.soup === 'none' ? '' : ', ' + SOUP[want.soup]); }
  function price() { return list[want.fish].price * want.people + (pot[want.soup] || 0); }
  function serve(first) { if (scene) scene.serve({ fish: want.fish, people: want.people, soup: want.soup }, first); }
  function draw() {
    ['fish', 'people', 'soup'].forEach(function (k) { document.querySelectorAll('#' + k + ' button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset[k] === String(want[k]))); }); });
    $('what').textContent = name(); $('sum').textContent = won(price());
  }
  ['fish', 'people', 'soup'].forEach(function (k) { $(k).addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; want[k] = k === 'soup' ? b.dataset.soup : Number(b.dataset[k]); draw(); serve(); }); });
  $('book').addEventListener('click', function () {
    var box = $('form').elements.message, text = name() + ', 약 ' + won(price()) + '\n';
    if (filled && box.value.indexOf(filled) === 0) box.value = box.value.slice(filled.length);
    filled = text; box.value = text + box.value; box.dispatchEvent(new Event('input', { bubbles: true }));
    $('ask').scrollIntoView(); $('form').elements.name.focus({ preventScroll: true });
  });
  $('form').addEventListener('reset', function () { filled = ''; });

  // 제철 표에서 이번 달을 붉게 적는다.
  var month = new Date().getMonth() + 1; document.querySelector('.year tr').cells[month].classList.add('here');

  // 자리를 누르면 양식에 적힌다.
  var kind = $('kind');
  function seats() { document.querySelectorAll('.seats button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.kind === kind.value)); }); }
  $('seat').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { kind.value = b.dataset.kind; kind.dispatchEvent(new Event('input', { bubbles: true })); seats(); $('ask').scrollIntoView(); } });
  kind.addEventListener('change', seats);

  function flat() { scene = null; root.classList.remove('d3'); $('state').textContent = '주문받고 뜹니다'; }
  window.refreshPicks();
  if (!root.classList.contains('d3')) return;
  function names() { return [1, 2, 3, 4].map(function (n) { return list[n] ? list[n].name : ''; }); }
  function load() {
    var font = document.fonts ? Promise.race([document.fonts.load('400 80px "Nanum Brush Script"', '등대횟집' + names().join('')), new Promise(function (ok) { setTimeout(ok, 2500); })]) : Promise.resolve();
    font.catch(function () {}).then(function () { return import('./scene.js'); }).then(function (m) {
      return m.start($('cv'), { sign: $('cv').dataset.sign, names: names(), still: matchMedia('(prefers-reduced-motion: reduce)').matches, onLost: flat, onState: function (s) { $('state').textContent = STATE[s]; } });
    }).then(function (s) { scene = s; serve(true); $('cv').classList.add('on'); }).catch(flat);
  }
  if (document.readyState === 'complete') load(); else addEventListener('load', load);
})();

// 엑셀 파일이나 구글 시트에 적은 메뉴와 소식을 보여준다. 읽지 못하면 index.html 에 적힌 내용이 그대로 남는다.
(function () {
  if (!window.fetch) return;
  var last = '';
  // 시트에 적힌 글은 태그로 해석하지 않고 글자로만 넣는다.
  function add(parent, tag, text, name) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (name) el.className = name;
    parent.appendChild(el);
    return el;
  }
  function drawMenu(items) {
    var plates = document.getElementById('plates'), side = document.getElementById('side'), lists = {};
    plates.textContent = side.textContent = '';
    items.forEach(function (item) {
      var number = /^[\d,]+$/.test(item.price) ? Number(item.price.replace(/,/g, '')) : 0, price = item.soldout ? '품절' : number ? number.toLocaleString('ko-KR') : item.price;
      if (item.photo) {
        var one = add(plates, 'article'), img = add(one, 'img'), text = add(one, 'div');
        one.dataset.n = item.photo; one.dataset.price = item.soldout ? 0 : number;
        img.alt = item.name; img.width = 800; img.height = 600; img.loading = 'lazy';
        img.onerror = function () { img.remove(); };
        img.src = 'hoe-' + item.photo + '.jpg';
        add(text, 'h3', item.name); add(text, 'b', price); add(text, 'p', item.text);
        return;
      }
      var key = 'g' + item.group;
      if (!lists[key]) { var part = add(side, 'div'); if (item.group) add(part, 'h3', item.group); lists[key] = add(part, 'ul'); }
      var row = add(lists[key], 'li'); add(row, 'b', item.name); add(row, 'small', item.text); add(row, 'span', price);
    });
    window.refreshPicks();
  }
  function drawNews(items) {
    var section = document.getElementById('news'), box = section.querySelector('.two > div'), notice = document.getElementById('notice'), top = null;
    box.textContent = ''; section.hidden = !items.length;
    document.querySelector('header nav a[href="#news"]').hidden = !items.length;
    items.forEach(function (item) {
      var one = add(box, 'details'), head = add(one, 'summary', item.title);
      if (item.date) add(head, 'span', item.date);
      if (item.text) add(one, 'p', item.text);
      if (item.top && !top) top = { title: item.title, one: one };
    });
    notice.hidden = !top;
    if (top) { notice.textContent = top.title; notice.onclick = function () { top.one.open = true; }; }
  }
  function draw(data) {
    var now = JSON.stringify([data.menu, data.news]);
    if (now !== last) { last = now; if (data.menu) drawMenu(data.menu); if (data.news) drawNews(data.news); }
    return data;
  }
  function read(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(draw); }
  // 읽어 둔 내용을 먼저 보여준다. 구글 시트를 쓰고 1분이 지난 것이면 시트를 다시 읽는다.
  read('content.php').then(function (data) { if (data.more) return read('content.php?refresh=1'); }).catch(function () {});
})();
