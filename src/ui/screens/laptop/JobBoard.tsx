import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import styles from './JobBoard.module.css'
import type { Posting } from './JobSiteStatus'

// 취업 사이트의 채용 공고 목록과 공고 상세. 지원 현황과 포트폴리오는 JobSiteStatus.tsx에 있다.
// 북마크와 지원 여부는 JobSiteStatus가 들고 있어서 목록, 상세, 추천 공고가 같은 값을 본다.

/** 한 번에 불러오는 공고 수와, 불러오는 동안 뼈대를 보여 주는 시간(ms) */
const PAGE_SIZE = 12
const LOAD_MS = 300
/** 상세 화면 아래의 추천 공고 수 */
const RECOMMENDED = 3

type Sort = 'latest' | 'due' | 'popular'
const SORTS: { id: Sort; label: string }[] = [
  { id: 'latest', label: '최신순' },
  { id: 'due', label: '마감임박순' },
  { id: 'popular', label: '인기순' },
]

/** 직군. keys 가운데 하나라도 포지션 이름에 들어 있으면 그 직군이다 */
const JOB_GROUPS: { id: string; label: string; keys: string[] }[] = [
  { id: 'all', label: '직군 전체', keys: [] },
  { id: 'brand', label: '브랜드·BX', keys: ['브랜드', 'BX'] },
  { id: 'ux', label: 'UX/UI', keys: ['UX', 'UI'] },
  { id: 'graphic', label: '그래픽', keys: ['그래픽'] },
  { id: 'editorial', label: '편집', keys: ['편집'] },
  { id: 'content', label: '콘텐츠', keys: ['콘텐츠'] },
  { id: 'package', label: '패키지', keys: ['패키지'] },
]
const CAREERS: { id: string; label: string; keys: string[] }[] = [
  { id: 'all', label: '경력 전체', keys: [] },
  { id: 'new', label: '신입', keys: ['신입', '무관'] },
  { id: 'experienced', label: '경력', keys: ['경력'] },
]
/** 태그 칩. 누른 칩을 모두 가진 공고만 남는다 */
const TAGS = [
  '신입 가능',
  '응답률 높은 기업',
  '재택 가능',
  '50인 이하',
  '연봉 정보 공개',
  '대규모 채용 중',
  '누적 투자 100억 이상',
  '퇴사율 5% 이하',
  '보너스',
  '식대 지원',
  '유연 근무',
]

/** 마감까지 남은 날. '상시'는 맨 뒤로 */
function dueDays(due: string) {
  const m = /^D-(\d+)$/.exec(due)
  return m ? Number(m[1]) : Infinity
}

const won = (amount: number) =>
  amount % 10000 === 0 ? `${amount / 10000}만원` : `${amount.toLocaleString('ko-KR')}원`

const photoOf = (file: string) => `${import.meta.env.BASE_URL}images/${file}`

/** 이름으로 정하는 썸네일 색. 사진이 없는 공고에 쓴다. 같은 회사는 늘 같은 색 */
function tint(name: string) {
  let n = 0
  for (const ch of name) n += ch.charCodeAt(0)
  return { background: `var(--web-thumb-${(n % 6) + 1})` }
}

interface Shared {
  saved: ReadonlySet<string>
  onSave: (id: string) => void
  onOpen: (id: string) => void
}

function Bookmark({ id, saved, onSave }: { id: string } & Pick<Shared, 'saved' | 'onSave'>) {
  const on = saved.has(id)
  return (
    <button
      id={`btn_jobsite_bookmark_${id}`}
      type="button"
      className={on ? `${styles.mark} ${styles.marked}` : styles.mark}
      aria-label="북마크"
      aria-pressed={on}
      onClick={() => onSave(id)}
    >
      <Icon name="bookmark" size={20} />
    </button>
  )
}

/** 공고 카드. 카드 어디를 눌러도 상세로 가고, 북마크만 따로 눌린다 */
function JobCard({ p, saved, onSave, onOpen }: { p: Posting } & Shared) {
  return (
    <li className={styles.card}>
      <div className={styles.thumb} style={tint(p.company)}>
        {p.photo ? (
          <img className={styles.photo} src={photoOf(p.photo)} alt="" loading="lazy" />
        ) : (
          <span className={styles.thumbName}>{p.company}</span>
        )}
        {p.reward && <span className={styles.reward}>합격보상금 {won(p.reward)}</span>}
      </div>
      <button
        id={`btn_jobsite_card_${p.id}`}
        type="button"
        className={styles.cardLink}
        onClick={() => onOpen(p.id)}
      >
        <strong className={styles.cardRole}>{p.role}</strong>
      </button>
      <span className={styles.cardCompany}>{p.company}</span>
      <span className={styles.cardMeta}>
        {p.place} · {p.career} · {p.due}
      </span>
      {p.badge && <span className={styles.badge}>{p.badge}</span>}
      <Bookmark id={p.id} saved={saved} onSave={onSave} />
    </li>
  )
}

/** 불러오는 동안 카드 자리에 보이는 뼈대 */
function Skeleton() {
  return (
    <li className={styles.card} aria-hidden="true">
      <div className={`${styles.thumb} ${styles.bone}`} />
      <span className={`${styles.bar} ${styles.bone}`} />
      <span className={`${styles.bar} ${styles.short} ${styles.bone}`} />
      <span className={`${styles.bar} ${styles.shorter} ${styles.bone}`} />
    </li>
  )
}

/** 큰 글씨의 고르는 칸(직군, 경력). 바깥을 누르면 닫힌다 */
function Dropdown({
  id,
  options,
  value,
  onPick,
}: {
  id: string
  options: readonly { id: string; label: string }[]
  value: string
  onPick: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div ref={box} className={styles.dropdown}>
      <button
        id={`btn_jobsite_${id}`}
        type="button"
        className={styles.select}
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      >
        {options.find((o) => o.id === value)?.label}
        <span className={styles.arrow}>
          <Icon name="down" size={16} />
        </span>
      </button>
      {open && (
        <ul className={styles.options}>
          {options.map((o) => (
            <li key={o.id}>
              <button
                id={`btn_jobsite_${id}_${o.id}`}
                type="button"
                className={o.id === value ? `${styles.option} ${styles.picked}` : styles.option}
                onClick={() => {
                  onPick(o.id)
                  setOpen(false)
                }}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 거르고 줄 세운 공고를 12개씩 보여 준다. 아래 끝이 보이면 다음 12개를 불러온다 */
function Results({ list, ...shared }: { list: readonly Posting[] } & Shared) {
  const [shown, setShown] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const more = shown < list.length

  useEffect(() => {
    const mark = end.current
    if (!mark || !more || loading) return
    let timer = 0
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      setLoading(true)
      timer = window.setTimeout(() => {
        setShown((n) => n + PAGE_SIZE)
        setLoading(false)
      }, LOAD_MS)
    })
    watch.observe(mark)
    return () => {
      watch.disconnect()
      // 기다리던 중에 사라지면 불러오기를 접는다
      if (timer) window.clearTimeout(timer)
    }
  }, [more, loading])

  if (list.length === 0) return <p className={styles.empty}>조건에 맞는 공고가 없어요.</p>
  return (
    <>
      <ul className={styles.grid}>
        {list.slice(0, shown).map((p) => (
          <JobCard key={p.id} p={p} {...shared} />
        ))}
        {loading && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} />)}
      </ul>
      <div ref={end} className={styles.end} />
    </>
  )
}

/** 채용 공고 목록: 직군과 경력, 정렬, 태그 칩, 카드 */
export function JobsPage({ postings, ...shared }: { postings: readonly Posting[] } & Shared) {
  const [group, setGroup] = useState('all')
  const [career, setCareer] = useState('all')
  const [sort, setSort] = useState<Sort>('latest')
  const [tags, setTags] = useState<ReadonlySet<string>>(new Set())
  const chips = useRef<HTMLUListElement>(null)

  const groupKeys = JOB_GROUPS.find((g) => g.id === group)?.keys ?? []
  const careerKeys = CAREERS.find((c) => c.id === career)?.keys ?? []
  const has = (text: string, keys: readonly string[]) =>
    keys.length === 0 || keys.some((key) => text.includes(key))
  const filtered = postings.filter(
    (p) =>
      has(p.role, groupKeys) &&
      has(p.career, careerKeys) &&
      [...tags].every((tag) => p.tags?.includes(tag)),
  )
  const list =
    sort === 'latest'
      ? filtered
      : sort === 'due'
        ? [...filtered].sort((a, b) => dueDays(a.due) - dueDays(b.due))
        : [...filtered].sort((a, b) => (b.reward ?? 0) - (a.reward ?? 0))

  const toggleTag = (tag: string) =>
    setTags((cur) => {
      const next = new Set(cur)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })

  return (
    <>
      <div className={styles.filterHead}>
        <Dropdown id="group" options={JOB_GROUPS} value={group} onPick={setGroup} />
        <Dropdown id="career" options={CAREERS} value={career} onPick={setCareer} />
        <div className={styles.sort} role="group" aria-label="정렬">
          {SORTS.map((s) => (
            <button
              key={s.id}
              id={`btn_jobsite_sort_${s.id}`}
              type="button"
              className={
                sort === s.id ? `${styles.sortButton} ${styles.sortOn}` : styles.sortButton
              }
              aria-pressed={sort === s.id}
              onClick={() => setSort(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.chipBar}>
        <ul ref={chips} className={styles.chips} aria-label="태그">
          <li>
            <button
              id="btn_jobsite_tag_all"
              type="button"
              className={tags.size === 0 ? `${styles.chip} ${styles.chipOn}` : styles.chip}
              aria-pressed={tags.size === 0}
              onClick={() => setTags(new Set())}
            >
              태그 전체
            </button>
          </li>
          <li className={styles.chipRule} aria-hidden="true" />
          {TAGS.map((tag, i) => (
            <li key={tag}>
              <button
                id={`btn_jobsite_tag_${i}`}
                type="button"
                className={tags.has(tag) ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                aria-pressed={tags.has(tag)}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={styles.chipNext}
          aria-label="태그 더 보기"
          onClick={() => chips.current?.scrollBy({ left: 280, behavior: 'smooth' })}
        >
          <Icon name="forward" size={16} />
        </button>
      </div>

      {/* 조건이 바뀌면 처음 12개부터 다시 보여 준다 */}
      <Results key={`${group}|${career}|${sort}|${[...tags].join()}`} list={list} {...shared} />
    </>
  )
}

interface DetailProps extends Shared {
  posting: Posting
  postings: readonly Posting[]
  applied: ReadonlySet<string>
  onApply: (id: string) => void
  /** 지금까지 지원한 수. 합격 확률 칸이 쓴다 */
  applications: number
}

/** 공고 상세: 사진, 본문, 태그, 마감일, 근무지역, 회사 정보, 추천 공고. 오른쪽에 지원하기가 따라다닌다 */
export function JobDetail({
  posting: p,
  postings,
  applied,
  onApply,
  applications,
  ...shared
}: DetailProps) {
  const [more, setMore] = useState(false)
  const [copied, setCopied] = useState(false)
  const [asked, setAsked] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const done = applied.has(p.id)
  const others = postings.filter((other) => other.id !== p.id)
  // 사진은 이 공고의 것을 맨 앞에, 그 뒤로 다른 사진 두 장
  const photos = [p.photo, ...others.map((o) => o.photo)]
    .filter((file, i, all): file is string => !!file && all.indexOf(file) === i)
    .slice(0, 3)
  const d = p.detail

  return (
    <div className={styles.detail}>
      <article className={styles.main}>
        <div className={styles.carousel}>
          <div ref={strip} className={styles.strip}>
            {photos.length ? (
              photos.map((file) => (
                <img key={file} className={styles.slide} src={photoOf(file)} alt="" />
              ))
            ) : (
              <div className={styles.slide} style={tint(p.company)} />
            )}
          </div>
          {photos.length > 1 && (
            <button
              type="button"
              className={styles.slideNext}
              aria-label="다음 사진"
              onClick={() => strip.current?.scrollBy({ left: 420, behavior: 'smooth' })}
            >
              <Icon name="forward" size={18} />
            </button>
          )}
        </div>

        <div className={styles.metaLine}>
          <span>
            <u>{p.company}</u> · {p.place} · {p.career}
          </span>
          <span className={styles.actions}>
            {copied && <span className={styles.copied}>링크를 복사했어요</span>}
            <Bookmark id={p.id} saved={shared.saved} onSave={shared.onSave} />
            {/* 게임 속 사이트라 실제로 복사하지는 않는다 */}
            <button
              id="btn_jobsite_share"
              type="button"
              className={styles.icon}
              aria-label="공유"
              onClick={() => setCopied(true)}
            >
              <Icon name="send" size={20} />
            </button>
            <span className={styles.icon} aria-hidden="true">
              <Icon name="warning" size={20} />
            </span>
          </span>
        </div>
        <h1 className={styles.heading}>{p.role}</h1>
        {p.reward && (
          <p className={styles.rewardLine}>
            <strong>합격보상</strong>
            지원자, 추천인 각 현금 {won(p.reward / 2)}
            <span
              className={styles.info}
              title="추천받은 지원자가 입사해 3개월이 지나면 드려요."
              aria-label="추천받은 지원자가 입사해 3개월이 지나면 드려요."
            >
              i
            </span>
          </p>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>포지션 상세</h2>
          <div className={more ? styles.body : `${styles.body} ${styles.folded}`}>
            <p>{d?.intro ?? `${p.company}에서 ${p.role}를 찾고 있어요.`}</p>
            {d && (
              <>
                <h3>주요업무</h3>
                <ul>
                  {d.tasks.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <h3>자격요건</h3>
                <ul>
                  {d.requirements.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <h3>우대사항</h3>
                <ul>
                  {d.preferred.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <h3>혜택 및 복지</h3>
                <ul>
                  {d.benefits.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {!more && (
            <button
              id="btn_jobsite_detail_more"
              type="button"
              className={styles.unfold}
              onClick={() => setMore(true)}
            >
              상세 정보 더 보기
              <Icon name="down" size={16} />
            </button>
          )}
        </section>

        {p.tags && p.tags.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>태그</h2>
            <ul className={styles.tagList}>
              {p.tags.map((tag) => (
                <li key={tag} className={styles.tag}>
                  {tag}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>마감일</h2>
          <p className={styles.plain}>{p.due === '상시' ? '상시채용' : `${p.due} (마감 임박)`}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>근무지역</h2>
          {/* 지도 자리. 실제 지도는 넣지 않는다 */}
          <div className={styles.map} aria-hidden="true">
            <span className={styles.pin} />
          </div>
          <p className={styles.plain}>{d?.address ?? p.place}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>회사 정보</h2>
          <div className={styles.company}>
            <span>
              <strong>{p.company}</strong>
              <span className={styles.cardMeta}>{d?.about ?? '디자인 스튜디오'}</span>
              {d && (
                <span className={styles.cardMeta}>
                  사원 수 {d.staff} · 설립 {d.founded}
                </span>
              )}
            </span>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>추천 공고</h2>
          <ul className={`${styles.grid} ${styles.three}`}>
            {others.slice(0, RECOMMENDED).map((other) => (
              <JobCard key={other.id} p={other} {...shared} />
            ))}
          </ul>
        </section>
      </article>

      <aside className={styles.side}>
        <button
          id={`btn_jobsite_apply_${p.id}`}
          type="button"
          className={done ? styles.applied : styles.apply}
          disabled={done}
          onClick={() => onApply(p.id)}
        >
          {done ? '지원 완료' : '지원하기'}
        </button>
        <div className={styles.chance}>
          {/* 흐리게 가린 꾸밈. 숫자는 뜻이 없다 */}
          <div className={styles.blurred} aria-hidden="true">
            <strong>72%</strong>
            <span>서류 통과 예상</span>
          </div>
          <span className={styles.lock}>
            <Icon name="lock" size={20} />
          </span>
          <strong>이 포지션 나의 합격 확률은?</strong>
          {asked ? (
            <p className={styles.chanceNote}>
              최근 지원 {applications}건 가운데 서류 통과가 0건이라 계산할 수 없어요.
            </p>
          ) : (
            <button
              id="btn_jobsite_chance"
              type="button"
              className={styles.chanceButton}
              onClick={() => setAsked(true)}
            >
              합격 확률 확인하기
            </button>
          )}
        </div>
      </aside>
    </div>
  )
}
