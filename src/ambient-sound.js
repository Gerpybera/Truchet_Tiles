/**
 * AmbientSoundEngine
 * Web Audio API native — zéro dépendance, sons ambient et texturés
 * Usage: importe et appelle playNote(noteIndex) sur une collision
 */

const AmbientSoundEngine = (() => {
  let ctx = null;
  let reverbBuffer = null;
  let masterGain = null;
  let sharedConvolver = null;
  let sharedReverbGain = null;
  let sharedDryBus = null;
  const READY = { value: false };
  const MAX_POLYPHONY = 6; // max simultaneous notes before skipping
  let activeNoteCount = 0;

  // Track currently playing notes to avoid unison
  // Map: noteIndex -> { count, lastPlayTime }
  const playingNotes = new Map();

  // Gamme pentatonique (notes toujours harmonieuses entre elles)
  // En Hz — C4, D4, E4, G4, A4, C5, D5, E5
  const PENTATONIC_HZ = [
    261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.26,
  ];

  /**
   * Génère un buffer de reverb synthétique (impulse response)
   * Simule une pièce large / espace ouvert sans fichier externe
   */
  function createReverbBuffer(audioCtx, duration = 3.0, decay = 3.5) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * duration;
    const impulse = audioCtx.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        channelData[i] =
          (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  /**
   * Initialise le contexte audio (à appeler après un geste utilisateur)
   */
  function init() {
    if (ctx) return Promise.resolve();

    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Master gain — volume global
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.6;
    masterGain.connect(ctx.destination);

    // Reverb (ConvolverNode avec impulse response synthétique)
    // Created once and shared by all notes to avoid CPU explosion.
    reverbBuffer = createReverbBuffer(ctx, 3.5, 3.2);
    sharedConvolver = ctx.createConvolver();
    sharedConvolver.buffer = reverbBuffer;
    sharedReverbGain = ctx.createGain();
    sharedReverbGain.gain.value = 0.75; // default reverbMix
    sharedDryBus = ctx.createGain();
    sharedDryBus.gain.value = 0.55; // default dry (1 - reverbMix*0.6)
    sharedConvolver.connect(sharedReverbGain);
    sharedReverbGain.connect(masterGain);
    sharedDryBus.connect(masterGain);

    READY.value = true;
    return ctx.state === "suspended" ? ctx.resume() : Promise.resolve();
  }

  /**
   * Joue une note ambient douce
   * @param {number} noteIndex - index dans PENTATONIC_HZ (0-7), ou aléatoire si omis
   * @param {object} options - { volume: 0.0-1.0, duration: secondes, reverbMix: 0.0-1.0, octaveOffset: 0 }
   */
  function playNote(noteIndex, options = {}) {
    if (!READY.value) {
      init().then(() => playNote(noteIndex, options));
      return;
    }

    if (ctx.state === "suspended") ctx.resume();

    // Hard polyphony cap — skip this note if too many are already sounding.
    if (activeNoteCount >= MAX_POLYPHONY) return;

    const { volume = 0.35, duration = 2.2, octaveOffset = 0 } = options;

    const now = ctx.currentTime;
    const baseFreq =
      noteIndex !== undefined
        ? PENTATONIC_HZ[noteIndex % PENTATONIC_HZ.length]
        : PENTATONIC_HZ[Math.floor(Math.random() * PENTATONIC_HZ.length)];

    // Apply octave offset (multiply by 2 for each octave up)
    const freq = baseFreq * Math.pow(2, octaveOffset);

    // --- Chaîne de signal : osc1 + osc2 (légère désaccordage) → gainEnv → reverb → masterGain ---

    // Oscillateur principal (sine = ultra doux)
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = freq;

    // Léger sub-oscillateur une octave en dessous (corps et chaleur)
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = freq / 2;

    // Très légère modulation de fréquence (côté vivant/organique)
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = freq * 0.003;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    // Gain de l'enveloppe ADSR douce
    const gainEnv = ctx.createGain();
    gainEnv.gain.setValueAtTime(0, now);
    gainEnv.gain.linearRampToValueAtTime(volume, now + 0.18); // attack
    gainEnv.gain.setValueAtTime(volume, now + duration - 0.8); // sustain
    gainEnv.gain.exponentialRampToValueAtTime(0.001, now + duration); // release

    // Gain du sub
    const subGain = ctx.createGain();
    subGain.gain.value = 0.3;

    // Route through shared reverb bus instead of creating per-note convolver
    // Connexions
    osc1.connect(gainEnv);
    osc2.connect(subGain);
    subGain.connect(gainEnv);

    gainEnv.connect(sharedDryBus);
    gainEnv.connect(sharedConvolver);

    // Track polyphony
    activeNoteCount += 1;

    // Démarrage et arrêt propre
    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + duration + 0.1);
    osc2.stop(now + duration + 0.1);
    lfo.stop(now + duration + 0.1);

    // Release polyphony slot when note finishes
    setTimeout(
      () => {
        activeNoteCount = Math.max(0, activeNoteCount - 1);
      },
      (duration + 0.2) * 1000,
    );

    // Track note playback if noteIndex is defined
    if (noteIndex !== undefined) {
      const trackKey = noteIndex;
      const noteData = playingNotes.get(trackKey) || { count: 0 };
      noteData.count = (noteData.count || 0) + 1;
      playingNotes.set(trackKey, noteData);

      // Clean up tracking after note finishes
      setTimeout(
        () => {
          const currentData = playingNotes.get(trackKey);
          if (currentData) {
            currentData.count -= 1;
            if (currentData.count <= 0) {
              playingNotes.delete(trackKey);
            }
          }
        },
        (duration + 0.1) * 1000,
      );
    }
  }

  /**
   * Joue un accord doux (2 notes en même temps)
   * Donne un effet "pad ambient" à chaque collision
   * Si la note root joue déjà, la nouvelle note est décalée d'une octave
   */
  function playChord(rootIndex, options = {}) {
    const root = rootIndex ?? Math.floor(Math.random() * 5); // 0-4 pour rester bas

    // Check if the root note is already playing, if so shift up by 1 octave
    const rootIsPlaying = playingNotes.has(root);
    const rootOctaveOffset = rootIsPlaying ? 1 : 0;

    playNote(root, {
      ...options,
      volume: 0.25,
      duration: 2.8,
      octaveOffset: rootOctaveOffset,
    });

    // Note une quinte au-dessus dans la gamme (index + 2 en pentatonique)
    // Also check if this harmonic note is playing
    const harmonicIndex = (root + 2) % PENTATONIC_HZ.length;
    const harmonicIsPlaying = playingNotes.has(harmonicIndex);
    const harmonicOctaveOffset = harmonicIsPlaying ? 1 : 0;

    setTimeout(() => {
      playNote(harmonicIndex, {
        ...options,
        volume: 0.18,
        duration: 2.5,
        octaveOffset: harmonicOctaveOffset,
      });
    }, 30);
  }

  return { init, playNote, playChord };
})();

export default AmbientSoundEngine;
