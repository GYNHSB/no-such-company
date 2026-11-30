/**
 * 휴대폰 미니게임 「블럭쌓기」의 규칙. 화면 코드는 없다(BlocksApp이 그린다).
 * 떨어지는 블럭을 옮기고 돌려서 가로 한 줄을 채우면 그 줄이 지워진다. 줄거리와는 상관없는 놀이다.
 */

export const COLS = 10
export const ROWS = 20

export type BlockKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export const KINDS: readonly BlockKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

/** 블럭 모양. 1이 칸이 찬 곳 */
type Shape = number[][]

const SHAPES: Record<BlockKind, Shape> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
}

/** 판의 한 칸. 비었으면 null, 차 있으면 그 칸을 채운 블럭 */
export type Cell = BlockKind | null
export type Board = Cell[][]

export interface Piece {
  kind: BlockKind
  shape: Shape
  /** 모양 왼쪽 위 칸이 판의 어디에 있는지 */
  x: number
  y: number
}

export interface Game {
  board: Board
  piece: Piece
  next: BlockKind
  score: number
  lines: number
  over: boolean
}

/** 0 이상 1 미만의 수를 주는 함수. 시험에서는 정해진 수를 넘긴다 */
export type Rng = () => number

/** 한 번에 지운 줄 수에 따른 점수 */
const LINE_SCORE = [0, 100, 300, 500, 800]

const pick = (rng: Rng): BlockKind => KINDS[Math.floor(rng() * KINDS.length)]

export const emptyBoard = (): Board =>
  Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null))

const spawn = (kind: BlockKind): Piece => {
  const shape = SHAPES[kind]
  return { kind, shape, x: Math.floor((COLS - shape.length) / 2), y: 0 }
}

/** 블럭이 판 밖으로 나가거나 쌓인 칸과 겹치는지 */
export function collides(board: Board, piece: Piece): boolean {
  return piece.shape.some((row, dy) =>
    row.some((filled, dx) => {
      if (!filled) return false
      const x = piece.x + dx
      const y = piece.y + dy
      return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x] !== null)
    }),
  )
}

export function newGame(rng: Rng = Math.random): Game {
  return {
    board: emptyBoard(),
    piece: spawn(pick(rng)),
    next: pick(rng),
    score: 0,
    lines: 0,
    over: false,
  }
}

/** 옆으로 옮긴다. 막히면 그대로 */
export function move(game: Game, dx: number): Game {
  if (game.over) return game
  const piece = { ...game.piece, x: game.piece.x + dx }
  return collides(game.board, piece) ? game : { ...game, piece }
}

/** 시계 방향으로 돌린다. 벽에 걸리면 옆으로 조금 밀어 보고, 그래도 안 되면 그대로 */
export function rotate(game: Game): Game {
  if (game.over) return game
  const { shape } = game.piece
  const turned = shape.map((_, r) => shape.map((row) => row[r]).reverse())
  for (const kick of [0, -1, 1, -2, 2]) {
    const piece = { ...game.piece, shape: turned, x: game.piece.x + kick }
    if (!collides(game.board, piece)) return { ...game, piece }
  }
  return game
}

/** 판에 블럭을 그려 넣은 새 판. 굳힐 때와 화면에 그릴 때 쓴다 */
export function withPiece(board: Board, piece: Piece): Board {
  const painted = board.map((row) => [...row])
  piece.shape.forEach((row, dy) =>
    row.forEach((filled, dx) => {
      const y = piece.y + dy
      if (filled && y >= 0) painted[y][piece.x + dx] = piece.kind
    }),
  )
  return painted
}

/** 다음 블럭 미리 보기에 쓰는 모양 */
export const shapeOf = (kind: BlockKind): Shape => SHAPES[kind]

/** 블럭을 판에 굳히고, 찬 줄을 지우고, 다음 블럭을 꺼낸다 */
function lock(game: Game, rng: Rng): Game {
  const board = withPiece(game.board, game.piece)
  const kept = board.filter((row) => row.some((cell) => cell === null))
  const cleared = ROWS - kept.length
  const piece = spawn(game.next)
  // 지운 만큼 빈 줄을 위에 채운다
  const nextBoard = [...emptyBoard().slice(0, cleared), ...kept]
  return {
    board: nextBoard,
    piece,
    next: pick(rng),
    score: game.score + LINE_SCORE[cleared],
    lines: game.lines + cleared,
    // 새 블럭이 나오자마자 겹치면 판이 꽉 찬 것이다
    over: collides(nextBoard, piece),
  }
}

/** 한 칸 내린다. 더 못 내려가면 그 자리에 굳힌다. 시간이 갈 때와 ↓를 누를 때 쓴다 */
export function drop(game: Game, rng: Rng = Math.random): Game {
  if (game.over) return game
  const piece = { ...game.piece, y: game.piece.y + 1 }
  return collides(game.board, piece) ? lock(game, rng) : { ...game, piece }
}

/** 바닥까지 한 번에 내리고 굳힌다 */
export function hardDrop(game: Game, rng: Rng = Math.random): Game {
  if (game.over) return game
  let piece = game.piece
  while (!collides(game.board, { ...piece, y: piece.y + 1 })) piece = { ...piece, y: piece.y + 1 }
  return lock({ ...game, piece }, rng)
}

/** 블럭이 한 칸 내려오는 간격(ms). 지운 줄 10개마다 빨라진다 */
export const fallMs = (lines: number) => Math.max(120, 800 - Math.floor(lines / 10) * 80)
