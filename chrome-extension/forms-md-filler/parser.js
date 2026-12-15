/**
 * 설문지 마크다운 -> 구글 폼 입력용 데이터로 바꾼다.
 *
 * 지원하는 형식 (docs/설문지.md 기준)
 *   # 제목                       -> 폼 제목
 *   첫 ## 또는 --- 앞의 일반 문장   -> 폼 설명
 *   **Q1. 질문 문장** (하나만 선택)  -> 질문 (번호 "Q1." 은 떼어 낸다)
 *   - [ ] 보기                   -> 선택지
 *   보기가 없는 질문                -> 장문형(주관식)
 *   (최대 2개 선택) 또는 (복수 선택) -> 체크박스, 그 외 보기가 있으면 객관식
 *   (선택) 또는 (선택 사항)         -> 필수 아님. 주관식도 기본은 필수 아님
 *   ## 소제목, ---, > 인용문       -> 무시
 */
(function (root) {
  'use strict';

  var Q_LINE = /^\*\*\s*(?:Q\s*\d+\s*[.)]|\d+\s*[.)])?\s*(.+?)\s*\*\*\s*(.*)$/;
  var OPTION_LINE = /^\s*[-*]\s*\[[ xX]?\]\s*(.+?)\s*$/;
  var PLAIN_OPTION = /^\s*[-*]\s+(.+?)\s*$/;

  function parse(markdown) {
    var lines = String(markdown).replace(/^﻿/, '').split(/\r?\n/);
    var spec = { title: '', description: '', questions: [] };
    var descLines = [];
    var current = null;
    var seenBodyBreak = false;   // 설명 수집 종료 여부

    function pushCurrent() {
      if (!current) return;
      finish(current);
      spec.questions.push(current);
      current = null;
    }

    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var line = raw.trim();
      if (!line) continue;

      if (/^#\s+/.test(line) && !/^##/.test(line)) {
        if (!spec.title) spec.title = line.replace(/^#\s+/, '').trim();
        continue;
      }
      if (/^#{2,}\s+/.test(line) || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
        seenBodyBreak = true;
        pushCurrent();
        continue;
      }
      if (/^>/.test(line)) continue;

      var q = line.match(Q_LINE);
      if (q && line.indexOf('**') === 0) {
        pushCurrent();
        seenBodyBreak = true;
        current = { title: q[1].trim(), hint: q[2].trim(), type: 'paragraph', options: [], required: null };
        continue;
      }

      var o = line.match(OPTION_LINE) || (current ? line.match(PLAIN_OPTION) : null);
      if (o && current) {
        current.options.push(o[1].trim());
        continue;
      }

      if (!seenBodyBreak && !current) descLines.push(line);
    }
    pushCurrent();

    spec.description = descLines.join(' ');
    return spec;
  }

  function finish(q) {
    var hint = q.hint || '';
    var all = q.title + ' ' + hint;

    var optional = /\((?:선택|선택\s*사항)\)/.test(all);
    var multi = /최대\s*\d+\s*개|복수\s*선택|중복\s*선택|모두\s*선택/.test(all);

    if (q.options.length) q.type = multi ? 'checkbox' : 'radio';
    else q.type = 'paragraph';

    // 구글 폼에 넣을 제목: 번호는 이미 뗐고, '최대 N개' 안내만 남긴다.
    var keep = hint.match(/\((?:최대\s*\d+\s*개[^)]*|복수[^)]*|중복[^)]*)\)/);
    if (keep) q.title = q.title + ' ' + keep[0];
    q.title = q.title.replace(/\s*\((?:선택|선택\s*사항)\)\s*/g, ' ').trim();

    q.required = q.type === 'paragraph' ? false : !optional;
    delete q.hint;
  }

  var api = { parse: parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MdSurveyParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
