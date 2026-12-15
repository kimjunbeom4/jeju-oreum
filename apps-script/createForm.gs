/**
 * 제주 여행자 불편 사항 설문 - 구글 폼 자동 생성 스크립트
 * (docs/설문지.md 의 10문항과 같은 내용)
 *
 * 사용법
 *  1) https://script.google.com 에서 [새 프로젝트]를 만든다.
 *  2) 이 파일 내용을 전부 붙여 넣고 저장한다.
 *  3) 상단에서 함수 createJejuSurveyForm 를 선택하고 [실행]을 누른다.
 *  4) 처음 한 번 권한 승인 창이 뜨면 본인 계정으로 승인한다.
 *  5) 실행 로그(Ctrl+Enter)에 편집 주소와 응답 주소가 출력된다.
 *
 * 실행할 때마다 새 폼이 하나씩 만들어지니, 한 번만 실행한다.
 */

var FORM_TITLE = '제주 여행자 불편 사항 설문';
var FORM_DESCRIPTION =
  '제주를 여행하는 분들이 겪는 불편을 알아보고, 여행에 도움이 되는 앱을 만들기 위한 설문입니다. ' +
  '총 10문항이며 3~5분 정도 걸립니다. 응답은 앱 개선 목적으로만 사용합니다.';

/**
 * type: 'single' 하나만 선택 / 'multi' 여러 개 선택(max 로 제한) / 'text' 주관식
 */
var QUESTIONS = [
  { type: 'single', required: true, title: '연령대를 선택해 주세요.',
    choices: ['10대', '20대', '30대', '40대', '50대', '60대 이상'] },

  { type: 'single', required: true, title: '제주 여행은 어떤 형태였나요?',
    choices: ['혼자', '친구·연인과 둘이', '가족 (아이 동반)', '가족 (성인 위주)', '친구·동호회 등 단체'] },

  { type: 'single', required: true, title: '제주 여행에서 가장 불편했던 부분은 무엇인가요? (하나만 선택)',
    choices: ['교통·이동 (대중교통, 렌터카, 주차 등)', '숙소 (정보 부족, 예약, 가격 등)',
              '식당·카페 (정보 부족, 대기, 가격 등)', '관광지 정보 (운영 시간, 혼잡도, 입장 방법 등)',
              '날씨 변화에 따른 일정 조정', '언어·의사소통', '기타'] },

  { type: 'single', required: true, title: '제주에서 주로 어떤 교통수단을 이용했나요? (하나만 선택)',
    choices: ['렌터카', '택시', '버스 등 대중교통', '자전거·전동 킥보드', '투어 버스·단체 차량'] },

  { type: 'single', required: true, title: '이동할 때 가장 불편했던 점은 무엇인가요? (하나만 선택)',
    choices: ['버스 배차 간격이 길고 도착 시간을 알기 어려움', '주차할 곳을 찾기 어려움',
              '이동 시간을 예상하기 어려움', '택시를 잡기 어려움', '불편한 점이 없었음'] },

  { type: 'multi', max: 2, required: true, title: '여행 정보는 주로 어디에서 얻었나요? (최대 2개 선택)',
    choices: ['포털·지도 앱 (네이버, 카카오맵, 구글맵 등)', 'SNS·유튜브', '블로그·커뮤니티',
              '여행 앱·예약 사이트', '지인 추천', '현지에서 직접 찾음'] },

  { type: 'multi', max: 2, required: true, title: '여행 정보를 찾을 때 겪은 어려움은 무엇인가요? (최대 2개 선택)',
    choices: ['정보가 너무 많아 믿을 만한 것을 고르기 어려움', '정보가 오래되어 실제와 다름', '광고성 후기가 많음',
              '위치·거리 정보가 부정확함', '한 곳에서 한꺼번에 볼 수 없어 여러 앱을 오가야 함',
              '특별히 어려운 점이 없었음'] },

  { type: 'single', required: true, title: '여행 중 일정이 바뀐 적이 있다면 가장 큰 이유는 무엇인가요? (하나만 선택)',
    choices: ['비·바람 등 날씨', '예상보다 긴 이동 시간', '대기 시간·혼잡', '휴무·운영 시간 확인 실패',
              '예약 문제', '일정이 바뀐 적 없음'] },

  { type: 'single', required: true, title: '아래 기능 중 여행 앱에 가장 있었으면 하는 것은 무엇인가요? (하나만 선택)',
    choices: ['실시간 교통·버스 도착 정보', '날씨에 맞춘 일정·장소 추천', '관광지·식당 혼잡도와 운영 시간 확인',
              '주차장 위치와 빈자리 정보', '이동 경로를 짜 주는 일정 자동 추천', '오름·올레길 등 도보 코스 안내'] },

  { type: 'text', required: false, title: '제주 여행 중 겪은 불편이나, 앱에 바라는 점을 자유롭게 적어 주세요.' }
];

function createJejuSurveyForm() {
  var form = FormApp.create(FORM_TITLE);
  form.setDescription(FORM_DESCRIPTION);

  QUESTIONS.forEach(function (q) {
    var item;

    if (q.type === 'single') {
      item = form.addMultipleChoiceItem();
      item.setTitle(q.title).setChoiceValues(q.choices);
    } else if (q.type === 'multi') {
      item = form.addCheckboxItem();
      item.setTitle(q.title).setChoiceValues(q.choices);
      item.setValidation(
        FormApp.createCheckboxValidation()
          .setHelpText('최대 ' + q.max + '개까지 선택할 수 있어요.')
          .requireSelectAtMost(q.max)
          .build()
      );
    } else {
      item = form.addParagraphTextItem();
      item.setTitle(q.title);
    }

    item.setRequired(q.required);
  });

  // 검증: 문항 수가 10개인지 확인
  var count = form.getItems().length;
  if (count !== QUESTIONS.length) {
    throw new Error('문항 수가 맞지 않습니다: ' + count);
  }

  Logger.log('문항 수: ' + count);
  Logger.log('편집 주소(본인만): ' + form.getEditUrl());
  Logger.log('응답 주소(공유용): ' + form.getPublishedUrl());
  return form.getEditUrl();
}
