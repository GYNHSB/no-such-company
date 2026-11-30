import { expect, test, type Locator, type Page } from '@playwright/test'

// 3D 화면 속 UI(drei Html)는 화면 밖으로 그려질 수 있어서 클릭 이벤트를 직접 보낸다
const press = (target: Locator) => target.dispatchEvent('click')

/** 앱이 쓰는 스토어를 그대로 가져온다(같은 모듈이어야 같은 상태다) */
const store = (page: Page, file: string, run: string) =>
  page.evaluate(
    async ([f, body]) => {
      const url = performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .find((n) => n.includes(`/src/stores/${f}`))
      const mod = await import(/* @vite-ignore */ url!)
      new Function('m', body)(mod)
    },
    [file, run],
  )

/** 방을 걸어 물건을 누르는 대신 보는 것을 바꾼다 */
const look = (page: Page, view: 'room' | 'laptop' | 'phone' | 'bed' | 'mail') =>
  store(page, 'gameStore', `m.useGameStore.getState().openView('${view}')`)

const guide = (page: Page, text: string, timeout = 40_000) =>
  expect(page.getByText(text)).toBeVisible({ timeout })

/**
 * 혼잣말을 바로바로 넘기는 플레이어처럼, 밀린 혼잣말을 계속 비운다.
 * 다음 사건은 앞 장면의 혼잣말이 끝나야 오므로(#174), 넘기지 않으면 테스트가 혼잣말 길이만큼 기다려야 한다
 */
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

test('2일차를 처음부터 끝까지 플레이한다', async ({ page, isMobile }) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()
  // 안내는 혼잣말이 끝난 뒤에 뜬다(#196). 혼잣말을 넘겨야 바로 보인다
  await skipTalk(page)
  // 조작 안내가 떠 있는 동안은 안내 알림이 오지 않는다. 닫아야 온다
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('Escape')
  await guide(page, '책상 위 노트북을 확인하세요.')

  // 1일차는 day1.spec.ts가 본다. 여기서는 1일차가 끝난 것으로 치고 침대에 누워 2일차로 넘어간다
  await store(
    page,
    'storyStore',
    `m.useStoryStore.setState((s) => ({ story: { ...s.story, dayOver: true } }))`,
  )
  await look(page, 'bed')
  // 하루가 끝나 잠들면 그날의 정리가 뜬다. 다음 날로를 누르면 다음 날 카드가 나온다
  await page.getByRole('button', { name: '다음 날로' }).click()

  // 장면 1~2: 우편물 안내가 뜬다. 현관의 우편물을 집어 들면 겉봉이 보이고, 열어 보면 속 서류가 보인다
  await guide(page, '현관의 우편물을 확인하세요.')
  await store(page, 'storyStore', `m.useStoryStore.getState().inspect('interact_mail')`)
  await look(page, 'mail')
  await expect(page.getByText('DT 고객센터')).toBeVisible()
  await page.getByRole('button', { name: '열어 보기' }).click()
  await expect(page.getByText('신규 회선 개통 안내')).toBeVisible()
  await guide(page, '출근 시간입니다. 노트북을 켜세요.')
  await page.getByRole('button', { name: '내려놓기' }).click()

  // 장면 3: 노트북에 앉아 업무 자료를 열어 봐야 업무가 끝난다(#241)
  await look(page, 'laptop')
  // 노트북을 켜면 팀장 DM에 안 읽음 표시가 붙는다. 눌러 열어야 읽히고, 그때 업무 안내가 뜬다(#281)
  await guide(page, '팀장에게서 메시지가 왔습니다. 메신저에서 확인하세요.')
  await press(page.locator('#btn_work_open_dm_kim'))
  await guide(page, '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.')
  await press(page.locator('#btn_work_task_m_d2_morning_1'))

  // 장면 4: 모르는 계좌
  await guide(page, '휴대폰 알림이 도착했습니다. 휴대폰을 확인하세요.')
  await look(page, 'phone')
  // 손이 숨 쉬듯 움직여서 클릭 이벤트를 직접 보낸다
  await press(page.getByText('본인이 아니면 고객센터로', { exact: false }).first())
  // 휴대폰을 내려놓으면 밤이 된다(#241)
  await look(page, 'room')

  // 장면 5: 밤, 검색
  await guide(page, "밤이 되었습니다. 안내문에 나온 '세움파트너스'를 노트북으로 검색해 보세요.")
  await look(page, 'laptop')
  await page.locator('#input_search_query').fill('세움파트너스')
  await press(page.locator('#btn_search_submit'))
  await guide(page, '메모장에서 남은 빈칸 문장을 맞춰 보세요.')
  expect(errors).toEqual([])
})
