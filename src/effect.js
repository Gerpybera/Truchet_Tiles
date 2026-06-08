export default class Effect {
  static frameCache = new Map();

  constructor(
    x,
    y,
    size,
    ctx,
    prefix = "Effect_01",
    src = "/effects/placeholder/Effect_01/Effect_01",
  ) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.ctx = ctx;
    this.prefix = prefix;
    this.fps = 30;
    this.frames = [];
    this.currentFrameIndex = 0;
    this.lastFrameTime = 0;
    this.isFinished = false;
    this.src = src;
    this.isLoaded = false;

    const cacheKey = Effect.getCacheKey({
      folderPath: this.src,
      filePrefix: this.prefix,
      extension: "png",
      padLength: 5,
    });
    const cachedFrames = Effect.frameCache.get(cacheKey)?.frames;

    if (cachedFrames?.length) {
      this.frames = cachedFrames;
      this.isLoaded = true;
      this.lastFrameTime = performance.now();
      this.ready = Promise.resolve(this.frames);
      return;
    }

    this.ready = this.loadFrames({
      filePrefix: prefix,
      extension: "png",
      padLength: 5,
    });
  }

  static async preloadFrames(options = {}) {
    const cacheKey = Effect.getCacheKey(options);
    const cached = Effect.frameCache.get(cacheKey);

    if (cached?.frames?.length) {
      return cached.frames;
    }

    if (cached?.promise) {
      return cached.promise;
    }

    const promise = Effect.loadFramesFromSource(options).then((frames) => {
      Effect.frameCache.set(cacheKey, {
        frames,
        promise: Promise.resolve(frames),
      });
      return frames;
    });

    Effect.frameCache.set(cacheKey, { promise });
    return promise;
  }

  static async loadFramesFromSource(options = {}) {
    const {
      folderPath = "/effects/placeholder/Effect_01/Effect_01",
      filePrefix = "Effect_01",
      extension = "png",
      startIndex = 0,
      maxFrames = 1000,
      padLength = 5,
      stopAfterMissing = 1,
    } = options;

    const normalizedFolder = folderPath.replace(/\/$/, "");
    const loadedFrames = [];
    let missingStreak = 0;

    const loadImage = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = async () => {
          try {
            if (img.decode) await img.decode();
          } catch {}
          resolve(img);
        };
        img.onerror = () => reject(new Error(`Missing frame: ${src}`));
        img.src = src;
      });

    for (let index = startIndex; index < startIndex + maxFrames; index += 1) {
      const frameNumber = String(index).padStart(padLength, "0");
      const src = `${normalizedFolder}/${filePrefix}_${frameNumber}.${extension}`;

      try {
        const frame = await loadImage(src);
        loadedFrames.push(frame);
        missingStreak = 0;
      } catch (error) {
        missingStreak += 1;
        if (loadedFrames.length > 0 && missingStreak >= stopAfterMissing) {
          break;
        }
      }
    }

    return loadedFrames;
  }

  static getCacheKey(options = {}) {
    const folderPath =
      options.folderPath ?? "/effects/placeholder/Effect_01/Effect_01";
    const filePrefix = options.filePrefix ?? "Effect_01";
    const extension = options.extension ?? "png";
    const padLength = options.padLength ?? 5;

    return `${folderPath}|${filePrefix}|${extension}|${padLength}`;
  }

  async loadFrames(options = {}) {
    const {
      folderPath = this.src,
      filePrefix = this.prefix,
      extension = "png",
      startIndex = 0,
      maxFrames = 1000,
      padLength = 5,
      stopAfterMissing = 1,
    } = options;

    const normalizedFolder = folderPath.replace(/\/$/, "");
    const loadedFrames = [];
    let missingStreak = 0;

    const loadImage = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = async () => {
          try {
            if (img.decode) await img.decode();
          } catch {}
          resolve(img);
        };
        img.onerror = () => reject(new Error(`Missing frame: ${src}`));
        img.src = src;
      });

    for (let index = startIndex; index < startIndex + maxFrames; index += 1) {
      const frameNumber = String(index).padStart(padLength, "0");
      const src = `${normalizedFolder}/${filePrefix}_${frameNumber}.${extension}`;

      try {
        const frame = await loadImage(src);
        loadedFrames.push(frame);
        missingStreak = 0;
      } catch (error) {
        missingStreak += 1;
        if (loadedFrames.length > 0 && missingStreak >= stopAfterMissing) {
          break;
        }
      }
    }

    this.frames = loadedFrames;
    this.isLoaded = this.frames.length > 0;
    const cacheKey = Effect.getCacheKey({
      folderPath: normalizedFolder,
      filePrefix,
      extension,
      padLength,
    });
    Effect.frameCache.set(cacheKey, {
      frames: this.frames,
      promise: Promise.resolve(this.frames),
    });
    // Initialize animation timing so the first draw doesn't skip frames
    if (this.isLoaded) {
      this.currentFrameIndex = 0;
      this.isFinished = false;
      this.lastFrameTime = performance.now();
    } else {
      console.warn(
        `No frames found for effect ${this.prefix} at ${normalizedFolder}`,
      );
    }
    return this.frames;
  }

  draw(timestamp = performance.now()) {
    if (!this.isLoaded || this.frames.length === 0) return;

    if (this.isFinished) {
      this.currentFrameIndex = this.frames.length - 1;
    } else {
      const frameInterval = 1000 / this.fps;
      const elapsed = timestamp - this.lastFrameTime;

      if (elapsed >= frameInterval) {
        const frameSteps = Math.floor(elapsed / frameInterval);
        this.currentFrameIndex = Math.min(
          this.currentFrameIndex + frameSteps,
          this.frames.length - 1,
        );
        this.lastFrameTime += frameSteps * frameInterval;

        if (this.currentFrameIndex === this.frames.length - 1) {
          this.isFinished = true;
        }
      }
    }

    const frame = this.frames[this.currentFrameIndex];
    if (!frame || !frame.complete || frame.naturalWidth === 0) return;

    const drawWidth = this.size * 2;
    const drawHeight = this.size * 2;
    const drawX = this.x - drawWidth / 2;
    const drawY = this.y - drawHeight / 2;

    this.ctx.drawImage(frame, drawX, drawY, drawWidth, drawHeight);
  }

  setFrameIndex(frameIndex = 0) {
    if (this.frames.length === 0) return;

    this.currentFrameIndex = Math.max(
      0,
      Math.min(frameIndex, this.frames.length - 1),
    );
    this.isFinished = this.currentFrameIndex === this.frames.length - 1;
  }
}
