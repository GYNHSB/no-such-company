import { expect, test, type Locator, type Page } from '@playwright/test'

// 1일차부터 5일차 엔딩까지를 화면에서 한 판으로 이어서 플레이한다.
// 날마다의 테스트(dayN.spec.ts)는 앞날을 "끝난 것으로 치고" 넘어가므로, 날을 넘어 화면이 이어지는지는 여기서만 본다:
// 하루를 실제로 끝내고 잠들어 다음 날로 가고, 앞날에 맞춘 빈칸 문장과 넘기지 않은 요청이 엔딩까지 이어지는지.
// 엔진만으로 한 판을 도는 것은 src/data/days/fullRun.test.ts가 본다.

// 3D 화면 속 UI(drei Html)는 화면 밖으로 그려질 수 있어서 클릭 이벤트를 직접 보낸다
const press = (target: Locator) => target.dispatchEvent('click', undefined, { timeout: 30_000 })

/** 앱이 쓰는 스토어를 그대로 가져온다(같은 모듈이어야 같은 상태다) */
const store = (page: Page, file: string, run: string) =>
  page.evaluate(
    async ([f, body]) => {
      const url = performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .find((n) => n.includes(`/src/stores/${f}`))
      const mod = await import(/* @vite-ignore */ url!)
      return new Function('m', body)(mod)
    },
    [file, run],
  )

/** 방을 걸어 물건을 누르는 대신 보는 것을 바꾼다 */
const look = (page: Page, view: 'room' | 'laptop' | 'phone' | 'bed' | 'mail') =>
  store(page, 'gameStore', `m.useGameStore.getState().openView('${view}')`)

const guide = (page: Page, text: string, timeout = 60_000) =>
  expect(page.getByText(text)).toBeVisible({ timeout })

/** 휴대폰 앱 안에서 한 일을 엔진에 알린다. 앱 화면을 하나씩 누르는 것은 휴대폰 화면의 테스트가 본다 */
const did = (page: Page, objectId: string) =>
  store(
    page,
    'storyStore',
    `m.useStoryStore.getState().send({ type: 'interact', objectId: ${JSON.stringify(objectId)} })`,
  )

/** 엔진의 지금 상태에서 값을 읽는다 */
const story = <T>(page: Page, pick: string) =>
  store(page, 'storyStore', `return (${pick})(m.useStoryStore.getState().story)`) as Promise<T>

/** 그 사건이 실행될 때까지 기다린다 */
const fired = (page: Page, eventId: string) =>
  expect
    .poll(() => story<boolean>(page, `(s) => s.fired.includes(${JSON.stringify(eventId)})`), {
      timeout: 30_000,
    })
    .toBe(true)

/** 메모장에서 빈칸 문장을 맞춘다. 카드를 끌어다 놓는 화면은 메모장 화면의 테스트가 본다 */
const solve = (page: Page, sentenceId: string, cardId: string) =>
  store(
    page,
    'storyStore',
    `m.useStoryStore.getState().submit(${JSON.stringify(sentenceId)}, [${JSON.stringify(cardId)}])`,
  )

/**
 * 하루가 끝난 뒤 침대에 누워 다음 날로 넘어간다. 하루를 억지로 끝내지 않는다:
 * 그날이 실제로 끝나 있어야 그날의 정리가 뜨고 "다음 날로"가 나온다
 */
async function sleep(page: Page, day: number) {
  expect(await story<boolean>(page, '(s) => s.dayOver')).toBe(true)
  // 날짜 카드("그날 밤" 같은, 3.6초)가 떠 있는 동안에는 누워도 잠들지 않는다. 사람은 그 안에 침대까지 못 간다
  await expect.poll(() => story(page, '(s) => s.dateCard'), { timeout: 10_000 }).toBeNull()
  await look(page, 'room')
  await look(page, 'bed')
  await page.getByRole('button', { name: '다음 날로' }).click()
  await expect.poll(() => story<number>(page, '(s) => s.day'), { timeout: 20_000 }).toBe(day)
}

/** 혼잣말을 바로바로 넘기는 플레이어처럼, 밀린 혼잣말을 계속 비운다(다음 사건은 앞 장면의 혼잣말이 끝나야 온다) */
const skipTalk = (page: Page) =>
  page.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .find((n) => n.includes('/src/stores/monologueStore'))
    const { useMonologueStore } = await import(/* @vite-ignore */ url!)
    setInterval(() => {
      if (useMonologueStore.getState().queue.length) useMonologueStore.setState({ queue: [] })
    }, 200)
  })

// 5분쯤 걸려서 `pnpm e2e`에서는 빼고 `pnpm e2e:full`로 따로 돌린다(@full 표시)
test(
  '1일차부터 5일차 엔딩까지 한 판을 이어서 플레이한다',
  { tag: '@full' },
  async ({ page, isMobile }) => {
    test.skip(isMobile, '본편은 PC 브라우저 전용')
    test.setTimeout(900_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/')
    await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
    await page.keyboard.press('Space')
    await page.getByLabel('이름을 입력해 주세요.').fill('한결')
    await page.getByRole('button', { name: '시작하기' }).click()
    await skipTalk(page)
    // 조작 안내가 떠 있는 동안은 안내 알림이 오지 않는다. 닫아야 온다
    await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
    await page.keyboard.press('Escape')

    // ── 1일차: 합격, 면접, 업무 프로그램 설치, 입사 서류 ──
    await guide(page, '책상 위 노트북을 확인하세요.')
    await look(page, 'laptop')
    await press(page.locator('#btn_jobsite_close'))
    await press(page.locator('#btn_mail_close'))
    await guide(page, '문자가 도착했습니다. 휴대폰을 확인하세요.')
    await look(page, 'phone')
    await expect(page.getByText('서류 전형 결과를 메일로', { exact: false })).toBeVisible()
    await look(page, 'room')
    await look(page, 'laptop')
    await press(page.locator('#btn_mail_open_m_pass'))
    await press(page.locator('#btn_mail_list'))
    await expect(page.locator('#btn_mail_open_m_app')).toBeAttached({ timeout: 60_000 })
    await press(page.locator('#btn_mail_open_m_app'))
    await press(page.locator('#btn_install_interview_app'))
    await press(page.locator('#btn_interview_install'))
    await expect(page.locator('#btn_interview_join')).toBeVisible({ timeout: 10_000 })
    await press(page.locator('#btn_interview_join'))
    for (let i = 0; i < 3; i++) {
      const answer = page.locator('#btn_interview_answer_1')
      await expect(answer).toBeVisible({ timeout: 30_000 })
      await press(answer)
      await expect(answer).toBeHidden()
    }
    await expect(page.locator('#btn_mail_open_m_final')).toBeAttached({ timeout: 90_000 })
    await press(page.locator('#btn_mail_open_m_final'))
    await press(page.locator('#btn_install_work_app'))
    await press(page.locator('#btn_workapp_install'))
    await expect(page.locator('#btn_workapp_open')).toBeVisible({ timeout: 10_000 })
    await press(page.locator('#btn_workapp_open'))
    await guide(page, '입사 서류를 올리세요.')
    await press(page.locator('#btn_work_attach'))
    for (const f of await page.locator('[id^=btn_finder_file_]').all()) await press(f)
    await press(page.locator('#btn_finder_open'))
    await press(page.locator('#btn_work_send'))
    await guide(page, '근로 계약서에 서명해 보내세요.')
    const pad = page.getByRole('img', { name: /서명란/ })
    await pad.focus()
    await pad.press('Enter')
    await press(page.getByRole('button', { name: '서명 완료' }))
    await guide(page, '영상을 찍어 보내세요.')
    await press(page.locator('#btn_work_video_start'))
    await expect(page.locator('#btn_work_video_send')).toBeEnabled({ timeout: 30_000 })
    await press(page.locator('#btn_work_video_send'))
    await guide(page, '침대에 누워 하루를 마치세요.')

    // ── 2일차: 모르는 회선, 모르는 계좌, 밤의 검색 ──
    await sleep(page, 2)
    await guide(page, '현관의 우편물을 확인하세요.')
    await store(page, 'storyStore', `m.useStoryStore.getState().inspect('interact_mail')`)
    await look(page, 'mail')
    await expect(page.getByText('DT 고객센터')).toBeVisible()
    await page.getByRole('button', { name: '열어 보기' }).click()
    await expect(page.getByText('신규 회선 개통 안내')).toBeVisible()
    await guide(page, '출근 시간입니다. 노트북을 켜세요.')
    await page.getByRole('button', { name: '내려놓기' }).click()
    await look(page, 'laptop')
    // 업무 자료를 열어 봐야 업무가 끝나고, 은행 알림을 읽고 휴대폰을 내려놓으면 밤이 된다(#241)
    await press(page.locator('#btn_work_open_dm_kim'))
    await press(page.locator('#btn_work_task_m_d2_morning_1'))
    await guide(page, '휴대폰 알림이 도착했습니다. 휴대폰을 확인하세요.')
    await look(page, 'phone')
    await press(page.getByText('본인이 아니면 고객센터로', { exact: false }).first())
    await look(page, 'room')
    await guide(page, "밤이 되었습니다. 안내문에 나온 '세움파트너스'를 노트북으로 검색해 보세요.")
    await look(page, 'laptop')
    await page.locator('#input_search_query').fill('세움파트너스')
    await press(page.locator('#btn_search_submit'))
    await guide(page, '메모장에서 남은 빈칸 문장을 맞춰 보세요.')
    await solve(page, 's2_line', 'line_opened_mail')

    // ── 3일차: 팀장의 한마디, 전자 서명 요청(미룸), 계좌 세 개 ──
    await sleep(page, 3)
    await fired(page, 'd3_wake')
    await guide(page, '출근 시간입니다. 노트북을 켜세요.')
    await look(page, 'laptop')
    // 팀장 DM을 눌러 읽어야 답하기가 나온다(#237)
    await press(page.locator('#btn_work_open_dm_kim'))
    await page.getByRole('button', { name: /아무것도 아니에요/ }).click({ timeout: 60_000 })
    await guide(page, '이제부터 조사는 휴대폰으로, 웹캠이 보지 않는 곳에서 하세요.')
    await guide(page, '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.')
    await press(page.locator('#btn_work_task_m_d3_work_1'))
    await page.getByRole('button', { name: /급한 업무부터/ }).click({ timeout: 60_000 })
    await guide(page, '침대 쪽이나 현관 쪽으로 가서 휴대폰을 확인하세요.')
    await look(page, 'phone')
    // 2일차에 열어 둔 은행 앱이 그대로 떠 있다(잠금 화면의 알림이 아니다). 새로 생긴 계좌를 눌러 본다
    await press(page.getByRole('button', { name: /거래 내역 보기/ }).nth(1))
    await guide(page, '침대에 누워 하루를 마치세요.')

    // ── 4일차: 음성 녹음 요청(미룸), 면접 녹화와 SNS와 블라블라, 항의 문자, 영상 요청(미룸) ──
    await sleep(page, 4)
    await fired(page, 'd4_wake')
    await guide(page, '출근 시간입니다. 노트북을 켜세요.')
    await look(page, 'laptop')
    await press(page.locator('#btn_work_open_dm_kim'))
    await press(page.locator('#btn_work_task_m_d4_morning_1'))
    await page.getByRole('button', { name: /감기 기운이 있어서요/ }).click({ timeout: 60_000 })
    await guide(page, '웹캠이 보지 않는 곳에서 면접 녹화를 다시 보세요.')
    await look(page, 'phone')
    await did(page, 'phone_video_end:interview_recording')
    await guide(page, '칭찬받은 "포트폴리오 세 번째 장"을 직접 확인해 보세요.')
    await did(page, 'phone_photo:sns_handwriting:2')
    await guide(page, '같은 칭찬을 들은 사람이 또 있는지 블라블라에서 찾아보세요.')
    await did(page, 'phone_post:blabla_daon')
    await guide(page, '문자가 계속 도착하고 있습니다.')
    await did(page, 'phone_read:d4-sms-victim-1')
    await look(page, 'room')
    await look(page, 'laptop')
    await press(page.locator('#btn_work_open_dm_kim'))
    await page.getByRole('button', { name: /웹캠이 고장 난 것 같아요/ }).click({ timeout: 60_000 })
    await guide(page, '메모장에서 남은 빈칸 문장을 맞춰 보세요.')
    await solve(page, 's4_praise', 'my_sns_post')
    await solve(page, 's4_others', 'blabla_posts')

    // ── 5일차: 출석 요구서, 취임식(넘기지 않음), 마지막 증거와 문장, 신고 ──
    await sleep(page, 5)
    await fired(page, 'd5_wake')
    // 앞날에 맞춘 문장 세 개가 5일차까지 이어져 있다(억지로 넣지 않았다)
    expect(await story<string[]>(page, '(s) => [...s.solved].sort()')).toEqual([
      's2_line',
      's4_others',
      's4_praise',
    ])
    await guide(page, '현관에 우편물이 도착했습니다.')
    await did(page, 'interact_mail')
    await did(page, 'mail_read:d5-post-summons')
    await look(page, 'laptop')
    await guide(page, '오전 10시입니다. 노트북에서 취임식에 접속하세요.')
    await page.getByRole('button', { name: /천천히 읽어 보고/ }).click({ timeout: 60_000 })
    await page.getByRole('button', { name: /목이 잠겨서요/ }).click({ timeout: 60_000 })
    await guide(page, '웹캠이 보지 않는 곳에서 휴대폰을 여세요.')
    await look(page, 'phone')
    await did(page, 'phone_remote_admin')
    await guide(page, '메모장에서 마지막 문장을 완성하세요.')
    await solve(page, 's5_same_person', 'admin_account')
    await guide(page, '5일차가 끝나 갑니다.')
    await did(page, 'phone_call_connected:112')

    // 엔딩: 닷새 동안 넘기지 않았고 문장 네 개를 다 맞췄으므로 "휴, 위험했다"
    await page.getByText('클릭하면 결과를 봐요').click({ timeout: 120_000 })
    await expect(page.getByRole('article', { name: '결과 카드' })).toContainText('휴, 위험했다')
    expect(errors).toEqual([])
  },
)
