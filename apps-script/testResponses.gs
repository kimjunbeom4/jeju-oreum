/**
 * 파이프라인 시험용: 테스트 폼을 만들고 가상 응답 50개를 제출한 뒤, 응답 시트 내용을 로그로 내보낸다.
 *
 * createFormFromMd.gs 와 같은 프로젝트에 넣어서 쓴다. (parseSurvey_, MD_TEXT 를 함께 사용)
 * 실제 설문과 섞이지 않도록 "[테스트·가상 응답]" 폼을 새로 만들어 거기에만 제출한다.
 * 응답 값은 고정 시드 난수로 만든 가상 데이터이며 실제 의견이 아니다.
 *
 * 순서: createTestFormWith50Responses 실행 -> 로그의 시트 ID 를 dumpResponses 안에 넣고 실행.
 * 처음 실행할 때 구글 폼·스프레드시트 권한 승인이 필요하다.
 */

function createTestFormWith50Responses() {
  var N = 50;
  var spec = parseSurvey_(MD_TEXT);
  var form = FormApp.create('[테스트·가상 응답] ' + spec.title);
  form.setDescription('가상 응답 ' + N + '개로 파이프라인을 시험하는 폼입니다. 실제 응답이 아닙니다.');
  var items = [];
  spec.questions.forEach(function (q) {
    var it;
    if (q.type === 'paragraph') {
      it = form.addParagraphTextItem().setTitle(q.title).setRequired(q.required);
    } else if (q.type === 'checkbox') {
      it = form.addCheckboxItem();
      it.setTitle(q.title).setChoiceValues(q.options).setRequired(q.required);
      if (q.max) it.setValidation(FormApp.createCheckboxValidation().requireSelectAtMost(q.max).build());
    } else {
      it = form.addMultipleChoiceItem().setTitle(q.title).setChoiceValues(q.options).setRequired(q.required);
    }
    items.push(it);
  });

  var ss = SpreadsheetApp.create('[테스트] 제주 여행자 설문 응답');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  var seed = 20261215;
  function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  var weights = spec.questions.map(function (q) { return q.options.map(function () { return Math.pow(rnd(), 2) + 0.15; }); });
  function pick(w, exclude) {
    var tot = 0, i;
    for (i = 0; i < w.length; i++) if (exclude.indexOf(i) < 0) tot += w[i];
    var r = rnd() * tot;
    for (i = 0; i < w.length; i++) { if (exclude.indexOf(i) >= 0) continue; r -= w[i]; if (r <= 0) return i; }
    return w.length - 1;
  }
  var comments = ['버스 시간표를 한눈에 볼 수 있으면 좋겠어요.', '주차장 빈자리 정보가 꼭 필요해요.', '비 오는 날 갈 만한 곳을 추천해 주세요.', '오름 코스 난이도와 소요 시간을 알려 주세요.', '택시 호출이 너무 어려웠어요.', '관광지 혼잡도를 미리 알고 싶어요.', '식당 대기 시간 정보가 있으면 좋겠습니다.', '렌터카 반납 장소 안내가 헷갈렸어요.', '실시간 날씨에 맞춘 일정 변경이 되면 좋겠어요.', '광고 후기 말고 믿을 만한 정보가 필요해요.', '아이와 함께 가기 좋은 곳을 모아 보여 주세요.', '언어 지원이 더 필요해요.'];

  for (var n = 0; n < N; n++) {
    var resp = form.createResponse();
    spec.questions.forEach(function (q, qi) {
      if (q.type === 'paragraph') {
        if (rnd() < 0.6) resp.withItemResponse(items[qi].createResponse(comments[Math.floor(rnd() * comments.length)]));
      } else if (q.type === 'checkbox') {
        var cnt = 1 + (rnd() < 0.6 ? 1 : 0);
        var chosen = [];
        for (var k = 0; k < Math.min(cnt, q.max || 1); k++) chosen.push(pick(weights[qi], chosen));
        resp.withItemResponse(items[qi].createResponse(chosen.map(function (i) { return q.options[i]; })));
      } else {
        resp.withItemResponse(items[qi].createResponse(q.options[pick(weights[qi], [])]));
      }
    });
    resp.submit();
  }
  SpreadsheetApp.flush();
  Logger.log('제출한 응답 수: ' + form.getResponses().length);
  Logger.log('폼 편집 주소: ' + form.getEditUrl());
  Logger.log('시트 ID: ' + ss.getId());
  Logger.log('시트 주소: ' + ss.getUrl());
}

/** 응답 시트 내용을 한 줄씩(탭으로 구분) 로그에 찍는다. 읽기만 한다. */
function dumpResponses() {
  var SHEET_ID = '';   // createTestFormWith50Responses 로그에 나온 "시트 ID"
  var values = SpreadsheetApp.openById(SHEET_ID).getSheets()[0].getDataRange().getValues();
  values.forEach(function (row) {
    Logger.log(row.map(function (v) {
      return v instanceof Date ? Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss') : String(v).replace(/[\t\r\n]+/g, ' ');
    }).join('\t'));
  });
  Logger.log('ROWS=' + values.length);
}
