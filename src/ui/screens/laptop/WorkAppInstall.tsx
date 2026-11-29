import { useEffect, useState } from 'react'
import { Icon } from './icons'
// 면접 앱 설치 화면과 같은 모양이라 그 스타일을 그대로 쓴다
import styles from './InterviewAppInstall.module.css'

interface Props {
  /** 설치 막대가 차는 시간(ms). 연출만 하고 실제로 내려받지 않는다 */
  installMs?: number
  /** '동의하고 설치'를 눌렀을 때 (`btn_workapp_install`) */
  onInstall?: () => void
  /** 설치가 끝나고 '모레온 워크 열기'를 눌렀을 때 (`btn_workapp_open`) */
  onOpen: () => void
}

type Step = 'consent' | 'installing' | 'done'

const STEPS: { id: Step; label: string }[] = [
  { id: 'consent', label: '권한 확인' },
  { id: 'installing', label: '설치' },
  { id: 'done', label: '완료' },
]

// 설치할 때 함께 허용되는 권한. 3일차의 감시, 5일차의 원격 초기화와 마지막 증거가 여기서 시작된다
const PERMISSIONS = ['화면 공유', '카메라 사용', '마이크 사용', '파일 접근', '원격 관리']

// 설치 중에 지나가는 파일 이름. 연출용
const FILES = [
  'MoraeonWork.exe',
  'screen_share.dll',
  'media_core.dll',
  'file_sync.dll',
  'remote_admin.dll',
]

const TICK_MS = 100

/**
 * 1일차 장면 6. 최종 합격 메일의 '업무 환경 설치하기'를 누르면 나오는 설치 마법사.
 * 회사가 노트북을 보내 주는 대신, 원래 쓰던 내 노트북에 업무 프로그램(모레온 워크)을 설치하게 한다.
 */
export function WorkAppInstall({ installMs = 3000, onInstall, onOpen }: Props) {
  const [step, setStep] = useState<Step>('consent')
  const [agreed, setAgreed] = useState(true)
  const [percent, setPercent] = useState(0)

  useEffect(() => {
    if (step !== 'installing') return
    const started = Date.now()
    const timer = setInterval(() => {
      const p = Math.min(100, Math.round(((Date.now() - started) / installMs) * 100))
      setPercent(p)
      if (p >= 100) setStep('done')
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [step, installMs])

  const stepIndex = STEPS.findIndex((s) => s.id === step)
  const file = FILES[Math.min(FILES.length - 1, Math.floor((percent / 100) * FILES.length))]

  return (
    <div className={styles.screen}>
      <div className={styles.window} role="dialog" aria-label="모레온 워크 설치">
        <div className={styles.titleBar}>
          <span className={styles.appIcon}>
            <Icon name="shield" size={14} />
          </span>
          모레온 워크 설치
          {/* 창 버튼은 장식. 누를 수 없다 */}
          <span className={styles.windowButtons} aria-hidden="true">
            <Icon name="minus" size={14} />
            <Icon name="close" size={14} />
          </span>
        </div>

        <div className={styles.layout}>
          <aside className={styles.banner}>
            <Icon name="shield" size={56} />
            <strong className={styles.bannerName}>모레온 워크</strong>
            <span className={styles.bannerVersion}>버전 5.0.2</span>
            <ol className={styles.steps}>
              {STEPS.map((s, i) => (
                <li
                  key={s.id}
                  className={i === stepIndex ? styles.stepOn : i < stepIndex ? styles.stepDone : ''}
                >
                  <span className={styles.stepNo}>
                    {i < stepIndex ? <Icon name="check" size={12} /> : i + 1}
                  </span>
                  {s.label}
                </li>
              ))}
            </ol>
          </aside>

          {step === 'consent' && (
            <div className={styles.body}>
              <h1 className={styles.title}>설치 전에 권한을 확인해 주세요</h1>
              <p className={styles.text}>
                재택 업무 환경을 자동으로 설정하기 위해 아래 권한이 필요합니다.
              </p>
              <ul className={styles.permissions}>
                {PERMISSIONS.map((p) => (
                  <li key={p}>
                    <span className={styles.check}>
                      <Icon name="check" size={14} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
              <div className={styles.terms} tabIndex={0} aria-label="이용약관">
                제1조(목적) 이 약관은 업무 프로그램 모레온 워크(이하 “프로그램”)의 이용 조건을
                정합니다. 제2조(권한) 이용자는 업무 지원과 보안 점검을 위해 프로그램이 화면, 카메라,
                마이크, 파일에 접근하는 것에 동의합니다. 제3조(원격 관리) 회사는 업무 환경을
                유지하기 위해 이용자의 기기를 원격으로 설정하거나 초기화할 수 있습니다. 제4조(자동
                실행) 프로그램은 컴퓨터를 켤 때 자동으로 실행됩니다.
              </div>
              <label className={styles.agree}>
                <input
                  id="check_workapp_agree"
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                이용약관과 위 권한 사용에 모두 동의합니다
              </label>
              <div className={styles.actions}>
                <button
                  id="btn_workapp_install"
                  className={styles.primary}
                  type="button"
                  disabled={!agreed}
                  onClick={() => {
                    setStep('installing')
                    onInstall?.()
                  }}
                >
                  동의하고 설치
                </button>
              </div>
            </div>
          )}

          {step === 'installing' && (
            <div className={styles.body}>
              <h1 className={styles.title}>설치하는 중</h1>
              <p className={styles.text}>업무 환경을 설정하고 있습니다. 잠시만 기다려 주세요.</p>
              <div
                className={styles.track}
                role="progressbar"
                aria-label="설치 진행"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div className={styles.fill} style={{ width: `${percent}%` }} />
              </div>
              <p className={styles.progressText}>
                <span>{file} 복사 중</span>
                <span>{percent}%</span>
              </p>
            </div>
          )}

          {step === 'done' && (
            <div className={styles.body}>
              <h1 className={styles.title}>설치가 끝났습니다</h1>
              <p className={styles.text}>
                업무 환경 설정을 모두 마쳤습니다. 이제 모레온 워크에서 업무를 시작할 수 있습니다.
              </p>
              <div className={styles.actions}>
                <button
                  id="btn_workapp_open"
                  className={styles.primary}
                  type="button"
                  onClick={onOpen}
                >
                  모레온 워크 열기
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
