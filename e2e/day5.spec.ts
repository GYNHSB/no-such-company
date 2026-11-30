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

/** 시작 화면을 지나 1일차가 시작될 때까지 간다 */
async function startGame(page: Page) {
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
}

/** 1~4일차는 다른 테스트가 본다. 끝난 것으로 치고 5일차로 넘어간다 */
async function toDay5(page: Page, wake: string) {
  for (const day of [2, 3, 4]) {
    await sleepToNextDay(page)
    await dayStarted(page, day)
  }
  await sleepToNextDay(page)
  await fired(page, wake)
}

/** 그 사건이 실행될 때까지 기다린다 */
const fired = (page: Page, eventId: string) =>
  expect
    .poll(
      () =>
        page.evaluate(async (id) => {
          const url = performance
            .getEntriesByType('resource')
            .map((r) => r.name)
            .find((n) => n.includes('/src/stores/storyStore'))
          const { useStoryStore } = await import(/* @vite-ignore */ url!)
          return useStoryStore.getState().story.fired.includes(id)
        }, eventId),
      { timeout: 30_000 },
    )
    .toBe(true)

/** 현관의 우편물을 집어 들고 속 서류를 펼쳐 본 것으로 엔진에 알린다. 우편물 화면은 2일차 테스트가 본다 */
async function readMail(page: Page, messageId: string) {
  await phoneDid(page, 'interact_mail')
  await phoneDid(page, `mail_read:${messageId}`)
}

/** 엔딩 장면을 건너뛰고 결과 카드의 결말 이름을 본다 */
async function expectEnding(page: Page, title: string) {
  // 마지막 혼잣말이 다 나온 뒤에 엔딩 장면이 뜬다
  await page.getByText('클릭하면 결과를 봐요').click({ timeout: 120_000 })
  await expect(page.getByRole('article', { name: '결과 카드' })).toContainText(title)
}

test('요청을 넘기지 않고 취임식을 거절한 뒤 신고하면 "휴, 위험했다"로 끝난다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await startGame(page)
  await toDay5(page, 'd5_wake')
  // 앞날의 빈칸 문장 세 개는 맞춘 것으로 친다
  await store(
    page,
    'storyStore',
    `m.useStoryStore.setState((s) => ({ story: { ...s.story, solved: ['s2_line', 's4_praise', 's4_others'] } }))`,
  )

  // 장면 1~3: 출석 요구서, 취임식 초대, 화상 취임식
  await guide(page, '현관에 우편물이 도착했습니다.')
  await readMail(page, 'd5-post-summons')
  await look(page, 'laptop')
  await guide(page, '오전 10시입니다. 노트북에서 취임식에 접속하세요.')
  await page.getByRole('button', { name: /천천히 읽어 보고/ }).click({ timeout: 60_000 })
  await page.getByRole('button', { name: /목이 잠겨서요/ }).click({ timeout: 60_000 })

  // 장면 5: 마지막 증거와 마지막 문장
  await guide(page, '웹캠이 보지 않는 곳에서 휴대폰을 여세요.')
  await look(page, 'phone')
  await phoneDid(page, 'phone_remote_admin')
  await guide(page, '메모장에서 마지막 문장을 완성하세요.')
  await store(
    page,
    'storyStore',
    `m.useStoryStore.getState().submit('s5_same_person', ['admin_account'])`,
  )

  // 장면 6: 신고
  await guide(page, '5일차가 끝나 갑니다.', 60_000)
  await phoneDid(page, 'phone_call_connected:112')
  await expectEnding(page, '휴, 위험했다')

  // 처음부터 다시
  await page.getByRole('button', { name: /처음부터 다시/ }).click()
  await guide(page, '책상 위 노트북을 확인하세요.')
  expect(errors).toEqual([])
})

test('요청 세 가지에 모두 응했으면 취임식 없이 등기 우편이 오고 공범으로 끝난다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(240_000)

  await startGame(page)
  // 3·4일차의 요청 세 가지에 응한 것으로 친다
  await store(
    page,
    'storyStore',
    `m.useStoryStore.setState((s) => ({ story: { ...s.story, flags: { ...s.story.flags, 'given:signature': true, 'given:voice': true, 'given:video': true } } }))`,
  )
  await toDay5(page, 'd5_wake_given')
  await readMail(page, 'd5-post-registry')
  await expectEnding(page, '공범')
})

test('취임식에서 서명하면 그 자리에서 공범으로 끝난다', async ({ page, isMobile }) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(240_000)

  await startGame(page)
  await toDay5(page, 'd5_wake')
  await readMail(page, 'd5-post-summons')
  await look(page, 'laptop')
  await page.getByRole('button', { name: '서명한다' }).click({ timeout: 60_000 })
  await expectEnding(page, '공범')
})

test('원격 초기화가 시작되면 남은 시간이 뜨고, 공유기 전원을 뽑으면 멈춘다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await startGame(page)
  await toDay5(page, 'd5_wake')
  // 4일차까지 의심스러운 답을 골라 온 것으로 친다. 취임식의 두 답을 더하면 70을 넘는다
  await store(
    page,
    'storyStore',
    `m.useStoryStore.setState((s) => ({ story: { ...s.story, suspicion: 60 } }))`,
  )

  await guide(page, '현관에 우편물이 도착했습니다.')
  await readMail(page, 'd5-post-summons')
  await look(page, 'laptop')
  await guide(page, '오전 10시입니다. 노트북에서 취임식에 접속하세요.')
  await page.getByRole('button', { name: /천천히 읽어 보고/ }).click({ timeout: 60_000 })
  await page.getByRole('button', { name: /마이크가 이상한/ }).click({ timeout: 60_000 })

  // 장면 4: 원격 초기화. 방으로 나와도 남은 시간이 보인다
  await guide(page, '공유기 전원을 뽑으세요!')
  await look(page, 'room')
  const timer = page.getByRole('timer', { name: '원격 초기화 남은 시간' })
  await expect(timer).toBeVisible()

  // 방의 멀티탭에서 플러그를 고른 것으로 엔진에 알린다. 다른 플러그를 뽑으면 멈추지 않는다
  await store(page, 'storyStore', `m.useStoryStore.getState().inspect('interact_plug_lamp')`)
  await expect(timer).toBeVisible()
  await store(page, 'storyStore', `m.useStoryStore.getState().inspect('interact_plug_router')`)
  await expect(timer).toBeHidden()
  await guide(page, '웹캠이 보지 않는 곳에서 휴대폰을 여세요.')
  await look(page, 'laptop')
  await expect(page.getByText('네트워크 연결이 끊겨 초기화가 멈췄습니다')).toBeVisible()
  expect(errors).toEqual([])
})
