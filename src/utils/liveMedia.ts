export function floatToInt16Base64(input: Float32Array): {
  base64: string;
  rms: number;
} {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  let sumSq = 0;
  for (let i = 0; i < input.length; i++) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    sumSq += clamped * clamped;
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const rms = Math.sqrt(sumSq / Math.max(1, input.length));
  return { base64: btoa(binary), rms };
}

export function int16Base64ToFloat32(base64: string): {
  samples: Float32Array;
  rms: number;
} {
  const binary = atob(base64);
  const len = Math.floor(binary.length / 2);
  const bytes = new Uint8Array(len * 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(len);
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const val = view.getInt16(i * 2, true) / 0x8000;
    samples[i] = val;
    sumSq += val * val;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len));
  return { samples, rms };
}

export class PcmStreamPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextTime = 0;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.muted ? 0 : 1;
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gain) {
      this.gain.gain.value = muted ? 0 : 1;
    }
  }

  playChunk(base64: string, sampleRate = 16000): number {
    const ctx = this.ensureContext();
    if (!ctx || !this.gain) return 0;
    try {
      const { samples, rms } = int16Base64ToFloat32(base64);
      if (samples.length === 0) return 0;
      const audioBuffer = ctx.createBuffer(1, samples.length, sampleRate);
      audioBuffer.getChannelData(0).set(samples);

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.gain);

      const now = ctx.currentTime;
      if (this.nextTime < now || this.nextTime > now + 0.45) {
        this.nextTime = now + 0.03;
      }
      src.start(this.nextTime);
      this.nextTime += audioBuffer.duration;
      return rms;
    } catch {
      return 0;
    }
  }

  reset() {
    this.nextTime = 0;
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.gain = null;
    }
    this.nextTime = 0;
  }
}

export interface MicStreamerHandle {
  stop: () => void;
  sampleRate: number;
}

export async function startMicStreamer(opts: {
  stream?: MediaStream;
  onChunk: (pcmBase64: string, sampleRate: number) => void;
  onLevel?: (rms: number) => void;
}): Promise<MicStreamerHandle> {
  const ownsStream = !opts.stream;
  const stream =
    opts.stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    }));

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    if (ownsStream) stream.getTracks().forEach((t) => t.stop());
    throw new Error('Web Audio is unavailable in this browser.');
  }

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx({ sampleRate: 16000 });
  } catch {
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(2048, 1, 1);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;

  processor.onaudioprocess = (ev) => {
    const channelData = ev.inputBuffer.getChannelData(0);
    const { base64, rms } = floatToInt16Base64(channelData);
    opts.onLevel?.(rms);
    opts.onChunk(base64, ctx.sampleRate);
  };

  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  return {
    sampleRate: ctx.sampleRate,
    stop: () => {
      try {
        processor.disconnect();
        source.disconnect();
        silentGain.disconnect();
        void ctx.close();
      } catch {
        // Ignore teardown errors
      }
      if (ownsStream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
  };
}

export function speakBrowserAnnouncement(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    utter.pitch = 0.95;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors
  }
}
