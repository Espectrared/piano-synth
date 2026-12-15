# 🎹 AURA SYNTH-88 · Piano & Sintetizador Workstation

Piano polifónico interactivo y estación de síntesis de sonido en tiempo real construido con **Web Audio API**, diseñado para tocar con el **teclado de la computadora**, ratón, pantalla táctil o controladores **MIDI USB**, sin dependencias externas.

## 🚀 Cómo iniciarlo

### Opción 1: Modo Ventana de Escritorio (Recomendado)
Ejecuta el lanzador incluido para abrir el sintetizador en una ventana dedicada tipo app:

```bash
./iniciar_piano.sh
```

Si prefieres abrirlo en una pestaña normal de tu navegador predeterminado:
```bash
./iniciar_piano.sh --browser
```

### Opción 2: Apertura directa sin servidor
También puedes abrir directamente `index.html` con doble clic en cualquier navegador moderno.

---

## ⌨️ Controles con el Teclado Físico

### Modo Estándar (Activo por defecto)
- **Fila Central (Mano Principal · Cromática `C4` a `F#5`):**
  - **Teclas Blancas:** `A` `S` `D` `F` `G` `H` `J` `K` `L` `;`(`Ñ`) `'`
  - **Teclas Negras:** `W` `E` · `T` `Y` `U` · `O` `P` `]`
- **Fila Inferior (Mano Izquierda · Bajo Grave `C3` a `B3` + Agudas):**
  - **Octava Grave:** `Z` `X` `C` `V` `B` `N` `M`
  - **Extensión Aguda:** `,` `.` `/`
- **Cambio Instantáneo de Instrumento:** Teclas numéricas `1` al `9` y `0`.

### Modo Doble Fila Pro (Seleccionable en *Mapa Teclado*)
- **Octava Inferior Cromática:** Blancas `Z`–`/` y Negras `S` `D` `G` `H` `J` `L` `;`
- **Octava Superior Cromática:** Blancas `Q`–`]` y Negras `2` `3` `5` `6` `7` `9` `0` `=`

### Atajos Globales de Interpretación
- **`Espacio` (mantener):** Pedal de Sustain (como el pedal derecho de un piano real).
- **`Tab`:** Fijar / liberar el Pedal de Sustain continuo.
- **`←` / `→`:** Bajar / subir octava del teclado (`C1` hasta `C8`).
- **`↑` / `↓`:** Cambiar al preset anterior / siguiente.
- **`Shift` (al pulsar nota):** Golpe más fuerte (*Forte*).
- **`Esc`:** Botón *Panic* (silencia todas las notas inmediatamente).

---

## 🎛️ Modificación de Sonidos (Sintetizador + Efectos)

1. **12 Presets de Fábrica + Guardado de Presets Propios + Generador Aleatorio (`🎲 Azar`)**:
   - *Piano de Cola, Rhodes Eléctrico, Órgano Hammond, Synth Lead 80s, Pad Espacial, Bajo Analógico, Clavicordio Pluck, 8-Bit Arcade, Cuerdas de Cine, Campanas Cristal, Brass Sintético, Lo-Fi Tape Keys*.
2. **Doble Oscilador + Síntesis Armónica + FM**:
   - Tablas armónicas personalizadas (`PeriodicWave`) y ondas clásicas (`Saw`, `Square`, `Triangle`, `Sine`), `Detune`, `Sub-Bajo`, `Ruido de Martillo` y `Brillo FM`.
3. **Filtro Resonante + Envolvente ADSR + LFO**:
   - Filtros `Lowpass`, `Bandpass` y `Highpass` con `Cutoff` logarítmico, `Resonancia` y envolvente dedicada.
   - Modulación LFO asignable a **Vibrato** (tono), **Wah** (filtro) o **Trémolo** (volumen), además de ruedas físicas de **Pitch Bend** y **Modulación**.
4. **Rack de Efectos de Estudio**:
   - `Overdrive` cálido, `Stereo Chorus`, `Stereo Delay` con filtro de feedback y `Reverb Hall` algorítmica.
5. **Funciones Workstation**:
   - **Modo Acordes de 1 tecla** (`Mayor`, `Menor`, `Maj7`, `Min7`, `Power 5th`).
   - **Arpegiador sincronizado al BPM** (`Arriba`, `Abajo`, `Arriba/Abajo`, `Aleatorio`, `1 o 2 Octavas`).
   - **Caja de Ritmos y Metrónomo** sintetizados en tiempo real (6 estilos).
   - **Looper de Notas** (graba una progresión y cambia sonidos encima) + **Grabadora `.WAV`** directa a disco.
