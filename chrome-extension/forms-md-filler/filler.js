/**
 * 구글 폼 편집 화면에 질문을 자동으로 입력하는 스크립트.
 * 페이지 안에서 실행되며 window.__mdFormFiller.run(spec, options) 로 호출한다.
 *
 * spec = {
 *   title: string,            // 폼 제목 (선택)
 *   description: string,      // 폼 설명 (선택)
 *   questions: [{ title, type: 'radio'|'checkbox'|'paragraph', options: [..], required: bool }]
 * }
 * options = { fillHeader: bool, startFresh: bool }
 *
 * 한국어 화면에서 검증했다. 영어 화면용 문구도 함께 넣었지만 확인하지는 못했다.
 */
(function () {
  'use strict';
  if (window.__mdFormFiller) return;

  var L = {
    typeList: ['질문 유형', 'Question type'],
    optionValue: ['옵션 값', 'Option value'],
    addOption: ['옵션 추가', 'Add option'],
    addQuestion: ['질문 추가', 'Add question'],
    required: ['필수', 'Required'],
    untitled: ['제목 없는 질문', 'Untitled Question', 'Untitled question'],
    typeNames: {
      radio: ['객관식 질문', 'Multiple choice'],
      checkbox: ['체크박스', 'Checkboxes'],
      paragraph: ['장문형', 'Paragraph']
    }
  };

  function sel(labels, extra) {
    return labels.map(function (l) { return (extra || '') + '[aria-label="' + l + '"]'; }).join(',');
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function visible(e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  async function waitFor(fn, timeout, step) {
    var end = Date.now() + (timeout || 5000);
    while (Date.now() < end) {
      var v = fn();
      if (v) return v;
      await sleep(step || 60);
    }
    return null;
  }

  function realClick(el) {
    var r = el.getBoundingClientRect();
    var o = { bubbles: true, cancelable: true, view: window, button: 0,
              clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (t) {
      var Ctor = t.indexOf('pointer') === 0 ? PointerEvent : MouseEvent;
      el.dispatchEvent(new Ctor(t, o));
    });
  }

  function setEditable(el, text) {
    el.focus();
    var s = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(el);
    s.removeAllRanges();
    s.addRange(range);
    document.execCommand('insertText', false, text);
  }

  // 입력칸(input)에 값을 넣고 폼의 내부 데이터에 확실히 저장되도록 이벤트를 보낸다.
  // 이벤트와 blur 가 없으면 다음 칸을 추가할 때 값이 "옵션 N" 으로 되돌아간다.
  function commitInput(el, text) {
    el.focus();
    el.select();
    document.execCommand('insertText', false, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  }
  var SAVE_WAIT = 600;   // 폼이 값을 저장할 시간(ms). 너무 줄이면 앞 선택지가 사라진다.

  /* ---------- 카드(질문 하나) 도우미 ---------- */
  function cards() {
    return Array.prototype.slice.call(document.querySelectorAll('div[data-item-id]'))
      .filter(function (c) { return c.getAttribute('data-item-id') !== '-1' && c.querySelector('div[role=textbox][contenteditable=true]'); });
  }
  function cardTitle(card) { return card.querySelector('div[role=textbox][contenteditable=true]'); }
  function cardIds() { return cards().map(function (c) { return c.getAttribute('data-item-id'); }); }
  function isBlank(card) {
    var t = (cardTitle(card).textContent || '').trim();
    return t === '' || L.untitled.indexOf(t) > -1;
  }
  function typeBox(card) {
    return Array.prototype.slice.call(card.querySelectorAll(sel(L.typeList, '[role=listbox]'))).filter(visible)[0];
  }
  function optionInputs(card) {
    return Array.prototype.slice.call(card.querySelectorAll(sel(L.optionValue, 'input'))).filter(visible);
  }

  async function activate(card) {
    if (typeBox(card)) return card;
    realClick(cardTitle(card));
    await waitFor(function () { return typeBox(card); }, 3000);
    return card;
  }

  // 지금 선택된 질문 유형의 이름. 목록 전체 글자를 읽으면 안 되고, aria-selected 항목만 읽어야 한다.
  // (구글이 질문 제목을 보고 유형을 멋대로 바꾸기도 하므로 매번 실제 값을 확인한다.)
  function currentTypeName(card) {
    var box = typeBox(card);
    if (!box) return '';
    var o = box.querySelector('[role=option][aria-selected="true"]');
    return o ? (o.textContent || '').trim() : '';
  }
  function typeMatches(card, type) {
    return L.typeNames[type].indexOf(currentTypeName(card)) > -1;
  }

  async function setType(card, type) {
    if (typeMatches(card, type)) return true;
    for (var attempt = 0; attempt < 3; attempt++) {
      var box = typeBox(card);
      if (!box) return false;
      realClick(box.children[0] || box);       // 목록은 첫 번째 자식을 눌러야 열린다
      await waitFor(function () { return box.getAttribute('aria-expanded') === 'true'; }, 1500);
      var opt = Array.prototype.slice.call(document.querySelectorAll('[role=option]')).filter(visible).filter(function (o) {
        return L.typeNames[type].indexOf((o.textContent || '').trim()) > -1;
      })[0];
      if (opt) {
        realClick(opt);
        await waitFor(function () { return typeMatches(card, type); }, 1500);
        await sleep(300);
        if (typeMatches(card, type)) return true;
      }
      await sleep(200);
    }
    return typeMatches(card, type);
  }

  async function setRequired(card, wanted) {
    var cb = Array.prototype.slice.call(card.querySelectorAll(sel(L.required, '[role=checkbox]'))).filter(visible)[0];
    if (!cb) return false;
    var on = cb.getAttribute('aria-checked') === 'true';
    if (on !== wanted) { realClick(cb); await sleep(250); }
    return (cb.getAttribute('aria-checked') === 'true') === wanted;
  }

  async function fillOptions(card, options) {
    var inputs = optionInputs(card);
    if (!inputs.length) return false;
    commitInput(inputs[0], options[0]);
    await sleep(SAVE_WAIT);

    for (var i = 1; i < options.length; i++) {
      var before = optionInputs(card).length;
      var adder = Array.prototype.slice.call(card.querySelectorAll(sel(L.addOption, 'input'))).filter(visible)[0];
      if (!adder) return false;
      realClick(adder);                       // 빈 "옵션 N" 칸이 새로 생긴다
      var ok = await waitFor(function () { return optionInputs(card).length > before; }, 2500);
      if (!ok) return false;
      var list = optionInputs(card);
      commitInput(list[list.length - 1], options[i]);
      await sleep(SAVE_WAIT);
    }

    // 검증하고, 틀린 칸은 한 번 더 고친다.
    for (var round = 0; round < 2; round++) {
      var now = optionInputs(card);
      var bad = false;
      for (var k = 0; k < options.length; k++) {
        if (!now[k] || now[k].value !== options[k]) {
          bad = true;
          if (now[k]) { commitInput(now[k], options[k]); await sleep(SAVE_WAIT); }
        }
      }
      if (!bad) break;
    }
    var vals = optionInputs(card).map(function (x) { return x.value; });
    return vals.length === options.length && vals.every(function (v, k) { return v === options[k]; });
  }

  /* ---------- 새 질문 카드 만들기 ---------- */
  async function newCard(useBlankIfAny) {
    var list = cards();
    if (useBlankIfAny && list.length === 1 && isBlank(list[0])) {
      return activate(list[0]);
    }
    if (list.length) await activate(list[list.length - 1]);

    var before = cardIds();
    var btn = Array.prototype.slice.call(document.querySelectorAll(sel(L.addQuestion, '[role=button]'))).filter(visible)[0];
    if (!btn) throw new Error('질문 추가 버튼을 찾지 못했습니다.');
    realClick(btn);

    var card = await waitFor(function () {
      return cards().filter(function (c) { return before.indexOf(c.getAttribute('data-item-id')) === -1; })[0];
    }, 4000);
    if (!card) throw new Error('새 질문 카드가 만들어지지 않았습니다.');
    await activate(card);
    return card;
  }

  /* ---------- 진행 표시 ---------- */
  function overlay() {
    var o = document.getElementById('__md-filler-overlay');
    if (!o) {
      o = document.createElement('div');
      o.id = '__md-filler-overlay';
      o.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#202124;color:#fff;' +
        'padding:12px 16px;border-radius:10px;font:14px/1.5 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35);max-width:320px;';
      document.body.appendChild(o);
    }
    return o;
  }
  function say(msg, done) {
    var o = overlay();
    o.textContent = msg;
    if (done) setTimeout(function () { o.remove(); }, 6000);
  }

  /* ---------- 실행 ---------- */
  async function run(spec, opts) {
    opts = opts || {};
    var report = { total: spec.questions.length, done: 0, problems: [] };

    if (opts.fillHeader !== false) {
      var top = document.querySelector('div[data-item-id="-1"]');
      if (top) top.scrollIntoView({ block: 'start' });
      await sleep(300);
      var heads = Array.prototype.slice.call(document.querySelectorAll('div[role=textbox][contenteditable=true]')).filter(visible);
      // 제목·설명은 입력 뒤 충분히 기다리고 포커스를 떼야 저장된다.
      if (spec.title && heads[0]) {
        realClick(heads[0]); await sleep(200);
        setEditable(heads[0], spec.title); await sleep(700);
        heads[0].blur(); await sleep(400);
      }
      if (spec.description && heads[1]) {
        realClick(heads[1]); await sleep(300);
        setEditable(heads[1], spec.description); await sleep(800);
        heads[1].blur(); await sleep(500);
      }
    }

    for (var i = 0; i < spec.questions.length; i++) {
      var q = spec.questions[i];
      say('입력 중... ' + (i + 1) + ' / ' + spec.questions.length);
      try {
        var card = await newCard(i === 0);
        var title = cardTitle(card);
        realClick(title); await sleep(120);
        setEditable(title, q.title);
        await sleep(900);               // 제목을 보고 구글이 질문 유형을 자동으로 바꾸는 시간

        card = await activate(card);
        if (!(await setType(card, q.type))) report.problems.push((i + 1) + '번: 질문 유형을 ' + q.type + '로 바꾸지 못함');

        if (q.type !== 'paragraph') {
          if (!(await fillOptions(card, q.options))) report.problems.push((i + 1) + '번: 선택지 입력이 완전하지 않음');
        }
        if (!(await setRequired(card, !!q.required))) report.problems.push((i + 1) + '번: 필수 설정 실패');
        report.done++;
      } catch (e) {
        report.problems.push((i + 1) + '번: ' + e.message);
        break;
      }
    }

    say(report.problems.length
      ? '완료 (확인 필요 ' + report.problems.length + '건) - ' + report.done + ' / ' + report.total
      : '완료! ' + report.done + '개 질문을 입력했어요.', true);
    return report;
  }

  window.__mdFormFiller = { run: run };
})();
