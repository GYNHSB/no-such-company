import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MiniGameProps } from '@/minigames/contract'
import { useMonologueStore } from '@/stores/monologueStore'
import { ChoiceMenu } from '@/ui/screens/common/ChoiceMenu'
import { caught, fly, nearEar, spawn, type Mosquito } from './flight'
import styles from './MosquitoHunt.module.css'
import { clap, startBuzz } from './sounds'

/**
 * 손 사진 여섯 장. 모두 1600 x 1600 같은 화면이고, 두 손이 만나는 자리가 가운데 세로선이라 겹치면 딱 맞물린다.
 * 날아오는 왼손·오른손 → 맞닿기 직전 → 맞붙은 박수 → 펼친 손바닥(모기 있음 / 빈손)
 */
const image = (name: string) => `${import.meta.env.BASE_URL}images/${name}.webp`
const HANDS = {
  left: image('hand_left_raise_day'),
  right: image('hand_right_raise_day'),
  ready: image('hand_both_clapready_day'),
  clap: image('hand_both_clap_day'),
  caught: image('hand_both_palmsmosquito_day'),
  empty: image('hand_both_palms_day'),
}
/** 양손이 날아오다가 맞닿기 직전 모습으로 바뀌기까지(ms) */
const READY_MS = 55
/** 손바닥이 양쪽에서 날아와 맞닿기까지(ms). 아주 빠르게 친다 */
const CLAP_MS = 90
/** 맞닿은 채 머무는 시간(ms). 이 뒤에 잡았을지 고른다 */
const HOLD_MS = 300
/** 손바닥을 펴서 결과를 보여 주는 시간(ms) */
const REVEAL_MS = 1800
/** 귀 옆에 이만큼 가까워지면 화면이 흔들린다(0~1) */
const EAR_SHAKE = 0.6

type Phase = 'hunt' | 'clap' | 'guess' | 'reveal'
/** 손뼉을 치는 동안의 손 모양: 양쪽에서 날아옴 → 맞닿기 직전 → 맞붙음 */
type ClapStep = 'in' | 'ready' | 'pressed'

const GUESSES = [
  { id: 'caught', label: '잡았을까?' },
  { id: 'missed', label: '놓쳤을까?' },
]

/** 결과를 보고 하는 혼잣말. 맞혔는지(guessed)에 따라 앞말이 달라진다 */
function resultLine(hit: boolean, guessed: boolean) {
  if (hit) return guessed ? '역시, 잡았다!' : '어? 잡았다!'
  return guessed ? '역시… 놓쳤다. 손바닥만 얼얼하다.' : '놓쳤다… 손바닥만 얼얼하다.'
}

/** 화면 전체(3D 방)를 잠깐 흔든다. 귀 옆에서 애앵거릴 때 */
function shakeRoom() {
  // shortcut: 방 화면을 클래스 이름으로 찾는다. 본편에 붙일 때는 GameCanvas에서 흔들기를 받는다.
  document
    .querySelector('.game-canvas')
    ?.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: 'translate(-4px, 2px)' },
        { transform: 'translate(4px, -2px)' },
        { transform: 'translate(-2px, -1px)' },
        { transform: 'translate(0, 0)' },
      ],
      { duration: 260, easing: 'ease-out' },
    )
}

/**
 * 밤에 창문을 열면 들어온 모기를 손바닥으로 잡는 미니게임.
 * 모기는 지그재그로 날다가 가끔 멈춘다(멈췄을 때가 기회). 클릭한 자리로 양손이 아주 빠르게 날아와 짝! 맞부딪힌다.
 * 맞닿은 순간 모기가 그 자리에 있어야 잡히므로, 모기가 갈 곳을 미리 쳐야 한다.
 * 잡았을지 고르면 손바닥을 펴서 보여 준다. 잡으면 손바닥 위에 모기, 놓치면 빨개진 빈 손바닥만 남고 모기는 다시 난다.
 * Esc를 누르면 포기한다. 방 시점은 그대로 마우스를 따라 움직인다.
 */
export default function MosquitoHunt({ onExit }: MiniGameProps) {
  const [phase, setPhase] = useState<Phase>('hunt')
  /** 손바닥이 맞닿는 자리(px) */
  const [hitAt, setHitAt] = useState({ x: 0, y: 0 })
  const [hit, setHit] = useState(false)
  const [clapStep, setClapStep] = useState<ClapStep>('in')
  const mosquito = useRef<Mosquito>(spawn())

  // 손 사진을 미리 받아 둔다. 처음 칠 때 사진이 늦게 떠서 손이 비어 보이지 않게
  useEffect(() => {
    for (const src of Object.values(HANDS)) new Image().src = src
  }, [])
  const bug = useRef<HTMLDivElement>(null)
  /** 매 프레임 도는 코드가 읽는 지금 단계 */
  const phaseRef = useRef<Phase>('hunt')
  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  // 모기를 날리고, 귀 옆에 오면 소리를 키우고 화면을 흔든다
  useEffect(() => {
    const buzz = startBuzz()
    let frame = 0
    let last = performance.now()
    let shakeReady = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const m = (mosquito.current = fly(mosquito.current, dt))
      const el = bug.current
      if (el) {
        el.style.left = `${m.x * 100}%`
        el.style.top = `${m.y * 100}%`
        // 머리(그림의 위쪽)가 나는 방향을 보게 돌린다. 멈춰 있으면 마지막 방향을 그대로 둔다
        if (m.pause <= 0) el.style.rotate = `${Math.atan2(m.vy, m.vx) + Math.PI / 2}rad`
      }
      const ear = nearEar(m)
      const flying = phaseRef.current === 'hunt' && m.pause <= 0
      buzz.level(flying ? 0.025 + 0.12 * ear : 0)
      if (flying && ear > EAR_SHAKE && now > shakeReady) {
        shakeRoom()
        shakeReady = now + 1200
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      buzz.stop()
    }
  }, [])

  // Esc를 누르면 포기한다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      useMonologueStore.getState().say('에잇, 그냥 두자…')
      onExit({ cleared: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit])

  const swat = (e: React.PointerEvent) => {
    if (phase !== 'hunt') return
    const at = { x: e.clientX, y: e.clientY }
    setHitAt(at)
    setPhase('clap')
    setClapStep('in')
    setTimeout(() => setClapStep('ready'), READY_MS)
    // 손바닥이 맞닿는 순간의 모기 자리로 판정한다
    setTimeout(() => {
      setClapStep('pressed')
      clap()
      setHit(caught(at, mosquito.current, { width: innerWidth, height: innerHeight }))
      setTimeout(() => setPhase('guess'), HOLD_MS)
    }, CLAP_MS)
  }

  const guess = (id: string) => {
    // 아직 남은 시작 대사 뒤에 밀리지 않게, 결과 대사를 바로 띄운다
    useMonologueStore.setState({ queue: [] })
    useMonologueStore.getState().say(resultLine(hit, (id === 'caught') === hit))
    setPhase('reveal')
    setTimeout(() => {
      if (hit) onExit({ cleared: true })
      else {
        // 놓친 모기는 손바닥 사이로 빠져나가 다시 난다
        mosquito.current = { ...mosquito.current, pause: 0 }
        setPhase('hunt')
      }
    }, REVEAL_MS)
  }

  /** 손 사진 한 장. 사진 안의 손이 맞닿는 자리가 친 자리에 오게 놓는다 */
  const hand = (src: string, className = '') => (
    <div className={`${styles.hand} ${className}`} style={{ backgroundImage: `url(${src})` }} />
  )

  // 방 화면 칸 안에 그려야 혼잣말·안내(StoryLayer)가 이 위에 보인다. 칸이 없으면(본편 밖) 페이지에 그린다
  return createPortal(
    <div
      className={styles.layer}
      onPointerDown={swat}
      style={{ '--x': `${hitAt.x}px`, '--y': `${hitAt.y}px` } as React.CSSProperties}
    >
      <div ref={bug} className={styles.bug} hidden={phase !== 'hunt'} aria-hidden="true">
        <MosquitoArt />
      </div>

      {phase !== 'hunt' && (
        <div className={styles.hands} aria-hidden="true">
          {phase === 'clap' && clapStep === 'in' && (
            <>
              {hand(HANDS.left, styles.fromLeft)}
              {hand(HANDS.right, styles.fromRight)}
            </>
          )}
          {phase === 'clap' && clapStep === 'ready' && hand(HANDS.ready)}
          {(phase === 'guess' || (phase === 'clap' && clapStep === 'pressed')) &&
            hand(HANDS.clap, styles.pressed)}
          {phase === 'reveal' && (
            <div
              className={styles.palms}
              style={{ backgroundImage: `url(${hit ? HANDS.caught : HANDS.empty})` }}
            >
              {/* 놓치면 손바닥이 빨개진다. 손 모양 그대로 칠하려고 같은 사진을 가리개로 쓴다 */}
              {!hit && (
                <span
                  className={styles.sting}
                  style={{
                    maskImage: `url(${HANDS.empty})`,
                    WebkitMaskImage: `url(${HANDS.empty})`,
                  }}
                />
              )}
            </div>
          )}
        </div>
      )}

      {phase === 'guess' && (
        <ChoiceMenu prompt="손바닥을 펴 볼까" choices={GUESSES} onChoose={guess} />
      )}

      {phase === 'hunt' && <p className={styles.help}>모기를 클릭해서 잡아요 · Esc 그만두기</p>}
    </div>,
    document.querySelector('.game-canvas') ?? document.body,
  )
}

/**
 * 위에서 내려다본 흰줄숲모기. 사진 대신 직접 그린 그림이다(라이선스 걱정이 없다).
 * 줄무늬 배, 흰 띠가 있는 긴 다리 여섯 개, 주둥이, 빠르게 떨리는 날개 두 장.
 */
function MosquitoArt() {
  return (
    <svg viewBox="-20 -20 40 40" className={styles.art}>
      <g className={styles.legs}>
        <path d="M-1.5 -2 L-9 -9 L-15 -8" />
        <path d="M1.5 -2 L9 -9 L15 -8" />
        <path d="M-1.8 0 L-11 1 L-17 6" />
        <path d="M1.8 0 L11 1 L17 6" />
        <path d="M-1.5 2 L-8 9 L-12 17" />
        <path d="M1.5 2 L8 9 L12 17" />
      </g>
      <g className={styles.legBands}>
        <path d="M-12 -8.5 L-13 -8.3 M12 -8.5 L13 -8.3 M-14 3.5 L-15 4.5 M14 3.5 L15 4.5 M-10 13 L-10.6 14.3 M10 13 L10.6 14.3" />
      </g>
      <ellipse className={`${styles.wing} ${styles.wingLeft}`} cx="-5" cy="3" rx="3" ry="8" />
      <ellipse className={`${styles.wing} ${styles.wingRight}`} cx="5" cy="3" rx="3" ry="8" />
      <line className={styles.proboscis} x1="0" y1="-7" x2="0" y2="-15" />
      <path className={styles.antenna} d="M-0.6 -6.5 L-3 -11 M0.6 -6.5 L3 -11" />
      <circle className={styles.body} cx="0" cy="-6" r="1.6" />
      <ellipse className={styles.body} cx="0" cy="-1.5" rx="2.2" ry="3" />
      <ellipse className={styles.body} cx="0" cy="7" rx="1.6" ry="6.5" />
      <path
        className={styles.stripes}
        d="M-1.5 3 H1.5 M-1.6 5.5 H1.6 M-1.6 8 H1.6 M-1.4 10.5 H1.4"
      />
      <line className={styles.stripes} x1="0" y1="-4" x2="0" y2="0.5" />
    </svg>
  )
}
