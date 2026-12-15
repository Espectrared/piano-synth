/**
 * AURA SYNTH-88 · Motor Polifónico de Síntesis y Efectos (Web Audio API)
 * Incluye: Doble Oscilador + Tablas Armónicas + Sub + FM + Ruido de Martillo,
 * Filtro Resonante con Envolvente, LFO global/por voz, Pitch Bend, Mod Wheel,
 * Overdrive, Chorus Estéreo, Delay con Damping, Reverb Hall Algorítmica,
 * Compresor Master, Analizador FFT/Osciloscopio y Grabador WAV en vivo.
 */
(function () {
  'use strict';

  const MAX_POLYPHONY = 24;

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  class SynthAudioEngine {
    constructor() {
      this.ctx = null;
      this.isInitialized = false;

      // Parámetros actuales del sintetizador
      this.params = Object.assign({}, window.PianoPresets.FACTORY_PRESETS[0].params);

      // Estado de interpretación
      this.pitchBend = 0;       // -1 a +1 (±2 semitonos)
      this.modWheel = 0;        // 0 a 1 (añade vibrato/filtro extra)
      this.sustainPedal = false;

      // Gestión polifónica: midi -> Voice
      this.voices = new Map();
      // Fuentes activas por nota MIDI: midi -> Set<sourceId>
      this.activeSources = new Map();
      // Notas retenidas por el pedal de sustain
      this.sustainedNotes = new Set();

      // Recursos cacheados del AudioContext
      this.periodicWaves = {};
      this.noiseBuffer = null;

      // Nodos globales de efectos y master
      this.voiceBus = null;
      this.drumBus = null;
      this.lfoOsc = null;

      // Grabación WAV PCM en tiempo real
      this.isRecordingWav = false;
      this.wavNode = null;
      this.wavSilentGain = null;
      this.wavChunksL = [];
      this.wavChunksR = [];
      this.wavTotalSamples = 0;

      // Callbacks hacia la UI
      this.onActiveNotesChange = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
        this._buildResources();
        this._buildMasterChain();
        this.applyGlobalParams();
        this.isInitialized = true;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return this.ctx;
    }

    _buildResources() {
      const ctx = this.ctx;
      const tables = window.PianoPresets.HARMONIC_TABLES;

      // Construir PeriodicWaves armónicas
      Object.keys(tables).forEach((key) => {
        const real = new Float32Array(tables[key].real);
        const imag = new Float32Array(tables[key].imag);
        this.periodicWaves[key] = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      });

      // Buffer de ruido blanco suave (2 segundos) para transitorios de martillo y batería
      const sr = ctx.sampleRate;
      const len = sr * 2;
      const buf = ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        // Ligero filtrado rosa/cálido mezclado con blanco
        b0 = 0.99765 * b0 + white * 0.0990460;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        data[i] = clamp((b0 + b1 + b2 + white * 0.45) * 0.28, -1, 1);
      }
      this.noiseBuffer = buf;
    }

    _makeDistortionCurve(amount) {
      const k = amount * 65;
      const n = 2048;
      const curve = new Float32Array(n);
      if (k <= 0.01) {
        for (let i = 0; i < n; i++) {
          curve[i] = (i * 2) / n - 1;
        }
        return curve;
      }
      const norm = Math.tanh(1 + k * 0.18);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * (1 + k * 0.18)) / norm;
      }
      return curve;
    }

    _createReverbImpulse(seconds = 2.6, decay = 2.8) {
      const ctx = this.ctx;
      const sr = ctx.sampleRate;
      const length = Math.floor(sr * seconds);
      const impulse = ctx.createBuffer(2, length, sr);

      for (let ch = 0; ch < 2; ch++) {
        const channel = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const t = i / length;
          const env = Math.pow(1 - t, decay);
          // Reflexiones tempranas suaves + cola difusa amortiguada en agudos
          const noise = Math.random() * 2 - 1;
          const damp = 0.35 + (1 - t) * 0.45;
          lp = lp + damp * (noise - lp);
          channel[i] = lp * env * 0.65;
        }
      }
      return impulse;
    }

    _buildMasterChain() {
      const ctx = this.ctx;

      // Bus suma de todas las voces del sintetizador
      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = 0.42;

      // Bus independiente para caja de ritmos / metrónomo
      this.drumBus = ctx.createGain();
      this.drumBus.gain.value = 0.70;

      // 1. OVERDRIVE / SATURACIÓN CÁLIDA
      this.driveDry = ctx.createGain();
      this.driveWet = ctx.createGain();
      this.driveShaper = ctx.createWaveShaper();
      this.driveShaper.oversample = '2x';
      this.driveShaper.curve = this._makeDistortionCurve(0);
      this.postDrive = ctx.createGain();

      this.voiceBus.connect(this.driveDry);
      this.voiceBus.connect(this.driveShaper);
      this.driveShaper.connect(this.driveWet);
      this.driveDry.connect(this.postDrive);
      this.driveWet.connect(this.postDrive);

      // 2. STEREO CHORUS (Doble línea modulada L/R)
      this.chorusDry = ctx.createGain();
      this.chorusWet = ctx.createGain();
      this.chorusDelayL = ctx.createDelay(0.05);
      this.chorusDelayR = ctx.createDelay(0.05);
      this.chorusDelayL.delayTime.value = 0.016;
      this.chorusDelayR.delayTime.value = 0.022;

      this.chorusLfoL = ctx.createOscillator();
      this.chorusLfoR = ctx.createOscillator();
      this.chorusLfoL.type = 'sine';
      this.chorusLfoR.type = 'sine';
      this.chorusLfoL.frequency.value = 0.72;
      this.chorusLfoR.frequency.value = 0.91;

      const chorusDepthL = ctx.createGain();
      const chorusDepthR = ctx.createGain();
      chorusDepthL.gain.value = 0.0028;
      chorusDepthR.gain.value = 0.0032;

      this.chorusLfoL.connect(chorusDepthL);
      this.chorusLfoR.connect(chorusDepthR);
      chorusDepthL.connect(this.chorusDelayL.delayTime);
      chorusDepthR.connect(this.chorusDelayR.delayTime);
      this.chorusLfoL.start();
      this.chorusLfoR.start();

      const chorusMerger = ctx.createChannelMerger(2);
      this.postDrive.connect(this.chorusDry);
      this.postDrive.connect(this.chorusDelayL);
      this.postDrive.connect(this.chorusDelayR);
      this.chorusDelayL.connect(chorusMerger, 0, 0);
      this.chorusDelayR.connect(chorusMerger, 0, 1);
      chorusMerger.connect(this.chorusWet);

      this.postChorus = ctx.createGain();
      this.chorusDry.connect(this.postChorus);
      this.chorusWet.connect(this.postChorus);

      // 3. DELAY ESTÉREO CON FILTRO CÁLIDO EN FEEDBACK
      this.delayNode = ctx.createDelay(2.0);
      this.delayFeedbackGain = ctx.createGain();
      this.delayFilter = ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = 3200;
      this.delayWet = ctx.createGain();

      this.postChorus.connect(this.delayNode);
      this.delayNode.connect(this.delayFilter);
      this.delayFilter.connect(this.delayFeedbackGain);
      this.delayFeedbackGain.connect(this.delayNode);
      this.delayNode.connect(this.delayWet);

      this.postDelay = ctx.createGain();
      this.postChorus.connect(this.postDelay);
      this.delayWet.connect(this.postDelay);

      // 4. REVERB HALL ALGORÍTMICA
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this._createReverbImpulse(2.7, 2.9);
      this.reverbDry = ctx.createGain();
      this.reverbWet = ctx.createGain();

      this.postDelay.connect(this.reverbDry);
      this.postDelay.connect(this.convolver);
      this.convolver.connect(this.reverbWet);

      // 5. VOLUMEN MASTER + COMPRESOR / LIMITADOR ANTI-CLIPPING + ANALIZADOR
      this.masterGain = ctx.createGain();
      this.reverbDry.connect(this.masterGain);
      this.reverbWet.connect(this.masterGain);

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.18;

      this.masterGain.connect(this.compressor);
      this.drumBus.connect(this.compressor);

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.82;

      this.compressor.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      // LFO Global continuo para modulación sincronizada de voces
      this.lfoOsc = ctx.createOscillator();
      this.lfoOsc.type = 'sine';
      this.lfoOsc.frequency.value = this.params.lfoRate || 4.5;
      this.lfoOsc.start();
    }

    _setOscWave(osc, waveName) {
      if (this.periodicWaves[waveName]) {
        osc.setPeriodicWave(this.periodicWaves[waveName]);
      } else {
        osc.type = waveName;
      }
    }

    setParam(name, value) {
      this.params[name] = value;
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const p = this.params;

      // Actualizar efectos globales inmediatamente
      switch (name) {
        case 'drive': {
          const d = clamp(value, 0, 1);
          this.driveShaper.curve = this._makeDistortionCurve(d);
          this.driveDry.gain.setTargetAtTime(1 - d * 0.55, now, 0.015);
          this.driveWet.gain.setTargetAtTime(d * 0.95, now, 0.015);
          break;
        }
        case 'chorus': {
          const c = clamp(value, 0, 1);
          this.chorusDry.gain.setTargetAtTime(1 - c * 0.25, now, 0.02);
          this.chorusWet.gain.setTargetAtTime(c * 0.75, now, 0.02);
          break;
        }
        case 'delayTime':
          this.delayNode.delayTime.setTargetAtTime(clamp(value, 0.04, 1.5), now, 0.03);
          break;
        case 'delayFeedback':
          this.delayFeedbackGain.gain.setTargetAtTime(clamp(value, 0, 0.85), now, 0.02);
          break;
        case 'delayMix':
          this.delayWet.gain.setTargetAtTime(clamp(value, 0, 0.9), now, 0.02);
          break;
        case 'reverbMix': {
          const r = clamp(value, 0, 1);
          this.reverbDry.gain.setTargetAtTime(1 - r * 0.32, now, 0.02);
          this.reverbWet.gain.setTargetAtTime(r * 1.15, now, 0.02);
          break;
        }
        case 'volume':
          this.masterGain.gain.setTargetAtTime(clamp(value, 0, 1.2), now, 0.015);
          break;
        case 'lfoRate':
          this.lfoOsc.frequency.setTargetAtTime(clamp(value, 0.1, 20), now, 0.02);
          break;
      }

      // Actualizar también todas las voces activas en tiempo real
      this.voices.forEach((voice) => {
        if (voice.isReleased) return;
        this._updateLiveVoiceParams(voice, now, p, name);
      });
    }

    setAllParams(newParams) {
      Object.assign(this.params, newParams);
      if (this.ctx) {
        this.applyGlobalParams();
        const now = this.ctx.currentTime;
        this.voices.forEach((v) => {
          if (!v.isReleased) this._updateLiveVoiceParams(v, now, this.params, 'all');
        });
      }
    }

    applyGlobalParams() {
      if (!this.ctx) return;
      const p = this.params;
      const now = this.ctx.currentTime;

      const d = clamp(p.drive, 0, 1);
      this.driveShaper.curve = this._makeDistortionCurve(d);
      this.driveDry.gain.setValueAtTime(1 - d * 0.55, now);
      this.driveWet.gain.setValueAtTime(d * 0.95, now);

      const c = clamp(p.chorus, 0, 1);
      this.chorusDry.gain.setValueAtTime(1 - c * 0.25, now);
      this.chorusWet.gain.setValueAtTime(c * 0.75, now);

      this.delayNode.delayTime.setValueAtTime(clamp(p.delayTime, 0.04, 1.5), now);
      this.delayFeedbackGain.gain.setValueAtTime(clamp(p.delayFeedback, 0, 0.85), now);
      this.delayWet.gain.setValueAtTime(clamp(p.delayMix, 0, 0.9), now);

      const r = clamp(p.reverbMix, 0, 1);
      this.reverbDry.gain.setValueAtTime(1 - r * 0.32, now);
      this.reverbWet.gain.setValueAtTime(r * 1.15, now);

      this.masterGain.gain.setValueAtTime(clamp(p.volume, 0, 1.2), now);
      this.lfoOsc.frequency.setValueAtTime(clamp(p.lfoRate, 0.1, 20), now);
    }

    setPitchBend(normValue) {
      this.pitchBend = clamp(normValue, -1, 1);
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const bendCents = this.pitchBend * 200; // ±2 semitonos
      this.voices.forEach((v) => {
        v.osc1.detune.setTargetAtTime(bendCents - v.baseSpread, now, 0.01);
        v.osc2.detune.setTargetAtTime(bendCents + (this.params.osc2Detune || 0) + (this.params.osc2Semi || 0) * 100, now, 0.01);
        v.subOsc.detune.setTargetAtTime(bendCents - 1200, now, 0.01);
      });
    }

    setModWheel(normValue) {
      this.modWheel = clamp(normValue, 0, 1);
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.voices.forEach((v) => {
        if (!v.isReleased) this._updateVoiceLfo(v, now);
      });
    }

    setSustainPedal(active) {
      const wasActive = this.sustainPedal;
      this.sustainPedal = Boolean(active);
      if (wasActive && !this.sustainPedal) {
        // Soltar todas las notas que solo seguían sonando gracias al pedal
        const toRelease = Array.from(this.sustainedNotes);
        this.sustainedNotes.clear();
        toRelease.forEach((midi) => {
          const sources = this.activeSources.get(midi);
          if (!sources || sources.size === 0) {
            this._releaseVoice(midi);
          }
        });
        this._notifyActiveNotes();
      }
    }

    _updateVoiceLfo(voice, now) {
      const p = this.params;
      const totalDepth = clamp((p.lfoDepth || 0) + this.modWheel * 0.45, 0, 1);
      const target = p.lfoTarget || 'pitch';

      const pitchCents = target === 'pitch' ? totalDepth * 42 : this.modWheel * 18;
      const filterHz = target === 'filter' ? totalDepth * 1400 : 0;
      const ampMod = target === 'amp' ? totalDepth * 0.38 : 0;

      voice.lfoPitchGain.gain.setTargetAtTime(pitchCents, now, 0.02);
      voice.lfoFilterGain.gain.setTargetAtTime(filterHz, now, 0.02);
      voice.lfoAmpGain.gain.setTargetAtTime(ampMod, now, 0.02);
    }

    _updateLiveVoiceParams(voice, now, p, changedName) {
      if (changedName === 'osc1Wave' || changedName === 'all') {
        this._setOscWave(voice.osc1, p.osc1Wave);
      }
      if (changedName === 'osc2Wave' || changedName === 'all') {
        this._setOscWave(voice.osc2, p.osc2Wave);
      }
      if (changedName === 'osc2Mix' || changedName === 'all') {
        voice.osc2Gain.gain.setTargetAtTime(clamp(p.osc2Mix, 0, 1) * 0.65, now, 0.015);
      }
      if (changedName === 'osc2Detune' || changedName === 'osc2Semi' || changedName === 'all') {
        const bendCents = this.pitchBend * 200;
        voice.osc2.detune.setTargetAtTime(
          bendCents + (p.osc2Detune || 0) + (p.osc2Semi || 0) * 100,
          now,
          0.015
        );
      }
      if (changedName === 'subLevel' || changedName === 'all') {
        voice.subGain.gain.setTargetAtTime(clamp(p.subLevel, 0, 1) * 0.45, now, 0.015);
      }
      if (changedName === 'fmAmount' || changedName === 'fmRatio' || changedName === 'all') {
        voice.fmOsc.frequency.setTargetAtTime(voice.freq * (p.fmRatio || 2), now, 0.015);
        voice.fmGain.gain.setTargetAtTime(p.fmAmount || 0, now, 0.02);
      }
      if (changedName === 'filterType' || changedName === 'all') {
        voice.filter.type = p.filterType || 'lowpass';
      }
      if (changedName === 'cutoff' || changedName === 'all') {
        const keyTrack = (voice.midi - 60) * 28;
        const targetCut = clamp((p.cutoff || 3500) + keyTrack, 30, 18500);
        voice.filter.frequency.cancelScheduledValues(now);
        voice.filter.frequency.setTargetAtTime(targetCut, now, 0.02);
      }
      if (changedName === 'resonance' || changedName === 'all') {
        voice.filter.Q.setTargetAtTime(clamp(p.resonance, 0.1, 22), now, 0.015);
      }
      if (changedName === 'lfoDepth' || changedName === 'lfoTarget' || changedName === 'all') {
        this._updateVoiceLfo(voice, now);
      }
    }

    noteOn(midi, velocity = 0.85, sourceId = 'default') {
      this.ensureContext();
      midi = clamp(Math.round(midi), 12, 108);

      let sources = this.activeSources.get(midi);
      if (!sources) {
        sources = new Set();
        this.activeSources.set(midi, sources);
      }
      sources.add(sourceId);
      this.sustainedNotes.delete(midi);

      // Si ya existe una voz para este MIDI, hacer retrigger limpio
      if (this.voices.has(midi)) {
        this._killVoiceImmediate(midi);
      }

      // Límite de polifonía: robar la voz más antigua si superamos MAX_POLYPHONY
      if (this.voices.size >= MAX_POLYPHONY) {
        const oldestMidi = this.voices.keys().next().value;
        this._killVoiceImmediate(oldestMidi);
      }

      this._spawnVoice(midi, clamp(velocity, 0.1, 1.0));
      this._notifyActiveNotes();
    }

    noteOff(midi, sourceId = 'default') {
      midi = clamp(Math.round(midi), 12, 108);
      const sources = this.activeSources.get(midi);
      if (sources) {
        sources.delete(sourceId);
        if (sources.size > 0) {
          // Otra tecla/fuente sigue sosteniendo esta misma nota MIDI
          return;
        }
        this.activeSources.delete(midi);
      }

      if (this.sustainPedal) {
        if (this.voices.has(midi)) {
          this.sustainedNotes.add(midi);
          this._notifyActiveNotes();
        }
        return;
      }

      this._releaseVoice(midi);
      this._notifyActiveNotes();
    }

    panicAllNotesOff() {
      this.activeSources.clear();
      this.sustainedNotes.clear();
      Array.from(this.voices.keys()).forEach((midi) => {
        this._releaseVoice(midi, true);
      });
      this._notifyActiveNotes();
    }

    _spawnVoice(midi, velocity) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const p = this.params;
      const freq = midiToFreq(midi);
      const bendCents = this.pitchBend * 200;
      const baseSpread = 1.5;

      // Oscilador 1 (Principal / Tabla Armónica)
      const osc1 = ctx.createOscillator();
      this._setOscWave(osc1, p.osc1Wave);
      osc1.frequency.setValueAtTime(freq, now);
      osc1.detune.setValueAtTime(bendCents - baseSpread, now);

      const osc1Gain = ctx.createGain();
      osc1Gain.gain.setValueAtTime(0.72, now);

      // Oscilador 2 (Unison / Armónico / Octava)
      const osc2 = ctx.createOscillator();
      this._setOscWave(osc2, p.osc2Wave);
      osc2.frequency.setValueAtTime(freq, now);
      osc2.detune.setValueAtTime(
        bendCents + (p.osc2Detune || 0) + (p.osc2Semi || 0) * 100,
        now
      );

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.setValueAtTime(clamp(p.osc2Mix, 0, 1) * 0.65, now);

      // Sub-Oscilador (-1 Octava)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq, now);
      subOsc.detune.setValueAtTime(bendCents - 1200, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(clamp(p.subLevel, 0, 1) * 0.45, now);

      // Modulador FM (Campana / Tine metálico / Brillo DX)
      const fmOsc = ctx.createOscillator();
      fmOsc.type = 'sine';
      fmOsc.frequency.setValueAtTime(freq * (p.fmRatio || 2), now);

      const fmGain = ctx.createGain();
      const fmPeak = (p.fmAmount || 0) * (0.6 + velocity * 0.55);
      fmGain.gain.setValueAtTime(fmPeak, now);
      // En sonidos percusivos, el índice FM decae suavemente para sonar natural
      fmGain.gain.setTargetAtTime(fmPeak * clamp(p.sustain + 0.15, 0.15, 1), now + p.attack, Math.max(0.08, p.decay * 0.45));

      fmOsc.connect(fmGain);
      fmGain.connect(osc1.frequency);

      // Transitorio de martillo / aire (ruido filtrado ultracorto al atacar la tecla)
      let noiseSource = null;
      if ((p.hammerNoise || 0) > 0.005 && this.noiseBuffer) {
        noiseSource = ctx.createBufferSource();
        noiseSource.buffer = this.noiseBuffer;
        // Empezar en posición aleatoria del buffer para que cada golpe suene orgánico
        const offset = Math.random() * 1.5;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(clamp(freq * 3.2, 600, 5200), now);
        noiseFilter.Q.setValueAtTime(1.4, now);

        const noiseGain = ctx.createGain();
        const nAmp = clamp(p.hammerNoise, 0, 1) * velocity * 0.36;
        noiseGain.gain.setValueAtTime(nAmp, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);

        noiseSource.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        // Conectaremos noiseGain al filtro principal de la voz abajo
        noiseSource._outGain = noiseGain;
        noiseSource.start(now, offset, 0.05);
      }

      // Filtro resonante por voz con Key Tracking + Envolvente de Filtro
      const filter = ctx.createBiquadFilter();
      filter.type = p.filterType || 'lowpass';
      filter.Q.setValueAtTime(clamp(p.resonance, 0.1, 22), now);

      const keyTrackHz = (midi - 60) * 28;
      const baseCut = clamp((p.cutoff || 3500) + keyTrackHz, 30, 18500);
      const envAmt = (p.filterEnv || 0) * (0.5 + velocity * 0.5);
      const peakCut = clamp(baseCut + envAmt, 40, 19500);
      const sustainCut = clamp(baseCut + envAmt * clamp(p.sustain, 0, 1) * 0.45, 30, 18500);

      const atk = Math.max(0.003, p.attack || 0.01);
      const dec = Math.max(0.02, p.decay || 0.3);

      filter.frequency.setValueAtTime(baseCut, now);
      filter.frequency.linearRampToValueAtTime(peakCut, now + atk);
      filter.frequency.setTargetAtTime(sustainCut, now + atk, dec / 3);

      // Envolvente de Amplitud ADSR libre de clics + Tremolo LFO
      const ampModNode = ctx.createGain();
      ampModNode.gain.setValueAtTime(1.0, now);

      const envGain = ctx.createGain();
      // Compensación ligera de volumen en notas muy agudas
      const pitchComp = clamp(1.08 - (midi - 48) * 0.005, 0.65, 1.15);
      const peakGain = velocity * pitchComp;
      const sustainGain = peakGain * clamp(p.sustain, 0.001, 1.0);

      envGain.gain.setValueAtTime(0.0001, now);
      envGain.gain.linearRampToValueAtTime(peakGain, now + atk);
      envGain.gain.setTargetAtTime(
        p.sustain <= 0.005 ? 0.0001 : sustainGain,
        now + atk,
        dec / 3.2
      );

      // Conexiones LFO -> Voz (Pitch, Filter, Amp)
      const lfoPitchGain = ctx.createGain();
      const lfoFilterGain = ctx.createGain();
      const lfoAmpGain = ctx.createGain();

      this.lfoOsc.connect(lfoPitchGain);
      this.lfoOsc.connect(lfoFilterGain);
      this.lfoOsc.connect(lfoAmpGain);

      lfoPitchGain.connect(osc1.detune);
      lfoPitchGain.connect(osc2.detune);
      lfoFilterGain.connect(filter.frequency);
      lfoAmpGain.connect(ampModNode.gain);

      // Cableado de la voz
      osc1.connect(osc1Gain);
      osc2.connect(osc2Gain);
      subOsc.connect(subGain);

      osc1Gain.connect(filter);
      osc2Gain.connect(filter);
      subGain.connect(filter);
      if (noiseSource && noiseSource._outGain) {
        noiseSource._outGain.connect(filter);
      }

      filter.connect(ampModNode);
      ampModNode.connect(envGain);
      envGain.connect(this.voiceBus);

      osc1.start(now);
      osc2.start(now);
      subOsc.start(now);
      fmOsc.start(now);

      const voice = {
        midi,
        freq,
        baseSpread,
        osc1,
        osc2,
        subOsc,
        fmOsc,
        osc1Gain,
        osc2Gain,
        subGain,
        fmGain,
        filter,
        ampModNode,
        envGain,
        lfoPitchGain,
        lfoFilterGain,
        lfoAmpGain,
        isReleased: false,
        cleanupTimer: null
      };

      this._updateVoiceLfo(voice, now);
      this.voices.set(midi, voice);
    }

    _releaseVoice(midi, fast = false) {
      const voice = this.voices.get(midi);
      if (!voice || voice.isReleased) return;
      voice.isReleased = true;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const rel = fast ? 0.025 : Math.max(0.02, this.params.release || 0.25);

      // Suavizar caída de envolvente sin saltos abruptos
      voice.envGain.gain.cancelScheduledValues(now);
      voice.envGain.gain.setValueAtTime(Math.max(0.0001, voice.envGain.gain.value), now);
      voice.envGain.gain.setTargetAtTime(0.00001, now, rel / 4.2);

      voice.filter.frequency.cancelScheduledValues(now);
      voice.filter.frequency.setValueAtTime(voice.filter.frequency.value, now);
      voice.filter.frequency.setTargetAtTime(Math.max(80, voice.filter.frequency.value * 0.45), now, rel / 3);

      const stopTime = now + rel * 1.45 + 0.04;
      try {
        voice.osc1.stop(stopTime);
        voice.osc2.stop(stopTime);
        voice.subOsc.stop(stopTime);
        voice.fmOsc.stop(stopTime);
      } catch (_) {
        // Ignorar si ya fue detenido
      }

      voice.cleanupTimer = setTimeout(() => {
        this._disconnectVoiceNodes(voice);
        if (this.voices.get(midi) === voice) {
          this.voices.delete(midi);
          this._notifyActiveNotes();
        }
      }, (rel * 1.5 + 0.08) * 1000);
    }

    _killVoiceImmediate(midi) {
      const voice = this.voices.get(midi);
      if (!voice) return;
      if (voice.cleanupTimer) clearTimeout(voice.cleanupTimer);

      const now = this.ctx.currentTime;
      try {
        voice.envGain.gain.cancelScheduledValues(now);
        voice.envGain.gain.setValueAtTime(voice.envGain.gain.value, now);
        voice.envGain.gain.linearRampToValueAtTime(0, now + 0.008);
        voice.osc1.stop(now + 0.01);
        voice.osc2.stop(now + 0.01);
        voice.subOsc.stop(now + 0.01);
        voice.fmOsc.stop(now + 0.01);
      } catch (_) {}

      setTimeout(() => this._disconnectVoiceNodes(voice), 25);
      this.voices.delete(midi);
    }

    _disconnectVoiceNodes(voice) {
      const nodes = [
        voice.lfoPitchGain,
        voice.lfoFilterGain,
        voice.lfoAmpGain,
        voice.osc1,
        voice.osc2,
        voice.subOsc,
        voice.fmOsc,
        voice.envGain
      ];
      nodes.forEach((n) => {
        try {
          if (n) n.disconnect();
        } catch (_) {}
      });
    }

    _notifyActiveNotes() {
      if (typeof this.onActiveNotesChange === 'function') {
        const held = new Set(this.activeSources.keys());
        const sustained = new Set(this.sustainedNotes);
        this.onActiveNotesChange(held, sustained, this.voices.size);
      }
    }

    // =========================================================================
    // SÍNTESIS DE PERCUSIÓN Y METRÓNOMO (Cero muestras externas)
    // =========================================================================
    playDrumSound(type, volume = 0.8) {
      this.ensureContext();
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const gainScale = clamp(volume, 0, 1.2);

      if (type === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(148, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.26);

        gain.gain.setValueAtTime(0.95 * gainScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.connect(gain);
        gain.connect(this.drumBus);
        osc.start(now);
        osc.stop(now + 0.30);
      } else if (type === 'snare') {
        // Cuerpo tonal
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(195, now);
        osc.frequency.exponentialRampToValueAtTime(105, now + 0.08);
        oscGain.gain.setValueAtTime(0.45 * gainScale, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(oscGain);
        oscGain.connect(this.drumBus);
        osc.start(now);
        osc.stop(now + 0.12);

        // Bordona de ruido
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(1100, now);
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.62 * gainScale, now);
          nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
          src.connect(hp);
          hp.connect(nGain);
          nGain.connect(this.drumBus);
          src.start(now, Math.random(), 0.20);
        }
      } else if (type === 'hihat' || type === 'openhat') {
        if (!this.noiseBuffer) return;
        const dur = type === 'openhat' ? 0.24 : 0.055;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6800, now);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime((type === 'openhat' ? 0.34 : 0.28) * gainScale, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.drumBus);
        src.start(now, Math.random(), dur + 0.02);
      } else if (type === 'clickHi' || type === 'clickLo') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(type === 'clickHi' ? 1320 : 880, now);
        gain.gain.setValueAtTime(0.42 * gainScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(gain);
        gain.connect(this.drumBus);
        osc.start(now);
        osc.stop(now + 0.05);
      }
    }

    // =========================================================================
    // GRABACIÓN DE AUDIO REAL EN FORMATO .WAV (PCM ESTÉREO 16-BIT)
    // =========================================================================
    startWavRecording() {
      this.ensureContext();
      if (this.isRecordingWav) return;

      this.wavChunksL = [];
      this.wavChunksR = [];
      this.wavTotalSamples = 0;

      const bufferSize = 4096;
      this.wavNode = this.ctx.createScriptProcessor(bufferSize, 2, 2);
      this.wavSilentGain = this.ctx.createGain();
      this.wavSilentGain.gain.value = 0;

      this.wavNode.onaudioprocess = (e) => {
        if (!this.isRecordingWav) return;
        const left = e.inputBuffer.getChannelData(0);
        const right = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : left;
        this.wavChunksL.push(new Float32Array(left));
        this.wavChunksR.push(new Float32Array(right));
        this.wavTotalSamples += left.length;
      };

      this.compressor.connect(this.wavNode);
      this.wavNode.connect(this.wavSilentGain);
      this.wavSilentGain.connect(this.ctx.destination);
      this.isRecordingWav = true;
    }

    stopWavRecording() {
      if (!this.isRecordingWav) return null;
      this.isRecordingWav = false;

      try {
        this.compressor.disconnect(this.wavNode);
        this.wavNode.disconnect();
        this.wavSilentGain.disconnect();
      } catch (_) {}
      this.wavNode = null;
      this.wavSilentGain = null;

      if (this.wavTotalSamples === 0) return null;
      return this._encodeWavBlob(this.wavChunksL, this.wavChunksR, this.wavTotalSamples, this.ctx.sampleRate);
    }

    _encodeWavBlob(chunksL, chunksR, totalSamples, sampleRate) {
      const numChannels = 2;
      const bytesPerSample = 2;
      const blockAlign = numChannels * bytesPerSample;
      const dataSize = totalSamples * blockAlign;
      const buffer = new ArrayBuffer(44 + dataSize);
      const view = new DataView(buffer);

      const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) {
          view.setUint8(offset + i, str.charCodeAt(i));
        }
      };

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * blockAlign, true);
      view.setUint16(32, blockAlign, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      let offset = 44;
      for (let c = 0; c < chunksL.length; c++) {
        const l = chunksL[c];
        const r = chunksR[c];
        for (let i = 0; i < l.length; i++) {
          const sl = clamp(l[i], -1, 1);
          const sr = clamp(r[i], -1, 1);
          view.setInt16(offset, sl < 0 ? sl * 0x8000 : sl * 0x7FFF, true);
          view.setInt16(offset + 2, sr < 0 ? sr * 0x8000 : sr * 0x7FFF, true);
          offset += 4;
        }
      }

      return new Blob([buffer], { type: 'audio/wav' });
    }
  }

  window.SynthAudioEngine = SynthAudioEngine;
})();
