let context: AudioContext | undefined

// A short percussive UI cue, generated locally. No game audio assets or playback requests.
export async function playCue(volume: number) {
  if (!volume) return
  context ??= new AudioContext()
  if (context.state === 'suspended') await context.resume()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const start = context.currentTime
  oscillator.frequency.setValueAtTime(1120, start)
  oscillator.frequency.exponentialRampToValueAtTime(670, start + 0.13)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime((0.12 * Math.min(volume, 100)) / 100, start + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
  oscillator.connect(gain).connect(context.destination)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
  }
  oscillator.start(start)
  oscillator.stop(start + 0.24)
}
