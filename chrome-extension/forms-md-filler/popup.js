(function () {
  'use strict';
  var fileInput = document.getElementById('file');
  var drop = document.getElementById('drop');
  var preview = document.getElementById('preview');
  var goBtn = document.getElementById('go');
  var msg = document.getElementById('msg');
  var spec = null;

  var TYPE_LABEL = { radio: '객관식', checkbox: '체크박스', paragraph: '장문형' };

  function setMsg(text, cls) { msg.textContent = text || ''; msg.className = cls || ''; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function showPreview(s) {
    var html = '<b>' + esc(s.title || '(제목 없음)') + '</b>' + s.questions.length + '개 질문<ol>';
    s.questions.forEach(function (q) {
      html += '<li>' + esc(q.title) + ' <small>· ' + TYPE_LABEL[q.type] +
        (q.type === 'paragraph' ? '' : ' ' + q.options.length + '개') + (q.required ? ' · 필수' : '') + '</small></li>';
    });
    preview.innerHTML = html + '</ol>';
    preview.style.display = 'block';
  }

  function readFile(file) {
    setMsg('');
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        spec = MdSurveyParser.parse(reader.result);
      } catch (e) {
        spec = null; setMsg('파일을 읽지 못했습니다: ' + e.message, 'err'); return;
      }
      if (!spec.questions.length) {
        goBtn.disabled = true; preview.style.display = 'none';
        setMsg('질문을 찾지 못했습니다. **Q1. 질문** 형식으로 적었는지 확인하세요.', 'err');
        return;
      }
      showPreview(spec);
      goBtn.disabled = false;
    };
    reader.onerror = function () { setMsg('파일을 읽지 못했습니다.', 'err'); };
    reader.readAsText(file, 'utf-8');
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
    var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    var tab = tabs[0];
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
