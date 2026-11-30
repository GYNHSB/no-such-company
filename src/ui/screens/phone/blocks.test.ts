import { describe, expect, it } from 'vitest'
import { COLS, collides, drop, hardDrop, KINDS, move, newGame, ROWS, rotate } from './blocks'

// 언제나 같은 블럭이 나오게 한다. KINDS[0]은 'I'(가로 네 칸), KINDS[1]은 'O'(네모)
const always = (index: number) => () => index / KINDS.length

describe('블럭쌓기', () => {
  it('벽 밖으로는 옮겨지지 않는다', () => {
    let game = newGame(always(0))
    for (let i = 0; i < COLS; i++) game = move(game, -1)
    expect(game.piece.x).toBe(0)
    expect(collides(game.board, game.piece)).toBe(false)
  })

  it('바닥까지 내리면 맨 아랫줄에 굳는다', () => {
    const game = hardDrop(newGame(always(0)), always(0))
    expect(game.board[ROWS - 1].filter(Boolean)).toHaveLength(4)
    expect(game.piece.y).toBe(0)
  })

  it('가로 한 줄을 채우면 그 줄이 지워지고 점수가 오른다', () => {
    // 네모(가로 두 칸) 다섯 개를 왼쪽부터 나란히 떨어뜨리면 아래 두 줄이 찬다
    let game = newGame(always(1))
    for (let i = 0; i < 5; i++) {
      for (let step = 0; step < COLS; step++) game = move(game, -1)
      for (let step = 0; step < i * 2; step++) game = move(game, 1)
      game = hardDrop(game, always(1))
    }
    expect(game.lines).toBe(2)
    expect(game.score).toBe(300)
    expect(game.board.every((row) => row.every((cell) => cell === null))).toBe(true)
  })

  it('돌리면 모양이 바뀌고, 네 번 돌리면 처음으로 돌아온다', () => {
    const game = drop(drop(newGame(always(2))))
    const once = rotate(game)
    expect(once.piece.shape).not.toEqual(game.piece.shape)
    expect(rotate(rotate(rotate(once))).piece.shape).toEqual(game.piece.shape)
  })

  it('쌓인 블럭이 꼭대기에 닿으면 끝난다', () => {
    let game = newGame(always(1))
    for (let i = 0; i < ROWS && !game.over; i++) game = hardDrop(game, always(1))
    expect(game.over).toBe(true)
    // 끝난 뒤에는 더 움직이지 않는다
    expect(drop(game)).toBe(game)
  })
})
