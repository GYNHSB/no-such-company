import { useEffect, useRef, useState } from 'react'
import { Browser } from './Browser'
import { Icon } from './icons'
import { JobDetail, JobsPage } from './JobBoard'
import board from './JobBoard.module.css'
import styles from './JobSiteStatus.module.css'
import { usePageHistory } from './pageHistory'

export interface Application {
  id: string
  company: string
  role: string
  /** 지원한 때. 게임 속 날짜와 겹치지 않게 "3일 전"처럼 쓴다 */
  appliedAt: string
}

export interface Posting {
  id: string
  company: string
  role: string
  /** 경력 조건 ('신입', '경력 2년 이상') */
  career: string
  place: string
  /** 마감 표시 ('D-3', '상시') */
  due: string
  /** 공고 카드에 넣을 회사 사진(public/images의 파일 이름). 없으면 색 면에 회사 이름을 적는다 */
  photo?: string
  /** 합격보상금(원). 없으면 적지 않는다 */
  reward?: number
  /** 태그. 목록의 칩으로 거르고 상세에 보여 준다 */
  tags?: readonly string[]
  /** 카드에 붙는 배지 ('응답률 매우 높음') */
  badge?: string
  /** 상세 화면의 내용 */
  detail?: PostingDetail
}

export interface PostingDetail {
  /** 근무지의 주소. 지어낸 주소다 */
  address: string
  /** 회사 한 줄 소개 */
  about: string
  /** 사원 수와 설립 연도 ('12명', '2021년') */
  staff: string
  founded: string
  intro: string
  tasks: readonly string[]
  requirements: readonly string[]
  preferred: readonly string[]
  benefits: readonly string[]
}

export interface PortfolioPage {
  no: number
  title: string
  kind: string
  /** 작품 그림(public/images의 파일 이름). 없으면 색 면에 번호를 적는다 */
  image?: string
}

interface Props {
  /** 불합격한 지원 건 전부. 처음에는 위에서 15건만 보이고 "더 보기"로 나머지를 연다 */
  applications: readonly Application[]
  /** 포트폴리오 조회 수 */
  portfolioViews: number
  /** 채용 공고 탭 */
  postings: readonly Posting[]
  /** 내 포트폴리오 탭 */
  portfolio: readonly PortfolioPage[]
  /** 메뉴에서 페이지를 눌렀을 때 */
  onPage?: (page: string) => void
  /** 탭을 닫았을 때 (`btn_jobsite_close`) */
  onClose?: () => void
}

/** 사이트 안의 페이지. `job:공고id`는 그 공고의 상세 화면이다 */
type Page = 'jobs' | 'status' | 'portfolio' | `job:${string}`

/** 사이트 이름. 로고 그림 없이 글자만 쓴다 */
const SITE = 'want'
const ADDRESS = 'want.example'

const PAGES: { id: Page; label: string; title: string; path: string }[] = [
  { id: 'jobs', label: '채용', title: '채용 공고', path: 'jobs/design' },
  { id: 'status', label: '지원 현황', title: '지원 현황', path: 'status/applications' },
  { id: 'portfolio', label: '포트폴리오', title: '내 포트폴리오', path: 'profile/portfolio' },
]

const FIRST_ROWS = 15
const THUMBS = 6

/** 이름으로 정하는 썸네일 색. 같은 회사는 늘 같은 색 */
function thumb(name: string) {
  let n = 0
  for (const ch of name) n += ch.charCodeAt(0)
  return { background: `var(--web-thumb-${(n % THUMBS) + 1})` }
}

/** 1일차 장면 2. 취업 사이트. 지원 현황(불합격이 줄줄이)에서 시작하고, 채용 공고와 내 포트폴리오도 볼 수 있다 */
export function JobSiteStatus({
  applications,
  portfolioViews,
  postings,
  portfolio,
  onPage,
  onClose,
}: Props) {
  const { page, go, onBack, onForward } = usePageHistory<Page>('jobs')
  // 북마크와 지원 여부는 목록, 상세, 추천 공고가 같이 본다
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set())
  const [applied, setApplied] = useState<ReadonlySet<string>>(new Set())
  const [banner, setBanner] = useState(true)
  const openId = page.startsWith('job:') ? page.slice('job:'.length) : null
  const opened = openId ? postings.find((p) => p.id === openId) : undefined
  // 상세 화면에서도 메뉴의 "채용"에 밑줄이 간다
  const tab: Page = openId ? 'jobs' : page
  const current = PAGES.find((p) => p.id === tab) ?? PAGES[1]
  const shared = {
    saved,
    onSave: (id: string) => setSaved((cur) => toggled(cur, id)),
    onOpen: (id: string) => go(`job:${id}`),
  }

  // 페이지를 옮기면 맨 위에서 시작한다. 스크롤하는 칸은 브라우저 틀(Browser)의 것이라 위로 올라가며 찾는다
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    let box = top.current?.parentElement
    while (box && box.scrollHeight <= box.clientHeight) box = box.parentElement
    box?.scrollTo({ top: 0 })
  }, [page])

  return (
    <Browser
      title={`${opened ? opened.role : current.title} | ${SITE}`}
      url={`${ADDRESS}/${openId ? `wd/${openId}` : current.path}`}
      favicon="w"
      screen="jobsite"
      onClose={onClose}
      onBack={onBack}
      onForward={onForward}
    >
      <header ref={top} className={styles.site}>
        <div className={styles.siteInner}>
          <button
            id="btn_jobsite_home"
            type="button"
            className={styles.logo}
            onClick={() => go('jobs')}
          >
            {SITE}
          </button>
          <nav className={styles.menu} aria-label="사이트 메뉴">
            {PAGES.map((p) => (
              <button
                key={p.id}
                id={`btn_jobsite_tab_${p.id}`}
                type="button"
                className={p.id === tab ? `${styles.tab} ${styles.current}` : styles.tab}
                aria-current={p.id === tab ? 'page' : undefined}
                onClick={() => {
                  go(p.id)
                  onPage?.(p.id)
                }}
              >
                {p.label}
              </button>
            ))}
          </nav>
          {/* 오른쪽 아이콘은 장식. 누를 수 없다 */}
          <div className={styles.tools} aria-hidden="true">
            <Icon name="search" size={20} />
            <span className={styles.bell}>
              <Icon name="bell" size={20} />
            </span>
            <span className={styles.me}>나</span>
            <span className={styles.divider} />
            <span className={styles.biz}>기업 서비스</span>
          </div>
        </div>
      </header>

      <main className={styles.page}>
        {page === 'status' && (
          <StatusPage applications={applications} portfolioViews={portfolioViews} />
        )}
        {page === 'jobs' && <JobsPage postings={postings} {...shared} />}
        {opened && (
          <JobDetail
            key={opened.id}
            posting={opened}
            postings={postings}
            applied={applied}
            onApply={(id) => setApplied((cur) => new Set(cur).add(id))}
            applications={applications.length}
            {...shared}
          />
        )}
        {openId && !opened && (
          <div className={styles.missing}>
            <h1 className={styles.title}>공고를 찾을 수 없어요</h1>
            <p>마감됐거나 주소가 바뀐 공고예요.</p>
            <button
              id="btn_jobsite_to_list"
              type="button"
              className={styles.more}
              onClick={() => go('jobs')}
            >
              채용 공고 목록으로
            </button>
          </div>
        )}
        {page === 'portfolio' && <PortfolioPageView pages={portfolio} views={portfolioViews} />}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span className={styles.footerLogo}>{SITE}</span>
          <span>이용약관 · 개인정보 처리방침 · 고객센터 · 공지사항</span>
          <span>© 2026 {SITE}. 이 사이트는 게임 속 가상 서비스입니다.</span>
        </div>
      </footer>

      {/* 아래에 붙어 있는 띠. 포트폴리오로 보내고, 닫을 수 있다 */}
      {banner && page !== 'portfolio' && (
        <aside className={board.banner}>
          <div className={board.bannerInner}>
            <strong>포트폴리오를 공개해 두면 기업이 먼저 제안을 보내요.</strong>
            <button
              id="btn_jobsite_banner"
              type="button"
              className={board.bannerButton}
              onClick={() => go('portfolio')}
            >
              더 알아보기
            </button>
            <button
              id="btn_jobsite_banner_close"
              type="button"
              className={board.bannerClose}
              aria-label="닫기"
              onClick={() => setBanner(false)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </aside>
      )}
    </Browser>
  )
}

function StatusPage({
  applications,
  portfolioViews,
}: {
  applications: readonly Application[]
  portfolioViews: number
}) {
  const [all, setAll] = useState(false)
  const shown = all ? applications : applications.slice(0, FIRST_ROWS)
  const hidden = applications.length - shown.length

  return (
    <>
      <h1 className={styles.title}>지원 현황</h1>
      <section className={styles.board} aria-label="단계별 지원 수">
        <Stat label="지원 완료" value={applications.length} />
        <Stat label="서류 통과" value={0} />
        <Stat label="최종 합격" value={0} />
        <Stat label="불합격" value={applications.length} tone="reject" />
        <Stat label="포트폴리오 조회 (최근 30일)" value={portfolioViews} />
      </section>

      <p className={styles.notice}>
        <Icon name="doc" size={16} />
        최근 30일 동안 내 포트폴리오를 열어 본 기업이 없어요.
      </p>

      <div className={styles.table} role="table" aria-label="지원 목록">
        <div className={`${styles.tr} ${styles.th}`} role="row">
          <span role="columnheader">회사</span>
          <span role="columnheader">포지션</span>
          <span role="columnheader">지원일</span>
          <span role="columnheader">진행 상태</span>
        </div>
        {shown.map((a) => (
          <div key={a.id} className={styles.tr} role="row">
            <span className={styles.company} role="cell">
              {a.company}
            </span>
            <span className={styles.role} role="cell">
              {a.role}
            </span>
            <span className={styles.date} role="cell">
              {a.appliedAt}
            </span>
            <span role="cell">
              <span className={styles.badge}>불합격</span>
            </span>
          </div>
        ))}
      </div>
      {hidden > 0 && (
        <button
          id="btn_jobsite_more"
          type="button"
          className={styles.more}
          onClick={() => setAll(true)}
        >
          불합격 {hidden}건 더 보기
          <Icon name="down" size={16} />
        </button>
      )}
    </>
  )
}

function toggled(set: ReadonlySet<string>, id: string) {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function PortfolioPageView({ pages, views }: { pages: readonly PortfolioPage[]; views: number }) {
  return (
    <div className={styles.profileLayout}>
      <aside className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true" />
        <strong className={styles.profileName}>내 프로필</strong>
        <span className={styles.cardMeta}>그래픽 디자이너 · 신입</span>
        <dl className={styles.facts}>
          <dt>장 수</dt>
          <dd>{pages.length}</dd>
          <dt>조회 (최근 30일)</dt>
          <dd>{views}</dd>
          <dt>공개 상태</dt>
          <dd>전체 공개</dd>
          <dt>마지막 수정</dt>
          <dd>2주 전</dd>
        </dl>
      </aside>
      <section>
        <h1 className={styles.title}>내 포트폴리오</h1>
        <ol className={styles.pages}>
          {pages.map((p) => (
            <li key={p.no} className={styles.pageCard}>
              <div className={styles.pageThumb} style={thumb(p.title)}>
                {p.image ? (
                  <img
                    className={styles.photo}
                    src={`${import.meta.env.BASE_URL}images/${p.image}`}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  String(p.no).padStart(2, '0')
                )}
              </div>
              <strong className={styles.cardRole}>{p.title}</strong>
              <span className={styles.cardMeta}>{p.kind}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'reject' }) {
  return (
    <div className={styles.stat}>
      <span
        className={tone === 'reject' ? `${styles.statValue} ${styles.reject}` : styles.statValue}
      >
        {value}
      </span>
      <span className={styles.statLabel}>{label}</span>
    </div>
  )
}
