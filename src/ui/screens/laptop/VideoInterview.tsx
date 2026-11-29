import { useEffect, useRef, useState } from 'react'
import { VideoCall } from './VideoCall'
import styles from './VideoInterview.module.css'
import {
  fillName,
  INTERVIEW_LINES,
  INTERVIEW_SEC,
  INTERVIEW_STOPS,
  lineAt,
  stopAt,
  type AnswerStop,
  type TimedLine,
} from './videoScript'

interface Props {
  /** 플레이어가 입력한 이름. 자막과 대답의 {name}을 바꾼다 */
  playerName: string
  /** 면접관 영상. 없거나 재생하지 못하면 정지 화면과 타이머로 진행한다 */
  videoSrc?: string
  /** 대답을 기다리는 동안 돌리는, 면접관이 듣는 모습 */
  listenSrc?: string
  /** 자막. 기본값은 영상에 나오는 면접관 대사 */
  lines?: readonly TimedLine[]
  /** 플레이어가 대답을 골라야 넘어가는 자리 */
  stops?: readonly AnswerStop[]
  /** 면접 길이(초). 영상이 없을 때 여기서 끝난다 */
  durationSec?: number
  /** 면접이 끝났을 때 한 번 부른다. 다음 장면으로 넘긴다 */
  onEnd: () => void
}

/**
 * 1일차 장면 5. 보안 화상면접 앱의 면접 화면.
 * 면접관의 말이 끝나는 자리마다 영상을 멈추고, 플레이어가 대답을 골라야 다음으로 넘어간다.
 * 고르는 동안에는 면접관이 듣는 모습을 돌린다.
 */
export function VideoInterview({
  playerName,
  videoSrc,
  listenSrc,
  lines = INTERVIEW_LINES,
  stops = INTERVIEW_STOPS,
  durationSec = INTERVIEW_SEC,
  onEnd,
}: Props) {
  const [sec, setSec] = useState(0)
  const [answered, setAnswered] = useState<string[]>([])
  const [finished, setFinished] = useState(false)
  // 영상을 재생하지 못하는 브라우저(코덱이 없는 테스트용 브라우저 등)에서는 타이머로 시간을 흘린다
  const [failed, setFailed] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const playing = Boolean(videoSrc) && !failed
  // 영상이면 영상이 끝났을 때, 타이머면 면접 길이만큼 흘렀을 때 끝난다
  const ended = finished || (!playing && sec >= durationSec)
  const waiting = ended ? undefined : stopAt(stops, sec, answered)

  const onEndRef = useRef(onEnd)
  useEffect(() => {
    onEndRef.current = onEnd
  })
  useEffect(() => {
    if (ended) onEndRef.current()
  }, [ended])

  // 영상의 시각을 프레임마다 읽는다. timeupdate는 0.25초에 한 번이라 멈출 자리를 지나쳐 플레이어 칸이 잠깐 보인다
  useEffect(() => {
    if (!playing || waiting || ended) return
    let frame = requestAnimationFrame(function read() {
      if (video.current) setSec(video.current.currentTime)
      frame = requestAnimationFrame(read)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, waiting, ended])

  // 영상이 없으면 타이머로 시간을 흘린다. 대답을 기다리는 동안에는 멈춘다
  useEffect(() => {
    if (playing || waiting || ended) return
    const timer = setInterval(() => setSec((now) => now + 0.25), 250)
    return () => clearInterval(timer)
  }, [playing, waiting, ended])

  // 대답할 자리에 오면 영상을 멈추고, 대답하면 플레이어 칸 구간을 건너뛰어 이어 간다
  useEffect(() => {
    if (waiting) video.current?.pause()
  }, [waiting])
  const answer = (stop: AnswerStop) => {
    setAnswered((ids) => [...ids, stop.id])
    setSec(stop.resume)
    if (video.current) {
      video.current.currentTime = stop.resume
      void video.current.play().catch(() => setFailed(true))
    }
  }

  const line = waiting ? undefined : lineAt(lines, sec)

  return (
    <VideoCall
      title="보안 화상면접 · 모레온 1차 면접"
      remoteName="모레온 인사팀"
      recording
      caption={line && fillName(line.text, playerName)}
      remote={
        playing ? (
          <>
            <video
              ref={video}
              className={styles.video}
              src={videoSrc}
              autoPlay
              playsInline
              onEnded={() => setFinished(true)}
              onError={() => setFailed(true)}
            />
            {listenSrc && (
              <video
                className={styles.video}
                src={listenSrc}
                hidden={!waiting}
                autoPlay
                loop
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
