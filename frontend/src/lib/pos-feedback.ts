let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  audioContext ??= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume();
  return audioContext;
}

interface ToneOptions {
  delayMs?: number;
  type?: OscillatorType;
  volume?: number;
}

function tone(frequency: number, durationMs: number, options: ToneOptions = {}): void {
  const context = getAudioContext();
  if (!context) return;
  try {
    const start = context.currentTime + (options.delayMs ?? 0) / 1000;
    const end = start + durationMs / 1000;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(options.volume ?? 0.05, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  } catch {
    // Feedback is best-effort: never break the sale flow because of audio.
  }
}

export function playScanSuccess(enabled: boolean): void {
  if (!enabled) return;
  tone(880, 70);
}

export function playScanError(enabled: boolean): void {
  if (!enabled) return;
  tone(240, 120, { type: 'square' });
  tone(180, 160, { type: 'square', delayMs: 120 });
}

export function playCheckoutSuccess(enabled: boolean): void {
  if (!enabled) return;
  tone(660, 80);
  tone(990, 120, { delayMs: 90 });
}
