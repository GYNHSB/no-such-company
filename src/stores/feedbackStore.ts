import { create } from 'zustand'
import type { DayScript, EndingId } from '@/data/types'
import type { StoryState } from '@/engine/story'
import { browserStorage, type SaveStorage } from './saveGame'

// 게임 화면에서 받은 피드백. 답에 플레이 데이터를 붙여 보관하고, 보낼 곳이 연결돼 있으면 보낸다.
// 플레이어가 입력한 이름은 여기에 넣지 않는다. 어디에도 보내지 않는다.

/**
 * 답을 보낼 곳. 아직 연결하지 않아서 비워 두었다(구글 폼을 만든 뒤에 채운다).
 * 비어 있는 동안에는 답을 이 브라우저에만 보관하고, 배포판에서는 피드백 카드를 띄우지 않는다.
 */
export const FEEDBACK_DESTINATION = { url: '' }

/** 답을 보낼 곳이 연결돼 있는지 */
export const feedbackConnected = () => FEEDBACK_DESTINATION.url !== ''

/**
 * 피드백 카드를 띄울지. 보낼 곳이 연결돼 있거나 개발 서버일 때만 띄운다.
 * 연결되지 않은 배포판에서 물으면 플레이어가 쓴 답이 아무 데도 가지 않기 때문이다.
 */
export const feedbackOn = () => feedbackConnected() || import.meta.env.DEV

/** 저장소에서 쓰는 이름 */
export const FEEDBACK_KEY = 'sign-game:feedback'
/** 보관해 두는 답의 수. 넘으면 오래된 것부터 버린다 */
const KEEP = 40

/** 답에 자동으로 붙이는 플레이 데이터. 어디까지 했고 어떻게 했는지를 묻지 않고도 알 수 있다 */
export interface PlayData {
  /** 몇 일차의 답인지(엔딩이면 끝난 날) */
  day: number
  /** 어느 엔딩인지. 아직 끝나지 않았으면 null */
  ending: EndingId | null
  /** 모은 증거 수 / 그날까지의 전체 */
  evidence: [number, number]
  /** 맞춘 빈칸 문장 수 / 그날까지의 전체 */
  sentences: [number, number]
  suspicion: number
  maxSuspicion: number
  /** 참으로 적힌 기록(flag)의 이름. 무엇을 넘겼고 무엇을 했는지가 들어 있다 */
  flags: string[]
}

export type FeedbackKind = 'day' | 'ending'
export type FeedbackAnswers = Record<string, number | string | string[]>

export interface FeedbackResponse {
  id: string
  kind: FeedbackKind
  /** 답한 때(ISO) */
  at: string
  /** 한 번의 플레이에서 나온 답들을 묶는 무작위 글자. 이름이나 기기와 이어지지 않는다 */
  playId: string
  play: PlayData
  answers: FeedbackAnswers
  /** 보낼 곳에 보냈는지. 연결되기 전의 답은 false로 남는다 */
  sent: boolean
}

/** 엔진의 상태에서 답에 붙일 플레이 데이터를 뽑는다. days는 진행하는 날의 대본 전부 */
export function playDataOf(story: StoryState, days: readonly DayScript[]): PlayData {
  const until = days.filter((d) => d.info.day <= story.day)
  return {
    day: story.day,
    ending: story.ending,
    evidence: [story.evidence.length, until.flatMap((d) => d.evidence).length],
    sentences: [story.solved.length, until.flatMap((d) => d.sentences).length],
    suspicion: story.suspicion,
    maxSuspicion: story.maxSuspicion,
    flags: Object.keys(story.flags).filter((key) => story.flags[key]),
  }
}

/** 이번 플레이에서 그것을 이미 물었는지 가리는 이름. 하루는 "day:2", 엔딩은 "ending" */
export const askedKey = (kind: FeedbackKind, day: number) =>
  kind === 'day' ? `day:${day}` : 'ending'

const newPlayId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/**
 * 답을 보낼 곳에 보낸다. 보냈으면 true.
 * 아직 보낼 곳을 연결하지 않아서 아무 데도 보내지 않는다. 연결할 때 여기에 보내는 코드를 넣는다.
 * 이름은 response에 들어 있지 않다. 여기서도 붙이지 않는다.
 */
function deliver(response: FeedbackResponse): boolean {
  void response
  return false
}

/** 저장소에 적어 두는 것 */
interface Kept {
  playId: string
  asked: string[]
  responses: FeedbackResponse[]
}

/** 저장소에서 보관해 둔 것을 읽는다. 없거나 깨졌으면 null */
export function loadFeedback(storage: SaveStorage | null = browserStorage()): Kept | null {
  try {
    const kept = JSON.parse(storage?.getItem(FEEDBACK_KEY) ?? 'null') as Partial<Kept> | null
    if (!kept || typeof kept.playId !== 'string') return null
    if (!Array.isArray(kept.asked) || !Array.isArray(kept.responses)) return null
    return { playId: kept.playId, asked: kept.asked, responses: kept.responses }
  } catch {
    return null
  }
}

/** 보관할 것을 저장소에 적는다. 적지 못해도 게임은 그대로 간다 */
export function keepFeedback(kept: Kept, storage: SaveStorage | null = browserStorage()) {
  try {
    storage?.setItem(FEEDBACK_KEY, JSON.stringify(kept))
  } catch {
    // 보관하지 못한 것뿐이다
  }
}

interface FeedbackState extends Kept {
  /** 엔진 보기 패널에서 띄워 본 카드. 개발 모드에서만 쓴다. 저장하지 않는다 */
  preview: FeedbackKind | null
  setPreview: (kind: FeedbackKind | null) => void
  /** 새 게임을 시작할 때 부른다. 이번 플레이의 묶음 글자를 새로 받고, 물은 기록을 비운다. 보관한 답은 남긴다 */
  newPlay: () => void
  /** 답하지 않고 건너뛰었을 때. 이번 플레이에서는 다시 묻지 않는다 */
  skip: (kind: FeedbackKind, day: number) => void
  /** 답했을 때. 플레이 데이터를 붙여 보관하고, 보낼 곳이 연결돼 있으면 보낸다 */
  submit: (kind: FeedbackKind, play: PlayData, answers: FeedbackAnswers) => void
  /** 보관한 답을 모두 지운다(개발용) */
  clear: () => void
}

const kept = loadFeedback()

export const useFeedbackStore = create<FeedbackState>()((set) => ({
  playId: kept?.playId ?? newPlayId(),
  asked: kept?.asked ?? [],
  responses: kept?.responses ?? [],
  preview: null,
  setPreview: (preview) => set({ preview }),
  newPlay: () => set({ playId: newPlayId(), asked: [] }),
  skip: (kind, day) =>
    set((state) => {
      const key = askedKey(kind, day)
      return state.asked.includes(key) ? state : { asked: [...state.asked, key] }
    }),
  submit: (kind, play, answers) =>
    set((state) => {
      const key = askedKey(kind, play.day)
      const response: FeedbackResponse = {
        id: `${state.playId}:${key}`,
        kind,
        at: new Date().toISOString(),
        playId: state.playId,
        play,
        answers,
        sent: false,
      }
      response.sent = deliver(response)
      return {
        asked: state.asked.includes(key) ? state.asked : [...state.asked, key],
        // 같은 것을 다시 답하면 앞의 답을 바꾼다
        responses: [...state.responses.filter((r) => r.id !== response.id), response].slice(-KEEP),
      }
    }),
  clear: () => set({ responses: [] }),
}))

// 바뀔 때마다 보관한다. 새로 고쳐도 같은 날을 다시 묻지 않고, 보내지 못한 답이 남는다
useFeedbackStore.subscribe(({ playId, asked, responses }) =>
  keepFeedback({ playId, asked, responses }),
)
