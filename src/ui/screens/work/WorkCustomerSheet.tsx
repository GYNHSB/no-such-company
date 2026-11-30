// shortcut: 상자는 kit WorkComposer의 스타일을 빌려 쓴다(WorkProofread와 같은 방식). kit에 입력창 틀 부품이 생기면 그것으로 바꾼다.
import { useState } from 'react'
import { WorkButton } from '@/ui/kit/work/WorkButton'
import kit from '@/ui/kit/work/WorkComposer.module.css'
import { Icon } from '@/ui/screens/laptop/icons'
import { hasDuplicates, isDuplicated, type CustomerKind } from './customerList'
import { infoOf, kindIn, type LedgerRow } from './customerSheet'
import styles from './WorkCustomerSheet.module.css'

const KINDS: readonly { kind: CustomerKind; label: string }[] = [
  { kind: 'new', label: '신규' },
  { kind: 'known', label: '기존' },
]

interface Props {
  /** 명단 이름 ('고객명단_월요일', '고객 명단') */
  title: string
  /** 받은 순서의 이름들. 겹치는 이름도 그대로 받는다 */
  names: readonly string[]
  /** 이 명단을 받은 때의 고객 원장(ledgerAt) */
  ledger: readonly LedgerRow[]
  /** 신규 고객의 담당자 칸에 들어가는 이름 */
  playerName: string
  /** 이미 정리를 마친 명단인지. 마친 모양 그대로 보기만 한다 */
  done?: boolean
  /** 정리 완료(`btn_work_sheet_done`)를 눌렀을 때. 겹친 줄이 없고, 모든 줄을 나누고, 신규 고객을 원장에 올려야 누를 수 있다 */
  onDone?: () => void
  /** 닫기(`btn_work_sheet_close`)를 눌렀을 때. 신규로 나눈 고객을 원장에 올리지 않았으면 닫지 않고 안내한다 */
  onClose: () => void
}

interface Row {
  /** 받은 순서의 순번(1부터). 줄을 지워도 바뀌지 않는다 */
  id: number
  name: string
}

/**
 * 고객 명단 시트(#242). 메신저의 입력창 자리에 놓는다.
 * 겹친 줄을 지우고, "고객 원장" 탭과 대조해 고객마다 신규와 기존을 나눈다.
 * 기존 고객은 원장의 연락처와 상품을 불러오고, 신규 고객은 담당자를 플레이어 이름으로 원장에 올린다. 틀려도 벌점은 없다.
 * 다른 명단을 정리할 때는 key를 바꿔 새로 그린다.
 */
export function WorkCustomerSheet({
  title,
  names,
  ledger,
  playerName,
  done = false,
  onDone,
  onClose,
}: Props) {
  const [tab, setTab] = useState<'today' | 'ledger'>('today')
  // 마친 명단은 겹친 줄을 지우고 나눈 모양(이름마다 첫 줄만 남긴다)으로 시작한다
  const [rows, setRows] = useState<readonly Row[]>(() =>
    names
      .map((name, index) => ({ id: index + 1, name }))
      .filter((row, index) => !done || names.indexOf(row.name) === index),
  )
  // 줄 id별 구분. 맞게 고른 것만 담긴다
  const [kinds, setKinds] = useState<Readonly<Record<number, CustomerKind>>>(() =>
    done ? Object.fromEntries(rows.map((row) => [row.id, kindIn(ledger, row.name)])) : {},
  )
  // 원장에 올린 신규 고객의 이름
  const [added, setAdded] = useState<readonly string[]>(() =>
    done ? [...new Set(names)].filter((name) => kindIn(ledger, name) === 'new') : [],
  )
  // 방금 한 조작을 받아들이지 않은 까닭. null이면 받아들였다
  const [refusal, setRefusal] = useState<string | null>(null)

  const current = rows.map((row) => row.name)
  const isDeduped = !hasDuplicates(current)
  const isSorted = rows.every((row) => row.id in kinds)
  const isAdded = rows.every((row) => kinds[row.id] !== 'new' || added.includes(row.name))
  const isReady = isDeduped && isSorted && isAdded
  // 원장 탭에는 오늘 올린 신규 고객이 아래에 붙는다
  const fullLedger = [
    ...ledger,
    ...added.map((name) => ({ name, ...infoOf(name), manager: playerName })),
  ]

  const choose = (row: Row, kind: CustomerKind) => {
    const isRight = kind === kindIn(ledger, row.name)
    setRefusal(
      isRight
        ? null
        : '고객 원장 탭에서 그 이름을 찾아보세요. 원장에 있으면 기존, 없으면 신규예요.',
    )
    if (isRight) setKinds({ ...kinds, [row.id]: kind })
  }
  const remove = (row: Row) => {
    if (!isDuplicated(current, row.name)) {
      setRefusal('한 줄뿐인 이름은 지울 수 없어요. 겹치는 이름만 지우세요.')
      return
    }
    setRefusal(null)
    setRows(rows.filter((other) => other.id !== row.id))
  }
  const addToLedger = (row: Row) => {
    setRefusal(null)
    if (!added.includes(row.name)) setAdded([...added, row.name])
  }
  const close = () => {
    if (isAdded) {
      onClose()
      return
    }
    setTab('today')
    setRefusal(
      '신규 고객은 담당자 칸에 내 이름을 넣어 원장에 올려야 해요. "원장에 올리기"를 누르세요.',
    )
  }

  return (
    <section className={`${kit.root} ${styles.root}`} aria-label="고객 명단 시트">
      <header className={styles.title}>
        <Icon name="menu" size={16} />
        {title}.xlsx
      </header>
      <div className={styles.tabs} role="tablist" aria-label="시트">
        <button
          type="button"
          role="tab"
          id="btn_work_sheet_tab_today"
          className={styles.tab}
          aria-selected={tab === 'today'}
          onClick={() => setTab('today')}
        >
          오늘 명단
        </button>
        <button
          type="button"
          role="tab"
          id="btn_work_sheet_tab_ledger"
          className={styles.tab}
          aria-selected={tab === 'ledger'}
          onClick={() => setTab('ledger')}
        >
          고객 원장
        </button>
      </div>

      <div className={styles.scroll}>
        {tab === 'today' ? (
          <table className={styles.sheet}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">이름</th>
                <th scope="col">구분</th>
                <th scope="col">연락처</th>
                <th scope="col">가입 상품</th>
                <th scope="col">담당자</th>
                <th scope="col">
                  <span className={styles.hidden}>지우기</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const kind = kinds[row.id]
                const known = ledger.find((entry) => entry.name === row.name)
                const info = kind ? infoOf(row.name) : null
                return (
                  <tr key={row.id}>
                    <td className={styles.order}>{index + 1}</td>
                    <th scope="row">{row.name}</th>
                    <td>
                      {kind ? (
                        KINDS.find((k) => k.kind === kind)?.label
                      ) : (
                        <span className={styles.kinds} role="group" aria-label={`${row.name} 구분`}>
                          {KINDS.map(({ kind: option, label }) => (
                            <button
                              key={option}
                              type="button"
                              id={`btn_work_sheet_${option}_${row.id}`}
                              className={styles.cellButton}
                              onClick={() => choose(row, option)}
                            >
                              {label}
                            </button>
                          ))}
                        </span>
                      )}
                    </td>
                    <td>{info?.phone}</td>
                    <td>{info?.product}</td>
                    <td>
                      {kind === 'known' && known?.manager}
                      {kind === 'new' &&
                        (added.includes(row.name) ? (
                          playerName
                        ) : (
                          <button
                            type="button"
                            id={`btn_work_sheet_add_${row.id}`}
                            className={`${styles.cellButton} ${styles.add}`}
                            onClick={() => addToLedger(row)}
                          >
                            {playerName} · 원장에 올리기
                          </button>
                        ))}
                    </td>
                    <td>
                      {!done && (
                        <button
                          type="button"
                          id={`btn_work_sheet_remove_${row.id}`}
                          className={styles.remove}
                          aria-label={`${row.name} 줄 지우기`}
                          onClick={() => remove(row)}
                        >
                          <Icon name="trash" size={12} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <table className={styles.sheet}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">이름</th>
                <th scope="col">연락처</th>
                <th scope="col">가입 상품</th>
                <th scope="col">담당자</th>
              </tr>
            </thead>
            <tbody>
              {fullLedger.map((row, index) => (
                <tr key={row.name} className={index >= ledger.length ? styles.fresh : undefined}>
                  <td className={styles.order}>{index + 1}</td>
                  <th scope="row">{row.name}</th>
                  <td>{row.phone}</td>
                  <td>{row.product}</td>
                  <td>{row.manager}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className={styles.footer}>
        <p className={styles.guide} aria-live="polite">
          {done ? '정리를 마친 명단이에요.' : guideFor({ isReady, refusal, isDeduped, isSorted })}
        </p>
        <WorkButton
          id="btn_work_sheet_close"
          variant={done ? 'primary' : 'secondary'}
          onClick={close}
        >
          닫기
        </WorkButton>
        {!done && (
          <WorkButton id="btn_work_sheet_done" disabled={!isReady} onClick={onDone}>
            정리 완료
          </WorkButton>
        )}
      </div>
    </section>
  )
}

/** 지금 무엇을 하면 되는지 알려 주는 한 줄 */
function guideFor(state: {
  isReady: boolean
  refusal: string | null
  isDeduped: boolean
  isSorted: boolean
}): string {
  if (state.isReady) return '정리가 끝났어요. 정리를 마치세요.'
  if (state.refusal) return state.refusal
  if (!state.isDeduped) return '같은 이름이 겹쳐 있어요. 한 줄만 남기고 지우세요.'
  if (!state.isSorted)
    return '고객 원장 탭과 대조해 고객마다 신규인지 기존인지 고르세요. 원장에 있으면 기존이에요.'
  return '신규 고객을 내 담당으로 원장에 올리세요.'
}
