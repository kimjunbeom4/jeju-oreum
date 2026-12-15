/**
 * 여행자 유형(페르소나)별 가상 응답 50개를 테스트 폼에 제출한다.
 *
 * createFormFromMd.gs 와 같은 프로젝트에 넣어서 쓴다. (parseSurvey_, MD_TEXT 를 함께 사용)
 * 실제 설문과 섞이지 않도록 "[테스트·페르소나 응답]" 폼을 새로 만들어 거기에만 제출한다.
 * 응답은 고정 시드 난수로 만든 가상 데이터이며 실제 의견이 아니다.
 *
 * 유형(인원): 20대 커플 12, 아이 동반 가족 10, 성인 가족 8, 혼자 8, 친구·동호회 단체 6, 외국인 6
 * 보기 순서는 설문(docs/설문지.md)과 같고, 가중치 배열은 그 순서대로다.
 */

var PERSONAS = [
  { key: '20대 커플', n: 12, q2: [0, 1, 0, 0, 0],
    age: [0.02, 0.85, 0.13, 0, 0, 0],
    q3: [3, 1, 4, 3, 3, 0.3, 1], q4: [4, 2, 2, 1, 0.1], q5: [1, 2, 2, 1, 1],
    q6: [2, 5, 3, 3, 1, 1.5], q7: [2, 1, 4, 2, 3, 1], q8: [2, 1, 4, 2, 2, 2], q9: [1, 3, 4, 1, 3, 2],
    commentProb: 0.7,
    comments: ['핫플은 웨이팅이 너무 길어서 미리 대기 인원을 알 수 있으면 좋겠어요.', '카페랑 맛집 동선을 묶어서 짜 주는 기능이 있으면 좋겠어요.', '비 오는 날 커플이 갈 만한 실내 코스가 궁금했어요.', 'SNS 후기만 보고 갔다가 광고 같아서 아쉬웠어요.'] },
  { key: '아이 동반 가족', n: 10, q2: [0, 0, 1, 0, 0],
    age: [0, 0.05, 0.4, 0.5, 0.05, 0],
    q3: [4, 3, 2, 2, 4, 0.2, 1], q4: [6, 1, 0.7, 0, 1], q5: [1, 4, 2, 0.5, 1],
    q6: [3, 2, 4, 3, 3, 1], q7: [3, 2, 3, 3, 3, 1], q8: [4, 3, 3, 2, 2, 1.5], q9: [1, 3, 3, 3, 2, 0.5],
    commentProb: 0.8,
    comments: ['아이 컨디션에 따라 일정이 자주 바뀌는데 근처 대체 장소를 바로 추천해 주면 좋겠어요.', '유모차 가능한 곳, 수유실 위치 정보가 필요해요.', '주차장에서 입구까지 거리 정보도 알려 주세요.', '비 오는 날 아이와 갈 만한 실내 장소를 모아 주세요.'] },
  { key: '성인 가족', n: 8, q2: [0, 0, 0, 1, 0],
    age: [0, 0, 0.05, 0.2, 0.4, 0.35],
    q3: [4, 2, 2, 3, 2, 0.2, 1], q4: [5, 1, 1.5, 0, 2], q5: [1.5, 3, 2, 1, 1.5],
    q6: [3, 1, 3, 1.5, 3, 2], q7: [3, 3, 2, 3, 2, 2], q8: [2, 2, 2, 3, 2, 3], q9: [2, 2, 2, 3, 2, 1.5],
    commentProb: 0.6,
    comments: ['글씨가 작거나 앱이 복잡하면 부모님이 쓰기 어려워요. 큰 글씨 모드가 있었으면 해요.', '부모님 모시고 걷기 편한 코스인지 난이도 정보가 필요해요.', '운영 시간이 바뀐 걸 모르고 갔다가 허탕 쳤어요.', '주차장 위치와 빈자리를 알려 주면 좋겠어요.'] },
  { key: '혼자 여행', n: 8, q2: [1, 0, 0, 0, 0],
    age: [0.03, 0.45, 0.35, 0.12, 0.05, 0],
    q3: [5, 2, 3, 2, 2, 0.5, 1], q4: [1.5, 2, 5, 2, 0.2], q5: [4, 0.5, 2, 2, 2],
    q6: [3, 4, 4, 2, 0.5, 2], q7: [3, 2, 3, 3, 2, 2], q8: [2, 3, 2, 2, 1, 4], q9: [4, 2, 1, 0.3, 3, 3],
    commentProb: 0.6,
    comments: ['버스 배차 간격이 길어서 혼자 기다리는 시간이 많았어요.', '혼밥 가능한 식당을 알려 주면 좋겠어요.', '버스 환승 경로를 한 번에 알려 주는 기능이 필요해요.', '오름이나 올레길을 혼자 가도 안전한지 정보가 있으면 좋겠어요.'] },
  { key: '친구·동호회 단체', n: 6, q2: [0, 0, 0, 0, 1],
    age: [0.05, 0.35, 0.3, 0.2, 0.1, 0],
    q3: [4, 3, 3, 2, 2, 0.2, 1.5], q4: [4, 1, 0.5, 0.2, 3], q5: [0.5, 4, 2, 0.5, 1.5],
    q6: [2, 3, 3, 2, 2, 1], q7: [2, 2, 3, 2, 3, 1], q8: [2, 3, 4, 2, 4, 1.5], q9: [1, 2, 3, 4, 3, 1],
    commentProb: 0.5,
    comments: ['인원이 많아서 단체 예약 가능한 식당 정보가 필요해요.', '주차장에 큰 차(승합차) 세울 자리가 있는지 알고 싶어요.', '일정이 틀어지면 팀 전체에 공유할 수 있으면 좋겠어요.'] },
  { key: '외국인', n: 6, q2: [2, 3, 1, 1, 1],
    age: [0.05, 0.4, 0.35, 0.1, 0.07, 0.03],
    q3: [4, 2, 2, 3, 2, 8, 1.5], q4: [0.5, 3, 4, 1, 2], q5: [3, 0.3, 2, 5, 1],
    q6: [4, 3, 2, 4, 2, 2], q7: [3, 3, 2, 5, 2, 1], q8: [2, 3, 2, 3, 2, 2], q9: [4, 2, 3, 1, 3, 2],
    commentProb: 0.9,
    comments: ['English information is hard to find. Bus stop signs are mostly Korean only.', 'It was difficult to call a taxi without a Korean phone number.', 'I could not understand the bus route numbers. An English real-time bus app would help a lot.', '택시 앱이 한국 전화번호가 있어야 해서 불편했어요. 외국인용 결제 지원이 필요해요.', 'バスの時刻表が分かりにくかったです。', '公交车路线很难看懂,希望有中文地图。'] }
];

// Q4(교통수단)에 따라 Q5(이동 불편)가 자연스럽게 이어지도록 곱하는 값. 보기 순서: 배차/주차/이동시간/택시/불편없음
var Q5_BY_Q4 = [
  [0.3, 3, 1.5, 0.5, 1],    // 렌터카
  [0.3, 0.1, 1.5, 3, 1],    // 택시
  [3, 0.1, 1.5, 1, 1],      // 버스
  [1, 1, 2, 0.5, 2],        // 자전거·킥보드
  [0.2, 0.5, 1, 0.3, 3]     // 투어 버스
];

function createPersonaTestForm() {
  var spec = parseSurvey_(MD_TEXT);
  var form = FormApp.create('[테스트·페르소나 응답] ' + spec.title);
  form.setDescription('여행자 유형별 가상 응답 50개로 시험하는 폼입니다. 실제 응답이 아닙니다.');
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
  var ss = SpreadsheetApp.create('[테스트] 제주 여행자 설문 응답 (페르소나)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  var seed = 20261216;
  function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  function pick(w, exclude) {
    exclude = exclude || [];
    var tot = 0, i;
    for (i = 0; i < w.length; i++) if (exclude.indexOf(i) < 0) tot += w[i];
    var r = rnd() * tot;
    for (i = 0; i < w.length; i++) { if (exclude.indexOf(i) >= 0) continue; r -= w[i]; if (r <= 0) return i; }
    return w.length - 1;
  }

  // 유형 순서를 만든 뒤 섞는다.
  var order = [];
  PERSONAS.forEach(function (p, pi) { for (var k = 0; k < p.n; k++) order.push(pi); });
  for (var s = order.length - 1; s > 0; s--) { var j = Math.floor(rnd() * (s + 1)); var tmp = order[s]; order[s] = order[j]; order[j] = tmp; }

  var Q = spec.questions;
  var log = [];
  order.forEach(function (pi, idx) {
    var p = PERSONAS[pi];
    var a = {};
    a.q1 = pick(p.age);
    a.q2 = pick(p.q2);
    a.q3 = pick(p.q3);
    a.q4 = pick(p.q4);
    a.q5 = pick(p.q5.map(function (w, i) { return w * Q5_BY_Q4[a.q4][i]; }));
    var q6 = [pick(p.q6)]; if (rnd() < 0.6) q6.push(pick(p.q6, q6)); a.q6 = q6;
    var q7 = [pick(p.q7)]; if (rnd() < 0.6) q7.push(pick(p.q7, q7));
    if (q7.indexOf(5) >= 0) q7 = [5];   // "특별히 어려운 점이 없었음"은 다른 답과 같이 고르지 않는다
    a.q7 = q7;
    a.q8 = pick(p.q8);
    a.q9 = pick(p.q9);

    var resp = form.createResponse();
    resp.withItemResponse(items[0].createResponse(Q[0].options[a.q1]));
    resp.withItemResponse(items[1].createResponse(Q[1].options[a.q2]));
    resp.withItemResponse(items[2].createResponse(Q[2].options[a.q3]));
    resp.withItemResponse(items[3].createResponse(Q[3].options[a.q4]));
    resp.withItemResponse(items[4].createResponse(Q[4].options[a.q5]));
    resp.withItemResponse(items[5].createResponse(a.q6.map(function (i) { return Q[5].options[i]; })));
    resp.withItemResponse(items[6].createResponse(a.q7.map(function (i) { return Q[6].options[i]; })));
    resp.withItemResponse(items[7].createResponse(Q[7].options[a.q8]));
    resp.withItemResponse(items[8].createResponse(Q[8].options[a.q9]));
    if (rnd() < p.commentProb) {
      resp.withItemResponse(items[9].createResponse(p.comments[Math.floor(rnd() * p.comments.length)]));
    }
    resp.submit();
    log.push((idx + 1) + ':' + p.key);
  });

  SpreadsheetApp.flush();
  Logger.log('제출한 응답 수: ' + form.getResponses().length);
  Logger.log('폼 편집 주소: ' + form.getEditUrl());
  Logger.log('응답 주소: ' + form.getPublishedUrl());
  Logger.log('시트 ID: ' + ss.getId());
  Logger.log('제출 순서별 유형: ' + log.join(', '));
}
