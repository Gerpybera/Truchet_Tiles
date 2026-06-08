export default class sound {
  static pools = new Map();

  static toSafeVolume(value, fallback = 0.5) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      return fallback;
    }
    return Math.min(1, Math.max(0, numericValue));
  }

  static toSafePitch(value, fallback = 1) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      return fallback;
    }
    return Math.min(4, Math.max(0.25, numericValue));
  }

  constructor(audioFile, options = {}) {
    this.audioFile = audioFile;
    this.poolSize = options.poolSize ?? 8;
    this.volume = sound.toSafeVolume(options.volume ?? 0.5);
    this.volumeVariationRange = options.volumeVariationRange ?? [
      this.volume,
      this.volume,
    ];
    this.pitchVariationRange = options.pitchVariationRange ?? [0.5, 1.2];
    this.isLooping = options.loop ?? false;

    const pool = sound.getOrCreatePool(audioFile, this.poolSize);
    this.pool = pool;
    this.players = pool.players;
    this.variateVolume(...this.volumeVariationRange);
    this.variatePitch(...this.pitchVariationRange);
    this.setLoop(this.isLooping);
  }

  static getOrCreatePool(audioFile, poolSize) {
    const existingPool = sound.pools.get(audioFile);
    if (existingPool) {
      return existingPool;
    }

    const players = Array.from({ length: poolSize }, () => {
      const player = new Audio(audioFile);
      player.preload = "auto";
      // Keep natural pitch-shifting when playbackRate changes.
      player.preservesPitch = false;
      player.mozPreservesPitch = false;
      player.webkitPreservesPitch = false;
      player.load();
      return player;
    });

    const pool = { players, index: 0 };
    sound.pools.set(audioFile, pool);
    return pool;
  }

  getNextPlayer() {
    const pausedPlayer = this.players.find((player) => player.paused);
    if (pausedPlayer) {
      return pausedPlayer;
    }

    // If all players are active, reuse one with round-robin.
    const player = this.players[this.pool.index];
    this.pool.index = (this.pool.index + 1) % this.players.length;
    return player;
  }

  playSound() {
    const player = this.getNextPlayer();
    player.currentTime = 0;
    player.volume = this.volume;
    player.loop = this.isLooping;
    player.playbackRate = this.getRandomPitch();
    void player.play().catch((error) => {
      console.error("Unable to play sound", error);
    });
  }

  getRandomPitch() {
    const [min, max] = this.pitchVariationRange;
    const safeMin = sound.toSafePitch(min, 1);
    const safeMax = sound.toSafePitch(max, 1);
    const from = Math.min(safeMin, safeMax);
    const to = Math.max(safeMin, safeMax);
    return Math.random() * (to - from) + from;
  }

  setVolume(volume) {
    this.volume = sound.toSafeVolume(volume, this.volume);
    this.players.forEach((player) => {
      player.volume = this.volume;
    });
  }

  setLoop(loop) {
    this.isLooping = loop;
    this.players.forEach((player) => {
      player.loop = loop;
    });
  }

  loop() {
    this.setLoop(true);
  }

  stopLoop() {
    this.setLoop(false);
  }

  stopAll() {
    this.players.forEach((player) => {
      player.pause();
      player.currentTime = 0;
    });
  }

  preload() {
    return Promise.all(
      this.players.map(
        (player) =>
          new Promise((resolve) => {
            // Helper to resolve when audio is ready
            const checkReady = () => {
              if (player.readyState >= 2) {
                // HAVE_CURRENT_DATA means we have enough to start playing
                player.removeEventListener("canplay", checkReady);
                player.removeEventListener("canplaythrough", checkReady);
                player.removeEventListener("loadeddata", checkReady);
                player.removeEventListener("loadedmetadata", checkReady);

                // Try to play and immediately pause to trigger buffering
                const playPromise = player.play();
                if (playPromise !== undefined) {
                  playPromise
                    .then(() => {
                      player.pause();
                      player.currentTime = 0;
                      resolve();
                    })
                    .catch(() => {
                      // If play fails, still resolve - audio metadata is loaded
                      resolve();
                    });
                } else {
                  player.pause();
                  player.currentTime = 0;
                  resolve();
                }
              }
            };

            if (player.readyState >= 2) {
              checkReady();
            } else {
              player.addEventListener("loadedmetadata", checkReady);
              player.addEventListener("loadeddata", checkReady);
              player.addEventListener("canplay", checkReady);
            }
          }),
      ),
    );
  }

  variateVolume(min, max) {
    const safeMin = sound.toSafeVolume(min, this.volume);
    const safeMax = sound.toSafeVolume(max, this.volume);
    const from = Math.min(safeMin, safeMax);
    const to = Math.max(safeMin, safeMax);
    const randomVolume = Math.random() * (to - from) + from;
    this.setVolume(randomVolume);
  }
  variatePitch(min, max) {
    this.pitchVariationRange = [
      sound.toSafePitch(min, this.pitchVariationRange?.[0] ?? 1),
      sound.toSafePitch(max, this.pitchVariationRange?.[1] ?? 1),
    ];
  }
}
