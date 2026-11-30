import styles from './ControlsGuide.module.css'

interface Props {
  /** 가까이에서 보고 있는 물건을 고르는 키의 이름("E"). 키는 3D 쪽(src/game)에서 정해서 넘긴다 */
  pickKeyLabel?: string
  /** 닫기 단추나 안내 바깥을 눌렀을 때 */
  onClose: () => void
}

/** 조작 키 목록. 처음 뜨는 조작 안내와 방에서 Esc로 여는 설정 창(PauseMenu)이 함께 쓴다 */
export function ControlsList({ pickKeyLabel = 'E' }: { pickKeyLabel?: string }) {
  return (
    <ul className={styles.list}>
      <li>마우스를 움직이면 그쪽을 둘러봐요.</li>
      <li>
        <kbd>W</kbd> <kbd>S</kbd>로 걷고 <kbd>A</kbd> <kbd>D</kbd>로 몸을 돌려요.
      </li>
      <li>
        물건 가까이에서 커서를 올리고 클릭하거나 <kbd>{pickKeyLabel}</kbd>를 누르면 살펴볼 수
        있어요.
      </li>
    </ul>
  )
}

/**
 * 본편에 들어와 캐릭터가 시작 자리에 서면 방 위에 겹쳐 뜨는 조작 안내.
 * 처음 걷거나 돌 때, Esc를 누를 때, 안내 바깥을 누를 때 닫힌다. 그 뒤 방에서 Esc를 누르면 이 안내 대신
 * 게임을 멈추고 설정 창(PauseMenu)을 띄우는데, 거기에도 같은 키 목록이 있다(#218).
 * 언제 열고 닫을지는 StoryLayer가 정하고, 여기는 그리기만 한다.
 * 바깥을 눌러 닫을 때 그 클릭이 뒤의 방(물건 고르기)으로 가지 않게 화면 전체를 덮는 바탕이 받는다.
 */
export function ControlsGuide({ pickKeyLabel = 'E', onClose }: Props) {
  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className={styles.card} role="dialog" aria-labelledby="controls-guide-title">
        <h2 id="controls-guide-title" className={styles.title}>
          조작 안내
        </h2>
        <ControlsList pickKeyLabel={pickKeyLabel} />
        <p className={styles.esc}>
          <kbd>Esc</kbd>를 누르면 게임을 멈추고 설정과 이 안내를 다시 볼 수 있어요.
        </p>
        <p className={styles.foot}>움직이거나 안내 바깥을 누르면 닫혀요.</p>
        <button type="button" className={styles.close} onClick={onClose}>
          닫기
          <kbd aria-hidden="true">Esc</kbd>
        </button>
      </section>
    </div>
  )
}
