import type { Channel } from '@/data/types'
import { dayLabel } from './dayLabel'
import type { DayRecap } from './dayRecap'
import styles from './DayRecapCard.module.css'

const CHANNEL_LABELS: Record<Channel, string> = {
  mail: '메일',
  messenger: '메신저',
  sms: '문자',
  bank: '은행 알림',
  sns: 'SNS',
  blabla: '블라블라',
  post: '우편',
}

interface Props {
  recap: DayRecap
  /** "다음 날로"를 눌렀을 때 */
  onNext: () => void
}

/**
 * 하루가 끝나 침대에 누웠을 때 뜨는 그날의 정리. 얻은 증거, 받은 메시지, 빈칸 문장을 보여 준다.
 * "다음 날로"를 누르면 다음 날의 날짜 카드가 뜬다.
 */
export function DayRecapCard({ recap, onNext }: Props) {
  const open = recap.sentences - recap.solved
  return (
    <div className={styles.scrim}>
      <section className={styles.card} aria-label={`${recap.info.day}일차 정리`}>
        <header className={styles.head}>
          <p className={styles.period}>{dayLabel(recap.info)}</p>
          <h2 className={styles.title}>하루가 끝났어요</h2>
        </header>

        <div className={styles.block}>
          <h3 className={styles.label}>얻은 증거</h3>
          {recap.evidence.length ? (
            <ul className={styles.chips}>
              {recap.evidence.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.none}>오늘은 얻은 증거가 없어요.</p>
          )}
        </div>

        <div className={styles.block}>
          <h3 className={styles.label}>받은 메시지</h3>
          {recap.messages.length ? (
            <ul className={styles.rows}>
              {recap.messages.map((m) => (
                <li key={`${m.from}|${m.channel}`}>
                  <span>{m.from}</span>
                  <span className={styles.soft}>
                    {CHANNEL_LABELS[m.channel]} {m.count}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.none}>오늘은 받은 메시지가 없어요.</p>
          )}
        </div>

        {recap.sentences > 0 && (
          <div className={styles.block}>
            <h3 className={styles.label}>빈칸 문장</h3>
            <p className={styles.line}>
              {recap.solved} / {recap.sentences} 맞춤
              {open > 0 && (
                <span className={styles.soft}>
                  {' '}
                  · 남은 문장은 휴대폰 메모 앱에서 다음 날에도 맞출 수 있어요.
                </span>
              )}
            </p>
          </div>
        )}

        <footer className={styles.actions}>
          <button type="button" className={styles.next} onClick={onNext}>
            다음 날로
          </button>
        </footer>
      </section>
    </div>
  )
}
