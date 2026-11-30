import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from './gameStore'

describe('gameStore', () => {
  beforeEach(() => {
    useGameStore.setState({ screen: 'title', view: 'room', hasPhone: false, aim: null })
  })

  it('타이틀 화면에서 시작한다', () => {
    expect(useGameStore.getState().screen).toBe('title')
  })

  it('이름을 넣어 start를 호출하면 월드 화면으로 바뀌고 이름이 남는다', () => {
    useGameStore.getState().start('  한결 ')
    expect(useGameStore.getState()).toMatchObject({ screen: 'world', playerName: '한결' })
  })

  it('노트북을 열어도 휴대폰을 집은 것으로 치지 않는다', () => {
    useGameStore.getState().openView('laptop')
    expect(useGameStore.getState()).toMatchObject({ view: 'laptop', hasPhone: false })
  })

  it('휴대폰을 한 번 열면 내려놓은 뒤에도 가지고 있다', () => {
    useGameStore.getState().openView('phone')
    useGameStore.getState().openView('room')
    expect(useGameStore.getState()).toMatchObject({ view: 'room', hasPhone: true })
  })

  it('침대에 누운 채로 휴대폰을 보다가 내려놓으면 다시 눕고, 일어나면 방에 선다', () => {
    useGameStore.setState({ seated: false, lying: false })
    useGameStore.getState().openView('bed')
    useGameStore.getState().openView('phone')
    expect(useGameStore.getState()).toMatchObject({ view: 'phone', lying: true })
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'bed', lying: true })
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'room', lying: false })
  })

  it('노트북을 보다가 꺼낸 휴대폰을 내려놓으면 노트북으로 돌아오고, 노트북을 닫으면 앉은 자리로 간다', () => {
    useGameStore.setState({ seated: false, lying: false, phoneFromLaptop: false })
    useGameStore.getState().openView('seat')
    useGameStore.getState().openView('laptop')
    useGameStore.getState().openView('phone')
    expect(useGameStore.getState()).toMatchObject({ view: 'phone', phoneFromLaptop: true })
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'laptop', phoneFromLaptop: false })
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'seat', seated: true })
  })

  it('방에서 꺼낸 휴대폰은 내려놓아도 노트북으로 가지 않는다', () => {
    useGameStore.setState({ seated: false, lying: false, phoneFromLaptop: false })
    useGameStore.getState().openView('laptop')
    useGameStore.getState().closeView()
    useGameStore.getState().openView('phone')
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'room', phoneFromLaptop: false })
  })

  it('우편물을 집어 들어도 방으로 돌아오고, 펼쳐 본 우편물은 한 번만 적힌다', () => {
    useGameStore.setState({ mailTaken: [] })
    useGameStore.getState().openView('mail')
    useGameStore.getState().takeMail('post-1')
    useGameStore.getState().takeMail('post-1')
    useGameStore.getState().closeView()
    expect(useGameStore.getState()).toMatchObject({ view: 'room', mailTaken: ['post-1'] })
  })

  it('천장등과 스탠드는 누를 때마다 켜졌다 꺼진다', () => {
    useGameStore.setState({ ceilingLight: false, deskLamp: false })
    useGameStore.getState().toggleCeilingLight()
    useGameStore.getState().toggleDeskLamp()
    useGameStore.getState().toggleDeskLamp()
    expect(useGameStore.getState()).toMatchObject({ ceilingLight: true, deskLamp: false })
  })

  it('경계심은 0~100 밖으로 나가지 않는다', () => {
    useGameStore.getState().setSuspicion(130)
    expect(useGameStore.getState().suspicion).toBe(100)
    useGameStore.getState().setSuspicion(-5)
    expect(useGameStore.getState().suspicion).toBe(0)
  })
})
