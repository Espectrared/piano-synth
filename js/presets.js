/**
 * AURA SYNTH-88 · Presets & Harmonic Wave Tables
 * Define espectros armónicos personalizados y presets de fábrica / usuario.
 */
(function () {
  'use strict';

  // Tablas armónicas (coeficientes seno/coseno para PeriodicWave)
  // Permiten que un piano, órgano o cuerdas suenen mucho más reales que una onda básica.
  const HARMONIC_TABLES = {
    piano: {
      // Armónicos cálidos decrecientes con ligero carácter percusivo de cuerda
      imag: [0, 1.0, 0.42, 0.24, 0.15, 0.09, 0.06, 0.035, 0.02, 0.012, 0.006, 0.003],
      real: [0, 0.0, 0.05, 0.02, 0.01, 0.0,  0.01, 0.0,   0.0,  0.0,   0.0,   0.0]
    },
    epiano: {
      // Timbre estilo Fender Rhodes (fundamental pura + armónicos pares/campana suaves)
      imag: [0, 1.0, 0.28, 0.08, 0.04, 0.01, 0.025, 0.008, 0.003],
      real: [0, 0.0, 0.02, 0.0,  0.01, 0.0,  0.0,   0.0,   0.0]
    },
    organ: {
      // Drawbars clásicos de Órgano Hammond (16', 5 1/3', 8', 4', 2 2/3', 2', 1 3/5')
      imag: [0, 0.9, 1.0, 0.65, 0.75, 0.0, 0.48, 0.0, 0.42, 0.0, 0.22, 0.0, 0.15],
      real: new Array(13).fill(0)
    },
    strings: {
      // Serie armónica rica tipo violín/chelo suavizada en agudos
      imag: [0, 1.0, 0.68, 0.48, 0.36, 0.26, 0.19, 0.14, 0.10, 0.07, 0.05, 0.03],
      real: [0, 0.0, 0.10, 0.08, 0.05, 0.03, 0.02, 0.01, 0.0,  0.0,  0.0,  0.0]
    },
    harpsichord: {
      // Cuerda pulsada brillante con armónicos impares y pares marcados
      imag: [0, 0.85, 0.72, 0.60, 0.45, 0.38, 0.28, 0.22, 0.16, 0.12, 0.09, 0.06, 0.04],
      real: new Array(13).fill(0)
    }
  };

  const FACTORY_PRESETS = [
    {
      id: 'grand-piano',
      name: 'Piano de Cola',
      category: 'Acústico',
      hotkey: '1',
      params: {
        osc1Wave: 'piano',
        osc2Wave: 'triangle',
        osc2Mix: 0.26,
        osc2Detune: 4.5,
        osc2Semi: 0,
        subLevel: 0.18,
        hammerNoise: 0.28,
        fmAmount: 18,
        fmRatio: 2,
        attack: 0.006,
        decay: 1.45,
        sustain: 0.18,
        release: 0.42,
        filterType: 'lowpass',
        cutoff: 4800,
        resonance: 0.9,
        filterEnv: 3200,
        lfoRate: 4.2,
        lfoDepth: 0.0,
        lfoTarget: 'pitch',
        drive: 0.05,
        chorus: 0.12,
        delayTime: 0.28,
        delayFeedback: 0.20,
        delayMix: 0.06,
        reverbMix: 0.28,
        volume: 0.82
      }
    },
    {
      id: 'rhodes-ep',
      name: 'Rhodes Eléctrico',
      category: 'Teclado',
      hotkey: '2',
      params: {
        osc1Wave: 'epiano',
        osc2Wave: 'sine',
        osc2Mix: 0.30,
        osc2Detune: 3.0,
        osc2Semi: 12,
        subLevel: 0.12,
        hammerNoise: 0.12,
        fmAmount: 65,
        fmRatio: 7,
        attack: 0.008,
        decay: 1.25,
        sustain: 0.32,
        release: 0.55,
        filterType: 'lowpass',
        cutoff: 3600,
        resonance: 1.2,
        filterEnv: 2100,
        lfoRate: 4.8,
        lfoDepth: 0.24,
        lfoTarget: 'amp',
        drive: 0.14,
        chorus: 0.36,
        delayTime: 0.34,
        delayFeedback: 0.25,
        delayMix: 0.12,
        reverbMix: 0.30,
        volume: 0.80
      }
    },
    {
      id: 'hammond-organ',
      name: 'Órgano Hammond',
      category: 'Órgano',
      hotkey: '3',
      params: {
        osc1Wave: 'organ',
        osc2Wave: 'sine',
        osc2Mix: 0.35,
        osc2Detune: 6.0,
        osc2Semi: 12,
        subLevel: 0.32,
        hammerNoise: 0.18,
        fmAmount: 10,
        fmRatio: 3,
        attack: 0.008,
        decay: 0.15,
        sustain: 0.92,
        release: 0.09,
        filterType: 'lowpass',
        cutoff: 6200,
        resonance: 1.1,
        filterEnv: 600,
        lfoRate: 6.4,
        lfoDepth: 0.22,
        lfoTarget: 'pitch',
        drive: 0.28,
        chorus: 0.42,
        delayTime: 0.25,
        delayFeedback: 0.18,
        delayMix: 0.08,
        reverbMix: 0.26,
        volume: 0.74
      }
    },
    {
      id: 'synth-lead',
      name: 'Synth Lead 80s',
      category: 'Sintetizador',
      hotkey: '4',
      params: {
        osc1Wave: 'sawtooth',
        osc2Wave: 'sawtooth',
        osc2Mix: 0.75,
        osc2Detune: 14.0,
        osc2Semi: 0,
        subLevel: 0.30,
        hammerNoise: 0.04,
        fmAmount: 0,
        fmRatio: 2,
        attack: 0.012,
        decay: 0.42,
        sustain: 0.68,
        release: 0.28,
        filterType: 'lowpass',
        cutoff: 2400,
        resonance: 4.5,
        filterEnv: 4600,
        lfoRate: 5.5,
        lfoDepth: 0.16,
        lfoTarget: 'pitch',
        drive: 0.22,
        chorus: 0.34,
        delayTime: 0.36,
        delayFeedback: 0.38,
        delayMix: 0.28,
        reverbMix: 0.25,
        volume: 0.72
      }
    },
    {
      id: 'space-pad',
      name: 'Pad Espacial',
      category: 'Atmósfera',
      hotkey: '5',
      params: {
        osc1Wave: 'sawtooth',
        osc2Wave: 'triangle',
        osc2Mix: 0.85,
        osc2Detune: 18.0,
        osc2Semi: 12,
        subLevel: 0.25,
        hammerNoise: 0.02,
        fmAmount: 24,
        fmRatio: 2,
        attack: 0.65,
        decay: 1.60,
        sustain: 0.78,
        release: 1.85,
        filterType: 'lowpass',
        cutoff: 1650,
        resonance: 2.4,
        filterEnv: 1800,
        lfoRate: 1.1,
        lfoDepth: 0.32,
        lfoTarget: 'filter',
        drive: 0.06,
        chorus: 0.65,
        delayTime: 0.46,
        delayFeedback: 0.44,
        delayMix: 0.30,
        reverbMix: 0.58,
        volume: 0.74
      }
    },
    {
      id: 'analog-bass',
      name: 'Bajo Analógico',
      category: 'Bajo',
      hotkey: '6',
      params: {
        osc1Wave: 'sawtooth',
        osc2Wave: 'square',
        osc2Mix: 0.62,
        osc2Detune: 7.0,
        osc2Semi: -12,
        subLevel: 0.65,
        hammerNoise: 0.08,
        fmAmount: 15,
        fmRatio: 1,
        attack: 0.005,
        decay: 0.28,
        sustain: 0.36,
        release: 0.14,
        filterType: 'lowpass',
        cutoff: 520,
        resonance: 6.2,
        filterEnv: 2800,
        lfoRate: 3.0,
        lfoDepth: 0.0,
        lfoTarget: 'filter',
        drive: 0.34,
        chorus: 0.08,
        delayTime: 0.22,
        delayFeedback: 0.15,
        delayMix: 0.0,
        reverbMix: 0.08,
        volume: 0.84
      }
    },
    {
      id: 'clavicordio',
      name: 'Clavicordio Pluck',
      category: 'Clásico',
      hotkey: '7',
      params: {
        osc1Wave: 'harpsichord',
        osc2Wave: 'sawtooth',
        osc2Mix: 0.38,
        osc2Detune: 5.5,
        osc2Semi: 12,
        subLevel: 0.05,
        hammerNoise: 0.34,
        fmAmount: 35,
        fmRatio: 3,
        attack: 0.004,
        decay: 0.62,
        sustain: 0.08,
        release: 0.22,
        filterType: 'lowpass',
        cutoff: 6800,
        resonance: 1.8,
        filterEnv: 3400,
        lfoRate: 4.5,
        lfoDepth: 0.0,
        lfoTarget: 'pitch',
        drive: 0.08,
        chorus: 0.22,
        delayTime: 0.26,
        delayFeedback: 0.22,
        delayMix: 0.14,
        reverbMix: 0.32,
        volume: 0.78
      }
    },
    {
      id: 'chiptune-8bit',
      name: '8-Bit Arcade',
      category: 'Retro',
      hotkey: '8',
      params: {
        osc1Wave: 'square',
        osc2Wave: 'square',
        osc2Mix: 0.32,
        osc2Detune: 2.0,
        osc2Semi: 12,
        subLevel: 0.22,
        hammerNoise: 0.0,
        fmAmount: 0,
        fmRatio: 2,
        attack: 0.003,
        decay: 0.24,
        sustain: 0.42,
        release: 0.07,
        filterType: 'lowpass',
        cutoff: 9500,
        resonance: 0.8,
        filterEnv: 1200,
        lfoRate: 8.5,
        lfoDepth: 0.12,
        lfoTarget: 'pitch',
        drive: 0.12,
        chorus: 0.0,
        delayTime: 0.19,
        delayFeedback: 0.32,
        delayMix: 0.22,
        reverbMix: 0.06,
        volume: 0.70
      }
    },
    {
      id: 'cinema-strings',
      name: 'Cuerdas de Cine',
      category: 'Orquestal',
      hotkey: '9',
      params: {
        osc1Wave: 'strings',
        osc2Wave: 'sawtooth',
        osc2Mix: 0.58,
        osc2Detune: 13.5,
        osc2Semi: 0,
        subLevel: 0.20,
        hammerNoise: 0.06,
        fmAmount: 8,
        fmRatio: 2,
        attack: 0.36,
        decay: 0.90,
        sustain: 0.82,
        release: 0.95,
        filterType: 'lowpass',
        cutoff: 3100,
        resonance: 1.3,
        filterEnv: 1400,
        lfoRate: 5.2,
        lfoDepth: 0.18,
        lfoTarget: 'pitch',
        drive: 0.04,
        chorus: 0.56,
        delayTime: 0.35,
        delayFeedback: 0.24,
        delayMix: 0.12,
        reverbMix: 0.48,
        volume: 0.76
      }
    },
    {
      id: 'crystal-bells',
      name: 'Campanas Cristal',
      category: 'FM / Digital',
      hotkey: '0',
      params: {
        osc1Wave: 'sine',
        osc2Wave: 'triangle',
        osc2Mix: 0.35,
        osc2Detune: 8.0,
        osc2Semi: 12,
        subLevel: 0.0,
        hammerNoise: 0.16,
        fmAmount: 195,
        fmRatio: 3.5,
        attack: 0.004,
        decay: 1.80,
        sustain: 0.06,
        release: 1.65,
        filterType: 'lowpass',
        cutoff: 8800,
        resonance: 1.5,
        filterEnv: 2500,
        lfoRate: 3.6,
        lfoDepth: 0.10,
        lfoTarget: 'pitch',
        drive: 0.0,
        chorus: 0.38,
        delayTime: 0.38,
        delayFeedback: 0.42,
        delayMix: 0.32,
        reverbMix: 0.52,
        volume: 0.76
      }
    },
    {
      id: 'cs80-brass',
      name: 'Brass Sintético',
      category: 'Sintetizador',
      hotkey: '',
      params: {
        osc1Wave: 'sawtooth',
        osc2Wave: 'sawtooth',
        osc2Mix: 0.80,
        osc2Detune: 10.5,
        osc2Semi: 0,
        subLevel: 0.18,
        hammerNoise: 0.10,
        fmAmount: 22,
        fmRatio: 1,
        attack: 0.075,
        decay: 0.48,
        sustain: 0.72,
        release: 0.34,
        filterType: 'lowpass',
        cutoff: 950,
        resonance: 3.0,
        filterEnv: 4200,
        lfoRate: 5.0,
        lfoDepth: 0.14,
        lfoTarget: 'pitch',
        drive: 0.18,
        chorus: 0.30,
        delayTime: 0.32,
        delayFeedback: 0.25,
        delayMix: 0.15,
        reverbMix: 0.36,
        volume: 0.75
      }
    },
    {
      id: 'lofi-keys',
      name: 'Lo-Fi Tape Keys',
      category: 'Chill',
      hotkey: '',
      params: {
        osc1Wave: 'epiano',
        osc2Wave: 'triangle',
        osc2Mix: 0.45,
        osc2Detune: 11.0,
        osc2Semi: 0,
        subLevel: 0.22,
        hammerNoise: 0.15,
        fmAmount: 28,
        fmRatio: 2,
        attack: 0.018,
        decay: 0.95,
        sustain: 0.28,
        release: 0.52,
        filterType: 'lowpass',
        cutoff: 1450,
        resonance: 1.9,
        filterEnv: 950,
        lfoRate: 1.8,
        lfoDepth: 0.28,
        lfoTarget: 'pitch',
        drive: 0.24,
        chorus: 0.40,
        delayTime: 0.40,
        delayFeedback: 0.30,
        delayMix: 0.18,
        reverbMix: 0.38,
        volume: 0.82
      }
    }
  ];

  const STORAGE_KEY = 'aura_synth_user_presets_v1';

  function loadUserPresets() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserPresets(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {
      // Ignorar si el navegador bloquea localStorage en modo privado
    }
  }

  function generateRandomParams() {
    const waves1 = ['piano', 'epiano', 'organ', 'strings', 'harpsichord', 'sawtooth', 'square', 'triangle', 'sine'];
    const waves2 = ['sine', 'triangle', 'sawtooth', 'square'];
    const semis = [-12, 0, 0, 7, 12];
    const targets = ['pitch', 'filter', 'amp'];
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const rand = (min, max, dec = 2) => Number((min + Math.random() * (max - min)).toFixed(dec));

    return {
      osc1Wave: pick(waves1),
      osc2Wave: pick(waves2),
      osc2Mix: rand(0.15, 0.85),
      osc2Detune: rand(1, 18, 1),
      osc2Semi: pick(semis),
      subLevel: rand(0, 0.45),
      hammerNoise: rand(0, 0.28),
      fmAmount: Math.random() > 0.4 ? rand(0, 140, 0) : 0,
      fmRatio: pick([1, 2, 2, 3, 3.5, 7]),
      attack: Math.random() > 0.25 ? rand(0.005, 0.08, 3) : rand(0.12, 0.75, 2),
      decay: rand(0.2, 1.8),
      sustain: rand(0.1, 0.85),
      release: rand(0.12, 1.4),
      filterType: Math.random() > 0.15 ? 'lowpass' : 'bandpass',
      cutoff: rand(650, 7200, 0),
      resonance: rand(0.8, 6.5, 1),
      filterEnv: rand(400, 4400, 0),
      lfoRate: rand(0.8, 7.5, 1),
      lfoDepth: rand(0, 0.35),
      lfoTarget: pick(targets),
      drive: rand(0, 0.30),
      chorus: rand(0.05, 0.55),
      delayTime: rand(0.18, 0.48),
      delayFeedback: rand(0.15, 0.45),
      delayMix: rand(0, 0.32),
      reverbMix: rand(0.10, 0.55),
      volume: 0.78
    };
  }

  window.PianoPresets = {
    HARMONIC_TABLES,
    FACTORY_PRESETS,
    loadUserPresets,
    saveUserPresets,
    generateRandomParams
  };
})();
