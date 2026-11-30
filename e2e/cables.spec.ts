import { expect, test, type Page } from '@playwright/test'

// 전선 정리 미니게임을 방에서 열어 선을 끌고, 플러그를 뽑았다 꽂고, 찍찍이로 묶고, 나온 뒤에 그 모양이 남는지 본다.
// 줄의 계산은 src/minigames/cables/rope.test.ts가 본다.

/** 앱이 쓰는 스토어를 그대로 가져온다(같은 모듈이어야 같은 상태다) */
const game = <T>(page: Page, run: string) =>
  page.evaluate(async (body) => {
    const url = performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .find((n) => n.includes('/src/stores/gameStore'))
    const mod = await import(/* @vite-ignore */ url!)
    return new Function('s', body)(mod.useGameStore)
  }, run) as Promise<T>

/** 미니게임이 개발 서버에서 창에 걸어 두는 값으로, 줄의 한 마디가 화면의 어디인지 읽는다. at은 줄에서의 자리(0~1) */
const nodeAt = (page: Page, rope: number, at: number) =>
  page.evaluate(
    ([k, f]) => {
      const peek = (
        globalThis as unknown as {
          __cables: {
            ropes: { n: number; p: Float32Array }[]
            toScreen: (p: number[]) => [number, number]
          }
        }
      ).__cables
      const i = Math.floor((peek.ropes[k].n - 1) * f)
      return peek.toScreen(Array.from(peek.ropes[k].p.slice(i * 3, i * 3 + 3)))
    },
    [rope, at],
  )

const ROUTER = 2

test('전선 정리 미니게임을 열어 선을 끌고 플러그를 뽑으면 나온 뒤에도 그대로다', async ({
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
  // 조작 안내가 떠 있는 동안은 안내 알림이 오지 않는다. 닫아야 온다
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('Escape')
  await expect(page.getByText('책상 위 노트북을 확인하세요.')).toBeVisible({ timeout: 60_000 })

  // 방에서 쭈그려 앉아 의자를 빼고 전선 뭉치를 고른 것으로 친다(걷고 겨누는 것은 여기서 보지 않는다)
  await game(page, `s.getState().openView('cables')`)
  await page.waitForFunction(() => '__cables' in globalThis, null, { timeout: 60_000 })
  const help = page.getByText('왼쪽 단추: 선, 플러그, 물건 잡기', { exact: false })
  await expect(help).toBeVisible()
  // 줄이 가라앉으면 엇갈린 곳을 센다. 처음에는 얽혀 있다
  const crossed = page.locator('[data-crossings]')
  await expect
    .poll(async () => Number(await crossed.getAttribute('data-crossings')), { timeout: 20_000 })
    .toBeGreaterThan(3)

  // 선풍기 선의 가운데를 잡아 끈다. 놓으면 그 모양이 스토어에 적힌다
  const before = await nodeAt(page, 3, 0.5)
  await page.mouse.move(...before)
  await page.mouse.down()
  await page.mouse.move(before[0] + 160, before[1] + 90, { steps: 20 })
  await page.mouse.up()
  await expect.poll(() => game<boolean>(page, `return s.getState().cables !== null`)).toBe(true)
  const after = await nodeAt(page, 3, 0.5)
  expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeGreaterThan(60)

  // 공유기 플러그를 잡아 바닥에 내려놓으면 뽑힌다
  const plug = await nodeAt(page, ROUTER, 0)
  await page.mouse.move(...plug)
  await page.mouse.down()
  await page.mouse.move(plug[0] - 20, plug[1] + 150, { steps: 20 })
  await page.mouse.up()
  expect(await game<string[]>(page, `return s.getState().unplugged`)).toEqual(['router'])

  // 다시 잡아 제 구멍 위에서 놓으면 꽂힌다
  const lying = await nodeAt(page, ROUTER, 0)
  await page.mouse.move(...lying)
  await page.mouse.down()
  await page.mouse.move(...plug, { steps: 25 })
  await page.waitForTimeout(600)
  await page.mouse.up()
  expect(await game<string[]>(page, `return s.getState().unplugged`)).toEqual([])

  // 찍찍이를 집어, 서로 다른 두 선이 붙어 있는 곳을 누르면 묶인다
  const close = await page.evaluate(() => {
    const { ropes } = (
      globalThis as unknown as {
        __cables: {
          ropes: { n: number; p: Float32Array }[]
          toScreen: (p: number[]) => [number, number]
        }
      }
    ).__cables
    for (let k = 0; k < ropes.length; k++)
      for (let m = k + 1; m < ropes.length; m++)
        for (let i = 4; i < ropes[k].n - 4; i++)
          for (let j = 4; j < ropes[m].n - 4; j++) {
            const d = Math.hypot(
              ropes[k].p[i * 3] - ropes[m].p[j * 3],
              ropes[k].p[i * 3 + 1] - ropes[m].p[j * 3 + 1],
              ropes[k].p[i * 3 + 2] - ropes[m].p[j * 3 + 2],
            )
            if (d < 0.012) return [k, i / (ropes[k].n - 1)]
          }
    return null
  })
  expect(close).not.toBeNull()
  const strap = page.getByRole('button', { name: /찍찍이/ })
  await expect(strap).toHaveText('찍찍이 6개')
  await strap.click()
  await page.mouse.click(...(await nodeAt(page, close![0], close![1])))
  await expect(strap).toHaveText('찍찍이 5개')
  expect(await game<number>(page, `return s.getState().cableTies.length`)).toBe(1)

  // Esc로 나오면 방으로 돌아오고, 놓아 둔 모양이 저장에 남는다
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  expect(await game<string>(page, `return s.getState().view`)).toBe('room')
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.values(localStorage).some((value) => value.includes('"cables":{"dryer"')),
      ),
    )
    .toBe(true)
  expect(errors).toEqual([])
})
