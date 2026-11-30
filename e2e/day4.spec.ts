import { expect, test, type Page } from '@playwright/test'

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

/** 휴대폰 앱 안에서 한 일을 엔진에 알린다. 앱 화면을 하나씩 누르는 것은 휴대폰 화면의 테스트가 본다 */
const phoneDid = (page: Page, objectId: string) =>
  store(
    page,
    'storyStore',
    `m.useStoryStore.getState().send({ type: 'interact', objectId: ${JSON.stringify(objectId)} })`,
  )

/** 날짜 카드가 끝나고 그날의 첫 사건이 실행될 때까지 기다린다. 그 전에 누른 것은 엔진이 받지 않는다 */
const dayStarted = (page: Page, day: number) =>
  expect
    .poll(
      () =>
        page.evaluate(async (wake) => {
          const url = performance
            .getEntriesByType('resource')
            .map((r) => r.name)
            .find((n) => n.includes('/src/stores/storyStore'))
          const { useStoryStore } = await import(/* @vite-ignore */ url!)
          return useStoryStore.getState().story.fired.includes(wake)
        }, `d${day}_wake`),
      { timeout: 20_000 },
    )
    .toBe(true)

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

test('4일차를 처음부터 끝까지 플레이한다', async ({ page, isMobile }) => {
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

  // 1~3일차는 다른 테스트가 본다. 여기서는 끝난 것으로 치고 4일차로 넘어간다
  for (const day of [2, 3, 4]) {
    await sleepToNextDay(page)
    await dayStarted(page, day)
  }
  await guide(page, '출근 시간입니다. 노트북을 켜세요.')

  // 장면 1: 업무 자료를 열어 봐야 업무가 끝나고 음성 녹음 요청이 온다(#241)
  await look(page, 'laptop')
  // 노트북을 켜면 팀장 DM에 안 읽음 표시가 붙는다. 눌러 열어야 읽힌다(#281)
  await page.locator('#btn_work_open_dm_kim').dispatchEvent('click')
  await page
    .locator('#btn_work_task_m_d4_morning_1')
    .dispatchEvent('click', undefined, { timeout: 60_000 })
  await page.getByRole('button', { name: /감기 기운이 있어서요/ }).click({ timeout: 60_000 })
  await guide(page, '웹캠이 보지 않는 곳에서 면접 녹화를 다시 보세요.')

  // 장면 2~4: 휴대폰으로 면접 녹화, 내 SNS, 블라블라를 본다
  await look(page, 'phone')
  await phoneDid(page, 'phone_video_end:interview_recording')
  await guide(page, '칭찬받은 "포트폴리오 세 번째 장"을 직접 확인해 보세요.')
  await phoneDid(page, 'phone_photo:sns_handwriting:2')
  await guide(page, '같은 칭찬을 들은 사람이 또 있는지 블라블라에서 찾아보세요.')
  await phoneDid(page, 'phone_post:blabla_daon')

  // 장면 5: 항의 문자
  await guide(page, '문자가 계속 도착하고 있습니다.')
  await phoneDid(page, 'phone_read:d4-sms-victim-1')

  // 장면 6: 다시 온 요구. 선택지는 노트북 앞에서만 뜬다
  await look(page, 'room')
  await look(page, 'laptop')
  await page.locator('#btn_work_open_dm_kim').dispatchEvent('click')
  await page.getByRole('button', { name: /웹캠이 고장 난 것 같아요/ }).click({ timeout: 60_000 })
  await guide(page, '메모장에서 남은 빈칸 문장을 맞춰 보세요.')
  expect(errors).toEqual([])
})
