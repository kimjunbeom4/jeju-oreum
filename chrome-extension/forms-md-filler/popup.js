(function () {
  'use strict';
  var fileInput = document.getElementById('file');
  var drop = document.getElementById('drop');
  var preview = document.getElementById('preview');
  var warn = document.getElementById('warn');
  var goBtn = document.getElementById('go');
  var msg = document.getElementById('msg');
  var spec = null;

  var TYPE_LABEL = { radio: '객관식', checkbox: '체크박스', paragraph: '장문형' };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
    document.getElementById('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  }

  // 작은 팝업은 파일 선택창이 열리면 닫혀 버릴 수 있다. 별도 창으로 열면 닫히지 않는다.
  var inWindow = /[?&]win=1/.test(location.search);
  var openWin = document.getElementById('openWin');
  if (!inWindow && chrome.windows) {
    openWin.style.display = 'block';
    openWin.addEventListener('click', function () {
      chrome.windows.create({ url: chrome.runtime.getURL('popup.html?win=1'), type: 'popup', width: 420, height: 680 });
      window.close();
    });
  }

  function setMsg(text, cls) { msg.textContent = text || ''; msg.className = cls || ''; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function reset() {
    spec = null;
    goBtn.disabled = true;
    preview.style.display = 'none';
    warn.style.display = 'none';
  }

  function showPreview(s) {
    var html = '<b>' + esc(s.title || '(제목 없음)') + '</b>' + s.questions.length + '개 질문<ol>';
    s.questions.forEach(function (q) {
      html += '<li>' + esc(q.title) + ' <small>· ' + TYPE_LABEL[q.type] +
        (q.type === 'paragraph' ? '' : ' ' + q.options.length + '개') + (q.required ? ' · 필수' : '') + '</small></li>';
    });
    preview.innerHTML = html + '</ol>';
    preview.style.display = 'block';

    var w = s.warnings || [];
    warn.innerHTML = w.map(function (t) { return '<div>⚠ ' + esc(t) + '</div>'; }).join('');
    warn.style.display = w.length ? 'block' : 'none';
  }

  function readAsText(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('파일을 읽지 못했습니다.')); };
      r.readAsText(file, 'utf-8');
    });
  }
  function readAsBuffer(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('파일을 읽지 못했습니다.')); };
      r.readAsArrayBuffer(file);
    });
  }

  async function readFile(file) {
    setMsg('');
    reset();
    if (!file) return;
    try {
      if (/\.xlsx$/i.test(file.name)) spec = await XlsxSurveyReader.read(await readAsBuffer(file));
      else if (/\.xls$/i.test(file.name)) throw new Error('.xls 는 읽을 수 없어요. 엑셀에서 "다른 이름으로 저장 → Excel 통합 문서(.xlsx)"로 저장해 주세요.');
      else spec = MdSurveyParser.parse(await readAsText(file));
    } catch (e) {
      spec = null; setMsg(e.message, 'err'); return;
    }
    if (!spec.questions.length) {
      spec = null;
      setMsg('질문을 찾지 못했습니다. 엑셀은 [질문] 시트 A2 칸부터, 마크다운은 **Q1. 질문** 형식으로 적었는지 확인하세요.', 'err');
      return;
    }
    showPreview(spec);
    goBtn.disabled = false;
  }

  fileInput.addEventListener('change', function () { readFile(fileInput.files[0]); });
  ['dragenter', 'dragover'].forEach(function (t) {
    drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (t) {
    drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); });
  });
  drop.addEventListener('drop', function (e) { readFile(e.dataTransfer.files[0]); });

  goBtn.addEventListener('click', async function () {
    if (!spec) return;
    setMsg('');
    var tab;
    if (inWindow) {
      // 별도 창에서는 "현재 탭"이 이 창 자신이므로, 열려 있는 구글 폼 편집 탭을 찾는다.
      var found = await chrome.tabs.query({ url: 'https://docs.google.com/forms/d/*/edit*' });
      found.sort(function (a, b) { return (b.lastAccessed || 0) - (a.lastAccessed || 0); });
      tab = found[0];
      if (!tab) { setMsg('구글 폼 편집 화면(…/forms/d/…/edit)이 열려 있는 탭을 찾지 못했어요.', 'err'); return; }
    } else {
      var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      tab = tabs[0];
    }
    if (!tab || !/^https:\/\/docs\.google\.com\/forms\/d\/[^/]+\/edit/.test(tab.url || '')) {
      setMsg('구글 폼 편집 화면(…/forms/d/…/edit)에서 열어 주세요.', 'err');
      return;
    }
    goBtn.disabled = true;
    setMsg('입력을 시작했습니다. 화면 오른쪽 아래에 진행 상황이 보입니다.', 'ok');
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['filler.js'] });
      var opts = { fillHeader: document.getElementById('header').checked };
      var res = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: function (s, o) { return window.__mdFormFiller.run(s, o); },
        args: [spec, opts]
      });
      var report = res && res[0] && res[0].result;
      if (report && report.problems.length) setMsg('끝났지만 확인할 곳이 있어요: ' + report.problems.join(', '), 'err');
      else if (report) setMsg('완료! ' + report.done + '개 질문을 입력했어요.', 'ok');
    } catch (e) {
      setMsg('실패: ' + e.message, 'err');
    }
    goBtn.disabled = false;
  });
})();
