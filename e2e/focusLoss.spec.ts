/// <reference lib="dom" />
// 카메라를 페이지 안에서 읽으므로 이 파일에만 브라우저 타입(performance, window)을 붙인다
import { expect, test, type Page } from '@playwright/test'

// "동작 줄이기"를 켜면 커서 쪽으로 고개가 기울지 않아서, 보는 방향이 바뀌는 것은 몸을 돌릴 때뿐이다.
// 이때는 시작 영상 없이 바로 이름 칸이 나온다
test.use({ reducedMotion: 'reduce' })

/**
 * 방 캔버스의 카메라가 보는 방향(y축 회전, 라디안)과 그 캔버스의 시계(초).
 * 앱이 쓰는 R3F 모듈을 그대로 가져와 캔버스마다 둔 상태(_roots)에서 읽는다(같은 모듈이어야 같은 상태다).
 * 화면을 찍어 비교하면 다른 E2E와 함께 돌아 느려졌을 때 몸이 바닥 위에서 출렁이는 것까지 잡혀서, 방향만 읽는다
 */
const view = (page: Page) =>
  page.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .find((n) => n.includes('@react-three_fiber'))
    const { _roots } = await import(/* @vite-ignore */ url!)
    for (const root of _roots.values()) {
      const state = root.store.getState()
      if (!state.gl.domElement.isConnected) continue
      const { x, y, z, w } = state.camera.quaternion
      return {
        yaw: Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)),
        time: state.clock.elapsedTime as number,
      }
    }
    throw new Error('방 캔버스를 찾지 못했어요')
  })

/** 캔버스가 0.5초 넘게 더 그리는 동안 보는 방향이 얼마나 돌았는지(라디안, 0~π) */
const turned = async (page: Page) => {
  const before = await view(page)
  let after = before
  await expect
    .poll(async () => (after = await view(page)).time - before.time, { timeout: 30_000 })
    .toBeGreaterThan(0.5)
  return Math.abs(Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw)))
}

/** 몸을 돌리는 동안 0.5초에 도는 각도는 이보다 크고(1초에 2.1라디안을 돈다), 멈춰 있으면 이보다 작다(0) */
const TURNING = 0.2
const STILL = 0.01

test('몸을 돌리는 키를 누른 채 창이 포커스를 잃으면 멈추고, 돌아와서 다시 누르면 돈다(#287)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(120_000)
  await page.goto('/')
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('Escape')
  expect(await turned(page)).toBeLessThan(STILL)

  // D를 누르고 있으면 돈다
  await page.keyboard.down('KeyD')
  expect(await turned(page)).toBeGreaterThan(TURNING)

  // 키를 뗀 신호 없이(키는 누른 채로) 창이 포커스를 잃으면 멈춘다
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  expect(await turned(page)).toBeLessThan(STILL)

  // 돌아와서 다시 누르면 다시 돈다
  await page.keyboard.up('KeyD')
  await page.keyboard.down('KeyD')
  expect(await turned(page)).toBeGreaterThan(TURNING)
  await page.keyboard.up('KeyD')
})
