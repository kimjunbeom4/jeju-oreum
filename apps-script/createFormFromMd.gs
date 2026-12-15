/**
 * 구글 드라이브에 올려 둔 설문지 마크다운(.md)을 읽어 구글 폼을 만든다.
 *
 * 사용법
 *  1. 설문지.md 를 구글 드라이브에 올린다. (드래그해서 놓기)
 *  2. script.google.com 에서 새 프로젝트를 만들고 이 코드를 붙여 넣는다.
 *  3. 아래 MD_FILE_NAME 을 올린 파일 이름과 같게 맞춘다. (같은 이름이 여러 개면 FILE_ID 를 쓴다)
 *  4. 함수 목록에서 createFormFromMd 를 고르고 [실행]. 처음에는 권한 승인이 필요하다.
 *  5. 아래쪽 [실행 로그]에 편집 주소와 응답 주소가 나온다.
 *
 * 마크다운 형식 (docs/설문지.md 기준)
 *   # 제목                          -> 폼 제목
 *   첫 --- 또는 ## 앞의 일반 문장      -> 폼 설명
 *   **Q1. 질문** (하나만 선택)         -> 질문 (번호 "Q1." 은 뗀다)
 *   - [ ] 보기                      -> 선택지
 *   보기가 없는 질문                   -> 장문형(주관식)
 *   (최대 2개 선택) / (복수 선택)       -> 체크박스. "최대 N개"는 실제로 제한을 건다
 *   (선택)                          -> 필수 아님. 장문형은 기본이 필수 아님
 *   ## 소제목, ---, > 인용문          -> 무시
 */

var MD_FILE_NAME = '설문지.md';   // 드라이브에 올린 파일 이름
var FILE_ID = '';                // 이름이 겹칠 때만: 파일 주소의 /d/ 뒤 긴 문자열
var MD_TEXT = '';                // 드라이브 대신 마크다운 내용을 여기에 직접 넣어도 된다 (넣으면 파일은 읽지 않음)

function createFormFromMd() {
  var md = readMarkdown_();
  var spec = parseSurvey_(md);
  if (!spec.questions.length) throw new Error('질문을 찾지 못했습니다. **Q1. 질문** 형식인지 확인하세요.');

  var form = FormApp.create(spec.title || '제목 없는 설문');
  if (spec.description) form.setDescription(spec.description);

  spec.questions.forEach(function (q) {
    if (q.type === 'paragraph') {
      form.addParagraphTextItem().setTitle(q.title).setRequired(q.required);
    } else if (q.type === 'checkbox') {
      var cb = form.addCheckboxItem();
      cb.setTitle(q.title).setChoiceValues(q.options).setRequired(q.required);
      if (q.max) {
        cb.setValidation(FormApp.createCheckboxValidation()
          .requireSelectAtMost(q.max)
          .setHelpText('최대 ' + q.max + '개까지 선택할 수 있어요.')
          .build());
      }
    } else {
      form.addMultipleChoiceItem().setTitle(q.title).setChoiceValues(q.options).setRequired(q.required);
    }
  });

  var count = form.getItems().length;
  if (count !== spec.questions.length) {
    throw new Error('문항 수가 다릅니다: 읽은 질문 ' + spec.questions.length + '개, 폼 ' + count + '개');
  }
  Logger.log('문항 수: ' + count);
  Logger.log('편집 주소: ' + form.getEditUrl());
  Logger.log('응답 주소: ' + form.getPublishedUrl());
}

/** 파일 내용을 읽기만 한다. 파일을 고치거나 지우지 않는다. */
function readMarkdown_() {
  if (MD_TEXT) return MD_TEXT;
  var file;
  if (FILE_ID) {
    file = DriveApp.getFileById(FILE_ID);
  } else {
    var it = DriveApp.getFilesByName(MD_FILE_NAME);
    if (!it.hasNext()) throw new Error('드라이브에서 "' + MD_FILE_NAME + '" 파일을 찾지 못했습니다.');
    file = it.next();
    if (it.hasNext()) throw new Error('"' + MD_FILE_NAME + '" 이름의 파일이 여러 개입니다. FILE_ID 를 지정하세요.');
  }
  return file.getBlob().getDataAsString('UTF-8');
}

function parseSurvey_(markdown) {
  var lines = String(markdown).replace(/^﻿/, '').split(/\r?\n/);
  var Q_LINE = /^\*\*\s*(?:Q\s*\d+\s*[.)]|\d+\s*[.)])?\s*(.+?)\s*\*\*\s*(.*)$/;
  var OPTION_LINE = /^\s*[-*]\s*\[[ xX]?\]\s*(.+?)\s*$/;
  var PLAIN_OPTION = /^\s*[-*]\s+(.+?)\s*$/;

  var spec = { title: '', description: '', questions: [] };
  var descLines = [];
  var current = null;
  var bodyStarted = false;

  function push() {
    if (!current) return;
    finishQuestion_(current);
    spec.questions.push(current);
    current = null;
  }

  lines.forEach(function (raw) {
    var line = raw.trim();
    if (!line) return;

    if (/^#\s+/.test(line)) { if (!spec.title) spec.title = line.replace(/^#\s+/, '').trim(); return; }
    if (/^#{2,}\s+/.test(line) || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) { bodyStarted = true; push(); return; }
    if (/^>/.test(line)) return;

    var q = line.match(Q_LINE);
    if (q && line.indexOf('**') === 0) {
      push();
      bodyStarted = true;
      current = { title: q[1].trim(), hint: q[2].trim(), type: 'paragraph', options: [], required: false, max: 0 };
      return;
    }
    var o = line.match(OPTION_LINE) || (current ? line.match(PLAIN_OPTION) : null);
    if (o && current) { current.options.push(o[1].trim()); return; }

    if (!bodyStarted && !current) descLines.push(line);
  });
  push();

  spec.description = descLines.join(' ');
  return spec;
}

function finishQuestion_(q) {
  var all = q.title + ' ' + q.hint;
  var optional = /\((?:선택|선택\s*사항)\)/.test(all);
  var maxMatch = all.match(/최대\s*(\d+)\s*개/);
  var multi = !!maxMatch || /복수\s*선택|중복\s*선택|모두\s*선택/.test(all);

  q.type = !q.options.length ? 'paragraph' : (multi ? 'checkbox' : 'radio');
  q.max = (q.type === 'checkbox' && maxMatch) ? parseInt(maxMatch[1], 10) : 0;

  // 폼에는 "(최대 N개 선택)" 안내를 질문 문장에 남긴다.
  var keep = q.hint.match(/\((?:최대\s*\d+\s*개[^)]*|복수[^)]*|중복[^)]*)\)/);
  if (keep) q.title = q.title + ' ' + keep[0];
  q.title = q.title.replace(/\s*\((?:선택|선택\s*사항)\)\s*/g, ' ').trim();

  q.required = q.type === 'paragraph' ? false : !optional;
  delete q.hint;
}
