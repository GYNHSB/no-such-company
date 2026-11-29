export interface TimedLine {
  /** 영상 시작부터 이 줄이 나오는 시각(초) */
  at: number
  /** 이 줄이 사라지는 시각(초). 없으면 다음 줄이 나올 때까지 보인다 */
  until?: number
  /** '{name}'은 플레이어 이름으로 바뀐다 */
  text: string
}

/** 지금 시각(초)에 보여 줄 줄. 첫 줄보다 이르거나 줄이 사라진 뒤면 없음 */
export function lineAt(lines: readonly TimedLine[], sec: number): TimedLine | undefined {
  let current: TimedLine | undefined
  for (const line of lines) {
    if (line.at <= sec) current = line
  }
  return current && (current.until === undefined || sec < current.until) ? current : undefined
}

export function fillName(text: string, name: string) {
  return text.replaceAll('{name}', name)
}

/** 플레이어가 대답을 골라야 넘어가는 자리 */
export interface AnswerStop {
  id: string
  /** 영상이 여기(초)에 오면 멈추고 대답을 기다린다 */
  at: number
  /** 대답을 고르면 여기(초)부터 이어 간다. 영상에 들어 있는 플레이어 칸 구간을 건너뛴다 */
  resume: number
  /** 고를 대답. '{name}'은 플레이어 이름으로 바뀐다 */
  choices: readonly string[]
}

/** 지금 시각(초)에 기다려야 할 자리. answered는 이미 대답한 자리의 id다 */
export function stopAt(
  stops: readonly AnswerStop[],
  sec: number,
  answered: readonly string[],
): AnswerStop | undefined {
  return stops.find((stop) => stop.at <= sec && !answered.includes(stop.id))
}

/**
 * 1일차 장면 5. 면접관 대사. 영상(public/videos/interview_laptop_talk.mp4)에 실제로 나오는 말과 시각이다.
 * 원본은 assets-src/interview/interview_v3style_timecodes.json. 영상을 바꾸면 여기도 맞춘다.
 * 대본 v1-2의 면접 대사와 다르다(영상에 맞췄다): 면접관이 이름 대신 "인사팀"이라고 하고, 앱 설명이 없다
 */
export const INTERVIEW_LINES: readonly TimedLine[] = [
  { at: 0.22, until: 3.48, text: '안녕하세요. 모레온 인사팀입니다.' },
  { at: 4.91, until: 9.22, text: '바쁘실 텐데 시간 내주셔서 감사해요.' },
  { at: 11.92, until: 18.01, text: '포트폴리오 잘 봤어요. 특히 세 번째 장 보고 놀랐어요.' },
  { at: 18.82, until: 22.67, text: '남들이 안 보는 걸 보시더라고요.' },
  { at: 30.58, until: 33.18, text: '아, 그렇군요. 좋네요.' },
  { at: 34.66, until: 38.3, text: '죄송해요, 다음 면접이 있어서요.' },
  { at: 38.43, until: 43.23, text: '결과는 오늘 중으로 메일 드릴게요. 좋은 소식 있을 거예요.' },
]

/** 면접 영상의 길이(초). 끝의 통화 종료 화면까지다 */
export const INTERVIEW_SEC = 47.88

/**
 * 면접에서 플레이어가 대답하는 세 자리. 영상의 플레이어 칸 구간 앞에서 멈추고, 대답을 고르면 그 구간 뒤로 건너뛴다.
 * 기다리는 동안에는 면접관이 듣는 모습(interview_laptop_listen.mp4)을 돌린다. 대답은 줄거리를 바꾸지 않는다.
 * 문구는 임시다. 세 번째 대답은 면접관의 "아, 그렇군요. 좋네요."와 이어져야 한다
 */
export const INTERVIEW_STOPS: readonly AnswerStop[] = [
  {
    id: 'hello',
    at: 3.48,
    resume: 4.88,
    choices: ['안녕하세요. {name}입니다.', '안녕하세요. 잘 부탁드립니다.'],
  },
  {
    id: 'thanks',
    at: 10.18,
    resume: 11.26,
    choices: ['아닙니다. 불러 주셔서 감사합니다.', '저야말로 감사합니다.'],
  },
  {
    id: 'praise',
    at: 24.2,
    resume: 30.39,
    choices: [
      '감사합니다. 제가 제일 아끼는 작업이에요.',
      '세 번째 장이요…? 아, 네. 감사합니다.',
      '오래 걸린 작업인데 알아봐 주셔서 기뻐요.',
    ],
  },
]
