import { useEffect, useRef, useState } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'
import { VideoCall } from './VideoCall'
import styles from './VideoInterview.module.css'
import {
  fillName,
  INTERVIEW_GLITCH_END,
  INTERVIEW_SEC,
  INTERVIEW_STOPS,
  stopAt,
  type AnswerStop,
} from './videoScript'

interface Props {
  /** 플레이어가 입력한 이름. 대답의 {name}을 바꾼다 */
  playerName: string
  /** 면접관 영상. 없거나 재생하지 못하면 정지 화면과 타이머로 진행한다 */
  videoSrc?: string
  /** 대답을 기다리는 동안 돌리는, 면접관이 듣는 모습 */
  listenSrc?: string
  /** 플레이어가 대답을 골라야 넘어가는 자리 */
  stops?: readonly AnswerStop[]
  /** 면접 길이(초). 영상이 없을 때 여기서 끝난다 */
  durationSec?: number
  /** 영상의 글리치가 지나간 직후 한 번 부른다 */
  onGlitch?: () => void
  /** 면접이 끝났을 때 한 번 부른다. 다음 장면으로 넘긴다 */
  onEnd: () => void
}

/**
 * 1일차 장면 5. 보안 화상면접 앱의 면접 화면.
 * 면접관의 말이 끝나는 자리마다 영상을 멈추고, 플레이어가 대답을 골라야 다음으로 넘어간다.
 * 기다리는 동안에는 면접관이 듣는 모습을 보여 준다: 정면을 보는 멈춘 화면과 고개를 끄덕이는 움직임을 불규칙하게 섞는다.
 * 대답하면 화면이 잠깐 끊겼다가(검은 실루엣 화면) 다음 말로 이어진다.
 * 면접관의 말은 영상의 소리로만 들린다. 대사창(자막)은 띄우지 않는다.
 */
export function VideoInterview({
  playerName,
  videoSrc,
  listenSrc,
  stops = INTERVIEW_STOPS,
  durationSec = INTERVIEW_SEC,
  onGlitch,
  onEnd,
}: Props) {
  const [sec, setSec] = useState(0)
  const [answered, setAnswered] = useState<string[]>([])
  const [finished, setFinished] = useState(false)
  // 영상을 재생하지 못하는 브라우저(코덱이 없는 테스트용 브라우저 등)에서는 타이머로 시간을 흘린다
  const [failed, setFailed] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const listen = useRef<HTMLVideoElement>(null)
  // 설정 창에서 소리를 끄면 면접관의 목소리도 끈다(#218)
  const muted = useSettingsStore((s) => s.muted)
  /** 대답한 뒤 화면이 끊겨 있는 자리. 그동안은 시간이 흐르지 않는다 */
  const [dropping, setDropping] = useState<AnswerStop | null>(null)
  const playing = Boolean(videoSrc) && !failed
  // 영상이면 영상이 끝났을 때, 타이머면 면접 길이만큼 흘렀을 때 끝난다
  const ended = finished || (!playing && sec >= durationSec)
  const waiting = ended || dropping ? undefined : stopAt(stops, sec, answered)

  const onEndRef = useRef(onEnd)
  useEffect(() => {
    onEndRef.current = onEnd
  })
  useEffect(() => {
    if (ended) onEndRef.current()
  }, [ended])

  const onGlitchRef = useRef(onGlitch)
  useEffect(() => {
    onGlitchRef.current = onGlitch
  })
  const glitched = sec >= INTERVIEW_GLITCH_END
  useEffect(() => {
    if (glitched) onGlitchRef.current?.()
  }, [glitched])

  // 영상의 시각을 프레임마다 읽는다. timeupdate는 0.25초에 한 번이라 멈출 자리를 지나쳐 플레이어 칸이 잠깐 보인다
  useEffect(() => {
    if (!playing || waiting || dropping || ended) return
    let frame = requestAnimationFrame(function read() {
      if (video.current) setSec(video.current.currentTime)
      frame = requestAnimationFrame(read)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, waiting, dropping, ended])

  // 영상이 없으면 타이머로 시간을 흘린다. 대답을 기다리는 동안에는 멈춘다
  useEffect(() => {
    if (playing || waiting || dropping || ended) return
    const timer = setInterval(() => setSec((now) => now + 0.25), 250)
    return () => clearInterval(timer)
  }, [playing, waiting, dropping, ended])

  // 대답할 자리에 오면 영상을 멈춘다
  useEffect(() => {
    if (waiting) video.current?.pause()
  }, [waiting])

  // 기다리는 동안 듣는 모습: 정면을 보는 첫 장면에 멈춰 있다가 고개를 끄덕이는 움직임을 한 번 틀기를 되풀이한다.
  // 멈춰 있는 시간과 움직이는 빠르기를 매번 달리해서 같은 영상이 도는 티가 덜 나게 한다
  const listening = Boolean(waiting)
  useEffect(() => {
    const clip = listen.current
    if (!listening || !clip) return
    let timer = 0
    const rest = () => {
      clip.pause()
      clip.currentTime = 0
      timer = window.setTimeout(
        () => {
          clip.playbackRate = 0.85 + Math.random() * 0.3
          void clip.play().catch(() => {})
        },
        600 + Math.random() * 2600,
      )
    }
    clip.addEventListener('ended', rest)
    rest()
    return () => {
      clearTimeout(timer)
      clip.removeEventListener('ended', rest)
      clip.pause()
    }
  }, [listening])

  // 대답하면 화면이 잠깐 끊긴다. 영상의 검은 실루엣 화면에 멈춰 두었다가 다음 말부터 이어 간다
  const answer = (stop: AnswerStop) => {
    setAnswered((ids) => [...ids, stop.id])
    setDropping(stop)
    if (video.current && stop.drop) video.current.currentTime = stop.drop.from
  }
  useEffect(() => {
    if (!dropping) return
    const timer = setTimeout(
      () => {
        setSec(dropping.resume)
        setDropping(null)
        if (video.current) {
          video.current.currentTime = dropping.resume
          void video.current.play().catch(() => setFailed(true))
        }
      },
      (dropping.drop?.sec ?? 0) * 1000,
    )
    return () => clearTimeout(timer)
  }, [dropping])

  return (
    <VideoCall
      title="보안 화상면접 · 모레온 1차 면접"
      remoteName="모레온 인사팀"
      recording
      remote={
        playing ? (
          <>
            <video
              ref={video}
              className={styles.video}
              src={videoSrc}
              autoPlay
              playsInline
              muted={muted}
              onEnded={() => setFinished(true)}
              onError={() => setFailed(true)}
            />
            {listenSrc && (
              <video
                ref={listen}
                className={styles.video}
                src={listenSrc}
                hidden={!waiting}
                preload="auto"
                muted
                playsInline
              />
            )}
          </>
        ) : undefined
      }
      overlay={
        waiting && (
          <div className={styles.answers} role="group" aria-label="대답 고르기">
            {waiting.choices.map((choice, i) => (
              <button
                key={choice}
                id={`btn_interview_answer_${i + 1}`}
                type="button"
                className={styles.answer}
                onClick={() => answer(waiting)}
              >
                {fillName(choice, playerName)}
              </button>
            ))}
          </div>
        )
      }
    />
  )
}
