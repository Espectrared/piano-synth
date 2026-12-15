/**
 * AURA SYNTH-88 · Controlador Principal de Interfaz, Teclado, Knobs, OLED y MIDI
 */
(function () {
  'use strict';

  const NOTE_NAMES_INTL = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTE_NAMES_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  const BLACK_PC = new Set([1, 3, 6, 8, 10]);

  // Mapeo 1: Estándar Intuitivo
  // Fila Central (A-L-;-) = Octava Principal cromática (offset +12 = C4)
  // Fila Inferior (Z-M) = Octava Grave de bajo (offset 0 = C3..B3) y agudas (, . /)
  const KEYMAP_STANDARD = {
    // Bajo grave (Octava 1: C3 a B3)
    KeyZ: 0,
    KeyX: 2,
    KeyC: 4,
    KeyV: 5,
    KeyB: 7,
    KeyN: 9,
    KeyM: 11,
    // Fila Central Principal Cromática (Octava 2 y 3: C4 a F#5)
    KeyA: 12,
    KeyW: 13,
    KeyS: 14,
    KeyE: 15,
    KeyD: 16,
    KeyF: 17,
    KeyT: 18,
    KeyG: 19,
    KeyY: 20,
    KeyH: 21,
    KeyU: 22,
    KeyJ: 23,
    KeyK: 24,
    KeyO: 25,
    KeyL: 26,
    KeyP: 27,
    Semicolon: 28,
    Quote: 29,
    BracketRight: 30,
    // Extensión aguda en fila inferior derecha
    Comma: 31,
    Period: 33,
    Slash: 35
  };

  // Mapeo 2: Doble Fila Cromática Estilo DAW (Z-/ = C3..E4, Q-] = C4..G5)
  const KEYMAP_DUALROW = {
    KeyZ: 0,
    KeyS: 1,
    KeyX: 2,
    KeyD: 3,
    KeyC: 4,
    KeyV: 5,
    KeyG: 6,
    KeyB: 7,
    KeyH: 8,
    KeyN: 9,
    KeyJ: 10,
    KeyM: 11,
    Comma: 12,
    KeyL: 13,
    Period: 14,
    Semicolon: 15,
    Slash: 16,

    KeyQ: 12,
    Digit2: 13,
    KeyW: 14,
    Digit3: 15,
    KeyE: 16,
    KeyR: 17,
    Digit5: 18,
    KeyT: 19,
    Digit6: 20,
    KeyY: 21,
    Digit7: 22,
    KeyU: 23,
    KeyI: 24,
    Digit9: 25,
    KeyO: 26,
    Digit0: 27,
    KeyP: 28,
    BracketLeft: 29,
    Equal: 30,
    BracketRight: 31
  };

  // Etiquetas legibles por defecto para cada código físico
  const DEFAULT_CODE_LABELS = {
    KeyA: 'A', KeyB: 'B', KeyC: 'C', KeyD: 'D', KeyE: 'E', KeyF: 'F',
    KeyG: 'G', KeyH: 'H', KeyI: 'I', KeyJ: 'J', KeyK: 'K', KeyL: 'L',
    KeyM: 'M', KeyN: 'N', KeyO: 'O', KeyP: 'P', KeyQ: 'Q', KeyR: 'R',
    KeyS: 'S', KeyT: 'T', KeyU: 'U', KeyV: 'V', KeyW: 'W', KeyX: 'X',
    KeyY: 'Y', KeyZ: 'Z',
    Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5',
    Digit6: '6', Digit7: '7', Digit8: '8', Digit9: '9', Digit0: '0',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
    BracketLeft: '[', BracketRight: ']', Equal: '='
  };

  // Diccionario de fórmulas de acordes (intervalos mod 12 desde la fundamental)
  const CHORD_PATTERNS = [
    { suffix: 'Mayor', short: '', intervals: [0, 4, 7] },
    { suffix: 'Menor', short: 'm', intervals: [0, 3, 7] },
    { suffix: '7', short: '7', intervals: [0, 4, 7, 10] },
    { suffix: 'Maj7', short: 'maj7', intervals: [0, 4, 7, 11] },
    { suffix: 'Menor 7', short: 'm7', intervals: [0, 3, 7, 10] },
    { suffix: 'Sus4', short: 'sus4', intervals: [0, 5, 7] },
    { suffix: 'Sus2', short: 'sus2', intervals: [0, 2, 7] },
    { suffix: 'Disminuido', short: 'dim', intervals: [0, 3, 6] },
    { suffix: 'Aumentado', short: 'aug', intervals: [0, 4, 8] },
    { suffix: '5ta Power', short: '5', intervals: [0, 7] }
  ];

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function detectChordOrNote(midiSet) {
    const notes = Array.from(midiSet).sort((a, b) => a - b);
    if (notes.length === 0) return null;

    if (notes.length === 1) {
      const m = notes[0];
      const pc = m % 12;
      const oct = Math.floor(m / 12) - 1;
      const freq = midiToFreq(m).toFixed(1);
      return `${NOTE_NAMES_ES[pc]}${oct} (${NOTE_NAMES_INTL[pc]}${oct}) · ${freq} Hz`;
    }

    const pcs = Array.from(new Set(notes.map((n) => n % 12)));
    if (pcs.length >= 2) {
      // Probar cada nota presente como posible tónica (priorizando la nota más grave)
      for (let i = 0; i < pcs.length; i++) {
        const root = pcs[i];
        const rel = pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b);
        for (const pat of CHORD_PATTERNS) {
          if (
            pat.intervals.length === rel.length &&
            pat.intervals.every((v, idx) => v === rel[idx])
          ) {
            return `${NOTE_NAMES_ES[root].toUpperCase()} ${pat.suffix} (${NOTE_NAMES_INTL[root]}${pat.short})`;
          }
        }
      }
    }

    // Si es un cluster o acorde extendido libre, listar notas
    return notes
      .slice(0, 5)
      .map((m) => `${NOTE_NAMES_ES[m % 12]}${Math.floor(m / 12) - 1}`)
      .join(' + ');
  }

  // =========================================================================
  // INICIALIZACIÓN DE APLICACIÓN
  // =========================================================================
  const engine = new window.SynthAudioEngine();
  const sequencer = new window.WorkstationSequencer(engine);

  const state = {
    baseOctave: 3,           // C3 (MIDI 48) hasta C6 (MIDI 84) -> 37 teclas
    totalKeys: 37,
    keymapMode: 'standard',  // 'standard' | 'dualrow'
    velocity: 0.85,
    sustainSpaceHeld: false,
    sustainLatched: false,
    visMode: 'wave',         // 'wave' | 'fft'
    codeLabels: Object.assign({}, DEFAULT_CODE_LABELS),
    allPresets: [],
    currentPresetIndex: 0,
    currentPresetBaseParams: Object.assign({}, window.PianoPresets.FACTORY_PRESETS[0].params),
    pressedKeyCodes: new Map(), // code -> sourceId
    mouseActiveMidi: null
  };

  // Referencias DOM
  const els = {
    audioLed: document.getElementById('audioStatusLed'),
    presetPills: document.getElementById('presetPills'),
    presetSelect: document.getElementById('presetSelect'),
    btnRandomPreset: document.getElementById('btnRandomPreset'),
    btnSavePreset: document.getElementById('btnSavePreset'),
    btnRhythmToggle: document.getElementById('btnRhythmToggle'),
    rhythmSelect: document.getElementById('rhythmSelect'),
    bpmInput: document.getElementById('bpmInput'),
    beatLeds: document.querySelectorAll('#beatLeds span'),
    btnLoopRec: document.getElementById('btnLoopRec'),
    btnLoopClear: document.getElementById('btnLoopClear'),
    btnWavRecord: document.getElementById('btnWavRecord'),

    osc1Wave: document.getElementById('osc1Wave'),
    osc2Wave: document.getElementById('osc2Wave'),
    osc2Semi: document.getElementById('osc2Semi'),
    filterTypeGroup: document.getElementById('filterTypeGroup'),
    lfoTarget: document.getElementById('lfoTarget'),
    adsrAttack: document.getElementById('adsrAttack'),
    adsrDecay: document.getElementById('adsrDecay'),
    adsrSustain: document.getElementById('adsrSustain'),
    adsrRelease: document.getElementById('adsrRelease'),
    btnResetFx: document.getElementById('btnResetFx'),

    oledPresetName: document.getElementById('oledPresetName'),
    oledVoices: document.getElementById('oledVoices'),
    oledNoteDisplay: document.getElementById('oledNoteDisplay'),
    oledMidiBadge: document.getElementById('oledMidiBadge'),
    btnVisMode: document.getElementById('btnVisMode'),
    visCanvas: document.getElementById('visualizerCanvas'),
    adsrCanvas: document.getElementById('adsrCanvas'),
    adsrSummaryText: document.getElementById('adsrSummaryText'),

    btnOctDown: document.getElementById('btnOctDown'),
    btnOctUp: document.getElementById('btnOctUp'),
    octaveDisplay: document.getElementById('octaveDisplay'),
    btnSustain: document.getElementById('btnSustain'),
    chordModeSelect: document.getElementById('chordModeSelect'),
    arpModeSelect: document.getElementById('arpModeSelect'),
    btnArpOct: document.getElementById('btnArpOct'),
    keymapSelect: document.getElementById('keymapSelect'),
    velocitySlider: document.getElementById('velocitySlider'),
    btnToggleLabels: document.getElementById('btnToggleLabels'),
    btnPanic: document.getElementById('btnPanic'),

    pitchWheelTrack: document.getElementById('pitchWheelTrack'),
    pitchWheelThumb: document.getElementById('pitchWheelThumb'),
    modWheelTrack: document.getElementById('modWheelTrack'),
    modWheelThumb: document.getElementById('modWheelThumb'),
    pianoKeys: document.getElementById('pianoKeys'),
    statusToast: document.getElementById('statusToast'),

    saveModal: document.getElementById('saveModal'),
    customPresetName: document.getElementById('customPresetName'),
    btnCancelSave: document.getElementById('btnCancelSave'),
    btnConfirmSave: document.getElementById('btnConfirmSave')
  };

  let toastTimer = null;
  function showToast(msg) {
    els.statusToast.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.statusToast.textContent = '';
    }, 3000);
  }

  function markAudioActive() {
    if (engine.ctx && engine.ctx.state === 'running') {
      els.audioLed.classList.add('active');
    } else {
      setTimeout(() => {
        if (engine.ctx && engine.ctx.state === 'running') {
          els.audioLed.classList.add('active');
        }
      }, 60);
    }
  }

  // Detectar etiquetas reales del teclado del sistema (ej. Ñ vs ;) si el navegador lo soporta
  if (navigator.keyboard && typeof navigator.keyboard.getLayoutMap === 'function') {
    navigator.keyboard.getLayoutMap().then((layoutMap) => {
      Object.keys(DEFAULT_CODE_LABELS).forEach((code) => {
        const val = layoutMap.get(code);
        if (val && val.length <= 2) {
          state.codeLabels[code] = val.toUpperCase();
        }
      });
      refreshPianoLabels();
    }).catch(() => {});
  }

  // =========================================================================
  // CONSTRUCCIÓN VISUAL DEL PIANO DE 37 TECLAS (3 OCTAVAS)
  // =========================================================================
  const keyElementsByMidi = new Map();

  function getActiveKeymap() {
    return state.keymapMode === 'dualrow' ? KEYMAP_DUALROW : KEYMAP_STANDARD;
  }

  function buildReverseKeymap() {
    // offset (0..36) -> etiqueta de tecla física (priorizando Q-P / A-L principales)
    const map = getActiveKeymap();
    const offsetToLabel = {};
    Object.keys(map).forEach((code) => {
      const offset = map[code];
      const label = state.codeLabels[code] || DEFAULT_CODE_LABELS[code] || '';
      if (!offsetToLabel[offset]) {
        offsetToLabel[offset] = label;
      } else if (state.keymapMode === 'dualrow' && code.startsWith('Key') && offset === 12) {
        offsetToLabel[offset] = `${offsetToLabel[offset]}/${label}`;
      }
    });
    return offsetToLabel;
  }

  function renderPianoKeyboard() {
    els.pianoKeys.innerHTML = '';
    keyElementsByMidi.clear();

    const startMidi = (state.baseOctave + 1) * 12; // C3 = 48 cuando baseOctave = 3
    const endMidi = startMidi + state.totalKeys - 1;
    const offsetToLabel = buildReverseKeymap();

    // Contar teclas blancas totales
    let totalWhite = 0;
    for (let m = startMidi; m <= endMidi; m++) {
      if (!BLACK_PC.has(m % 12)) totalWhite++;
    }

    let whiteCountSoFar = 0;

    for (let m = startMidi; m <= endMidi; m++) {
      const pc = m % 12;
      const oct = Math.floor(m / 12) - 1;
      const isBlack = BLACK_PC.has(pc);
      const offset = m - startMidi;
      const shortcut = offsetToLabel[offset] || '';

      const keyEl = document.createElement('div');
      keyEl.className = `piano-key ${isBlack ? 'black' : 'white'}${pc === 0 ? ' is-c' : ''}`;
      keyEl.dataset.midi = String(m);

      if (isBlack) {
        const leftPct = (whiteCountSoFar / totalWhite) * 100;
        const widthPct = (0.64 / totalWhite) * 100;
        keyEl.style.left = `${leftPct}%`;
        keyEl.style.width = `${widthPct}%`;
      } else {
        whiteCountSoFar++;
      }

      const kbdSpan = document.createElement('span');
      kbdSpan.className = 'key-shortcut';
      kbdSpan.textContent = shortcut;
      if (!shortcut) kbdSpan.style.visibility = 'hidden';

      const noteSpan = document.createElement('span');
      noteSpan.className = 'key-note';
      noteSpan.textContent = isBlack
        ? `${NOTE_NAMES_INTL[pc]}`
        : pc === 0
          ? `Do${oct}`
          : NOTE_NAMES_ES[pc];

      keyEl.appendChild(kbdSpan);
      keyEl.appendChild(noteSpan);
      els.pianoKeys.appendChild(keyEl);
      keyElementsByMidi.set(m, keyEl);
    }

    const endOct = state.baseOctave + 3;
    els.octaveDisplay.textContent = `C${state.baseOctave} – C${endOct}`;
  }

  function refreshPianoLabels() {
    renderPianoKeyboard();
  }

  // Sincronizar iluminación de teclas y lectura OLED cuando suenan notas
  engine.onActiveNotesChange = (heldSet, sustainedSet, voiceCount) => {
    keyElementsByMidi.forEach((el, midi) => {
      el.classList.toggle('active', heldSet.has(midi));
      el.classList.toggle('sustained', sustainedSet.has(midi));
    });

    els.oledVoices.textContent = `VOCES: ${voiceCount}/24`;
    const combined = new Set([...heldSet, ...sustainedSet]);
    const chordText = detectChordOrNote(combined);
    if (chordText) {
      els.oledNoteDisplay.textContent = chordText;
    }
  };

  // =========================================================================
  // INTERACCIÓN CON RATÓN Y PANTALLA TÁCTIL (SOPORTA GLISSANDO)
  // =========================================================================
  function getMidiFromEventTarget(target) {
    const keyEl = target && target.closest ? target.closest('.piano-key') : null;
    return keyEl ? Number(keyEl.dataset.midi) : null;
  }

  let isPointerDownOnPiano = false;

  els.pianoKeys.addEventListener('pointerdown', (e) => {
    const midi = getMidiFromEventTarget(e.target);
    if (midi === null) return;
    e.preventDefault();
    isPointerDownOnPiano = true;
    state.mouseActiveMidi = midi;
    sequencer.triggerNoteOn(midi, state.velocity, 'mouse');
    markAudioActive();
  });

  els.pianoKeys.addEventListener('pointermove', (e) => {
    if (!isPointerDownOnPiano) return;
    const elUnder = document.elementFromPoint(e.clientX, e.clientY);
    const midi = getMidiFromEventTarget(elUnder);
    if (midi !== null && midi !== state.mouseActiveMidi) {
      sequencer.triggerNoteOff('mouse');
      state.mouseActiveMidi = midi;
      sequencer.triggerNoteOn(midi, state.velocity, 'mouse');
    }
  });

  window.addEventListener('pointerup', () => {
    if (isPointerDownOnPiano) {
      isPointerDownOnPiano = false;
      state.mouseActiveMidi = null;
      sequencer.triggerNoteOff('mouse');
    }
  });

  // =========================================================================
  // INTERACCIÓN CON TECLADO DE COMPUTADORA (BAJA LATENCIA Y SIN ATASCOS)
  // =========================================================================
  function isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const t = (target.type || '').toLowerCase();
      return t === 'text' || t === 'number' || t === 'search';
    }
    return false;
  }

  function updateSustainState() {
    const active = state.sustainSpaceHeld || state.sustainLatched;
    engine.setSustainPedal(active);
    els.btnSustain.classList.toggle('active', active);
  }

  function changeOctave(delta) {
    const next = clamp(state.baseOctave + delta, 1, 5);
    if (next === state.baseOctave) return;
    state.baseOctave = next;
    renderPianoKeyboard();
    showToast(`Rango de teclado: C${next} – C${next + 3}`);
  }

  window.addEventListener('keydown', (e) => {
    if (isTypingInInput(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const code = e.code;

    // Escape = PANIC (silenciar todo)
    if (code === 'Escape') {
      e.preventDefault();
      sequencer.releaseAllInputs();
      engine.panicAllNotesOff();
      showToast('Todas las notas silenciadas');
      return;
    }

    // Espacio = Pedal Sustain momentáneo
    if (code === 'Space') {
      e.preventDefault();
      if (!state.sustainSpaceHeld) {
        state.sustainSpaceHeld = true;
        updateSustainState();
      }
      return;
    }

    // Tab = Fijar / Soltar Sustain Latch
    if (code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) {
        state.sustainLatched = !state.sustainLatched;
        updateSustainState();
        showToast(state.sustainLatched ? 'Pedal Sustain FIJADO' : 'Pedal Sustain LIBERADO');
      }
      return;
    }

    // Flechas Izquierda / Derecha = Octava
    if (code === 'ArrowLeft') {
      e.preventDefault();
      if (!e.repeat) changeOctave(-1);
      return;
    }
    if (code === 'ArrowRight') {
      e.preventDefault();
      if (!e.repeat) changeOctave(1);
      return;
    }

    // Flechas Arriba / Abajo = Cambiar Preset
    if (code === 'ArrowUp') {
      e.preventDefault();
      if (!e.repeat) loadPresetByIndex((state.currentPresetIndex - 1 + state.allPresets.length) % state.allPresets.length);
      return;
    }
    if (code === 'ArrowDown') {
      e.preventDefault();
      if (!e.repeat) loadPresetByIndex((state.currentPresetIndex + 1) % state.allPresets.length);
      return;
    }

    // En modo Estándar, los números 1..9 y 0 seleccionan Presets al instante
    if (state.keymapMode === 'standard' && code.startsWith('Digit') && !e.repeat) {
      const digit = code.replace('Digit', '');
      const idx = digit === '0' ? 9 : Number(digit) - 1;
      if (idx >= 0 && idx < state.allPresets.length) {
        e.preventDefault();
        loadPresetByIndex(idx);
        return;
      }
    }

    // Notas del piano según el mapa activo
    const keymap = getActiveKeymap();
    if (Object.prototype.hasOwnProperty.call(keymap, code)) {
      e.preventDefault();
      if (e.repeat || state.pressedKeyCodes.has(code)) return;

      const startMidi = (state.baseOctave + 1) * 12;
      const midi = startMidi + keymap[code];
      const sourceId = `kbd:${code}`;

      // Guardamos el sourceId asociado a este código físico para liberarlo sin importar cambios de octava
      state.pressedKeyCodes.set(code, sourceId);
      const vel = e.shiftKey ? Math.min(1.0, state.velocity + 0.15) : state.velocity;
      sequencer.triggerNoteOn(midi, vel, sourceId);
      markAudioActive();
    }
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;

    if (code === 'Space') {
      state.sustainSpaceHeld = false;
      updateSustainState();
      return;
    }

    if (state.pressedKeyCodes.has(code)) {
      const sourceId = state.pressedKeyCodes.get(code);
      state.pressedKeyCodes.delete(code);
      sequencer.triggerNoteOff(sourceId);
    }
  });

  // Evitar notas pegadas si el usuario cambia de ventana con Alt+Tab
  window.addEventListener('blur', () => {
    state.pressedKeyCodes.clear();
    state.sustainSpaceHeld = false;
    updateSustainState();
    sequencer.releaseAllInputs();
  });

  // =========================================================================
  // PERILLAS ROTATORIAS (KNOBS) DE ALTA PRECISIÓN
  // =========================================================================
  const knobControllers = {};

  function formatKnobValue(val, unit, param) {
    if (unit === '%') {
      return `${Math.round(val * 100)}%`;
    }
    if (unit === 'Hz') {
      const sign = param === 'filterEnv' && val > 0 ? '+' : '';
      if (Math.abs(val) >= 1000) return `${sign}${(val / 1000).toFixed(1)}k`;
      return `${sign}${Math.round(val)}`;
    }
    if (unit === 's') {
      return `${Number(val).toFixed(2)}s`;
    }
    if (unit === 'ct' || unit === 'Q') {
      return `${Number(val).toFixed(1)}`;
    }
    return `${Math.round(val)}`;
  }

  function valueToNorm(val, min, max, scale) {
    const v = clamp(val, min, max);
    if (scale === 'log') {
      return Math.log(v / min) / Math.log(max / min);
    }
    return (v - min) / (max - min);
  }

  function normToValue(norm, min, max, step, scale) {
    const n = clamp(norm, 0, 1);
    let val;
    if (scale === 'log') {
      val = min * Math.pow(max / min, n);
    } else {
      val = min + n * (max - min);
    }
    if (step && scale !== 'log') {
      val = Math.round(val / step) * step;
    }
    return clamp(val, min, max);
  }

  function initKnobs() {
    document.querySelectorAll('.knob-control').forEach((knobEl) => {
      const param = knobEl.dataset.param;
      const min = Number(knobEl.dataset.min);
      const max = Number(knobEl.dataset.max);
      const step = Number(knobEl.dataset.step) || 0;
      const scale = knobEl.dataset.scale || 'linear';
      const unit = knobEl.dataset.unit || '';
      const isCustom = knobEl.dataset.custom || '';

      const dial = knobEl.querySelector('.knob-dial');
      const valSpan = knobEl.querySelector('.knob-val');

      let currentNorm = 0.5;

      const setFromValue = (val, triggerAudio = false) => {
        const clamped = clamp(Number(val), min, max);
        currentNorm = valueToNorm(clamped, min, max, scale);
        const angle = -135 + currentNorm * 270;
        dial.style.setProperty('--norm', currentNorm.toFixed(4));
        dial.style.setProperty('--angle', `${angle.toFixed(1)}deg`);
        valSpan.textContent = formatKnobValue(clamped, unit, param);

        if (triggerAudio) {
          if (isCustom === 'drumVol') {
            sequencer.drumVolume = clamped;
          } else {
            engine.setParam(param, clamped);
          }
        }
      };

      // Arrastre vertical con puntero
      let startY = 0;
      let startNorm = 0;

      knobEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        knobEl.setPointerCapture(e.pointerId);
        startY = e.clientY;
        startNorm = currentNorm;
      });

      knobEl.addEventListener('pointermove', (e) => {
        if (!knobEl.hasPointerCapture(e.pointerId)) return;
        const sensitivity = e.shiftKey ? 340 : 145;
        const deltaNorm = (startY - e.clientY) / sensitivity;
        const nextVal = normToValue(startNorm + deltaNorm, min, max, step, scale);
        setFromValue(nextVal, true);
      });

      knobEl.addEventListener('pointerup', (e) => {
        if (knobEl.hasPointerCapture(e.pointerId)) {
          knobEl.releasePointerCapture(e.pointerId);
        }
      });

      // Rueda del ratón sobre cualquier perilla
      knobEl.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.035 : -0.035;
        const nextVal = normToValue(currentNorm + delta, min, max, step, scale);
        setFromValue(nextVal, true);
      }, { passive: false });

      // Doble clic restaura el valor original del preset activo
      knobEl.addEventListener('dblclick', () => {
        if (isCustom === 'drumVol') {
          setFromValue(0.72, true);
        } else if (state.currentPresetBaseParams[param] !== undefined) {
          setFromValue(state.currentPresetBaseParams[param], true);
        }
      });

      knobControllers[param] = { setFromValue };
    });

    // Inicializar perilla de volumen de ritmo
    if (knobControllers.drumVol) {
      knobControllers.drumVol.setFromValue(sequencer.drumVolume, false);
    }
  }

  // =========================================================================
  // CONTROLES DE SÍNTESIS (SELECTORES, ADSR, PRESETS, RUEDAS)
  // =========================================================================
  function syncUIFromParams(params, presetTitle) {
    els.osc1Wave.value = params.osc1Wave;
    els.osc2Wave.value = params.osc2Wave;
    els.osc2Semi.value = String(params.osc2Semi);
    els.lfoTarget.value = params.lfoTarget;

    els.adsrAttack.value = params.attack;
    els.adsrDecay.value = params.decay;
    els.adsrSustain.value = params.sustain;
    els.adsrRelease.value = params.release;

    // Botones de tipo de filtro
    els.filterTypeGroup.querySelectorAll('.mini-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === params.filterType);
    });

    // Todas las perillas
    Object.keys(knobControllers).forEach((param) => {
      if (params[param] !== undefined) {
        knobControllers[param].setFromValue(params[param], false);
      }
    });

    if (presetTitle) {
      els.oledPresetName.textContent = presetTitle;
    }

    drawAdsrCurve();
  }

  function rebuildPresetList() {
    const userPresets = window.PianoPresets.loadUserPresets();
    state.allPresets = [...window.PianoPresets.FACTORY_PRESETS, ...userPresets];

    // Pastillas rápidas (primeros 8 presets)
    els.presetPills.innerHTML = '';
    state.allPresets.slice(0, 8).forEach((preset, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-pill${idx === state.currentPresetIndex ? ' active' : ''}`;
      btn.innerHTML = `<span class="pill-num">${idx + 1}</span>${preset.name}`;
      btn.addEventListener('click', () => {
        btn.blur();
        loadPresetByIndex(idx);
      });
      els.presetPills.appendChild(btn);
    });

    // Selector desplegable completo
    els.presetSelect.innerHTML = '';
    state.allPresets.forEach((preset, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const tag = preset.isUser ? '★ ' : `${String(idx + 1).padStart(2, '0')} · `;
      opt.textContent = `${tag}${preset.name} (${preset.category})`;
      els.presetSelect.appendChild(opt);
    });
    els.presetSelect.value = String(state.currentPresetIndex);
  }

  function loadPresetByIndex(idx) {
    const preset = state.allPresets[idx];
    if (!preset) return;
    state.currentPresetIndex = idx;
    state.currentPresetBaseParams = Object.assign({}, preset.params);

    engine.setAllParams(preset.params);
    const numLabel = String(idx + 1).padStart(2, '0');
    syncUIFromParams(preset.params, `${numLabel} · ${preset.name}`);

    els.presetSelect.value = String(idx);
    els.presetPills.querySelectorAll('.preset-pill').forEach((pill, i) => {
      pill.classList.toggle('active', i === idx);
    });
    showToast(`Sonido cargado: ${preset.name}`);
  }

  function bindSynthControls() {
    els.presetSelect.addEventListener('change', () => {
      loadPresetByIndex(Number(els.presetSelect.value));
      els.presetSelect.blur();
    });

    els.btnRandomPreset.addEventListener('click', () => {
      els.btnRandomPreset.blur();
      const randomParams = window.PianoPresets.generateRandomParams();
      state.currentPresetBaseParams = Object.assign({}, randomParams);
      engine.setAllParams(randomParams);
      syncUIFromParams(randomParams, '🎲 · Synth Aleatorio');
      els.presetPills.querySelectorAll('.preset-pill').forEach((p) => p.classList.remove('active'));
      showToast('¡Nuevo timbre aleatorio generado!');
    });

    // Guardar preset personalizado
    els.btnSavePreset.addEventListener('click', () => {
      els.btnSavePreset.blur();
      els.customPresetName.value = '';
      els.saveModal.classList.remove('hidden');
      setTimeout(() => els.customPresetName.focus(), 40);
    });

    els.btnCancelSave.addEventListener('click', () => {
      els.saveModal.classList.add('hidden');
    });

    els.btnConfirmSave.addEventListener('click', () => {
      const name = els.customPresetName.value.trim() || `Custom Synth ${Date.now() % 1000}`;
      const userList = window.PianoPresets.loadUserPresets();
      userList.push({
        id: `user-${Date.now()}`,
        name,
        category: 'Usuario',
        isUser: true,
        params: Object.assign({}, engine.params)
      });
      window.PianoPresets.saveUserPresets(userList);
      els.saveModal.classList.add('hidden');
      rebuildPresetList();
      loadPresetByIndex(state.allPresets.length - 1);
      showToast(`Preset "${name}" guardado`);
    });

    els.customPresetName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') els.btnConfirmSave.click();
      if (e.key === 'Escape') els.saveModal.classList.add('hidden');
    });

    // Selectores de onda y modulación
    els.osc1Wave.addEventListener('change', () => {
      engine.setParam('osc1Wave', els.osc1Wave.value);
      els.osc1Wave.blur();
    });
    els.osc2Wave.addEventListener('change', () => {
      engine.setParam('osc2Wave', els.osc2Wave.value);
      els.osc2Wave.blur();
    });
    els.osc2Semi.addEventListener('change', () => {
      engine.setParam('osc2Semi', Number(els.osc2Semi.value));
      els.osc2Semi.blur();
    });
    els.lfoTarget.addEventListener('change', () => {
      engine.setParam('lfoTarget', els.lfoTarget.value);
      els.lfoTarget.blur();
    });

    els.filterTypeGroup.querySelectorAll('.mini-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const ft = btn.dataset.filter;
        engine.setParam('filterType', ft);
        els.filterTypeGroup.querySelectorAll('.mini-pill').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    // Sliders ADSR
    const onAdsrInput = () => {
      engine.setParam('attack', Number(els.adsrAttack.value));
      engine.setParam('decay', Number(els.adsrDecay.value));
      engine.setParam('sustain', Number(els.adsrSustain.value));
      engine.setParam('release', Number(els.adsrRelease.value));
      drawAdsrCurve();
    };
    [els.adsrAttack, els.adsrDecay, els.adsrSustain, els.adsrRelease].forEach((sl) => {
      sl.addEventListener('input', onAdsrInput);
      sl.addEventListener('change', () => sl.blur());
    });

    // Botón DRY (apagar efectos rápidamente para escuchar el oscilador puro)
    els.btnResetFx.addEventListener('click', () => {
      els.btnResetFx.blur();
      ['drive', 'chorus', 'delayMix', 'reverbMix'].forEach((fx) => {
        engine.setParam(fx, 0);
        if (knobControllers[fx]) knobControllers[fx].setFromValue(0, false);
      });
      showToast('Efectos desactivados (Sonido Dry)');
    });

    // Controles de Performance
    els.btnOctDown.addEventListener('click', () => { els.btnOctDown.blur(); changeOctave(-1); });
    els.btnOctUp.addEventListener('click', () => { els.btnOctUp.blur(); changeOctave(1); });

    els.btnSustain.addEventListener('click', () => {
      els.btnSustain.blur();
      state.sustainLatched = !state.sustainLatched;
      updateSustainState();
    });

    els.chordModeSelect.addEventListener('change', () => {
      sequencer.chordMode = els.chordModeSelect.value;
      els.chordModeSelect.blur();
    });

    els.arpModeSelect.addEventListener('change', () => {
      sequencer.setArpMode(els.arpModeSelect.value);
      els.arpModeSelect.blur();
    });

    els.btnArpOct.addEventListener('click', () => {
      els.btnArpOct.blur();
      sequencer.arpOctaves = sequencer.arpOctaves === 1 ? 2 : 1;
      els.btnArpOct.textContent = `${sequencer.arpOctaves} Oct`;
      els.btnArpOct.classList.toggle('active', sequencer.arpOctaves === 2);
    });

    els.keymapSelect.addEventListener('change', () => {
      sequencer.releaseAllInputs();
      state.pressedKeyCodes.clear();
      state.keymapMode = els.keymapSelect.value;
      renderPianoKeyboard();
      els.keymapSelect.blur();
      showToast(
        state.keymapMode === 'dualrow'
          ? 'Mapa activo: Doble Fila Cromática (Z-M y Q-P)'
          : 'Mapa activo: Estándar (Fila A-L + Bajo Z-M)'
      );
    });

    els.velocitySlider.addEventListener('input', () => {
      state.velocity = Number(els.velocitySlider.value);
    });
    els.velocitySlider.addEventListener('change', () => els.velocitySlider.blur());

    els.btnToggleLabels.addEventListener('click', () => {
      els.btnToggleLabels.blur();
      const hidden = els.pianoKeys.classList.toggle('hide-labels');
      els.btnToggleLabels.classList.toggle('active', !hidden);
    });

    els.btnPanic.addEventListener('click', () => {
      els.btnPanic.blur();
      sequencer.releaseAllInputs();
      engine.panicAllNotesOff();
      showToast('Todas las notas silenciadas');
    });

    // Ritmo y BPM
    els.btnRhythmToggle.addEventListener('click', () => {
      els.btnRhythmToggle.blur();
      const playing = sequencer.toggleRhythm();
      markAudioActive();
      els.btnRhythmToggle.classList.toggle('active', playing);
      els.btnRhythmToggle.textContent = playing ? '■ Parar' : '▶ Ritmo';
    });

    els.rhythmSelect.addEventListener('change', () => {
      sequencer.rhythmPattern = els.rhythmSelect.value;
      els.rhythmSelect.blur();
    });

    els.bpmInput.addEventListener('change', () => {
      sequencer.setBpm(els.bpmInput.value);
      els.bpmInput.value = sequencer.bpm;
      els.bpmInput.blur();
    });

    sequencer.onBeatStep = (step, totalSteps) => {
      els.beatLeds.forEach((led, i) => {
        led.className = '';
        if (step < 0) return;
        const beatGroup = totalSteps === 12 ? Math.floor(step / 4) : Math.floor(step / 4);
        if (i === beatGroup && step % (totalSteps === 12 ? 4 : 4) === 0) {
          led.classList.add(step === 0 ? 'on-downbeat' : 'on-beat');
        }
      });
    };

    // Looper de notas
    els.btnLoopRec.addEventListener('click', () => {
      els.btnLoopRec.blur();
      if (!sequencer.isRecordingLoop && !sequencer.isLoopPlaying) {
        sequencer.startLoopRecording();
        showToast('Grabando bucle: toca notas y pulsa de nuevo para repetir');
      } else if (sequencer.isRecordingLoop) {
        sequencer.stopLoopRecordingAndPlay();
      } else {
        sequencer.stopLoopPlayback();
      }
    });

    els.btnLoopClear.addEventListener('click', () => {
      els.btnLoopClear.blur();
      sequencer.clearLoop();
      showToast('Bucle borrado');
    });

    sequencer.onLoopStateChange = (st) => {
      els.btnLoopRec.classList.toggle('recording', st.isRecording);
      els.btnLoopRec.classList.toggle('playing', st.isPlaying);
      els.btnLoopClear.disabled = !st.hasLoop && !st.isRecording;

      if (st.isRecording) {
        els.btnLoopRec.textContent = '■ Cerrar Loop';
      } else if (st.isPlaying) {
        els.btnLoopRec.textContent = `↻ Loop (${st.durationSec}s)`;
      } else if (st.hasLoop) {
        els.btnLoopRec.textContent = '● Nuevo Loop';
      } else {
        els.btnLoopRec.textContent = '● Loop';
      }
    };

    // Grabador de audio WAV directo a disco
    els.btnWavRecord.addEventListener('click', () => {
      els.btnWavRecord.blur();
      if (!engine.isRecordingWav) {
        engine.startWavRecording();
        markAudioActive();
        els.btnWavRecord.classList.add('recording');
        els.btnWavRecord.textContent = '■ Guardar WAV';
        showToast('Grabando audio en vivo (.WAV)...');
      } else {
        const blob = engine.stopWavRecording();
        els.btnWavRecord.classList.remove('recording');
        els.btnWavRecord.textContent = '⏺ WAV';
        if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `aura-synth-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.wav`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          showToast('¡Archivo .WAV descargado!');
        }
      }
    });

    // Ruedas de Pitch Bend y Modulación
    initWheel(els.pitchWheelTrack, els.pitchWheelThumb, true, (norm) => {
      // norm: 0 (arriba = +1) a 1 (abajo = -1)
      engine.setPitchBend(1 - norm * 2);
    });

    initWheel(els.modWheelTrack, els.modWheelThumb, false, (norm) => {
      // norm: 0 (arriba = 100% mod) a 1 (abajo = 0% mod)
      engine.setModWheel(1 - norm);
    });
  }

  function initWheel(trackEl, thumbEl, springCenter, onChange) {
    const updateFromClientY = (clientY) => {
      const rect = trackEl.getBoundingClientRect();
      const norm = clamp((clientY - rect.top) / rect.height, 0.06, 0.94);
      const mapped = (norm - 0.06) / 0.88; // 0..1
      thumbEl.style.top = `${norm * 100}%`;
      onChange(mapped);
    };

    trackEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      trackEl.setPointerCapture(e.pointerId);
      updateFromClientY(e.clientY);
    });

    trackEl.addEventListener('pointermove', (e) => {
      if (!trackEl.hasPointerCapture(e.pointerId)) return;
      updateFromClientY(e.clientY);
    });

    trackEl.addEventListener('pointerup', (e) => {
      if (trackEl.hasPointerCapture(e.pointerId)) {
        trackEl.releasePointerCapture(e.pointerId);
      }
      if (springCenter) {
        thumbEl.style.top = '50%';
        onChange(0.5);
      }
    });
  }

  // =========================================================================
  // VISUALIZADORES EN VIVO: OSCILOSCOPIO / FFT & CURVA ADSR
  // =========================================================================
  function drawAdsrCurve() {
    const canvas = els.adsrCanvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const p = engine.params;

    const a = Number(p.attack);
    const d = Number(p.decay);
    const s = Number(p.sustain);
    const r = Number(p.release);

    const aTxt = a < 0.1 ? `${Math.round(a * 1000)}ms` : `${a.toFixed(2)}s`;
    els.adsrSummaryText.textContent = `A: ${aTxt} · D: ${d.toFixed(2)}s · S: ${Math.round(s * 100)}% · R: ${r.toFixed(2)}s`;

    ctx.clearRect(0, 0, w, h);

    const padX = 8;
    const padY = 6;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;

    const totalTime = Math.max(1.2, a + d + r + 0.6);
    const xA = padX + (a / totalTime) * innerW;
    const xD = xA + (d / totalTime) * innerW;
    const xS = xD + (0.45 / totalTime) * innerW;
    const xR = Math.min(w - padX, xS + (r / totalTime) * innerW);

    const yBottom = padY + innerH;
    const yPeak = padY + 2;
    const ySustain = yBottom - s * (innerH - 2);

    // Área rellena degradada
    const grad = ctx.createLinearGradient(0, yPeak, 0, yBottom);
    grad.addColorStop(0, 'rgba(229, 144, 40, 0.34)');
    grad.addColorStop(1, 'rgba(229, 144, 40, 0.02)');

    ctx.beginPath();
    ctx.moveTo(padX, yBottom);
    ctx.lineTo(xA, yPeak);
    ctx.quadraticCurveTo(xA + (xD - xA) * 0.35, ySustain, xD, ySustain);
    ctx.lineTo(xS, ySustain);
    ctx.quadraticCurveTo(xS + (xR - xS) * 0.35, yBottom, xR, yBottom);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Trazo brillante
    ctx.beginPath();
    ctx.moveTo(padX, yBottom);
    ctx.lineTo(xA, yPeak);
    ctx.quadraticCurveTo(xA + (xD - xA) * 0.35, ySustain, xD, ySustain);
    ctx.lineTo(xS, ySustain);
    ctx.quadraticCurveTo(xS + (xR - xS) * 0.35, yBottom, xR, yBottom);
    ctx.strokeStyle = '#e59028';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Puntos de control
    [[xA, yPeak], [xD, ySustain], [xS, ySustain], [xR, yBottom]].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    });
  }

  function startOledVisualizer() {
    const canvas = els.visCanvas;
    const ctx = canvas.getContext('2d');
    const timeData = new Uint8Array(2048);
    const freqData = new Uint8Array(1024);

    const toggleMode = () => {
      state.visMode = state.visMode === 'wave' ? 'fft' : 'wave';
      els.btnVisMode.textContent = state.visMode === 'wave' ? 'ONDA' : 'ESPECTRO';
    };
    els.btnVisMode.addEventListener('click', () => { els.btnVisMode.blur(); toggleMode(); });
    canvas.addEventListener('click', toggleMode);

    function renderFrame() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!engine.analyser) {
        // Línea en reposo antes de inicializar AudioContext
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.strokeStyle = 'rgba(229, 144, 40, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        requestAnimationFrame(renderFrame);
        return;
      }

      if (state.visMode === 'wave') {
        engine.analyser.getByteTimeDomainData(timeData);

        // Estabilización por cruce en cero ascendente (osciloscopio real)
        let trigger = 0;
        for (let i = 1; i < 900; i++) {
          if (timeData[i - 1] < 128 && timeData[i] >= 128) {
            trigger = i;
            break;
          }
        }

        const samplesToDraw = 680;
        ctx.beginPath();
        for (let i = 0; i < samplesToDraw; i++) {
          const v = (timeData[trigger + i] - 128) / 128;
          const x = (i / (samplesToDraw - 1)) * w;
          const y = h / 2 - v * (h * 0.43);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#e59028';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgba(229, 144, 40, 0.55)';
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else {
        engine.analyser.getByteFrequencyData(freqData);
        const bars = 48;
        const barW = w / bars - 2;
        for (let i = 0; i < bars; i++) {
          // Escala logarítmica ligera de bins para mostrar graves y agudos musicales
          const bin = Math.min(freqData.length - 1, Math.floor(Math.pow(i / bars, 1.7) * 360));
          const mag = freqData[bin] / 255;
          const barH = Math.max(2, mag * (h - 8));
          const x = i * (barW + 2) + 1;
          const y = h - barH;

          const grad = ctx.createLinearGradient(0, y, 0, h);
          grad.addColorStop(0, '#fbbf24');
          grad.addColorStop(0.45, '#e59028');
          grad.addColorStop(1, '#92400e');

          ctx.fillStyle = grad;
          ctx.fillRect(x, y, barW, barH);
        }
      }

      requestAnimationFrame(renderFrame);
    }

    requestAnimationFrame(renderFrame);
  }

  // =========================================================================
  // SOPORTE AUTOMÁTICO PARA TECLADOS MIDI USB (WEB MIDI API)
  // =========================================================================
  function initWebMidi() {
    if (!navigator.requestMIDIAccess) return;
    navigator.requestMIDIAccess({ sysex: false }).then((midiAccess) => {
      const bindInputs = () => {
        let count = 0;
        midiAccess.inputs.forEach((input) => {
          count++;
          input.onmidimessage = (msg) => {
            const [status, data1, data2] = msg.data;
            const cmd = status & 0xf0;
            if (cmd === 0x90 && data2 > 0) {
              sequencer.triggerNoteOn(data1, data2 / 127, `midi:${data1}`);
              markAudioActive();
            } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
              sequencer.triggerNoteOff(`midi:${data1}`);
            } else if (cmd === 0xb0) {
              if (data1 === 64) {
                // Pedal Sustain MIDI CC 64
                engine.setSustainPedal(data2 >= 64);
                els.btnSustain.classList.toggle('active', data2 >= 64);
              } else if (data1 === 1) {
                // Rueda de Modulación CC 1
                const mod = data2 / 127;
                engine.setModWheel(mod);
                els.modWheelThumb.style.top = `${(0.94 - mod * 0.88) * 100}%`;
              }
            } else if (cmd === 0xe0) {
              // Pitch Bend 14-bit
              const val14 = (data2 << 7) | data1;
              const bend = (val14 - 8192) / 8192;
              engine.setPitchBend(bend);
              els.pitchWheelThumb.style.top = `${(0.5 - bend * 0.44) * 100}%`;
            }
          };
        });
        els.oledMidiBadge.textContent = count > 0 ? 'MIDI USB + PC' : 'TECLADO PC';
      };

      bindInputs();
      midiAccess.onstatechange = bindInputs;
    }).catch(() => {});
  }

  // =========================================================================
  // ARRANQUE INICIAL
  // =========================================================================
  initKnobs();
  rebuildPresetList();
  renderPianoKeyboard();
  bindSynthControls();
  loadPresetByIndex(0);
  startOledVisualizer();
  initWebMidi();
})();
