// Web Audio API Synthesizer + Real Vietnamese TTS Audio Streamer (/api/tts)

const VIET_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

export function numberToVietnameseWords(labelStr) {
  const clean = String(labelStr).trim();
  if (clean.length === 1) {
    const d = parseInt(clean, 10);
    return VIET_DIGITS[d] || clean;
  }
  const num = parseInt(clean, 10);
  if (Number.isNaN(num)) return clean;

  if (num < 10) {
    return `không ${VIET_DIGITS[num]}`;
  }
  if (num === 10) return 'mười';
  if (num < 20) {
    const unit = num % 10;
    if (unit === 5) return 'mười lăm';
    return `mười ${VIET_DIGITS[unit]}`;
  }

  const tens = Math.floor(num / 10);
  const unit = num % 10;
  const tensWord = `${VIET_DIGITS[tens]} mươi`;
  if (unit === 0) return tensWord;
  if (unit === 1) return `${tensWord} mốt`;
  if (unit === 4) return `${tensWord} bốn`;
  if (unit === 5) return `${tensWord} lăm`;
  return `${tensWord} ${VIET_DIGITS[unit]}`;
}

export function ordinalToVietnamese(order) {
  const map = {
    1: 'thứ nhất',
    2: 'thứ hai',
    3: 'thứ ba',
    4: 'thứ tư',
    5: 'thứ năm',
    6: 'thứ sáu',
    7: 'thứ bảy',
    8: 'thứ tám',
    9: 'thứ chín',
    10: 'thứ mười',
  };
  return map[order] || `thứ ${order}`;
}

class StudioSoundEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.voiceEnabled = true;
    this.masterVolume = 0.8;
    this.musicInterval = null;
    this.stepCounter = 0;
    this.lastCollisionTime = 0;

    // Vietnamese Audio Queue
    this.voiceQueue = [];
    this.isSpeaking = false;
    this.currentAudio = null;
    this.subtitleListener = null;
  }

  setSubtitleListener(fn) {
    this.subtitleListener = fn;
  }

  emitSubtitle(text) {
    if (this.subtitleListener) {
      this.subtitleListener(text);
    }
  }

  initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.currentAudio) {
      this.currentAudio.volume = this.masterVolume;
    }
  }

  // 1. Pneumatic release sound when opening the 5 top tubes gate
  playGateReleaseSound() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
    gain.gain.setValueAtTime(0.45 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    const bufferSize = this.ctx.sampleRate * 0.35;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.12));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.35 * this.masterVolume, now);
    nGain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(now);
  }

  // 2. Realistic gum-rubber ball collision sound
  playBallCollisionSound(impactSpeed = 2.0) {
    if (!this.soundEnabled || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCollisionTime < 55) return;
    this.lastCollisionTime = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const baseFreq = 260 + Math.min(280, impactSpeed * 28) + (Math.random() - 0.5) * 40;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.045);

    const vol = Math.min(0.16, Math.max(0.03, impactSpeed * 0.016)) * this.masterVolume;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // 3. Servo beep when Rear-Bottom Trapdoor opens
  playTrapdoorOpenSound() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.22 * this.masterVolume, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.13);
    });
  }

  // 4. Celebratory chime when a physical ball is captured at the rear hole
  playBallCapturedSound(isBonus = false) {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = isBonus
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isBonus ? 'triangle' : 'sine';
      const startTime = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.32 * this.masterVolume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.46);
    });
  }

  // 5. Turbo Air/Mechanical Burst SFX
  playTurboBurstSound() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.35);
    gain.gain.setValueAtTime(0.25 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  // 6. Grand Fanfare when all balls of the draw have completed
  playDrawCompleteFanfare() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const chord = [
      { f: 523.25, t: 0, d: 0.2 },
      { f: 659.25, t: 0.15, d: 0.2 },
      { f: 783.99, t: 0.3, d: 0.2 },
      { f: 1046.5, t: 0.45, d: 0.7 },
      { f: 783.99, t: 0.45, d: 0.7 },
      { f: 659.25, t: 0.45, d: 0.7 },
    ];
    chord.forEach((n) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.28 * this.masterVolume, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  // 7. Broadcast Background Music Loop
  toggleBackgroundMusic(enable) {
    this.musicEnabled = enable;
    if (!enable) {
      if (this.musicInterval) {
        clearInterval(this.musicInterval);
        this.musicInterval = null;
      }
      return;
    }

    this.initContext();
    if (this.musicInterval) clearInterval(this.musicInterval);

    const arpNotes = [
      220.0, 261.63, 329.63, 440.0,
      174.61, 220.0, 261.63, 349.23,
      196.0, 246.94, 293.66, 392.0,
      261.63, 329.63, 392.0, 523.25,
    ];

    this.stepCounter = 0;
    this.musicInterval = setInterval(() => {
      if (!this.musicEnabled || !this.soundEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = arpNotes[this.stepCounter % arpNotes.length];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.09 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);

      if (this.stepCounter % 4 === 0) {
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(freq * 0.5, now);
        bassGain.gain.setValueAtTime(0.13 * this.masterVolume, now);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        bassOsc.connect(bassGain);
        bassGain.connect(this.ctx.destination);
        bassOsc.start(now);
        bassOsc.stop(now + 0.34);
      }

      this.stepCounter++;
    }, 185);
  }

  // 8. Real Vietnamese Audio Voice Queue via Backend /api/tts MP3 Stream
  speakVietnamese(text, interrupt = false) {
    this.emitSubtitle(text);
    if (!this.voiceEnabled) return;

    if (interrupt) {
      this.voiceQueue = [];
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio = null;
      }
      this.isSpeaking = false;
    }

    this.voiceQueue.push(text);
    this.processVoiceQueue();
  }

  processVoiceQueue() {
    if (this.isSpeaking || this.voiceQueue.length === 0) return;

    const nextText = this.voiceQueue.shift();
    this.isSpeaking = true;
    this.emitSubtitle(nextText);

    const audioUrl = `/api/tts?text=${encodeURIComponent(nextText)}`;
    const audio = new Audio(audioUrl);
    audio.volume = Math.min(1, Math.max(0.1, this.masterVolume));
    this.currentAudio = audio;

    const finishNext = () => {
      this.isSpeaking = false;
      this.currentAudio = null;
      this.processVoiceQueue();
    };

    audio.onended = finishNext;
    audio.onerror = () => {
      // Fallback to native Web Speech API if offline
      if ('speechSynthesis' in window) {
        try {
          const utter = new SpeechSynthesisUtterance(nextText);
          utter.lang = 'vi-VN';
          utter.volume = this.masterVolume;
          utter.onend = finishNext;
          utter.onerror = finishNext;
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }
      finishNext();
    };

    audio.play().catch(() => {
      finishNext();
    });
  }

  // Announce a newly captured ball in natural Vietnamese broadcast style
  announceBallViet(order, labelStr, isBonus = false) {
    const words = numberToVietnameseWords(labelStr);
    if (isBonus) {
      const msg = `Quả bóng đặc biệt Jackpot 2 mang số: ${words} (${labelStr})!`;
      this.speakVietnamese(msg, false);
    } else {
      const ordWord = ordinalToVietnamese(order);
      const msg = `Quả bóng ${ordWord}, mang số: ${words} (${labelStr})!`;
      this.speakVietnamese(msg, false);
    }
  }

  // Announce the entire draw result summary in Vietnamese
  announceFullDrawSummary(gameName, drawnList) {
    if (!drawnList || drawnList.length === 0) {
      this.speakVietnamese(
        `Chào mừng quý vị đến với trường quay xổ số điện toán Vietlott, sản phẩm ${gameName}. Mời quý vị bấm mở chốt năm ống cao để bắt đầu quay thưởng!`,
        true
      );
      return;
    }
    const normalNums = drawnList
      .filter((d) => !d.isBonus)
      .map((d) => d.label)
      .join(', ');
    const bonusObj = drawnList.find((d) => d.isBonus);
    const bonusPart = bonusObj ? ` và số đặc biệt là ${bonusObj.label}` : '';
    const fullText = `Kết quả mở thưởng sản phẩm ${gameName} gồm các bộ số: ${normalNums}${bonusPart}. Xin chúc mừng các khách hàng may mắn!`;
    this.speakVietnamese(fullText, true);
  }

  cleanup() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    this.voiceQueue = [];
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const soundEngine = new StudioSoundEngine();
