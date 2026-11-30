import { expect, test, type Locator, type Page } from '@playwright/test'

// 3D 화면 속 UI(drei Html)는 화면 밖으로 그려질 수 있어서 클릭 이벤트를 직접 보낸다
const press = (target: Locator) => target.dispatchEvent('click')

/** 방을 걸어 물건을 누르는 대신, 앱이 쓰는 gameStore로 보는 것을 바꾼다 */
async function look(page: Page, view: 'room' | 'laptop' | 'phone') {
  await page.evaluate(async (v) => {
    const url = performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .find((n) => n.includes('/src/stores/gameStore'))
    const { useGameStore } = await import(/* @vite-ignore */ url!)
    useGameStore.getState().openView(v)
  }, view)
}

// 혼잣말은 한 줄에 몇 초씩 걸려 뒤로 밀린다. 첫 줄만 확인하고 나머지는 안내 문구로 확인한다
const say = (page: Page, text: string) =>
  expect(page.getByRole('status').filter({ hasText: text })).toBeAttached({ timeout: 20_000 })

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

test('1일차를 처음부터 끝까지 플레이한다', async ({ page, isMobile }) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()

  // 장면 1: 날짜 카드 뒤 조작 안내. 닫아야 혼잣말과 안내 알림이 시작된다
  await expect(page.getByRole('dialog', { name: '조작 안내' })).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('Escape')
  await say(page, '나는 한결.')
  // 스페이스: 한 번은 줄을 끝까지, 한 번 더는 다음 줄로
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  await say(page, '서른 살. 취업 준비 6년 차.')
  // 여기서부터는 혼잣말을 바로 넘긴다. 안내는 혼잣말이 끝난 뒤에 뜬다(#196)
  await skipTalk(page)
  await expect(page.getByText('책상 위 노트북을 확인하세요.')).toBeVisible()

  // 장면 2: 취업 사이트 → 메일함
  await look(page, 'laptop')
  await press(page.locator('#btn_jobsite_close'))
  await press(page.locator('#btn_mail_close'))

  // 장면 3: 문자
  await expect(page.getByText('문자가 도착했습니다. 휴대폰을 확인하세요.')).toBeVisible({
    timeout: 10_000,
  })
  await look(page, 'phone')
  await expect(page.getByText('서류 전형 결과를 메일로', { exact: false })).toBeVisible()
  await look(page, 'room')

  // 장면 4: 합격 메일과 면접 앱 메일
  await look(page, 'laptop')
  // 메일은 열어 봐야 다음 메일이 온다
  await press(page.locator('#btn_mail_open_m_pass'))
  await press(page.locator('#btn_mail_list'))
  await expect(page.locator('#btn_mail_open_m_app')).toBeAttached({ timeout: 60_000 })
  await press(page.locator('#btn_mail_open_m_app'))
  await press(page.locator('#btn_install_interview_app'))

  // 장면 5: 설치하고 면접
  await press(page.locator('#btn_interview_install'))
  await expect(page.locator('#btn_interview_join')).toBeVisible({ timeout: 10_000 })
  await press(page.locator('#btn_interview_join'))
  // 면접관의 말이 끝나는 세 자리에서 대답을 골라야 다음으로 넘어간다
  for (let i = 0; i < 3; i++) {
    const answer = page.locator('#btn_interview_answer_1')
    await expect(answer).toBeVisible({ timeout: 30_000 })
    await press(answer)
    await expect(answer).toBeHidden()
  }

  // 장면 6: 그날 오후, 최종 합격 메일의 버튼으로 내 노트북에 업무 프로그램을 설치한다
  await expect(page.locator('#btn_mail_open_m_final')).toBeAttached({ timeout: 90_000 })
  await press(page.locator('#btn_mail_open_m_final'))
  await press(page.locator('#btn_install_work_app'))
  await press(page.locator('#btn_workapp_install'))
  await expect(page.locator('#btn_workapp_open')).toBeVisible({ timeout: 10_000 })
  await press(page.locator('#btn_workapp_open'))

  // 장면 7: 입사 서류
  await expect(page.getByText('입사 서류를 올리세요.')).toBeVisible({ timeout: 30_000 })
  await press(page.locator('#btn_work_attach'))
  for (const f of await page.locator('[id^=btn_finder_file_]').all()) await press(f)
  await press(page.locator('#btn_finder_open'))
  await press(page.locator('#btn_work_send'))

  // 근로 계약서: 서명 칸에서 Enter를 누르면 서명이 그려진다(마우스 대신)
  await expect(page.getByText('근로 계약서에 서명해 보내세요.')).toBeVisible({ timeout: 20_000 })
  const pad = page.getByRole('img', { name: /서명란/ })
  await pad.focus()
  await pad.press('Enter')
  await press(page.getByRole('button', { name: '서명 완료' }))

  // 장면 8: 얼굴 영상
  await expect(page.getByText('영상을 찍어 보내세요.')).toBeVisible({ timeout: 20_000 })
  await press(page.locator('#btn_work_video_start'))
  await expect(page.locator('#btn_work_video_send')).toBeEnabled({ timeout: 30_000 })
  await press(page.locator('#btn_work_video_send'))

  // 장면 9: 첫 업무
  await expect(page.getByText('침대에 누워 하루를 마치세요.')).toBeVisible({ timeout: 20_000 })
  expect(errors).toEqual([])
})
