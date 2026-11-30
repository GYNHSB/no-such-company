import { useSettingsStore } from '@/stores/settingsStore'
import { ControlsList } from './ControlsGuide'
import guide from './ControlsGuide.module.css'
import styles from './PauseMenu.module.css'

interface Props {
  /** 가까이에서 보고 있는 물건을 고르는 키의 이름("E"). 키는 3D 쪽(src/game)에서 정해서 넘긴다 */
  pickKeyLabel?: string
  /** 게임으로 돌아갈 때(돌아가기 단추, Esc, 창 바깥 누르기) */
  onResume: () => void
  /** 몸이 끼었을 때 시작 자리로 돌아가기를 눌렀을 때(#289). 설정 창을 닫는 것도 받는 쪽이 한다 */
  onBackToStart: () => void
  /** 시작 화면으로 갈 때. 진행은 이미 자동으로 저장돼 있다 */
  onQuit: () => void
}

/**
 * 방에서 Esc를 누르면 게임을 멈추고 띄우는 설정 창(#218). 조작 키 목록, 소리 끄기, 몸이 끼었을 때 시작 자리로 돌아가기,
 * 자동 저장 안내, 게임으로 돌아가기와 시작 화면으로 가기가 있다. 언제 열고 닫을지와 멈추는 것, 몸을 옮기는 것은
 * StoryLayer와 스토어가 하고, 여기는 그리기와 소리 설정만 한다. 모양은 조작 안내(ControlsGuide)와 같은 카드다.
 */
export function PauseMenu({ pickKeyLabel, onResume, onBackToStart, onQuit }: Props) {
  const muted = useSettingsStore((s) => s.muted)
  const setMuted = useSettingsStore((s) => s.setMuted)
  return (
    <div
      className={guide.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onResume()
      }}
    >
      <section className={guide.card} role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <h2 id="pause-title" className={guide.title}>
          일시정지
        </h2>

        <div className={styles.group}>
          <h3 className={styles.heading}>조작 안내</h3>
          <ControlsList pickKeyLabel={pickKeyLabel} />
        </div>

        <div className={styles.group}>
          <h3 className={styles.heading}>소리</h3>
          <button
            type="button"
            className={styles.button}
            aria-pressed={muted}
            onClick={() => setMuted(!muted)}
          >
            {muted ? '소리 켜기' : '소리 끄기'}
          </button>
        </div>

        <div className={styles.group}>
          <h3 className={styles.heading}>몸이 끼었을 때</h3>
          <button type="button" className={styles.button} onClick={onBackToStart}>
            시작 자리로 돌아가기
          </button>
        </div>

        <p className={styles.note}>
          진행은 자동으로 저장돼요. 시작 화면의 &lsquo;이어하기&rsquo;로 이어서 할 수 있어요.
        </p>

        <div className={styles.actions}>
          <button type="button" className={guide.close} onClick={onQuit}>
            시작 화면으로
          </button>
          {/* 창이 뜨면 바로 Enter로 돌아갈 수 있게 돌아가기에 먼저 커서를 둔다 */}
          <button type="button" className={guide.close} onClick={onResume} autoFocus>
            게임으로 돌아가기
            <kbd aria-hidden="true">Esc</kbd>
          </button>
        </div>
      </section>
    </div>
  )
}
