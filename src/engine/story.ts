import { BLANK_MAX_WRONG_IN_A_ROW, SUSPICION } from '@/data/rules'
import type {
  BlankSentence,
  Choice,
  Condition,
  DayNumber,
  DayScript,
  Effect,
  EndingId,
  Message,
  Trigger,
} from '@/data/types'
import { balanceOf, checkTransfer, emptyBank, type Bank, type TransferRequest } from './bank'
import { decideEnding, endingInput } from './ending'
import { phoneSignal } from './phoneSignal'

/** 대본을 진행하면서 쌓이는 상태. 화면은 이 값을 보고 그린다 */
export interface StoryState {
  day: DayNumber
  /** 이미 실행한 사건 id. 사건은 한 번만 실행된다 */
  fired: string[]
  /** 화면 위 목표 문구 */
  goal: string | null
  /** 도착한 메시지. 채널별로 나눠 보여 주는 건 화면이 한다 */
  messages: Message[]
  /** 얻은 증거 카드 id */
  evidence: string[]
  suspicion: number
  /** 엔딩 판정용 기록 */
  flags: Record<string, boolean>
  /** 지금 열린 특수 장면(화상 면접, 취임식 등). 화면이 끝나면 endScene으로 닫는다 */
  scene: string | null
  /** 지금 고르길 기다리는 선택지 */
  choice: { prompt: string; choices: Choice[] } | null
  webcamOn: boolean
  /** 노트북에 띄울 화면. null이면 대본이 아직 정하지 않았다 */
  laptop: string | null
  /**
   * 대본이 노트북에 띄우라고 한 화면을 띄운 순서대로 모두 적은 것('off' 포함). 날이 바뀌어도 이어진다.
   * 한 사건이 화면 여럿을 띄워도 하나씩 전하려고 순서대로 쌓는다. 브라우저의 즐겨찾기도 여기서 나온다
   */
  laptopLog: string[]
  /** 지금 띄울 날짜 카드 문구. 화면이 카드를 다 보여 주면 closeDateCard로 비운다 */
  dateCard: string | null
  /** 지금까지 띄우라고 한 혼잣말 줄. 화면은 새로 늘어난 줄만 창에 넘긴다 */
  said: string[]
  /** 맞춘 빈칸 문장 id. 날이 바뀌어도 이어진다 */
  solved: string[]
  /** 문장마다 연달아 틀린 횟수. 맞추면 지우고, 날이 바뀌면 모두 지운다 */
  wrong: Record<string, number>
  /** 은행 장부. 내 명의의 계좌와 거래. 대본의 효과와 플레이어의 송금이 바꾼다 */
  bank: Bank
  /** 그날의 대본이 끝났는지(dayEnd 효과). 이 뒤에 플레이어가 잠들면 다음 날이 시작된다 */
  dayOver: boolean
  /** 방이 밤인지(night 효과). 날이 바뀌면 낮으로 돌아간다 */
  night: boolean
  /** 지금까지 가장 높았던 경계심. 결과 카드에 적는다 */
  maxSuspicion: number
  /** 게임이 끝났으면 그 엔딩. 끝난 뒤에는 어떤 사건도 일어나지 않는다 */
  ending: EndingId | null
}

/** 빈칸 문장이 메모장에 보이는지. 그날이 됐고 정답 증거를 모두 얻은 뒤에야 보인다(답 없이 먼저 보이면 틀려서 잠기기 쉽다) */
export function sentenceOpen(state: StoryState, sentence: BlankSentence): boolean {
  return sentence.day <= state.day && sentence.answers.every((id) => state.evidence.includes(id))
}

/** 빈칸 문장 하나의 판정 결과. solved: 맞음, wrong: 틀림, locked: 연달아 틀려 오늘은 더 못 맞춤. 없으면 아직 맞춰 보지 않았다 */
export type SentenceResult = 'solved' | 'wrong' | 'locked'

/** 엔진에 알리는 일. Trigger에서 엔진이 스스로 살피는 것(afterEvent, balance)을 뺀 것. 누른 것은 한 번에 하나만 알린다 */
export type Signal =
  | Exclude<Trigger, { type: 'afterEvent' } | { type: 'balance' } | { type: 'interact' }>
  | { type: 'interact'; objectId: string }

/** delaySec 뒤에 runLater로 실행할 사건. 타이머는 부르는 쪽이 건다 */
export interface Delayed {
  eventId: string
  delaySec: number
}

export interface Step {
  state: StoryState
  later: Delayed[]
}

export function newStory(day: DayNumber = 1): StoryState {
  return {
    day,
    fired: [],
    goal: null,
    messages: [],
    evidence: [],
    suspicion: SUSPICION.start,
    flags: {},
    scene: null,
    choice: null,
    webcamOn: false,
    laptop: null,
    laptopLog: [],
    dateCard: null,
    said: [],
    solved: [],
    wrong: {},
    bank: emptyBank(),
    dayOver: false,
    night: false,
    maxSuspicion: SUSPICION.start,
    ending: null,
  }
}

/** 하루를 시작한다. 경계심, 증거, 기록, 메시지, 맞춘 문장, 은행 장부는 이어지고 그날의 사건 기록, 목표, 장면, 날짜 카드, 틀린 횟수, 하루가 끝났다는 표시, 밤은 비운다 */
export function startDay(prev: StoryState, script: DayScript): Step {
  const state: StoryState = {
    ...structuredClone(prev),
    day: script.info.day,
    fired: [],
    goal: null,
    scene: null,
    choice: null,
    dateCard: null,
    wrong: {},
    dayOver: false,
    night: false,
  }
  markSolved(state, script)
  return run(state, (s, later) => emit(s, script, { type: 'dayStart' }, later))
}

/** 물건을 누르거나 증거를 얻거나 문장을 맞췄을 때 */
export function signal(prev: StoryState, script: DayScript, sig: Signal): Step {
  return run(structuredClone(prev), (s, later) => emit(s, script, sig, later))
}

/** 타이머가 끝난 사건을 실행한다 */
export function runLater(prev: StoryState, script: DayScript, eventId: string): Step {
  return run(structuredClone(prev), (s, later) => fire(s, script, eventId, later))
}

/**
 * 그날까지 열린 빈칸 문장을 모두 맞췄는지 적어 두는 기록의 이름. 엔진이 날이 시작될 때와 문장을 맞출 때 적는다.
 * 대본에서는 사건의 조건(when)에 쓴다(5일차에 문장이 남은 채 신고할 때)
 */
export const ALL_SOLVED = 'sentences:allSolved'

const markSolved = (s: StoryState, script: DayScript) => {
  // 문장이 없는 날에는 적지 않는다. 남은 문장이 생기면(새 날) 지운다
  if (script.sentences.length && script.sentences.every((q) => s.solved.includes(q.id)))
    s.flags[ALL_SOLVED] = true
  else delete s.flags[ALL_SOLVED]
}

/** 경계심이 끝까지(100) 찼다는 신호 이름. 대본에서는 interact 트리거의 objectId로 쓴다 */
export const SUSPICION_MAX_SIGNAL = 'suspicion_max'

/** 마지막 날, 하루가 끝난 뒤 플레이어가 잠들었다는 신호 이름. 신고하지 않고 끝내는 길이 이 신호를 기다린다 */
export const LAST_SLEEP_SIGNAL = 'sleep_last_day'

/**
 * 대본의 사건이 아닌 게임 규칙이 일으키는 일을 적용한다(웹캠 앞에서 휴대폰을 봐서 경계심이 오르는 것 등).
 * 사건의 효과와 똑같이 실행되므로, 경계심이 끝까지 차면 잠적 사건이 이어진다. 게임이 끝난 뒤에는 아무것도 하지 않는다
 */
export function affect(prev: StoryState, script: DayScript, effects: Effect[]): Step {
  if (prev.ending) return { state: prev, later: [] }
  return run(structuredClone(prev), (s, later) => applyEffects(s, script, effects, later))
}

/**
 * 선택지를 골랐다는 신호 이름. 대본에서는 interact 트리거의 objectId로 쓴다.
 * 어느 것을 골라도 이어지는 사건은 objectId에 그 선택지들을 모두 적는다.
 */
export const choiceSignal = (choiceId: string) => `choice:${choiceId}`

/**
 * 지금 기다리는 중인 사건(몇 초 뒤에 일어나기로 돼 있는데 아직 일어나지 않은 것).
 * 타이머는 저장되지 않으므로, 저장해 둔 진행을 이어할 때 이것으로 타이머를 다시 건다. 기다리는 시간은 처음부터 다시 센다.
 */
export function pendingLater(state: StoryState, script: DayScript): Delayed[] {
  // 날이 넘어가는 중이거나 게임이 끝났으면 기다리는 사건이 없다
  if (state.day !== script.info.day || state.ending) return []
  return script.events.flatMap((event) => {
    const t = event.trigger
    if (t.type !== 'afterEvent' || !t.delaySec) return []
    if (state.fired.includes(event.id) || !state.fired.includes(t.eventId)) return []
    return [{ eventId: event.id, delaySec: t.delaySec }]
  })
}

/** 선택지를 고른다. 지금 선택지에 없는 id면 아무것도 하지 않는다 */
export function choose(prev: StoryState, script: DayScript, choiceId: string): Step {
  const picked = prev.choice?.choices.find((c) => c.id === choiceId)
  if (!picked) return { state: prev, later: [] }
  const state = { ...structuredClone(prev), choice: null }
  return run(state, (s, later) => {
    applyEffects(s, script, picked.effects, later)
    // 고른 뒤에 이어질 사건이 이 신호를 기다린다
    emit(s, script, { type: 'interact', objectId: choiceSignal(choiceId) }, later)
  })
}

/**
 * 빈칸 문장에 증거 카드를 놓고 "맞춰 보기"를 눌렀을 때. cardIds는 빈칸 순서대로 놓은 카드 id다.
 * 맞으면 맞춘 문장으로 적고 sentenceSolved 신호를 낸다. 틀리면 연달아 틀린 횟수를 올린다.
 * 이미 맞췄거나, 오늘 더 못 맞추거나, 아직 열리지 않은 문장이면 아무것도 하지 않는다.
 */
export function submitSentence(
  prev: StoryState,
  script: DayScript,
  sentenceId: string,
  cardIds: string[],
): Step {
  const sentence = script.sentences.find((s) => s.id === sentenceId)
  if (!sentence || sentence.day > prev.day || sentenceResult(prev, sentenceId) === 'solved')
    return { state: prev, later: [] }
  if (sentenceResult(prev, sentenceId) === 'locked') return { state: prev, later: [] }

  // 가지고 있는 카드를 정답 순서대로 놓아야 맞다
  const right =
    cardIds.length === sentence.answers.length &&
    sentence.answers.every((answer, i) => cardIds[i] === answer && prev.evidence.includes(answer))
  return run(structuredClone(prev), (s, later) => {
    if (!right) {
      s.wrong[sentenceId] = (s.wrong[sentenceId] ?? 0) + 1
      return
    }
    delete s.wrong[sentenceId]
    s.solved.push(sentenceId)
    markSolved(s, script)
    emit(s, script, { type: 'sentenceSolved', sentenceId }, later)
  })
}

/** 빈칸 문장 하나의 판정 결과. 화면은 이 값으로 맞음, 틀림, 잠김을 보여 준다 */
export function sentenceResult(state: StoryState, sentenceId: string): SentenceResult | undefined {
  if (state.solved.includes(sentenceId)) return 'solved'
  const wrong = state.wrong[sentenceId] ?? 0
  if (wrong >= BLANK_MAX_WRONG_IN_A_ROW) return 'locked'
  return wrong > 0 ? 'wrong' : undefined
}

/**
 * 플레이어가 은행 앱에서 송금했을 때. 보낼 수 없으면(checkTransfer가 ok가 아니면) 아무것도 하지 않는다.
 * 장부에 나가는 거래를 적고, 대본이 반응할 수 있게 phone_transfer:받는사람 신호를 낸다.
 */
export function transfer(prev: StoryState, script: DayScript, request: TransferRequest): Step {
  if (checkTransfer(prev.bank, request) !== 'ok') return { state: prev, later: [] }
  return run(structuredClone(prev), (s, later) => {
    const mine = s.bank.entries.filter((entry) => entry.by === 'player').length
    s.bank.entries.push({
      id: `transfer-${mine + 1}`,
      accountId: request.from,
      amount: -request.amount,
      counterparty: request.to.trim(),
      memo: request.memo,
      time: request.time,
      day: script.info,
      by: 'player',
    })
    emit(s, script, { type: 'interact', objectId: phoneSignal.transfer(request.to) }, later)
    checkBalances(s, script, later)
  })
}

/** 특수 장면 화면이 끝났을 때 */
export function endScene(prev: StoryState): StoryState {
  return { ...prev, scene: null }
}

/** 날짜 카드를 다 보여 줬을 때 */
export function closeDateCard(prev: StoryState): StoryState {
  return { ...prev, dateCard: null }
}

// ── 안쪽: state는 복사본이라 직접 바꾼다 ──

type Later = Delayed[]

function run(state: StoryState, body: (s: StoryState, later: Later) => void): Step {
  const later: Later = []
  body(state, later)
  return { state, later }
}

function matches(t: Trigger, sig: Signal): boolean {
  switch (sig.type) {
    case 'dayStart':
      return t.type === 'dayStart'
    case 'interact':
      // 대본이 여러 개를 적었으면 그 가운데 하나만 와도 된다
      return t.type === 'interact' && [t.objectId].flat().includes(sig.objectId)
    case 'evidenceCollected':
      return t.type === 'evidenceCollected' && t.cardId === sig.cardId
    case 'sentenceSolved':
      return t.type === 'sentenceSolved' && t.sentenceId === sig.sentenceId
  }
}

/** 사건의 조건(when)이 지금 맞는지. 조건이 없으면 늘 맞다 */
export function allowed(s: StoryState, when: Condition | undefined): boolean {
  if (!when) return true
  const has = (key: string) => s.flags[key] === true
  if (when.hasAll && !when.hasAll.every(has)) return false
  if (when.lacksAny && when.lacksAny.every(has)) return false
  if (when.suspicionOver !== undefined && !(s.suspicion > when.suspicionOver)) return false
  if (when.suspicionAtMost !== undefined && !(s.suspicion <= when.suspicionAtMost)) return false
  return true
}

function emit(s: StoryState, script: DayScript, sig: Signal, later: Later) {
  for (const e of script.events) {
    const t = e.trigger
    // 대본 순서보다 먼저 누른 것은 무시한다
    if (t.type === 'interact' && t.after && !s.fired.includes(t.after)) continue
    if (matches(t, sig)) fire(s, script, e.id, later)
  }
}

function fire(s: StoryState, script: DayScript, eventId: string, later: Later) {
  const event = script.events.find((e) => e.id === eventId)
  // 게임이 끝났거나 조건(when)이 맞지 않으면 일어나지 않는다. 조건이 안 맞아 넘어간 사건은 나중에 조건이 맞으면 일어날 수 있다
  if (!event || s.ending || s.fired.includes(eventId) || !allowed(s, event.when)) return
  s.fired.push(eventId)
  applyEffects(s, script, event.effects, later)
  // 이 사건 뒤에 오는 사건: 기다릴 시간이 없으면 바로, 있으면 부르는 쪽 타이머로
  for (const next of script.events) {
    const t = next.trigger
    if (t.type !== 'afterEvent' || t.eventId !== eventId) continue
    if (t.delaySec) later.push({ eventId: next.id, delaySec: t.delaySec })
    else fire(s, script, next.id, later)
  }
}

function applyEffects(s: StoryState, script: DayScript, effects: Effect[], later: Later) {
  for (const fx of effects) {
    switch (fx.type) {
      case 'message':
        s.messages.push(fx.message)
        break
      case 'evidence':
        if (s.evidence.includes(fx.cardId)) break
        s.evidence.push(fx.cardId)
        emit(s, script, { type: 'evidenceCollected', cardId: fx.cardId }, later)
        break
      case 'suspicion': {
        const before = s.suspicion
        s.suspicion = Math.min(SUSPICION.max, Math.max(0, before + fx.delta))
        s.maxSuspicion = Math.max(s.maxSuspicion, s.suspicion)
        // 경계심이 끝까지 찬 순간을 알린다. 대본의 잠적 사건이 이 신호를 기다린다
        if (before < SUSPICION.max && s.suspicion >= SUSPICION.max) {
          emit(s, script, { type: 'interact', objectId: SUSPICION_MAX_SIGNAL }, later)
          if (s.ending) return
        }
        break
      }
      case 'flag':
        s.flags[fx.key] = fx.value
        break
      case 'choice':
        s.choice = { prompt: fx.prompt, choices: fx.choices }
        break
      case 'scene':
        s.scene = fx.sceneId
        break
      case 'webcam':
        s.webcamOn = fx.on
        break
      case 'goal':
        s.goal = fx.text
        break
      case 'monologue':
        s.said.push(...fx.lines)
        break
      case 'dateCard':
        s.dateCard = fx.text
        break
      case 'night':
        s.night = fx.on
        break
      case 'ending':
        s.ending =
          fx.ending ??
          decideEnding(
            endingInput(
              s.flags,
              s.solved,
              script.sentences.map((sentence) => sentence.id),
            ),
          )
        // 끝난 뒤의 효과는 실행하지 않는다
        return
      case 'laptop':
        s.laptop = fx.screen
        s.laptopLog.push(fx.screen)
        break
      case 'dayEnd':
        s.dayOver = true
        break
      case 'bankOpen':
        if (s.bank.accounts.some((a) => a.id === fx.account.id)) break
        s.bank.accounts.push({ ...fx.account, day: script.info, time: fx.time ?? fx.notice?.time })
        if (fx.notice) s.messages.push(fx.notice)
        checkBalances(s, script, later)
        break
      case 'bankEntry':
        if (s.bank.entries.some((e) => e.id === fx.entry.id)) break
        s.bank.entries.push({ ...fx.entry, day: script.info, by: 'script' })
        if (fx.notice) s.messages.push(fx.notice)
        checkBalances(s, script, later)
        break
    }
  }
}

/** 장부가 바뀐 뒤, 잔액 조건(balance 트리거)이 맞게 된 사건을 실행한다. 없는 계좌는 조건을 보지 않는다 */
function checkBalances(s: StoryState, script: DayScript, later: Later) {
  for (const e of script.events) {
    const t = e.trigger
    if (t.type !== 'balance' || s.fired.includes(e.id)) continue
    if (!s.bank.accounts.some((a) => a.id === t.accountId)) continue
    const balance = balanceOf(s.bank, t.accountId)
    if (t.atMost !== undefined && balance > t.atMost) continue
    if (t.atLeast !== undefined && balance < t.atLeast) continue
    fire(s, script, e.id, later)
  }
}
