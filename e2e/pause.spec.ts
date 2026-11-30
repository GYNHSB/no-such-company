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

const game = <T>(page: Page, expr: string) =>
  store<T>(page, 'gameStore', `return m.useGameStore.getState().${expr}`)

test('방에서 Esc를 누르면 게임이 멈추고 설정 창이 뜬다. 소리를 끄고, 시작 화면으로 갔다가 이어할 수 있다', async ({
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
  await expect(page.getByText('책상 위 노트북을 확인하세요.')).toBeVisible({ timeout: 30_000 })

  // 방에서 Esc를 누르면 멈추고 설정 창이 뜬다
  const pause = page.getByRole('dialog', { name: '일시정지' })
  await store(page, 'gameStore', 'm.useGameStore.setState({ hasPhone: true })')
  await page.keyboard.press('Escape')
  await expect(pause).toBeVisible()
  expect(await game<boolean>(page, 'paused')).toBe(true)
  await expect(pause.getByText('진행은 자동으로 저장돼요.', { exact: false })).toBeVisible()

  // 멈춘 동안은 휴대폰 꺼내기(Q) 같은 게임의 키가 먹히지 않는다
  await page.keyboard.press('KeyQ')
  expect(await game<string>(page, 'view')).toBe('room')

  // 소리를 끄면 단추가 "소리 켜기"로 바뀌고, 브라우저에 기억한다
  await pause.getByRole('button', { name: '소리 끄기' }).click()
  await expect(pause.getByRole('button', { name: '소리 켜기' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(await page.evaluate(() => localStorage.getItem('sign-game:settings'))).toContain(
    '"muted":true',
  )

  // 돌아가기 단추나 Esc로 닫으면 다시 움직인다
  await pause.getByRole('button', { name: /게임으로 돌아가기/ }).click()
  await expect(pause).toBeHidden()
  expect(await game<boolean>(page, 'paused')).toBe(false)

  // 몸이 끼었을 때 시작 자리로 돌아가기를 누르면 설정 창이 닫히고 게임이 이어지며, 몸을 옮겨 달라는 요청이 간다(#289)
  await page.keyboard.press('Escape')
  await expect(pause).toBeVisible()
  await pause.getByRole('button', { name: '시작 자리로 돌아가기' }).click()
  await expect(pause).toBeHidden()
  expect(await game<boolean>(page, 'paused')).toBe(false)
  expect(await game<number>(page, 'backToStart')).toBe(1)

  // 시작 화면으로 갔다가 이어하기를 누르면 그 자리에서 이어진다
  await page.keyboard.press('Escape')
  await expect(pause).toBeVisible()
  await pause.getByRole('button', { name: '시작 화면으로' }).click()
  // 시작 화면은 처음처럼 영상부터 나온다. 아무 키로 건너뛴다
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '이어하기' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: '이어하기' }).click()
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  expect(await game<boolean>(page, 'paused')).toBe(false)
  expect(await game<boolean>(page, 'hasPhone')).toBe(true)

  // 끈 소리는 이어해도 그대로다
  expect(
    await store<boolean>(page, 'settingsStore', 'return m.useSettingsStore.getState().muted'),
  ).toBe(true)
  expect(errors).toEqual([])
})
