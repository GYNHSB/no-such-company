import { expect, test, type Page } from '@playwright/test'

/** 앱이 쓰는 스토어 모듈을 그대로 가져와 코드를 돌리고 그 결과를 돌려준다(같은 모듈이어야 같은 상태다) */
const store = <T>(page: Page, file: string, body: string) =>
  page.evaluate(
    async ([f, code]) => {
      const url = performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .find((n) => n.includes(`/src/stores/${f}`))
      const mod = await import(/* @vite-ignore */ url!)
      return new Function('m', code)(mod)
    },
    [file, body],
  ) as Promise<T>

const viewOf = (page: Page) =>
  store<string>(page, 'gameStore', 'return m.useGameStore.getState().view')

/** 오른쪽 아래 소지품 칸의 휴대폰. 새 알림이 있으면 이름에 "새 알림"이 붙는다 */
const phoneSlot = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '소지품' }).getByRole('button', { name, exact: true })

test('노트북을 보는 중에도 소지품 칸이 보이고, 새 메시지 점과 휴대폰 꺼내기 키가 맞게 동작한다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('Escape')

  // 휴대폰을 집은 채로 노트북 앞에 앉는다
  await store(page, 'gameStore', 'm.useGameStore.setState({ hasPhone: true })')
  await store(page, 'gameStore', "m.useGameStore.getState().openView('seat')")
  await store(page, 'gameStore', "m.useGameStore.getState().openView('laptop')")
  await expect(phoneSlot(page, '휴대폰')).toBeVisible()

  // 메시지가 오면 빨간 점이 생긴다(이름에 "새 알림")
  await store(
    page,
    'phoneStore',
    `m.usePhoneStore.getState().receive(
      { id: 'e2e-sms', channel: 'sms', from: '테스트', time: '10:00', body: '새 문자' },
      { day: 1, week: 1, weekday: '월', title: '입사' },
    )`,
  )
  await store(page, 'gameStore', 'm.useGameStore.getState().buzzPhone()')
  await expect(phoneSlot(page, '휴대폰, 새 알림')).toBeVisible()

  // 검색창에 커서가 있으면 Q는 글자로 들어가고 휴대폰을 꺼내지 않는다. 칸의 Q 표시도 숨는다
  await store(page, 'laptopStore', "m.showOnLaptop('search')")
  const search = page.locator('#input_search_query')
  await search.focus()
  await expect(phoneSlot(page, '휴대폰, 새 알림').locator('kbd')).toHaveCount(0)
  await page.keyboard.press('KeyQ')
  await expect(search).toHaveValue('q')
  expect(await viewOf(page)).toBe('laptop')

  // 검색창에서 커서를 빼면 Q로 꺼내고, 내려놓으면 노트북으로 돌아온다
  await search.blur()
  await expect(phoneSlot(page, '휴대폰, 새 알림').locator('kbd')).toHaveText('Q')
  await page.keyboard.press('KeyQ')
  await expect.poll(() => viewOf(page)).toBe('phone')
  await page.keyboard.press('Escape')
  await expect.poll(() => viewOf(page)).toBe('laptop')

  // 메시지를 읽으면 점이 사라진다
  await store(page, 'phoneStore', "m.usePhoneStore.getState().markRead(['e2e-sms'])")
  await expect(phoneSlot(page, '휴대폰')).toBeVisible()
  expect(errors).toEqual([])
})
