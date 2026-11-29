// 게임 화면에서 받는 피드백의 질문. 글과 보기는 여기서 고친다(코드를 고치지 않아도 된다).
// 하루가 끝났을 때는 짧게(10초), 엔딩 뒤에는 한 번 조금 길게 묻는다.
// 답과 함께 플레이 데이터(몇 일차인지, 어느 엔딩인지 등)가 자동으로 붙는다. 플레이어 이름은 붙이지 않는다.

/** 다섯 단계 가운데 하나를 고른다. low와 high는 양 끝에 보이는 말 */
export interface ScaleQuestion {
  type: 'scale'
  id: string
  text: string
  low: string
  high: string
  /** 가운데(3)에 보이는 말. 없으면 비워 둔다 */
  middle?: string
}

/** 보기 가운데 여러 개를 고른다 */
export interface ChoicesQuestion {
  type: 'choices'
  id: string
  text: string
  options: { id: string; label: string }[]
}

/** 글로 쓴다. 꼭 쓰지 않아도 된다 */
export interface TextQuestion {
  type: 'text'
  id: string
  text: string
  placeholder: string
}

export type FeedbackQuestion = ScaleQuestion | ChoicesQuestion | TextQuestion

export interface FeedbackForm {
  title: string
  questions: FeedbackQuestion[]
}

/** 난이도는 양쪽 끝을 모두 적어 답을 한쪽으로 이끌지 않는다. 가운데가 "알맞았다"다 */
const DIFFICULTY = { low: '너무 쉬웠다', middle: '알맞았다', high: '너무 어려웠다' }
const FUN = { low: '전혀 재미없었다', high: '아주 재미있었다' }

/** 하루가 끝나고 침대에 누웠을 때. {day}는 끝난 날로 바뀐다 */
export const DAY_FEEDBACK: FeedbackForm = {
  title: '{day}일차는 어땠나요?',
  questions: [
    { type: 'scale', id: 'fun', text: '얼마나 재미있었나요?', ...FUN },
    { type: 'scale', id: 'difficulty', text: '난이도는 어땠나요?', ...DIFFICULTY },
    {
      type: 'text',
      id: 'stuck',
      text: '무엇을 해야 할지 몰라 막힌 곳이 있었나요?',
      placeholder: '있었다면 어디였는지 한 줄로 적어 주세요',
    },
  ],
}

/** 엔딩의 결과 카드에서 "피드백 남기기"를 눌렀을 때 */
export const ENDING_FEEDBACK: FeedbackForm = {
  title: '끝까지 해 주셔서 고마워요',
  questions: [
    { type: 'scale', id: 'fun', text: '전체적으로 얼마나 재미있었나요?', ...FUN },
    { type: 'scale', id: 'difficulty', text: '전체 난이도는 어땠나요?', ...DIFFICULTY },
    {
      type: 'choices',
      id: 'more',
      text: '이런 것이 더 있으면 좋겠다 싶은 것을 골라 주세요.',
      // 보기는 지금 게임에 있는 것을 기준으로 임시로 잡았다. 팀에서 넣을지 고민하는 요소로 바꾼다
      options: [
        { id: 'objects', label: '방 안에서 살펴볼 수 있는 물건' },
        { id: 'deduction', label: '직접 추리하는 부분' },
        { id: 'branching', label: '선택에 따라 달라지는 이야기' },
        { id: 'dialogue', label: '팀장과 주고받는 대화' },
        { id: 'devices', label: '휴대폰이나 노트북에서 할 수 있는 일' },
        { id: 'tension', label: '시간에 쫓기는 긴장되는 순간' },
        { id: 'sound', label: '소리와 음악' },
      ],
    },
    {
      type: 'text',
      id: 'best_worst',
      text: '가장 좋았던 것과 가장 아쉬웠던 것을 하나씩 적어 주세요.',
      placeholder: '쓰지 않아도 돼요',
    },
  ],
}

/** 카드 아래에 보이는 안내. 답이 어디로 가는지와 이름을 보내지 않는다는 것을 알린다 */
export const FEEDBACK_NOTICE = {
  /** 보낼 곳이 연결돼 있을 때 */
  connected:
    '답은 게임을 만든 팀에게 전달돼요. 입력한 이름은 보내지 않아요. 개인 정보는 적지 말아 주세요.',
  /** 아직 연결되지 않았을 때(개발 모드에서만 보인다) */
  local: '아직 보낼 곳이 연결되지 않았어요. 답은 이 브라우저에만 남아요.',
}
