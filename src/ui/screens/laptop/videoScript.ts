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
  /** 영상이 여기(초)에 오면 멈추고, 면접관이 듣는 모습을 돌리며 대답을 기다린다 */
  at: number
  /**
   * 대답한 뒤 화면이 잠깐 끊기는 구간. 인터넷이 불안정해 화면이 꺼졌다 돌아온다는 설정이다.
   * from은 영상에서 검은 실루엣 화면이 나오는 시각(초), sec는 그 화면을 보여 줄 시간(초). 없으면 끊기지 않고 바로 이어 간다
   */
  drop?: { from: number; sec: number }
  /** 대답한 뒤(끊긴 화면이 있으면 그것이 돌아온 뒤) 여기(초)부터 이어 간다 */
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
 * 1일차 장면 5. 면접관 대사. 면접 화면에도 휴대폰의 녹화에도 띄우지 않는다(자막 없음). 영상의 시각을 맞출 때 보는 기록이다. 영상(public/videos/interview_laptop_talk.mp4)에 실제로 나오는 말과 시각이다.
 * 원본은 assets-src/interview/interview_v3style_timecodes.json. 영상을 바꾸면 여기도 맞춘다.
 * 게임의 영상은 글리치(18.21~18.71초)를 네 배로 늘린 것이라, 그 뒤의 시각은 원본보다 1.5초씩 늦다.
 * 대본 v1-2의 면접 대사와 다르다(영상에 맞췄다): 면접관이 이름 대신 "인사팀"이라고 하고, 앱 설명이 없다
 */
export const INTERVIEW_LINES: readonly TimedLine[] = [
  { at: 0.22, until: 3.48, text: '안녕하세요. 모레온 인사팀입니다.' },
  { at: 4.91, until: 9.22, text: '바쁘실 텐데 시간 내주셔서 감사해요.' },
  { at: 11.92, until: 18.01, text: '포트폴리오 잘 봤어요. 특히 세 번째 장 보고 놀랐어요.' },
  { at: 20.32, until: 24.17, text: '남들이 안 보는 걸 보시더라고요.' },
  { at: 32.08, until: 34.68, text: '아, 그렇군요. 좋네요.' },
  { at: 36.16, until: 39.8, text: '죄송해요, 다음 면접이 있어서요.' },
  { at: 39.93, until: 44.73, text: '결과는 오늘 중으로 메일 드릴게요. 좋은 소식 있을 거예요.' },
]

/** 영상의 글리치(18.21~20.21초)가 끝난 직후(초). 이때 플레이어가 화면이 끊긴다고 혼잣말한다 */
export const INTERVIEW_GLITCH_END = 20.3

/** 면접 영상의 주소. 노트북의 화상 면접과 휴대폰 사진 앱의 녹화가 같은 파일을 쓴다 */
export const INTERVIEW_TALK_SRC = `${import.meta.env.BASE_URL}videos/interview_laptop_talk.mp4`

/** 면접 영상의 길이(초). 끝의 통화 종료 화면까지다 */
export const INTERVIEW_SEC = 49.38

/**
 * 면접에서 플레이어가 대답하는 세 자리. 대답은 줄거리를 바꾸지 않는다.
 * 면접관의 말이 끝나면 듣는 모습(interview_laptop_listen.mp4)을 돌리며 기다리고,
 * 대답을 고르면 화면이 잠깐 끊겼다가(영상의 검은 실루엣 화면) 다음 말로 이어진다.
 * 끊기는 길이는 자리마다 다르게 두고, 세 번째 자리에서는 끊기지 않는다. 매번 같으면 일부러 넣은 티가 난다.
 * 문구는 임시다. 세 번째 대답은 면접관의 "아, 그렇군요. 좋네요."와 이어져야 한다
 */
export const INTERVIEW_STOPS: readonly AnswerStop[] = [
  {
    id: 'hello',
    at: 3.46,
    drop: { from: 3.6, sec: 0.7 },
    resume: 4.88,
    choices: ['안녕하세요. {name}입니다.', '안녕하세요. 잘 부탁드립니다.'],
  },
  {
    id: 'thanks',
    at: 9.6,
    drop: { from: 10.3, sec: 1.7 },
    resume: 11.26,
    choices: ['아닙니다. 불러 주셔서 감사합니다.', '저야말로 감사합니다.'],
  },
  {
    id: 'praise',
    at: 25.99,
    resume: 31.89,
    choices: [
      '감사합니다. 제가 제일 아끼는 작업이에요.',
      '세 번째 장이요…? 아, 네. 감사합니다.',
      '오래 걸린 작업인데 알아봐 주셔서 기뻐요.',
    ],
  },
]
