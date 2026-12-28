import { clamp } from './util.js'
export class AudioBus {
  active = new Set()
  pool = []
  epoch = 0
  buffers = new Map()
  sources = new Set()
  ensure(a) {
    if (!globalThis.AudioContext) return false
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
      } catch {
        return false
      }
      const ctx = this.ctx
      this.master = ctx.createGain()
      this.master.connect(ctx.destination)
      for (const name of ['music', 'sfx']) {
        this[name] = ctx.createGain()
        this[name].connect(this.master)
      }
    }
    this.master.gain.value = a.settings.volume
    this.music.gain.value = a.settings.musicVolume ?? 1
    this.sfx.gain.value = a.settings.sfxVolume ?? 1
    if (!a.paused && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    return true
  }
  async emit(a, track, loop = false) {
    const epoch = this.epoch
    try {
      if (!this.buffers.has(track))
        this.buffers.set(
          track,
          fetch(track.data)
            .then((r) => r.arrayBuffer())
            .then((data) => this.ctx.decodeAudioData(data)),
        )
      const buffer = await this.buffers.get(track)
      if (epoch !== this.epoch || (loop && this.musicStopped)) return
      const source = this.ctx.createBufferSource()
      source.buffer = buffer
      source.loop = loop
      source.connect(loop ? this.music : this.sfx)
      source.onended = () => {
        this.sources.delete(source)
        source.disconnect()
      }
      this.sources.add(source)
      source.start()
    } catch (e) {
      if (epoch === this.epoch) {
        this.buffers.delete(track)
        a.say?.('Áudio indisponível • ' + e.message, 'error')
      }
    }
  }
  stopMusic() {
    this.musicStopped = true
    for (const source of this.sources) if (source.loop) source.stop()
  }
  play(a, name) {
    const track = a.p.assets.find((m) => m.type === 'audio' && (m.name === name || m.id === name))
    if (!track) return
    if (this.ensure(a)) return this.emit(a, track)
    if (this.active.size >= 8) return
    const sound = this.pool.pop() ?? new Audio(track.data)
    if (sound.src !== track.data) sound.src = track.data
    sound.currentTime = 0
    this.active.add(sound)
    sound.onended = sound.onerror = () => {
      if (this.active.delete(sound) && this.pool.length < 8) this.pool.push(sound)
    }
    sound.volume = clamp(a.settings.volume, 0, 1)
    sound.play().catch(sound.onerror)
  }
  pause(paused) {
    if (this.ctx) (paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => {})
    for (const sound of this.active)
      if (paused) sound.pause()
      else sound.play().catch(sound.onerror)
  }
  stop() {
    this.epoch++
    this.musicStopped = false
    for (const s of this.sources) {
      s.stop()
      s.disconnect()
    }
    this.sources.clear()
    this.buffers.clear()
    for (const sound of this.active) sound.pause()
    this.active.clear()
    this.pool = []
  }
}
