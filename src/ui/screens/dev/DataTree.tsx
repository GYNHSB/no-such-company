import styles from './StoryInspector.module.css'

interface Props {
  /** 보여 줄 값. 객체나 배열이면 펼쳐 볼 수 있는 가지가 된다 */
  value: unknown
  /** 맨 위 항목 이름마다 옆에 붙일 설명. 코드를 모르는 사람도 무엇인지 알 수 있게 한다 */
  notes?: Record<string, string>
}

/** 가지 하나를 접어 둔 채로도 무엇인지 알 수 있게 옆에 보여 줄 글(id, 제목 등) */
function hintOf(value: object): string {
  const item = value as { id?: unknown; title?: unknown; message?: { id?: unknown } }
  const hint = item.id ?? item.message?.id ?? item.title
  return typeof hint === 'string' ? hint : ''
}

function Node({ name, value, note }: { name: string; value: unknown; note?: string }) {
  if (value === null || typeof value !== 'object') {
    return (
      <div className={styles.leaf}>
        <span className={styles.key}>{name}</span>
        <code>{typeof value === 'string' ? `"${value}"` : String(value)}</code>
        {note && <span className={styles.hint}>{note}</span>}
      </div>
    )
  }
  const entries = Array.isArray(value)
    ? value.map((item, index) => [String(index), item] as const)
    : Object.entries(value)
  return (
    <details className={styles.branch}>
      <summary>
        <span className={styles.key}>{name}</span>
        <span className={styles.hint}>
          {Array.isArray(value) ? `${entries.length}개` : `{${entries.length}}`} {hintOf(value)}
          {note && ` · ${note}`}
        </span>
      </summary>
      {entries.length === 0 ? (
        <span className={styles.none}>비어 있음</span>
      ) : (
        entries.map(([key, item]) => <Node key={key} name={key} value={item} />)
      )}
    </details>
  )
}

/**
 * 값을 펼쳐 볼 수 있는 나무 모양으로 보여 준다. 개발 모드의 "엔진 보기" 패널에서 저장된 데이터를 볼 때 쓴다.
 * 객체와 배열은 접혀 있다가 누르면 펼쳐지고, 접힌 채로도 개수와 id가 보인다.
 */
export function DataTree({ value, notes = {} }: Props) {
  if (value === null || typeof value !== 'object') return <Node name="값" value={value} />
  return (
    <div className={styles.tree}>
      {Object.entries(value).map(([key, item]) => (
        <Node key={key} name={key} value={item} note={notes[key]} />
      ))}
    </div>
  )
}
