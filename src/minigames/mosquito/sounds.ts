// 모기 잡기 소리. 방의 다른 소리처럼 소리 파일 없이 Web Audio로 만든다.
import { audio, noiseBuffer } from '@/game/audio/sound'

/** 손바닥이 맞부딪히는 짝! 짧고 높은 잡음 한 번 */
export function clap() {
  const { ctx, out } = audio()
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer()
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1600
  filter.Q.value = 0.9
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.9, now + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
  source.connect(filter).connect(gain).connect(out)
  source.start(now, Math.random() * 1.5)
  source.stop(now + 0.12)
}

/** 계속 나는 애앵~ 소리. level(0~1)로 크기를 바꾸고, 다 쓰면 stop을 부른다 */
export function startBuzz() {
  const { ctx, out } = audio()
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.value = 560
  // 날갯짓처럼 높이가 빠르게 떨린다
  const wobble = ctx.createOscillator()
  wobble.frequency.value = 28
  const wobbleDepth = ctx.createGain()
  wobbleDepth.gain.value = 18
  wobble.connect(wobbleDepth).connect(osc.frequency)
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 2600
  const gain = ctx.createGain()
  gain.gain.value = 0
  osc.connect(filter).connect(gain).connect(out)
  osc.start()
  wobble.start()
  return {
    level(value: number) {
      gain.gain.setTargetAtTime(value, ctx.currentTime, 0.05)
    },
    stop() {
      osc.stop()
      wobble.stop()
      gain.disconnect()
    },
  }
}
