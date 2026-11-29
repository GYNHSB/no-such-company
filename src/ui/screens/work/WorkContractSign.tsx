import { SignaturePad } from '@/ui/screens/common/SignaturePad'
import styles from './WorkContractSign.module.css'

interface Props {
  /** 계약서의 "을" 자리에 적히는 플레이어 이름. 글자로만 넣는다 */
  playerName: string
  /** 서명을 마쳤을 때. 그린 서명은 화면 안에서만 쓰고 어디에도 보내지 않는다 */
  onSign: () => void
}

// shortcut: 대본에는 갑과 을, 서명 칸만 적혀 있어서 조항은 짧은 견본으로 넣었다. 작가가 정하면 바꾼다(#157).
const CLAUSES = [
  '제1조(근무 형태) 을은 재택으로 근무한다.',
  '제2조(업무) 을은 갑이 지정하는 업무를 성실히 수행한다.',
  '제3조(보안) 을은 업무에 갑이 제공하는 전용 프로그램을 사용한다.',
]

/**
 * 1일차 장면 7. 근로 계약서에 플레이어가 직접 서명한다. 메신저의 입력창 자리에 놓는다.
 * 게임에서 처음 하는 "사인"이다. 누구나 하는 서명이고, 이야기상 반드시 한다.
 */
export function WorkContractSign({ playerName, onSign }: Props) {
  return (
    <section className={styles.root} aria-label="근로 계약서">
      <div className={styles.paper}>
        <h3 className={styles.title}>근로 계약서</h3>
        <dl className={styles.parties}>
          <dt>갑</dt>
          <dd>주식회사 모레온</dd>
          <dt>을</dt>
          <dd>{playerName}</dd>
        </dl>
        <ol className={styles.clauses}>
          {CLAUSES.map((clause) => (
            <li key={clause}>{clause}</li>
          ))}
        </ol>
      </div>
      <div className={styles.sign}>
        <p className={styles.label}>을 (서명)</p>
        <SignaturePad onSign={onSign} />
      </div>
    </section>
  )
}
