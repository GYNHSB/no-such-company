// 화장실 물소리. 방의 다른 소리처럼 소리 파일 없이 잡음을 걸러 만든다.
import { audio, noiseBuffer } from './sound'

/** 변기 물 내리는 소리: 쏴아 하고 커졌다가 꾸르륵거리며 잦아든다(약 3초) */
export function flushSound(level: number) {
  const { ctx, out } = audio()
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer()
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 2
  filter.frequency.setValueAtTime(500, now)
  filter.frequency.linearRampToValueAtTime(1900, now + 0.4)
  filter.frequency.linearRampToValueAtTime(900, now + 2.2)
  filter.frequency.linearRampToValueAtTime(350, now + 3)
  // 꾸르륵: 걸러 낸 소리를 빠르게 떨리게 한다
  const gurgle = ctx.createOscillator()
  gurgle.frequency.value = 9
  const gurgleDepth = ctx.createGain()
  gurgleDepth.gain.value = 260
  gurgle.connect(gurgleDepth).connect(filter.frequency)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.5 * level, now + 0.25)
  gain.gain.setValueAtTime(0.5 * level, now + 1.4)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 3)
  source.connect(filter).connect(gain).connect(out)
  source.start(now, Math.random() * 1.5)
  gurgle.start(now)
  source.stop(now + 3.1)
  gurgle.stop(now + 3.1)
}

/** 계속 흐르는 물소리. 샤워기는 넓고 굵게, 세면대는 가늘고 높게. level(0~1)로 크기를 바꾸고 다 쓰면 stop */
export function startWater(kind: 'shower' | 'tap') {
  const { ctx, out } = audio()
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer()
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = kind === 'shower' ? 2400 : 3600
  filter.Q.value = kind === 'shower' ? 0.5 : 1.3
  // 물줄기가 고르지 않게 크기를 조금씩 흔든다
  const wobble = ctx.createOscillator()
  wobble.frequency.value = kind === 'shower' ? 5 : 11
  const wobbleDepth = ctx.createGain()
  wobbleDepth.gain.value = 0.15
  const body = ctx.createGain()
  body.gain.value = 1
  wobble.connect(wobbleDepth).connect(body.gain)
  const gain = ctx.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(body).connect(gain).connect(out)
  source.start()
  wobble.start()
  const peak = kind === 'shower' ? 0.14 : 0.07
  return {
    level(value: number) {
      gain.gain.setTargetAtTime(peak * value, ctx.currentTime, 0.12)
    },
    stop() {
      source.stop()
      wobble.stop()
      gain.disconnect()
    },
  }
}
