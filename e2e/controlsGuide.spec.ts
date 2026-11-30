import { expect, test } from '@playwright/test'

test('캐릭터가 서면 조작 안내가 뜨고, 닫으면 혼잣말과 안내 알림이 시작된다. 걷거나 Esc나 바깥을 누르면 닫히고 방에서 Esc로 연 설정 창에서 다시 볼 수 있다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '본편은 PC 브라우저 전용')
  test.setTimeout(90_000)
  await page.goto('/')
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()

  // 날짜 카드가 끝나고 방을 다 불러와 캐릭터가 서면 뜬다. 떠 있는 동안은 혼잣말도 안내 알림도 시작하지 않는다
  const guide = page.getByRole('dialog', { name: '조작 안내' })
  // 혼잣말 창에는 화면 낭독기용 글과 보이는 글이 함께 있어서 하나만 본다
  const talk = page.getByText('나는 한결.').first()
  const notice = page.getByText('책상 위 노트북을 확인하세요.')
  await expect(guide).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(1_000)
  await expect(talk).toBeHidden()
  await expect(notice).toBeHidden()

  // 걸으면 닫히고, 그때 혼잣말이 시작된다. 안내 알림은 혼잣말 한 줄이 지나간 뒤에 온다(#196)
  await page.keyboard.press('KeyW')
  await expect(guide).toBeHidden()
  await expect(talk).toBeVisible()
  await expect(notice).toBeVisible({ timeout: 30_000 })

  // 방에서 Esc를 누르면 게임을 멈추고 설정 창이 뜬다. 같은 키 목록이 그 안에 있고, 한 번 더 누르면 닫힌다(#218)
  const pause = page.getByRole('dialog', { name: '일시정지' })
  await page.keyboard.press('Escape')
  await expect(pause).toBeVisible()
  await expect(pause.getByText('마우스를 움직이면 그쪽을 둘러봐요.')).toBeVisible()
  await expect(guide).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(pause).toBeHidden()

  // 창 바깥을 눌러도 닫힌다
  await page.keyboard.press('Escape')
  await expect(pause).toBeVisible()
  await page.mouse.click(20, 300)
  await expect(pause).toBeHidden()
})
