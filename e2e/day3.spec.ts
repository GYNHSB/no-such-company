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
const look = (page: Page, view: 'room' | 'laptop' | 'phone' | 'bed') =>
  store(page, 'gameStore', `m.useGameStore.getState().openView('${view}')`)

const guide = (page: Page, text: string, timeout = 40_000) =>
  expect(page.getByText(text)).toBeVisible({ timeout })

/** 그날이 끝난 것으로 치고 침대에 누워 다음 날로 넘어간다 */
async function sleepToNextDay(page: Page) {
  await store(
    page,
    'storyStore',
    `m.useStoryStore.setState((s) => ({ story: { ...s.story, dayOver: true } }))`,
  )
  await look(page, 'room')
  await look(page, 'bed')
  // 하루가 끝나 잠들면 그날의 정리가 뜬다. 다음 날로를 누르면 다음 날 카드가 나온다
  await page.getByRole('button', { name: '다음 날로' }).click()
}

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

test('3일차를 처음부터 끝까지 플레이한다', async ({ page, isMobile }) => {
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

  // 1, 2일차는 다른 테스트가 본다. 여기서는 끝난 것으로 치고 3일차로 넘어간다
  await sleepToNextDay(page)
  await guide(page, '현관의 우편물을 확인하세요.')
  await sleepToNextDay(page)
  await guide(page, '출근 시간입니다. 노트북을 켜세요.')

  // 장면 1: 팀장의 한마디와 답. 팀장 DM을 눌러 읽어야 답하기가 나온다(#237)
  await look(page, 'laptop')
  await guide(page, '팀장에게서 메시지가 왔습니다. 메신저에서 확인하세요.')
  await press(page.locator('#btn_work_open_dm_kim'))
  await page.getByRole('button', { name: /아무것도 아니에요/ }).click()

  // 장면 2~3: 결심, 업무 자리가 지나가고 전자 서명 요청이 온다
  await guide(page, '이제부터 조사는 휴대폰으로, 웹캠이 보지 않는 곳에서 하세요.')
  // 업무 자료를 눌러 봐야 자료에 대한 혼잣말이 나오고 서명 요청으로 넘어간다(#238)
  await guide(page, '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.')
  await press(page.locator('#btn_work_task_m_d3_work_1'))
  await page.getByRole('button', { name: /급한 업무부터/ }).click({ timeout: 60_000 })

  // 장면 4: 휴대폰으로 확인
  await guide(page, '침대 쪽이나 현관 쪽으로 가서 휴대폰을 확인하세요.')
  await look(page, 'phone')
  // 손이 숨 쉬듯 움직여서 클릭 이벤트를 직접 보낸다
  await press(page.getByText('명의 계좌 3개', { exact: false }).first())
  await guide(page, '침대에 누워 하루를 마치세요.')
  expect(errors).toEqual([])
})
