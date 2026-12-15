/**
 * AURA SYNTH-88 · Módulo de Teclado Workstation
 * Incluye: Expansor de Acordes, Arpegiador Sincronizado, Caja de Ritmos / Metrónomo
 * y Grabador/Looper de Interpretación en Tiempo Real.
 */
(function () {
  'use strict';

  const CHORD_INTERVALS = {
    off: [0],
    major: [0, 4, 7],
    minor: [0, 3, 7],
    maj7: [0, 4, 7, 11],
    min7: [0, 3, 7, 10],
    power: [0, 7, 12]
  };

  // Patrones rítmicos de 16 semicorcheas (o 12 para Vals 3/4)
  const DRUM_PATTERNS = {
    metronome: {
      name: 'Metrónomo',
      steps: 16,
      tracks: {
        clickHi: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        clickLo: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]
      }
    },
    poprock: {
      name: 'Pop / Rock',
      steps: 16,
      tracks: {
        kick:    [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0],
        openhat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]
      }
    },
    synthwave: {
      name: 'Synthwave 80s',
      steps: 16,
      tracks: {
        kick:    [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        hihat:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      }
    },
    lofi: {
      name: 'Lo-Fi Chill',
      steps: 16,
      tracks: {
        kick:    [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat:   [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0]
      }
    },
    house: {
      name: 'House 4x4',
      steps: 16,
      tracks: {
        kick:    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        hihat:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        openhat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]
      }
    },
    waltz: {
      name: 'Vals 3/4',
      steps: 12,
      tracks: {
        kick:    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        hihat:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]
      }
    }
  };

  class WorkstationSequencer {
    constructor(audioEngine) {
      this.engine = audioEngine;

      // Tempo y Ritmo
      this.bpm = 115;
      this.drumVolume = 0.72;
      this.rhythmPattern = 'poprock';
      this.isRhythmPlaying = false;
      this.rhythmStep = 0;
      this.rhythmTimer = null;
      this.onBeatStep = null;

      // Acordes y Arpegiador
      this.chordMode = 'off';
      this.arpMode = 'off'; // 'off' | 'up' | 'down' | 'updown' | 'random'
      this.arpOctaves = 1;
      this.arpDivision = 2; // 2 = corcheas/semicorcheas dinámicas
      this.arpHeldMap = new Map(); // sourceId -> [midi...]
      this.arpCurrentMidi = null;
      this.arpIndex = 0;
      this.arpDirection = 1;
      this.arpTimer = null;

      // Mapeo de notas activas expandidas cuando Arp está apagado: sourceId -> [midi...]
      this.directHeldMap = new Map();

      // Looper de eventos musicales
      this.isRecordingLoop = false;
      this.isLoopPlaying = false;
      this.loopStartTime = 0;
      this.loopDuration = 0;
      this.loopEvents = [];
      this.loopTimers = [];
      this.loopRepeatTimer = null;
      this.activeLooperMidis = new Set();
      this.onLoopStateChange = null;
    }

    // =========================================================================
    // ENTRADA DE TECLAS ( PASA POR ACORDES -> ARPEGIADOR -> MOTOR + LOOPER )
    // =========================================================================
    triggerNoteOn(baseMidi, velocity = 0.85, sourceId = 'kbd') {
      const intervals = CHORD_INTERVALS[this.chordMode] || [0];
      const expandedMidis = intervals
        .map((iv) => baseMidi + iv)
        .filter((m) => m >= 12 && m <= 108);

      if (this.arpMode !== 'off') {
        this.arpHeldMap.set(sourceId, expandedMidis);
        this._ensureArpRunning();
      } else {
        this.directHeldMap.set(sourceId, expandedMidis);
        expandedMidis.forEach((midi, idx) => {
          const vel = idx === 0 ? velocity : velocity * 0.82;
          this.engine.noteOn(midi, vel, `${sourceId}:${idx}`);
          this._recordLoopEvent('on', midi, vel);
        });
      }
    }

    triggerNoteOff(sourceId = 'kbd') {
      if (this.arpHeldMap.has(sourceId)) {
        this.arpHeldMap.delete(sourceId);
        if (this.arpHeldMap.size === 0) {
          this._stopArp();
        }
      }

      if (this.directHeldMap.has(sourceId)) {
        const midis = this.directHeldMap.get(sourceId);
        this.directHeldMap.delete(sourceId);
        midis.forEach((midi, idx) => {
          this.engine.noteOff(midi, `${sourceId}:${idx}`);
          this._recordLoopEvent('off', midi, 0);
        });
      }
    }

    releaseAllInputs() {
      this._stopArp();
      this.arpHeldMap.clear();
      this.directHeldMap.forEach((midis, sourceId) => {
        midis.forEach((midi, idx) => {
          this.engine.noteOff(midi, `${sourceId}:${idx}`);
        });
      });
      this.directHeldMap.clear();
    }

    // =========================================================================
    // ARPEGIADOR
    // =========================================================================
    setArpMode(mode) {
      if (this.arpMode === mode) return;
      const prevMode = this.arpMode;
      this.arpMode = mode;

      if (mode === 'off') {
        this._stopArp();
        this.arpHeldMap.clear();
      } else if (prevMode === 'off' && this.directHeldMap.size > 0) {
        // Transferir notas mantenidas al arpegiador suavemente
        this.directHeldMap.forEach((midis, src) => {
          midis.forEach((m, idx) => this.engine.noteOff(m, `${src}:${idx}`));
          this.arpHeldMap.set(src, midis);
        });
        this.directHeldMap.clear();
        this._ensureArpRunning();
      }
    }

    _getArpNotePool() {
      const set = new Set();
      this.arpHeldMap.forEach((midis) => {
        midis.forEach((m) => {
          set.add(m);
          if (this.arpOctaves >= 2 && m + 12 <= 108) {
            set.add(m + 12);
          }
        });
      });
      return Array.from(set).sort((a, b) => a - b);
    }

    _ensureArpRunning() {
      if (this.arpTimer) return;
      this.arpIndex = 0;
      this.arpDirection = 1;
      this._stepArp();
      const stepMs = this._getArpStepMs();
      this.arpTimer = setInterval(() => this._stepArp(), stepMs);
    }

    _restartArpClockIfActive() {
      if (!this.arpTimer) return;
      clearInterval(this.arpTimer);
      this.arpTimer = setInterval(() => this._stepArp(), this._getArpStepMs());
    }

    _getArpStepMs() {
      // Semicorcheas o corcheas según BPM
      return Math.max(55, (60 / this.bpm / 4) * 1000 * this.arpDivision);
    }

    _stepArp() {
      const pool = this._getArpNotePool();
      if (pool.length === 0) {
        this._stopArp();
        return;
      }

      if (this.arpCurrentMidi !== null) {
        this.engine.noteOff(this.arpCurrentMidi, 'arp');
        this._recordLoopEvent('off', this.arpCurrentMidi, 0);
        this.arpCurrentMidi = null;
      }

      let note;
      if (this.arpMode === 'random') {
        note = pool[Math.floor(Math.random() * pool.length)];
      } else if (this.arpMode === 'down') {
        this.arpIndex = (this.arpIndex - 1 + pool.length) % pool.length;
        note = pool[this.arpIndex];
      } else if (this.arpMode === 'updown' && pool.length > 2) {
        if (this.arpIndex >= pool.length) {
          this.arpIndex = pool.length - 2;
          this.arpDirection = -1;
        } else if (this.arpIndex < 0) {
          this.arpIndex = 1;
          this.arpDirection = 1;
        }
        note = pool[Math.max(0, Math.min(pool.length - 1, this.arpIndex))];
        this.arpIndex += this.arpDirection;
      } else {
        // 'up'
        const idx = this.arpIndex % pool.length;
        note = pool[idx];
        this.arpIndex = (idx + 1) % pool.length;
      }

      this.arpCurrentMidi = note;
      this.engine.noteOn(note, 0.84, 'arp');
      this._recordLoopEvent('on', note, 0.84);

      // Gate de 75% del paso para articulación nítida
      const gateMs = this._getArpStepMs() * 0.75;
      const playedMidi = note;
      setTimeout(() => {
        if (this.arpCurrentMidi === playedMidi) {
          this.engine.noteOff(playedMidi, 'arp');
          this._recordLoopEvent('off', playedMidi, 0);
          this.arpCurrentMidi = null;
        }
      }, gateMs);
    }

    _stopArp() {
      if (this.arpTimer) {
        clearInterval(this.arpTimer);
        this.arpTimer = null;
      }
      if (this.arpCurrentMidi !== null) {
        this.engine.noteOff(this.arpCurrentMidi, 'arp');
        this._recordLoopEvent('off', this.arpCurrentMidi, 0);
        this.arpCurrentMidi = null;
      }
    }

    // =========================================================================
    // CAJA DE RITMOS Y METRÓNOMO
    // =========================================================================
    setBpm(bpm) {
      this.bpm = Math.max(50, Math.min(200, Number(bpm) || 115));
      if (this.isRhythmPlaying) {
        this._restartRhythmTimer();
      }
      this._restartArpClockIfActive();
    }

    toggleRhythm() {
      if (this.isRhythmPlaying) {
        this.stopRhythm();
      } else {
        this.startRhythm();
      }
      return this.isRhythmPlaying;
    }

    startRhythm() {
      this.engine.ensureContext();
      this.stopRhythm();
      this.isRhythmPlaying = true;
      this.rhythmStep = 0;
      this._playCurrentDrumStep();
      this._restartRhythmTimer();
    }

    stopRhythm() {
      this.isRhythmPlaying = false;
      if (this.rhythmTimer) {
        clearInterval(this.rhythmTimer);
        this.rhythmTimer = null;
      }
      if (typeof this.onBeatStep === 'function') {
        this.onBeatStep(-1, 16);
      }
    }

    _restartRhythmTimer() {
      if (this.rhythmTimer) clearInterval(this.rhythmTimer);
      const stepMs = (60 / this.bpm / 4) * 1000;
      this.rhythmTimer = setInterval(() => {
        this._playCurrentDrumStep();
      }, stepMs);
    }

    _playCurrentDrumStep() {
      const pat = DRUM_PATTERNS[this.rhythmPattern] || DRUM_PATTERNS.poprock;
      const step = this.rhythmStep % pat.steps;

      Object.keys(pat.tracks).forEach((drumType) => {
        if (pat.tracks[drumType][step]) {
          this.engine.playDrumSound(drumType, this.drumVolume);
        }
      });

      if (typeof this.onBeatStep === 'function') {
        this.onBeatStep(step, pat.steps);
      }
      this.rhythmStep = (step + 1) % pat.steps;
    }

    // =========================================================================
    // LOOPER DE NOTAS (GRABA Y REPRODUCE TU MELODÍA EN BUCLE)
    // =========================================================================
    startLoopRecording() {
      this.stopLoopPlayback();
      this.loopEvents = [];
      this.loopStartTime = performance.now();
      this.loopDuration = 0;
      this.isRecordingLoop = true;
      this._emitLoopState();
    }

    stopLoopRecordingAndPlay() {
      if (!this.isRecordingLoop) return;
      this.isRecordingLoop = false;
      const now = performance.now();
      this.loopDuration = Math.max(400, now - this.loopStartTime);

      // Cerrar cualquier nota que haya quedado abierta al terminar de grabar
      const openNotes = new Set();
      this.loopEvents.forEach((ev) => {
        if (ev.type === 'on') openNotes.add(ev.midi);
        else openNotes.delete(ev.midi);
      });
      openNotes.forEach((midi) => {
        this.loopEvents.push({ type: 'off', midi, velocity: 0, time: this.loopDuration - 15 });
      });

      if (this.loopEvents.length > 0) {
        this.startLoopPlayback();
      } else {
        this._emitLoopState();
      }
    }

    _recordLoopEvent(type, midi, velocity) {
      if (!this.isRecordingLoop) return;
      const time = Math.max(0, performance.now() - this.loopStartTime);
      this.loopEvents.push({ type, midi, velocity, time });
    }

    startLoopPlayback() {
      if (this.loopEvents.length === 0 || this.loopDuration <= 0) return;
      this.stopLoopPlayback();
      this.isLoopPlaying = true;
      this._scheduleLoopPass();
      this.loopRepeatTimer = setInterval(() => {
        this._clearLooperActiveNotes();
        this._scheduleLoopPass();
      }, this.loopDuration);
      this._emitLoopState();
    }

    _scheduleLoopPass() {
      this.loopTimers.forEach((t) => clearTimeout(t));
      this.loopTimers = [];

      this.loopEvents.forEach((ev) => {
        const timer = setTimeout(() => {
          if (!this.isLoopPlaying) return;
          if (ev.type === 'on') {
            this.activeLooperMidis.add(ev.midi);
            this.engine.noteOn(ev.midi, ev.velocity, `looper:${ev.midi}`);
          } else {
            this.activeLooperMidis.delete(ev.midi);
            this.engine.noteOff(ev.midi, `looper:${ev.midi}`);
          }
        }, ev.time);
        this.loopTimers.push(timer);
      });
    }

    stopLoopPlayback() {
      this.isLoopPlaying = false;
      if (this.loopRepeatTimer) {
        clearInterval(this.loopRepeatTimer);
        this.loopRepeatTimer = null;
      }
      this.loopTimers.forEach((t) => clearTimeout(t));
      this.loopTimers = [];
      this._clearLooperActiveNotes();
      this._emitLoopState();
    }

    clearLoop() {
      this.isRecordingLoop = false;
      this.stopLoopPlayback();
      this.loopEvents = [];
      this.loopDuration = 0;
      this._emitLoopState();
    }

    _clearLooperActiveNotes() {
      this.activeLooperMidis.forEach((midi) => {
        this.engine.noteOff(midi, `looper:${midi}`);
      });
      this.activeLooperMidis.clear();
    }

    _emitLoopState() {
      if (typeof this.onLoopStateChange === 'function') {
        this.onLoopStateChange({
          isRecording: this.isRecordingLoop,
          isPlaying: this.isLoopPlaying,
          hasLoop: this.loopEvents.length > 0,
          durationSec: (this.loopDuration / 1000).toFixed(1)
        });
      }
    }
  }

  window.WorkstationSequencer = WorkstationSequencer;
  window.DRUM_PATTERNS = DRUM_PATTERNS;
})();
