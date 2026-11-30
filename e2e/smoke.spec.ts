import { expect, test } from '@playwright/test'

test('영상을 건너뛰고 이름을 넣어 시작하면 3D 캔버스가 뜬다', async ({ page, isMobile }) => {
  // 좁은 화면에서는 시작 화면의 이름 칸과 "시작하기" 단추가 화면 밖으로 밀려 누를 수 없다.
  // 시작 화면을 좁은 화면에 맞추는 일(#122)이 끝나면 이 줄을 지운다.
  test.fixme(isMobile, '좁은 화면에서 시작하기 단추가 화면 밖에 있다 (#122)')
  await page.goto('/')
  // 첫 영상은 아무 키로 건너뛴다. 시작 화면이 키를 듣기 시작한 뒤에 눌러야 해서, 안내 글이 뜰 때까지 기다린다
  await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
  await page.keyboard.press('Space')
  const start = page.getByRole('button', { name: '시작하기' })
  await expect(start).toBeDisabled()
  await page.getByLabel('이름을 입력해 주세요.').fill('한결')
  await start.click()
  await expect(page.locator('.game-canvas canvas')).toBeVisible()
})

test('저장해 둔 진행이 있으면 이름은 고칠 수 없고, 새로하기를 눌러야 이름 칸이 열린다', async ({
  page,
  isMobile,
}) => {
  test.fixme(isMobile, '좁은 화면에서 시작하기 단추가 화면 밖에 있다 (#122)')
  const skipIntro = async () => {
    await expect(page.getByText('클릭하면 건너뛰어요')).toBeAttached()
    await page.keyboard.press('Space')
  }
  const nameInput = page.getByLabel('이름을 입력해 주세요.')
  const canvas = page.locator('.game-canvas canvas')

  await page.goto('/')
  await skipIntro()
  await nameInput.fill('한결')
  await page.getByRole('button', { name: '시작하기' }).click()
  await expect(canvas).toBeVisible()
  // 본편에 들어가면 진행이 이 브라우저에 저장된다
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('sign-game:save')))
    .not.toBeNull()

  await page.reload()
  await skipIntro()
  // 이어하기 화면에서는 저장해 둔 이름이 글자로만 보이고, 고칠 칸이 없다
  await expect(page.getByText('한결 님의 이야기')).toBeVisible()
  await expect(nameInput).toHaveCount(0)

  // 새로하기를 눌러야 이름 칸이 열린다. 돌아가면 고쳐 적은 이름은 버려진다
  await page.getByRole('button', { name: '새로하기' }).click()
  await expect(nameInput).toHaveValue('한결')
  await nameInput.fill('다른이름')
  await page.getByRole('button', { name: '돌아가기' }).click()
  await expect(page.getByText('한결 님의 이야기')).toBeVisible()
  await expect(nameInput).toHaveCount(0)

  await page.getByRole('button', { name: '이어하기' }).click()
  await expect(canvas).toBeVisible()
})
