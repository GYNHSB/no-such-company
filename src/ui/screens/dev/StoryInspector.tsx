import { useEffect, useState, type ReactNode } from 'react'
import type { DayScript } from '@/data/types'
import { balanceOf, entriesOf } from '@/engine/bank'
import { hintOf } from '@/engine/hint'
import { mailAtDoor } from '@/engine/mail'
import { unlockedIn, type PhoneFeature } from '@/engine/phoneUnlock'
import { sentenceResult, type StoryState } from '@/engine/story'
import { useGameStore, type View } from '@/stores/gameStore'
import { isBrowserSite, useLaptopStore } from '@/stores/laptopStore'
import { useMonologueStore } from '@/stores/monologueStore'
import { usePhoneStore } from '@/stores/phoneStore'
import {
  browserStorage,
  clearSave,
  readSave,
  resumeFrom,
  SAVE_KEY,
  type SaveData,
} from '@/stores/saveGame'
import { feedbackConnected, feedbackOn, useFeedbackStore } from '@/stores/feedbackStore'
import { useStoryLog } from '@/stores/storyLog'
import { nextDayOf, useStoryStore } from '@/stores/storyStore'
import { DataTree } from './DataTree'
import { balanceRange, meaning } from './describe'
import { skipToDay } from './devActions'
import { ScriptTimeline } from './ScriptTimeline'
import styles from './StoryInspector.module.css'

/** 패널을 여닫는 키. 숫자 1 왼쪽의 ` 키다 */
const TOGGLE_KEY = { code: 'Backquote', label: '`' }
/** 열어 둔 채로 새로 고쳐도 열려 있게 브라우저에 적어 둔다 */
const REMEMBER = 'story-inspector-open'

/** 패널의 탭. state: 지금 엔진과 스토어에 든 값, script: 대본에 적힌 사건의 순서 */
type Tab = 'state' | 'script'

const VIEW_LABELS: Record<View, string> = {
  room: '방 (걸어 다니는 중)',
  seat: '의자에 앉음',
  laptop: '노트북 화면',
  phone: '휴대폰',
  bed: '침대에 누움',
  mail: '우편물을 집어 듦',
}

const FEATURE_LABELS: Record<PhoneFeature, string> = {
  blabla: '블라블라 앱',
  remote_admin: '원격 관리 페이지',
}

const RESULT_LABELS = { solved: '맞춤', wrong: '틀림', locked: '오늘은 잠김' }

/** 저장된 데이터의 맨 위 항목마다 옆에 붙이는 설명 */
const SAVE_NOTES: Record<string, string> = {
  version: '저장한 모양의 번호. 다르면 이 저장은 버려요',
  name: '입력한 이름',
  story: '엔진의 상태, 진행하던 날, 살펴본 횟수',
  phone: '휴대폰만 아는 것: 받은 날, 읽음, 통화 기록',
  room: '방의 상태: 휴대폰을 집었는지, 펼쳐 본 우편물, 불',
  laptop: '노트북: 열린 탭과 뜬 화면',
  monologue: '나오던 혼잣말과 기다리던 줄',
}

const yes = (value: boolean) => (value ? '예' : '아니오')

/** 저장된 글(JSON)을 값으로 바꾼다. 없거나 깨져 있으면 null */
function parsed(text: string | null): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : null
  } catch {
    return null
  }
}

/** 엔진이 다음에 기다리는 것. 아직 실행하지 않은 사건 가운데 지금 일어날 수 있는 것만 고른다 */
function waiting(story: StoryState, script: DayScript) {
  const list: { id: string; need: string; hint: string }[] = []
  for (const event of script.events) {
    if (story.fired.includes(event.id)) continue
    const t = event.trigger
    if (t.type === 'interact') {
      if (t.after && !story.fired.includes(t.after)) continue
      // 여러 개를 적은 사건은 그 가운데 하나만 와도 된다. 하나씩 따로 보여 준다
      for (const objectId of [t.objectId].flat()) {
        list.push({ id: event.id, need: objectId, hint: meaning(objectId) })
      }
    } else if (t.type === 'afterEvent') {
      if (!story.fired.includes(t.eventId)) continue
      list.push({ id: event.id, need: `${t.delaySec ?? 0}초 뒤 저절로`, hint: '기다리면 일어난다' })
    } else if (t.type === 'evidenceCollected') {
      list.push({ id: event.id, need: `증거 ${t.cardId} 획득`, hint: '그 증거를 얻으면 일어난다' })
    } else if (t.type === 'balance') {
      list.push({
        id: event.id,
        need: `계좌 ${t.accountId} 잔액 ${balanceRange(t)}`,
        hint: '잔액이 그렇게 되면 일어난다',
      })
    } else if (t.type === 'sentenceSolved') {
      list.push({
        id: event.id,
        need: `문장 ${t.sentenceId} 맞춤`,
        hint: '메모 앱에서 맞추면 일어난다',
      })
    }
  }
  return list
}

function Section({
  title,
  about,
  children,
}: {
  title: string
  about: string
  children: ReactNode
}) {
  return (
    <details className={styles.section} open>
      <summary>{title}</summary>
      <p className={styles.about}>{about}</p>
      {children}
    </details>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** 값이 여럿일 때 한 줄에 하나씩. 없으면 "없음" */
function List({ items }: { items: ReactNode[] }) {
  if (items.length === 0) return <span className={styles.none}>없음</span>
  return (
    <ul className={styles.list}>
      {items.map((item, i) => (
        // 순서가 바뀌지 않는 목록이라 자리 번호를 key로 쓴다
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

/**
 * 개발 모드에서만 보이는 "엔진 보기" 패널. 게임을 하면서 안에서 무슨 일이 일어나는지 보여 준다.
 * - 방금 엔진에 알린 일과, 그 결과 실행된 대본의 사건
 * - 엔진이 지금 기다리는 것(다음에 무엇을 하면 진행되는지)
 * - 엔진과 각 스토어에 저장된 값
 * 값은 보기만 한다. "시험해 보기"의 버튼만 진행을 건너뛰거나 값을 넣는다(devActions.ts).
 * 배포판에는 들어가지 않는다(GameCanvas가 개발 모드에서만 불러온다).
 */
export default function StoryInspector() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER) === '1'
    } catch {
      return false
    }
  })
  const [tab, setTab] = useState<Tab>('state')
  const story = useStoryStore((s) => s.story)
  const script = useStoryStore((s) => s.script)
  const days = useStoryStore((s) => s.days)
  const examined = useStoryStore((s) => s.examined)
  const nextDay = nextDayOf({ days, script })
  const entries = useStoryLog((s) => s.entries)
  const feedback = useFeedbackStore()
  // 브라우저에 저장된 것. 저장은 값이 바뀐 조금 뒤에 적히므로, 그릴 때마다 잠깐 뒤에 다시 읽어 온다.
  // 저장된 글이 그대로면 상태를 바꾸지 않아서 되풀이되지 않는다.
  // text는 저장된 글 그대로, save는 그 가운데 지금의 게임에서 이어할 수 있는 것(맞지 않으면 null)
  const [saved, setSaved] = useState<{ text: string | null; save: SaveData | null }>({
    text: null,
    save: null,
  })
  useEffect(() => {
    const id = setTimeout(() => {
      const text = browserStorage()?.getItem(SAVE_KEY) ?? null
      setSaved((prev) => (prev.text === text ? prev : { text, save: readSave() }))
    }, 50)
    return () => clearTimeout(id)
  })
  const { text: savedText, save } = saved
  /** 저장된 글을 값으로 바꾼 것. 글이 깨져 있으면 null */
  const savedData = parsed(savedText)
  const game = useGameStore()
  const phone = usePhoneStore()
  const laptop = useLaptopStore()
  const lines = useMonologueStore((s) => s.queue)

  useEffect(() => {
    try {
      localStorage.setItem(REMEMBER, open ? '1' : '0')
    } catch {
      // 적어 두지 못해도 패널은 그대로 쓴다
    }
  }, [open])

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      // 글을 쓰는 칸에서 누른 것은 여닫지 않는다
      if (e.target instanceof Element && e.target.closest('input, textarea')) return
      if (e.code === TOGGLE_KEY.code && !e.repeat) setOpen((value) => !value)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  if (!open) {
    return (
      <button type="button" className={styles.toggle} onClick={() => setOpen(true)}>
        엔진 보기 <kbd>{TOGGLE_KEY.label}</kbd>
      </button>
    )
  }

  const cardTitle = (id: string) => script.evidence.find((card) => card.id === id)?.title
  const next = waiting(story, script)

  return (
    <aside className={styles.panel} aria-label="엔진 보기 (개발 모드)">
      <header className={styles.head}>
        <strong>엔진 보기</strong>
        <span>개발 모드에서만 보여요</span>
        <button type="button" onClick={() => setOpen(false)}>
          닫기 <kbd>{TOGGLE_KEY.label}</kbd>
        </button>
        <nav className={styles.tabs} aria-label="볼 것 고르기">
          <button type="button" aria-pressed={tab === 'state'} onClick={() => setTab('state')}>
            지금 상태
          </button>
          <button type="button" aria-pressed={tab === 'script'} onClick={() => setTab('script')}>
            대본 순서
          </button>
        </nav>
      </header>

      {tab === 'script' ? (
        <ScriptTimeline story={story} days={days} today={script.info.day} />
      ) : (
        <>
          <Section
            title="시험해 보기"
            about="진행을 건너뛰거나 값을 넣어 봐요. 건너뛰면 앞날은 엔진이 끝까지 저절로 진행한 것으로 치고(선택지는 둘째 것, 빈칸 문장은 맞추지 않음), 그 날의 날짜 카드부터 시작해요."
          >
            <div className={styles.days} role="group" aria-label="그 날의 처음으로 건너뛰기">
              {days.map((day, index) => (
                <button
                  key={day.info.day}
                  type="button"
                  aria-pressed={day.info.day === script.info.day}
                  onClick={() => skipToDay(index)}
                >
                  {day.info.day}일차로
                </button>
              ))}
            </div>
          </Section>

          <Section
            title="브라우저에 저장된 진행"
            about={`브라우저의 localStorage에 ${SAVE_KEY}라는 이름으로 들어 있어요. 본편에서 진행이 바뀔 때마다 적히고, 시작 화면의 "이어하기"가 이것을 읽어요. 브라우저와 주소(예: localhost:5201)마다 따로예요.`}
          >
            <dl>
              <Row label="상태">
                {save
                  ? `${save.story.day}일차 · 실행한 사건 ${save.story.state.fired.length}개 · 이름 ${save.name}`
                  : savedText
                    ? '저장은 있지만 지금의 게임과 맞지 않아요(대본이나 엔진이 바뀜). 이어하기에 쓰지 않아요.'
                    : '없음'}
              </Row>
              <Row label="크기">
                {savedText ? `${savedText.length.toLocaleString('ko-KR')}자` : '-'}
              </Row>
            </dl>
            <div className={styles.days}>
              <button type="button" disabled={!save} onClick={() => save && resumeFrom(save)}>
                저장된 데로 되돌리기
              </button>
              <button
                type="button"
                disabled={!savedText}
                onClick={() => {
                  clearSave()
                  setSaved({ text: null, save: null })
                }}
              >
                저장 지우기
              </button>
            </div>
            {/* 저장된 것을 그대로 펼쳐 본다. 지금의 게임과 맞지 않는 저장도 무엇이 들었는지는 볼 수 있다 */}
            {savedData !== null && <DataTree value={savedData} notes={SAVE_NOTES} />}
          </Section>

          <Section
            title={`피드백 (${feedback.responses.length})`}
            about="하루가 끝나 침대에 누우면 뜨는 하루 정리의 평가하기, 그리고 엔딩의 결과 카드에서 묻는 피드백이에요. 답에는 플레이 데이터가 붙고 이름은 붙지 않아요. 아래 단추로 카드를 바로 띄워 볼 수 있어요."
          >
            <dl>
              <Row label="보낼 곳">
                {feedbackConnected()
                  ? '연결됨'
                  : '아직 연결되지 않음. 답은 이 브라우저에만 남아요(src/stores/feedbackStore.ts의 FEEDBACK_DESTINATION).'}
              </Row>
              <Row label="배포판에서 묻는지">
                {feedbackOn() && feedbackConnected() ? '예' : '아니오(보낼 곳이 연결돼야 물어요)'}
              </Row>
              <Row label="이번 플레이에서 물은 것">
                <List items={feedback.asked} />
              </Row>
            </dl>
            <div className={styles.days}>
              <button type="button" onClick={() => feedback.setPreview('day')}>
                하루 정리 카드 띄워 보기
              </button>
              <button type="button" onClick={() => feedback.setPreview('ending')}>
                엔딩 카드 띄워 보기
              </button>
              <button
                type="button"
                disabled={feedback.responses.length === 0}
                onClick={feedback.clear}
              >
                보관한 답 지우기
              </button>
            </div>
            {feedback.responses.length > 0 && (
              <DataTree
                value={Object.fromEntries(
                  [...feedback.responses]
                    .reverse()
                    .map((r) => [
                      `${r.kind === 'day' ? `${r.play.day}일차` : '엔딩'} ${r.at.slice(11, 19)}`,
                      r,
                    ]),
                )}
              />
            )}
          </Section>

          <Section
            title={`방금 일어난 일 (${entries.length})`}
            about="내가 한 일이 엔진에 전달됐는지 여기서 봐요. 새 것이 위에 와요."
          >
            {entries.length === 0 ? (
              <p className={styles.none}>아직 엔진에 알린 일이 없어요.</p>
            ) : (
              <ol className={styles.log}>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <time>{entry.at}</time>
                    <code>{entry.what}</code>
                    {entry.fired.length > 0 ? (
                      <span className={styles.hit}>→ 사건 실행: {entry.fired.join(', ')}</span>
                    ) : (
                      <span className={styles.miss}>
                        → 받는 사건 없음 (대본에 없거나 아직 차례가 아니에요)
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <Section
            title={`엔진이 기다리는 것 (${next.length})`}
            about="아래 가운데 하나가 일어나면 대본의 다음 사건이 실행돼요."
          >
            <List
              items={next.map((item) => (
                <>
                  <code>{item.need}</code> <span className={styles.hint}>{item.hint}</span>
                  <span className={styles.hint}> → 사건 {item.id}</span>
                </>
              ))}
            />
          </Section>

          <Section
            title="엔진이 기억하는 것"
            about="대본을 진행하면서 쌓인 값이에요(storyStore의 story). 엔딩도 이 값으로 정해요."
          >
            <dl>
              <Row label="날">
                {story.day}일차 (대본: {script.info.title}) · 전체 {days.length}일 치 대본
                {story.day !== script.info.day ? ` · ${script.info.day}일차로 넘어가는 중` : ''}
              </Row>
              <Row label="하루가 끝남">
                {story.dayOver
                  ? nextDay
                    ? `예. 침대에 누우면 ${nextDay.info.day}일차로 넘어가요`
                    : '예. 다음 날 대본이 없어 여기서 멈춰요'
                  : '아니오'}
              </Row>
              <Row label="힌트">
                {hintOf(story, script) ?? <span className={styles.none}>지금은 없음</span>}
                <br />
                <span className={styles.hint}>
                  사건이 40초 동안 실행되지 않으면 이 글이 오른쪽 위 안내 자리에 알림으로 와요.
                </span>
              </Row>
              <Row label="화면 위 안내">
                {story.goal ?? <span className={styles.none}>없음</span>}
              </Row>
              <Row label="경계심">{story.suspicion} / 100</Row>
              <Row label={`실행한 사건 (${story.fired.length})`}>
                <List
                  items={story.fired.map((id) => (
                    <code key={id}>{id}</code>
                  ))}
                />
              </Row>
              <Row label={`얻은 증거 (${story.evidence.length})`}>
                <List
                  items={story.evidence.map((id) => (
                    <>
                      <code>{id}</code> {cardTitle(id)}
                    </>
                  ))}
                />
              </Row>
              <Row label="빈칸 문장">
                <List
                  items={script.sentences.map((sentence) => {
                    const result = sentenceResult(story, sentence.id)
                    return (
                      <>
                        <code>{sentence.id}</code>{' '}
                        {result ? RESULT_LABELS[result] : '아직 안 맞춰 봄'}
                        {story.wrong[sentence.id]
                          ? ` (연달아 ${story.wrong[sentence.id]}번 틀림)`
                          : ''}
                      </>
                    )
                  })}
                />
              </Row>
              <Row label="엔딩용 기록">
                <List
                  items={Object.entries(story.flags).map(([key, value]) => (
                    <>
                      <code>{key}</code> {yes(value)}
                    </>
                  ))}
                />
              </Row>
              <Row label="웹캠 켜짐">{yes(story.webcamOn)}</Row>
              <Row label="노트북 화면">{story.laptop ?? '정해지지 않음'}</Row>
              <Row label="열린 장면">{story.scene ?? '없음'}</Row>
              <Row label="떠 있는 선택지">{story.choice?.prompt ?? '없음'}</Row>
              <Row label={`도착한 메시지 (${story.messages.length})`}>
                <List
                  items={story.messages.map((message) => (
                    <>
                      <code>{message.id}</code> {message.channel} · {message.from} {message.time}
                    </>
                  ))}
                />
              </Row>
            </dl>
          </Section>

          <Section
            title={`은행 장부 (계좌 ${story.bank.accounts.length}개)`}
            about="엔진이 갖고 있는 계좌와 거래예요(story.bank). 잔액은 저장하지 않고 거래를 더해서 계산해요."
          >
            <List
              items={story.bank.accounts.map((account) => (
                <>
                  <code>{account.id}</code> {account.label} {account.number} · 잔액{' '}
                  {balanceOf(story.bank, account.id).toLocaleString('ko-KR')}원 · {account.day.day}
                  일차
                  {account.time ? ` ${account.time}` : ''} 생김
                  <List
                    items={entriesOf(story.bank, account.id).map((entry) => (
                      <>
                        <code>{entry.id}</code> {entry.amount > 0 ? '+' : ''}
                        {entry.amount.toLocaleString('ko-KR')}원 · {entry.counterparty} ·{' '}
                        {entry.day.day}
                        일차 {entry.time} · {entry.by === 'player' ? '플레이어가 보냄' : '대본'}
                      </>
                    ))}
                  />
                </>
              ))}
            />
          </Section>

          <Section title="방과 진행 상태" about="3D 방에서 지금 무엇을 하고 있는지예요(gameStore).">
            <dl>
              <Row label="보고 있는 곳">{VIEW_LABELS[game.view]}</Row>
              <Row label="의자에 앉아 있음">{yes(game.seated)}</Row>
              <Row label="휴대폰을 집음">{yes(game.hasPhone)}</Row>
              <Row label="커서가 가리키는 물건">{game.aim ?? '없음'}</Row>
              <Row label="현관의 우편물">
                {mailAtDoor(story.messages, game.mailTaken)?.id ?? '없음'}
              </Row>
              <Row label={`펼쳐 본 우편물 (${game.mailTaken.length})`}>
                <List items={game.mailTaken} />
              </Row>
              <Row label="살펴본 물건">
                <List items={Object.entries(examined).map(([id, n]) => `${id} ${n}번`)} />
              </Row>
              <Row label="경계심">{game.suspicion}</Row>
              <Row label="웹캠 켜짐">{yes(game.webcamOn)}</Row>
              <Row label="밤">{yes(game.night)}</Row>
              <Row label="천장등 / 스탠드">
                {game.ceilingLight ? '켜짐' : '꺼짐'} / {game.deskLamp ? '켜짐' : '꺼짐'}
              </Row>
              <Row label="노트북에 뜬 화면">{game.laptopScreen}</Row>
              <Row label="입력한 이름">{game.playerName || '없음'}</Row>
            </dl>
          </Section>

          <Section
            title="노트북 브라우저"
            about="열린 탭은 플레이어가 조작하는 화면 상태예요(laptopStore). 즐겨찾기는 대본이 띄운 적 있는 사이트예요(엔진)."
          >
            <dl>
              <Row label="열린 탭">
                <List
                  items={laptop.tabs.map((tab) =>
                    tab === laptop.active ? `${tab} (앞에 있음)` : tab,
                  )}
                />
              </Row>
              <Row label="즐겨찾기">
                <List items={[...new Set(story.laptopLog)].filter(isBrowserSite)} />
              </Row>
            </dl>
          </Section>

          <Section
            title="휴대폰"
            about="휴대폰 안에 들어 있는 것이에요(phoneStore). 대본이 열어 준 것은 엔진의 기록에서 읽어요."
          >
            <dl>
              <Row label="열린 화면">
                {phone.app}
                {phone.thread ? ` (대화: ${phone.thread})` : ''}
              </Row>
              <Row label={`받은 메시지 (${phone.received.length})`}>
                <List
                  items={phone.received.map(({ message, day }) => (
                    <>
                      <code>{message.id}</code> {day.day}일차 {message.time} ·{' '}
                      {phone.readIds.includes(message.id) ? '읽음' : '안 읽음'}
                    </>
                  ))}
                />
              </Row>
              <Row label="통화 기록">{phone.calls.length}건</Row>
              <Row label="대본이 열어 준 것">
                <List items={unlockedIn(story.flags).map((feature) => FEATURE_LABELS[feature])} />
              </Row>
            </dl>
          </Section>

          <Section title="혼잣말" about="화면 아래 창에 차례로 나올 줄이에요(monologueStore).">
            <List items={lines.map((line) => line.text)} />
          </Section>
        </>
      )}
    </aside>
  )
}
