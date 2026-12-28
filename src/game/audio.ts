/**
 * Синтезатор звуковых эффектов на Web Audio API.
 * Не требует внешних аудио-файлов и сторонних библиотек.
 */
class SoundFx {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume: number = 1.0;
  private muted: boolean = false;
  private externalSuspended: boolean = false;
  private noiseBuffers = new Map<string, AudioBuffer>();
  private noiseSampleRate = 0;
  private lastCannonAt = 0;
  private lastHitAt = 0;
  private lastExplosionAt = 0;

  private getNoiseBuffer(duration: number, decayTau: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    if (this.noiseSampleRate !== sampleRate) {
      this.noiseSampleRate = sampleRate;
      this.noiseBuffers.clear();
    }
    const key = `${duration}_${decayTau}`;
    let buffer = this.noiseBuffers.get(key);
    if (!buffer) {
      buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
      const data = buffer.getChannelData(0);
      const decaySamples = sampleRate * decayTau;
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / decaySamples);
      }
      this.noiseBuffers.set(key, buffer);
    }
    return buffer;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.muted && this.volume > 0) {
      this.muted = false;
    }
    this.updateGain();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.updateGain();
    return this.muted;
  }

  setExternalSuspend(suspended: boolean): void {
    this.externalSuspended = suspended;
    this.updateGain();
    if (!this.ctx) return;

    if (suspended) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {
          // Игнорируем ошибку приостановки AudioContext
        });
      }
      return;
    }

    if (!this.muted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Игнорируем ошибку возобновления AudioContext до пользовательского жеста
      });
    }
  }

  private updateGain(): void {
    if (this.ctx && this.masterGain) {
      const targetGain = this.muted || this.externalSuspended ? 0 : this.volume;
      this.masterGain.gain.setValueAtTime(targetGain, this.ctx.currentTime);
    }
  }

  private init(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && !this.masterGain) {
      this.masterGain = this.ctx.createGain();
      const initialGain = this.muted || this.externalSuspended ? 0 : this.volume;
      this.masterGain.gain.setValueAtTime(initialGain, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (!this.externalSuspended && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getMasterDestination(): AudioNode | null {
    if (this.externalSuspended) return null;
    this.init();
    return this.masterGain || this.ctx?.destination || null;
  }

  /**
   * Четкий и плотный выстрел носового корабельного орудия.
   */
  playCannon(): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastCannonAt < 25) return;
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      this.lastCannonAt = nowMs;
      const now = this.ctx.currentTime;

      // 1. Четкий ударный импульс орудия
      const osc = this.ctx.createOscillator();
      const oscFilter = this.ctx.createBiquadFilter();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);

      oscFilter.type = 'lowpass';
      oscFilter.frequency.setValueAtTime(580, now);
      oscFilter.frequency.exponentialRampToValueAtTime(140, now + 0.16);

      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(0.20, now + 0.002);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);

      // 2. Четкий щелчок затвора и хлопок газов (переиспользуемый шумовой буфер)
      const duration = 0.13;
      const buffer = this.getNoiseBuffer(duration, 0.028);
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + duration);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.09, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(now);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук попадания лазера по броне.
   */
  playHit(): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastHitAt < 40) return;
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      this.lastHitAt = nowMs;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';

      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.07);

      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Мягкий космический резонанс при контакте корабля с плотной туманностью границы сектора.
   */
  playNebulaContact(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.35);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук взрыва уничтоженного космического корабля.
   */
  playExplosion(): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastExplosionAt < 35) return;
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      this.lastExplosionAt = nowMs;
      const duration = 0.28;
      const buffer = this.getNoiseBuffer(duration, 0.08);
      if (!buffer) return;

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(550, this.ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      noise.start();
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук наведения на голографическую кнопку в меню.
   */
  playUiHover(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';

      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.04);

      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.05);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук клика в интерфейсе меню.
   */
  playUiClick(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';

      osc.frequency.setValueAtTime(620, now);
      osc.frequency.setValueAtTime(940, now + 0.03);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Мягкий плазменный выстрел обычного вражеского корабля.
   */
  playTerminatorShoot(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // Мягкий треугольный импульс без резкого скрежета
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.14);

      // Очень тихий мягкий щелчок затвора
      const clankOsc = this.ctx.createOscillator();
      const clankGain = this.ctx.createGain();
      clankOsc.type = 'sine';
      clankOsc.frequency.setValueAtTime(440, now);
      clankOsc.frequency.exponentialRampToValueAtTime(180, now + 0.05);
      clankGain.gain.setValueAtTime(0.03, now);
      clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      clankOsc.connect(clankGain);
      clankGain.connect(dest);
      clankOsc.start(now);
      clankOsc.stop(now + 0.05);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Сбалансированный глубокий залп босса (без резких высоких частот и без оглушения).
   */
  playBossShoot(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // 1. Плавный футуристический плазменный импульс
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);

      gain.gain.setValueAtTime(0.10, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.22);

      // 2. Теплый глубокий бас без искажений
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(120, now);
      subOsc.frequency.exponentialRampToValueAtTime(45, now + 0.20);
      subGain.gain.setValueAtTime(0.07, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);

      subOsc.connect(subGain);
      subGain.connect(dest);
      subOsc.start(now);
      subOsc.stop(now + 0.20);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук мощного форсажа маршевых двигателей звездолета.
   */
  playRocketBoost(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;
      const duration = 0.35;

      // 1. Низкочастотный импульс и нарастающий рев ракетного двигателя
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(260, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(60, now + duration);

      oscGain.gain.setValueAtTime(0.01, now);
      oscGain.gain.linearRampToValueAtTime(0.14, now + 0.06);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(now);
      osc.stop(now + duration);

      // 2. Высокотемпературный рев пламени (продувка газов через сопло)
      const buffer = this.getNoiseBuffer(duration, 0.28);
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.linearRampToValueAtTime(1200, now + 0.10);
      filter.frequency.exponentialRampToValueAtTime(220, now + duration);
      filter.Q.setValueAtTime(1.8, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.16, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(now);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук готовности перезарядки форсажа.
   */
  playDashReady(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';

      osc.frequency.setValueAtTime(740, now);
      osc.frequency.setValueAtTime(1180, now + 0.05);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.14);
    } catch {
      // Игнорируем ошибки воспроизведения
    }
  }

  /**
   * Звук активации боевого овердрайва реактора корабля.
   */
  playSuperTransform(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // 1. Механический раскручивающийся гул сирены овердрайва
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.35);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.42);

      // 2. Взрывной хлопок воспламенения реактивных дюз
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(95, now);
      subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.3);

      subGain.gain.setValueAtTime(0.16, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      subOsc.connect(subGain);
      subGain.connect(dest);
      subOsc.start(now);
      subOsc.stop(now + 0.32);
    } catch {
      // Игнорируем
    }
  }

  /**
   * Четкий тяжелый залп орудий в режиме овердрайва.
   */
  playSuperCannon(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // Четкий плотный басовый удар
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.24);
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(0.22, now + 0.002);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.24);

      // Четкий отзвук ствола через мягкий фильтр
      const ringOsc = this.ctx.createOscillator();
      const ringFilter = this.ctx.createBiquadFilter();
      const ringGain = this.ctx.createGain();
      ringOsc.type = 'triangle';
      ringOsc.frequency.setValueAtTime(280, now);
      ringOsc.frequency.exponentialRampToValueAtTime(80, now + 0.14);
      ringFilter.type = 'lowpass';
      ringFilter.frequency.setValueAtTime(700, now);
      ringGain.gain.setValueAtTime(0.09, now);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      ringOsc.connect(ringFilter);
      ringFilter.connect(ringGain);
      ringGain.connect(dest);
      ringOsc.start(now);
      ringOsc.stop(now + 0.14);
    } catch {
      // Игнорируем
    }
  }

  /**
   * Звук готовности овердрайва реактора корабля.
   */
  playSuperReady(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';

      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      osc.frequency.setValueAtTime(1320, now + 0.12);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // Игнорируем
    }
  }

  /**
   * Голографический сигнал обновления тактической фазы боя.
   */
  playPhaseNotification(phaseNumber = 1): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // Гармонические тона с голографической реверберацией
      const tones = phaseNumber === 1 ? [440, 660, 880] : [520, 780, 1040];
      tones.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + idx * 0.08 + 0.24);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.setValueAtTime(0.16, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.32);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.34);
      });
    } catch {
      // Игнорируем
    }
  }

  /**
   * Триумфальный футуристический аккорд при установке тактического апгрейда.
   */
  playUpgradeSelect(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      const freqs = [330, 440, 554, 659, 880];
      freqs.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.02, now + idx * 0.05 + 0.35);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.setValueAtTime(0.18, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.38);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.4);
      });
    } catch {
      // Игнорируем
    }
  }

  /**
   * Мягкий теплый звук подбора металлолома.
   */
  playScrapPickup(): void {
    try {
      this.init();
      const dest = this.getMasterDestination();
      if (!this.ctx || !dest || this.muted) return;
      const now = this.ctx.currentTime;

      // Мягкие синусоидальные тоны с плавной атакой и фильтром нижних частот
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(520, now);
      osc1.frequency.exponentialRampToValueAtTime(760, now + 0.10);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(780, now);
      osc2.frequency.exponentialRampToValueAtTime(1040, now + 0.08);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.016, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.15);
      osc2.stop(now + 0.15);
    } catch {
      // Игнорируем
    }
  }
}

export const soundFx = new SoundFx();
