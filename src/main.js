import Tile from "./tile.js";
import Sound from "./sound.js";
import Particles from "./particle.js";
import Checkpoint from "./checkpoint.js";
import Effect from "./effect.js";
import Animation from "./animation.js";

const canvas = document.createElement("canvas");

// Get device pixel ratio for sharp rendering on high-DPI screens
const dpr = window.devicePixelRatio || 1;

canvas.width = window.innerWidth * dpr;
canvas.height = window.innerHeight * dpr;

// Scale canvas display size (CSS pixels) separately from internal resolution
canvas.style.width = window.innerWidth + "px";
canvas.style.height = window.innerHeight + "px";

const ctx = canvas.getContext("2d");
// Scale canvas context to match device pixel ratio
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
// Enable high-quality image rendering
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = "high";
document.body.appendChild(canvas);

const hitboxStart = document.getElementById("hitboxStart");
const menuContent = document.querySelector(".menu-content");

// Responsive size calculation
function calculateResponsiveSize() {
  const width = window.innerWidth;
  // Desktop: 90px, Tablet: 60-80px, Mobile: 40-60px
  if (width > 1200) {
    return 90; // Desktop
  } else if (width > 768) {
    return Math.max(60, width / 12); // Tablet
  } else {
    return Math.max(40, width / 10); // Mobile
  }
}

let size = calculateResponsiveSize();
const tiles = [];
const particles = [];
const checkpoints = [];
const appearEffect = [];

function calculateParticleSize() {
  return Math.max(8, size / 5);
}

function calculateParticleSpeed() {
  return Math.max(1, size / 45);
}

function calculateCheckpointRadius() {
  // Only scale checkpoints on mobile/tablet (size < 90), keep at 20 on desktop
  if (size >= 90) {
    return 20; // Desktop: keep original size
  }
  return Math.max(12, size / 7);
}

let particleSize = calculateParticleSize();
let particleSpeed = calculateParticleSpeed();
// const particleColor = "#ff0040";
const particleColor = "#ffffff";
const backgroundColor = "#141D38";
let isMousePressed = false;
let mouseX = 0;
let mouseY = 0;
let particleSpawnTimer = 0;
const particleSpawnInterval = 20;
let checkpointSpawnTimer = 0;
const checkpointSpawnInterval = 50;
const limitOfCheckpoints = 15;

function getViewportSize() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

// Menu state
let gameStarted = false;
let inMenu = true;
let waveAnimationActive = false;
let waveStartTime = 0;
const waveDuration = 1.5; // seconds
let highlightOpacity = 1.0; // Start with full opacity

// Track what rotation each tile had before the wave and rotation progress
const tileInitialRotations = new Map();
const tileRotationProgress = new Map();

// Text pattern for "Truchet Soundtoy" - map of grid positions to highlight
const letterPattern = {
  // Format: "row,col": true (means this tile should be highlighted)
  // This will be populated based on the grid size
};

const audios = {
  rotate: new Sound("rotate.wav"),
  appear: new Sound("appear.mp3", {
    volumeVariationRange: [0.05, 0.1],
    pitchVariationRange: [0.9, 1.1],
  }),
  flicker: new Sound("flicker.mp3", {
    volumeVariationRange: [0.05, 0.08],
    pitchVariationRange: [0.95, 1.15],
  }),
};

const effectDefinitions = {
  placeholder: {
    folderPath: "/effects/placeholder",
    filePrefix: "Effect_01",
    extension: "png",
    padLength: 5,
  },
  appear: {
    folderPath: "/effects/visual_01",
    filePrefix: "visual-01",
    extension: "png",
    padLength: 5,
  },
};

let backgroundNoise;
let preloadPromise = preload().catch((error) => {
  console.error("Preload error:", error);
  // Continue anyway - sounds might still work
});

// Create pattern that forms "TRUCHET SOUNDTOY" text with specific rotations
function createLetterPattern(columns, rows) {
  const highlightedTiles = [
    // Ligne haute
    // T
    { r: 2, c: 3, type: 4, rotation: 0 },
    { r: 2, c: 4, type: 1, rotation: 0 },
    { r: 2, c: 5, type: 4, rotation: 0 },
    { r: 3, c: 4, type: 4, rotation: 1 },
    { r: 4, c: 4, type: 4, rotation: 1 },

    // R
    // { r: 2, c: 6, type: 1, rotation: 0 },
    // { r: 2, c: 7, type: 1, rotation: 0 },
    { r: 3, c: 6, type: 1, rotation: 0 },
    { r: 3, c: 7, type: 3, rotation: 0 },
    { r: 4, c: 6, type: 4, rotation: 1 },
    // { r: 4, c: 7, type: 0, rotation: 3 },

    // U
    // { r: 2, c: 8, type: 0, rotation: 1 },
    { r: 3, c: 8, type: 4, rotation: 1 },
    { r: 4, c: 8, type: 3, rotation: 2 },
    // { r: 2, c: 9, type: 0, rotation: 0 },
    { r: 3, c: 9, type: 4, rotation: 1 },
    { r: 4, c: 9, type: 3, rotation: 1 },

    // C
    // { r: 2, c: 10, type: 0, rotation: 0 },
    // { r: 2, c: 11, type: 0, rotation: 3 },
    { r: 3, c: 10, type: 3, rotation: 3 },
    { r: 3, c: 11, type: 4, rotation: 0 },
    { r: 4, c: 10, type: 3, rotation: 2 },
    { r: 4, c: 11, type: 4, rotation: 0 },

    // H
    { r: 2, c: 12, type: 4, rotation: 1 },
    { r: 3, c: 12, type: 1, rotation: 0 },
    { r: 4, c: 12, type: 4, rotation: 1 },
    { r: 3, c: 13, type: 4, rotation: 0 },
    { r: 2, c: 14, type: 4, rotation: 1 },
    { r: 3, c: 14, type: 1, rotation: 0 },
    { r: 4, c: 14, type: 4, rotation: 1 },

    // E
    { r: 2, c: 15, type: 1, rotation: 0 },
    { r: 2, c: 16, type: 4, rotation: 0 },
    { r: 3, c: 15, type: 1, rotation: 0 },
    { r: 3, c: 16, type: 4, rotation: 0 },
    { r: 4, c: 15, type: 1, rotation: 0 },
    { r: 4, c: 16, type: 4, rotation: 0 },

    // T
    { r: 2, c: 17, type: 4, rotation: 0 },
    { r: 2, c: 18, type: 1, rotation: 0 },
    { r: 2, c: 19, type: 4, rotation: 0 },
    { r: 3, c: 18, type: 4, rotation: 1 },
    { r: 4, c: 18, type: 4, rotation: 1 },

    // Ligne basse
    // S
    { r: 7, c: 3, type: 3, rotation: 3 },
    { r: 7, c: 4, type: 3, rotation: 0 },
    { r: 8, c: 3, type: 3, rotation: 2 },
    { r: 8, c: 4, type: 3, rotation: 4 },
    { r: 9, c: 3, type: 3, rotation: 2 },
    { r: 9, c: 4, type: 3, rotation: 1 },

    // O
    { r: 7, c: 5, type: 3, rotation: 3 },
    { r: 7, c: 6, type: 3, rotation: 4 },
    { r: 8, c: 5, type: 4, rotation: 1 },
    { r: 8, c: 6, type: 4, rotation: 1 },
    { r: 9, c: 5, type: 3, rotation: 2 },
    { r: 9, c: 6, type: 3, rotation: 1 },

    // U
    // { r: 7, c: 7, type: 0, rotation: 1 },
    { r: 8, c: 7, type: 4, rotation: 1 },
    { r: 9, c: 7, type: 3, rotation: 2 },
    // { r: 7, c: 8, type: 0, rotation: 0 },
    { r: 8, c: 8, type: 4, rotation: 1 },
    { r: 9, c: 8, type: 3, rotation: 1 },

    // N
    // { r: 7, c: 9, type: 1, rotation: 0 },
    { r: 8, c: 9, type: 3, rotation: 3 },
    { r: 8, c: 10, type: 3, rotation: 0 },
    { r: 9, c: 9, type: 4, rotation: 1 },
    // { r: 7, c: 10, type: 0, rotation: 3 },
    { r: 9, c: 10, type: 4, rotation: 1 },

    // D
    // { r: 7, c: 11, type: 0, rotation: 0 },
    { r: 7, c: 12, type: 4, rotation: 3 },
    { r: 8, c: 11, type: 3, rotation: 3 },
    { r: 8, c: 12, type: 1, rotation: 0 },
    { r: 9, c: 11, type: 3, rotation: 2 },
    { r: 9, c: 12, type: 1, rotation: 2 },

    // T
    { r: 7, c: 13, type: 4, rotation: 0 },
    { r: 7, c: 14, type: 1, rotation: 0 },
    { r: 7, c: 15, type: 4, rotation: 0 },
    { r: 8, c: 14, type: 4, rotation: 1 },
    { r: 9, c: 14, type: 4, rotation: 1 },

    // O
    { r: 7, c: 16, type: 3, rotation: 3 },
    { r: 7, c: 17, type: 0, rotation: 0 },
    { r: 8, c: 16, type: 4, rotation: 1 },
    { r: 8, c: 17, type: 4, rotation: 1 },
    { r: 9, c: 16, type: 3, rotation: 2 },
    { r: 9, c: 17, type: 3, rotation: 1 },

    // Y
    { r: 7, c: 18, type: 1, rotation: 0 },
    { r: 7, c: 19, type: 3, rotation: 1 },
    { r: 8, c: 18, type: 4, rotation: 1 },
    // { r: 8, c: 19, type: 1, rotation: 2 },
    { r: 9, c: 18, type: 4, rotation: 1 },
  ];

  // Calculate pattern bounds
  let minRow = Infinity,
    maxRow = -Infinity;
  let minCol = Infinity,
    maxCol = -Infinity;

  highlightedTiles.forEach((tile) => {
    minRow = Math.min(minRow, tile.r);
    maxRow = Math.max(maxRow, tile.r);
    minCol = Math.min(minCol, tile.c);
    maxCol = Math.max(maxCol, tile.c);
  });

  const patternHeight = maxRow - minRow + 1;
  const patternWidth = maxCol - minCol + 1;

  // Calculate centered offset using Math.round for proper centering
  const offsetRowStart = Math.max(0, Math.round((rows - patternHeight) / 2));
  const offsetColStart = Math.max(0, Math.round((columns - patternWidth) / 2));

  const pattern = {};

  highlightedTiles.forEach((tile) => {
    const newRow = tile.r - minRow + offsetRowStart;
    const newCol = tile.c - minCol + offsetColStart;

    if (newRow < rows && newCol < columns) {
      pattern[`${newRow},${newCol}`] = {
        type: tile.type,
        rotation: tile.rotation,
      };
    }
  });

  return pattern;
}

function setupMenu() {
  tiles.length = 0;

  const { width: viewportWidth, height: viewportHeight } = getViewportSize();
  const columns = Math.max(1, Math.ceil(viewportWidth / size));
  const rows = Math.max(1, Math.ceil(viewportHeight / size));
  const gridWidth = columns * size;
  const gridHeight = rows * size;
  const offsetX = (viewportWidth - gridWidth) / 2;
  const offsetY = (viewportHeight - gridHeight) / 2;

  const pattern = createLetterPattern(columns, rows);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = offsetX + column * size;
      const y = offsetY + row * size;
      const tile = new Tile(ctx, x, y, size, backgroundColor);

      tile.interactive = false;
      tile.isMenuHighlight = false;

      const patternKey = `${row},${column}`;
      const patternSpec = pattern[patternKey];

      if (patternSpec) {
        tile.setVariant(patternSpec.type, patternSpec.rotation);
        tile.isMenuHighlight = true;
      }

      tiles.push(tile);
    }
  }
}

// Helper function to calculate wave rotation progress for smooth lerp
function getWaveRotationProgress(
  tile,
  timestamp,
  centerX,
  centerY,
  maxDistance,
) {
  if (!waveAnimationActive) return 0;

  const waveProgress = (timestamp - waveStartTime) / (waveDuration * 1000);
  const tileCenter = tile.getCenter();
  const dx = tileCenter.x - centerX;
  const dy = tileCenter.y - centerY;
  const tileDistance = Math.sqrt(dx * dx + dy * dy);

  // Wave front position at current time
  const waveFrontDistance = waveProgress * maxDistance;

  // Single range for smooth rotation
  const waveWidth = size * 1.5;
  const distanceBehindWave = waveFrontDistance - tileDistance;

  // Rotate only when wave passes through tile
  if (distanceBehindWave > -waveWidth && distanceBehindWave < 0) {
    // Lerp progress from 0 to 1 as wave passes through
    return Math.max(
      0,
      Math.min(1, (distanceBehindWave + waveWidth) / waveWidth),
    );
  } else if (distanceBehindWave >= 0) {
    // Wave has passed, rotation complete
    return 1;
  }

  return 0;
}

function drawMenuFrame(timestamp = performance.now()) {
  if (!inMenu) return;

  const { width: viewportWidth, height: viewportHeight } = getViewportSize();

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  // Calculate center for wave animation
  const centerX = viewportWidth / 2;
  const centerY = viewportHeight / 2;
  const maxDistance = Math.sqrt(centerX * centerX + centerY * centerY);

  // Draw all tiles
  tiles.forEach((tile) => {
    // Apply smooth lerp rotation as wave passes
    if (waveAnimationActive) {
      const initialRotation = tileInitialRotations.get(tile);
      const rotationProgress = getWaveRotationProgress(
        tile,
        timestamp,
        centerX,
        centerY,
        maxDistance,
      );

      // Lerp from initial rotation to initial + 90 degrees
      const targetRotation = initialRotation + Math.PI / 2;
      tile.rotation =
        initialRotation + (targetRotation - initialRotation) * rotationProgress;
    }

    tile.draw();
  });

  // Draw highlights if in menu or during wave
  if (inMenu || waveAnimationActive) {
    tiles.forEach((tile) => {
      if (tile.isMenuHighlight) {
        tile.drawHighlight(highlightOpacity);
      }
    });
  }

  ctx.restore();

  // Update highlight opacity during wave animation
  if (waveAnimationActive) {
    const waveProgress = (timestamp - waveStartTime) / (waveDuration * 1000);

    if (waveProgress < 1) {
      // Fade opacity from 1 to 0
      highlightOpacity = Math.max(0, 1 - waveProgress);

      // Fade in background audio volume to 0.3, never decreasing
      // from whatever soft level it was already playing at.
      if (backgroundNoise) {
        backgroundNoise.volume = Math.max(
          backgroundNoise.volume,
          0.3 * Math.min(1, waveProgress * 1.5),
        );
      }

      requestAnimationFrame(drawMenuFrame);
    } else {
      waveAnimationActive = false;
      inMenu = false;
      highlightOpacity = 0;

      tiles.forEach((tile) => {
        tile.isMenuHighlight = false;
        tile.interactive = true;
      });

      // Clear the tracking maps
      tileInitialRotations.clear();
      tileRotationProgress.clear();

      // Set background audio to full volume
      if (backgroundNoise) {
        backgroundNoise.volume = 0.3;
      }

      setup();
      draw();
    }
  } else {
    requestAnimationFrame(drawMenuFrame);
  }
}

// Start background noise on the very first user interaction (before the start
// button is clicked) so there is ambient sound in the menu.
const startMenuNoise = () => {
  if (!backgroundNoise) return;
  if (backgroundNoise.paused) {
    backgroundNoise.volume = 0.08;
    backgroundNoise.play().catch(() => {
      /* autoplay still blocked, ignore */
    });
  }
};

document.addEventListener("pointerdown", function onFirstInteraction() {
  startMenuNoise();
  document.removeEventListener("pointerdown", onFirstInteraction);
});

hitboxStart.addEventListener("click", async () => {
  await preloadPromise;

  // Volume is controlled by the wave animation
  // (background noise is already playing from preload)

  // Store initial rotations for all tiles before wave starts
  tiles.forEach((tile) => {
    tileInitialRotations.set(tile, tile.rotation);
  });

  waveAnimationActive = true;
  waveStartTime = performance.now();
  highlightOpacity = 1;

  const soundInterval = setInterval(() => {
    if (!waveAnimationActive) {
      clearInterval(soundInterval);
      return;
    }

    audios.rotate.playSound();
  }, 100);

  requestAnimationFrame(drawMenuFrame);
  hitboxStart.style.display = "none";
});

async function preload() {
  // Preload background noise
  backgroundNoise = new Audio("background-noise.mp3");
  backgroundNoise.loop = true;
  backgroundNoise.volume = 0; // Start at 0 volume
  backgroundNoise.preload = "auto";

  const backgroundNoiseReady = new Promise((resolve) => {
    const checkReady = () => {
      if (backgroundNoise.readyState >= 2) {
        backgroundNoise.removeEventListener("loadedmetadata", checkReady);
        backgroundNoise.removeEventListener("loadeddata", checkReady);
        backgroundNoise.removeEventListener("canplay", checkReady);

        // Play background noise and keep it playing
        const playPromise = backgroundNoise.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              // Successfully started playing, just resolve
              resolve();
            })
            .catch(() => {
              resolve();
            });
        } else {
          resolve();
        }
      }
    };

    if (backgroundNoise.readyState >= 2) {
      checkReady();
    } else {
      backgroundNoise.addEventListener("loadedmetadata", checkReady);
      backgroundNoise.addEventListener("loadeddata", checkReady);
      backgroundNoise.addEventListener("canplay", checkReady);
    }
  });

  backgroundNoise.load();

  // Preload all sound effects
  const soundPreloads = Object.values(audios).map((soundObj) =>
    soundObj.preload(),
  );

  // Add timeout - resolve after 5 seconds anyway
  const timeoutPromise = new Promise((resolve) => {
    setTimeout(() => {
      console.warn("Audio preload timeout - continuing anyway");
      resolve();
    }, 5000);
  });

  // Wait for all preloads to complete or timeout
  await Promise.race([
    Promise.all([
      backgroundNoiseReady,
      ...soundPreloads,
      ...Object.values(effectDefinitions).map((definition) =>
        Effect.preloadFrames(definition),
      ),
    ]),
    timeoutPromise,
  ]);
}

// Initialize menu on page load
setupMenu();
drawMenuFrame();
function setup() {
  // Tiles are already created in setupMenu, just clear particles and prepare for game
  particles.length = 0;
  checkpoints.length = 0;
  appearEffect.length = 0;

  // Regenerate connection points for all tiles based on their new rotations
  tiles.forEach((tile) => {
    tile.generatePoints();
    tile.updateConnectionPoints();
  });
}

function draw(timestamp = performance.now()) {
  if (inMenu) return; // Don't draw game loop while in menu

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  checkConnections();
  const graph = buildPathGraph();
  tiles.forEach((tile) => tile.draw());

  updateParticles(graph);

  // Draw underlay trail segments for all particles
  for (let i = 0; i < particles.length; i += 1) {
    particles[i].drawTrailUnderlay();
  }

  // Draw particle heads that are on underlay edges
  for (let i = 0; i < particles.length; i += 1) {
    if (particles[i]?.activeEdge?.type === 3 && particles[i].isAlive) {
      ctx.save();
      drawLightGlow(particles[i].x, particles[i].y, particleSize * 2);
      ctx.restore();
      particles[i].drawHead();
    }
  }

  tiles.forEach((tile) => tile.overlayPath());

  // Draw overlay trail segments for all particles
  for (let i = 0; i < particles.length; i += 1) {
    particles[i].drawTrailOverlay();
  }

  // Draw particle heads that are on overlay edges
  for (let i = 0; i < particles.length; i += 1) {
    if (particles[i]?.activeEdge?.type !== 3 && particles[i].isAlive) {
      ctx.save();
      drawLightGlow(particles[i].x, particles[i].y, particleSize * 2);
      ctx.restore();
      particles[i].drawHead();
    }
  }

  // for (let i = 0; i < particles.length; i += 1) {
  //   if (particles[i]?.activeEdge?.type === 2) {
  //     particles[i].drawTrail();
  //     ctx.save();
  //     // ctx.globalCompositeOperation = "lighter";
  //     drawLightGlow(particles[i].x, particles[i].y, particleSize * 2);
  //     ctx.restore();
  //     particles[i].drawHead();
  //   }
  // }

  // ctx.save();
  // ctx.globalCompositeOperation = "lighter";
  // particles.forEach((particle) => {
  //   drawLightGlow(particle.x, particle.y, particleSize * 2);
  // });
  // ctx.restore();

  spawnCheckpointAtInterval(graph);
  for (let i = checkpoints.length - 1; i >= 0; i -= 1) {
    const checkpointItem = checkpoints[i];

    if (!checkpointItem || !checkpointItem.isAlive) {
      checkpoints.splice(i, 1);
      continue;
    }

    if (!checkpointItem.hasCollided) {
      checkpointItem.updateFromAnchor();
    }

    checkpointItem.draw(ctx, timestamp);

    if (!checkpointItem.hasCollided) {
      for (let j = 0; j < particles.length; j += 1) {
        if (checkpointItem.checkCollision(particles[j])) {
          break;
        }
      }
    }
  }
  // Draw appear effects before particles so they read as a spawn indicator behind them.
  for (let i = appearEffect.length - 1; i >= 0; i -= 1) {
    const effect = appearEffect[i];

    if (effect instanceof Animation) {
      // For Animation objects, manually manage the animation loop
      effect.draw();
      if (!effect.finish()) {
        effect.frameCount++;
      } else {
        effect.isFinished = true;
      }
    } else {
      // For Effect objects (PNG sequences)
      effect.draw(timestamp);
    }

    removeAppearEffect(effect, i);
  }
  // console.log(checkpoints.length);

  requestAnimationFrame(draw);
}

function drawLightGlow(x, y, radius) {
  if (x === undefined || y === undefined || isNaN(x) || isNaN(y)) return;
  let flicker = 1.4 * Math.random();
  const flickerTriggerLvl = 1.43;
  const addedValue = 0.1;
  if (flicker + addedValue > flickerTriggerLvl) {
    audios.flicker.playSound();
  }
  const gradient = ctx.createRadialGradient(
    x,
    y,
    0,
    x,
    y,
    radius * (addedValue + flicker),
  );
  // console.log(flicker);
  gradient.addColorStop(0, "rgba(150, 200, 255, 0.5)");
  gradient.addColorStop(0.5, "rgba(150, 200, 255, 0.2)");
  gradient.addColorStop(1, "rgba(150, 200, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius * (addedValue + flicker), 0, Math.PI * 2);
  ctx.fill();
}

function spawnCheckpointAtInterval(graph) {
  checkpointSpawnTimer += 1;

  if (checkpointSpawnTimer >= checkpointSpawnInterval) {
    checkpointSpawnTimer = 0;
    if (checkpoints.length >= limitOfCheckpoints) {
      return;
    }

    // Filter edges to only include those from tiles closer to the center
    const { width: viewportWidth, height: viewportHeight } = getViewportSize();
    const centerX = viewportWidth / 2;
    const centerY = viewportHeight / 2;
    const maxDistanceFromCenter =
      Math.min(viewportWidth, viewportHeight) * 0.65; // Keep edges within 65% of center (away from borders)

    const centralEdges = [];
    if (graph?.edgeByKey?.values?.()) {
      for (const edge of graph.edgeByKey.values()) {
        if (!edge.tile) continue;

        const tileCenter = {
          x: edge.tile.x + edge.tile.size / 2,
          y: edge.tile.y + edge.tile.size / 2,
        };
        const tileDist = Math.hypot(
          tileCenter.x - centerX,
          tileCenter.y - centerY,
        );

        // Include edge if tile is within the central region
        if (tileDist <= maxDistanceFromCenter) {
          centralEdges.push(edge);
        }
      }
    }

    if (!centralEdges.length) {
      return;
    }

    const checkpoint = new Checkpoint(
      undefined,
      ctx,
      calculateCheckpointRadius(),
    );

    // Use the filtered graph for checkpoint placement
    const filteredGraph = {
      edgeByKey: new Map(centralEdges.map((e, i) => [`edge_${i}`, e])),
    };

    if (checkpoint.placeRandomOnPath(filteredGraph)) {
      checkpoints.push(checkpoint);
    }
  }
}

function buildPathGraph() {
  const nodeByKey = new Map();
  const edgeByKey = new Map();
  const epsilon = 0.5;

  const getEdgeKey = (keyA, keyB) => {
    return keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
  };

  const getNode = (point, tile) => {
    const key = `${point.x.toFixed(2)}:${point.y.toFixed(2)}`;

    if (!nodeByKey.has(key)) {
      nodeByKey.set(key, {
        key,
        x: point.x,
        y: point.y,
        neighbors: new Set(),
        tiles: new Set(),
      });
    }

    const node = nodeByKey.get(key);
    node.tiles.add(tile);

    return node;
  };

  tiles.forEach((tile) => {
    const groupedPoints = tile.rotatedConnectionPoints.reduce(
      (groups, point) => {
        const key = point.type ?? "default";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(point);
        return groups;
      },
      new Map(),
    );

    groupedPoints.forEach((points, type) => {
      if (points.length < 2) return;

      const firstNode = getNode(points[0], tile);
      const secondNode = getNode(points[1], tile);
      firstNode.neighbors.add(secondNode.key);
      secondNode.neighbors.add(firstNode.key);

      const edgeKey = getEdgeKey(firstNode.key, secondNode.key);
      const settings =
        tile.pathSettingsByType[type] ?? tile.pathSettingsByType[0] ?? {};

      edgeByKey.set(edgeKey, {
        tile,
        type,
        fromKey: firstNode.key,
        toKey: secondNode.key,
        pathType: settings.pathType ?? "curve",
        curveStrength: settings.curveStrength ?? 0.35,
      });
    });
  });

  const nodes = [...nodeByKey.values()];

  // Determine the outer boundary of the tile grid from tile positions.
  const minX = tiles.length ? Math.min(...tiles.map((tile) => tile.x)) : 0;
  const minY = tiles.length ? Math.min(...tiles.map((tile) => tile.y)) : 0;
  const maxX = tiles.length
    ? Math.max(...tiles.map((tile) => tile.x + tile.size))
    : 0;
  const maxY = tiles.length
    ? Math.max(...tiles.map((tile) => tile.y + tile.size))
    : 0;

  nodes.forEach((node) => {
    node.isBoundary =
      Math.abs(node.x - minX) <= epsilon ||
      Math.abs(node.x - maxX) <= epsilon ||
      Math.abs(node.y - minY) <= epsilon ||
      Math.abs(node.y - maxY) <= epsilon;
  });

  const openPaths = [];

  const visited = new Set();

  const buildComponent = (startNode) => {
    const stack = [startNode];
    const component = [];

    const processStack = () => {
      if (stack.length === 0) return;

      const node = stack.pop();
      if (node && !visited.has(node.key)) {
        visited.add(node.key);
        component.push(node);

        node.neighbors.forEach((neighborKey) => {
          const neighbor = nodeByKey.get(neighborKey);
          if (neighbor && !visited.has(neighbor.key)) {
            stack.push(neighbor);
          }
        });
      }
      processStack();
    };

    processStack();
    return component;
  };

  const orderComponentNodes = (component) => {
    if (component.length === 0) return [];

    const componentByKey = new Map(component.map((node) => [node.key, node]));
    const endpoints = component.filter((node) => node.neighbors.size === 1);
    const startNode = endpoints[0] ?? component[0];
    const orderedNodes = [startNode];
    const visitedKeys = new Set([startNode.key]);
    let previousNode = null;
    let currentNode = startNode;

    const traversePath = () => {
      if (!currentNode) return;

      const nextNode = [...currentNode.neighbors]
        .map((neighborKey) => componentByKey.get(neighborKey))
        .find((neighbor) => neighbor && neighbor.key !== previousNode?.key);

      if (nextNode && !visitedKeys.has(nextNode.key)) {
        orderedNodes.push(nextNode);
        visitedKeys.add(nextNode.key);
        previousNode = currentNode;
        currentNode = nextNode;
        traversePath();
      }
    };

    traversePath();
    return orderedNodes;
  };

  nodes.forEach((node) => {
    if (visited.has(node.key)) return;

    const component = buildComponent(node);
    const orderedNodes = orderComponentNodes(component);

    if (orderedNodes.length < 2) return;

    openPaths.push({
      nodes: component,
      orderedNodes,
      startNode: orderedNodes[0],
      endNode: orderedNodes[orderedNodes.length - 1],
      startIsBoundary: Boolean(orderedNodes[0]?.isBoundary),
      endIsBoundary: Boolean(orderedNodes[orderedNodes.length - 1]?.isBoundary),
    });
  });

  return { nodes, nodeByKey, edgeByKey, openPaths };
}

function getClosestPointOnSegment(px, py, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(
    0,
    Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / len2),
  );
  const cx = a.x + vx * t;
  const cy = a.y + vy * t;
  const dist = Math.hypot(px - cx, py - cy);
  return { t, x: cx, y: cy, dist };
}

function spawnParticleAtPosition(graph, px, py) {
  // Don't spawn particles during menu or wave animation
  if (inMenu || waveAnimationActive) {
    return;
  }

  if (!graph?.openPaths?.length) return;

  const threshold = 30; // pixels
  let best = {
    path: null,
    dist: Number.POSITIVE_INFINITY,
    index: 0,
    t: 0,
    point: null,
  };

  graph.openPaths.forEach((path) => {
    const nodes = path.orderedNodes ?? path.nodes ?? [];
    for (let i = 0; i < nodes.length - 1; i += 1) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const res = getClosestPointOnSegment(px, py, a, b);
      if (res.dist < best.dist) {
        best = {
          path,
          dist: res.dist,
          index: i,
          t: res.t,
          point: { x: res.x, y: res.y },
        };
      }
    }
  });

  if (best.path && best.dist <= threshold) {
    const path = best.path;
    const orderedNodes = path.orderedNodes ?? path.nodes ?? [];
    if (!orderedNodes || orderedNodes.length < 2) return;

    const particle = new Particles(
      ctx,
      { ...path, orderedNodes },
      {
        size: particleSize,
        speed: particleSpeed,
        color: particleColor,
        onComplete: (p) => {
          p.isAlive = false;
        },
      },
    );

    // initialize particle to nearest segment and t along it
    const forward = Math.random() < 0.5;
    if (forward) {
      particle.currentIndex = Math.max(
        0,
        Math.min(best.index, orderedNodes.length - 2),
      );
      particle.currentNode = particle.nodes[particle.currentIndex];
      particle.targetNode = particle.nodes[particle.currentIndex + 1];
      particle.segmentT = best.t;
    } else {
      // start from the next node and go backwards along the segment
      const startIdx = Math.max(
        0,
        Math.min(best.index + 1, orderedNodes.length - 1),
      );
      particle.currentIndex = Math.max(
        0,
        Math.min(startIdx - 1, orderedNodes.length - 2),
      );
      particle.currentNode = particle.nodes[startIdx];
      particle.targetNode = particle.nodes[startIdx - 1];
      particle.segmentT = 1 - best.t;
    }

    particle.previousNode = null;
    particle.isWaiting = false;
    particle.activeEdgeKey = null;
    particle.x = best.point.x;
    particle.y = best.point.y;
    particle.resetTrail(best.point.x, best.point.y);
    particles.push(particle);
    appearEffectAt(best.point.x, best.point.y);
  }
}

function updateParticles(graph) {
  // Spawn particles at interval while mouse is pressed
  if (isMousePressed) {
    particleSpawnTimer += 1;
    if (particleSpawnTimer >= particleSpawnInterval) {
      particleSpawnTimer = 0;
      spawnParticleAtPosition(graph, mouseX, mouseY);
    }
  } else {
    particleSpawnTimer = 0;
  }

  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.setGraph(graph);
    if (!particle.update()) {
      particles.splice(i, 1);
    }
  }
}

function checkConnections() {
  tiles.forEach((tile) => {
    tile.resetPointConnections();
  });

  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      tiles[i].markConnectedPointsWith(tiles[j]);
    }
  }

  tiles.forEach((tile) => {
    tile.updateTileConnectionState();
  });
}

function setMouseStyle(mouseStyle = "grab") {
  canvas.style.cursor = mouseStyle;
}

function updateHoveredTiles(x, y) {
  let anyHovered = false;
  tiles.forEach((tile) => {
    tile.isHovered = tile.isPointInside(x, y);
    if (tile.isHovered) anyHovered = true;
  });
  // update cursor
  setMouseStyle(anyHovered ? "pointer" : "default");
}

function getTileAt(x, y) {
  return tiles.find((tile) => tile.isPointInside(x, y));
}

function backgroundSound() {
  if (backgroundNoise) {
    backgroundNoise.play().catch((error) => {
      console.error("Unable to play background noise", error);
    });
  }
}

function handleMove(x, y) {
  mouseX = x;
  mouseY = y;
  updateHoveredTiles(x, y);
}

function handlePress(x, y) {
  isMousePressed = true;
  mouseX = x;
  mouseY = y;
}

function handleRelease() {
  isMousePressed = false;
  particleSpawnTimer = 0;
}

function handleClick(x, y) {
  const graph = buildPathGraph();
  spawnParticleAtPosition(graph, x, y);
}

// Mouse events
window.addEventListener("mousemove", (e) => {
  handleMove(e.clientX, e.clientY);
});

window.addEventListener("mousedown", (e) => {
  handlePress(e.clientX, e.clientY);
});

window.addEventListener("mouseup", (e) => {
  handleRelease();
});

window.addEventListener("click", (e) => {
  handleClick(e.clientX, e.clientY);
});

// Touch events
window.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault();
    if (e.touches.length > 0) {
      handleMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  },
  { passive: false },
);

window.addEventListener("touchstart", (e) => {
  if (e.touches.length > 0) {
    handlePress(e.touches[0].clientX, e.touches[0].clientY);
  }
});

window.addEventListener("touchend", (e) => {
  handleRelease();
});

window.addEventListener("touchend", (e) => {
  if (e.changedTouches.length > 0) {
    handleClick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
  }
});

window.addEventListener("resize", () => {
  const newDpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * newDpr;
  canvas.height = window.innerHeight * newDpr;
  canvas.style.width = window.innerWidth + "px";
  canvas.style.height = window.innerHeight + "px";
  ctx.setTransform(newDpr, 0, 0, newDpr, 0, 0);
  // Re-enable high-quality image rendering after resize
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // Recalculate responsive sizes
  size = calculateResponsiveSize();
  particleSize = calculateParticleSize();
  particleSpeed = calculateParticleSpeed();

  // Recreate tiles for new canvas size
  if (inMenu) {
    setupMenu();
    drawMenuFrame();
  }
});
function appearEffectAt(x, y) {
  spawnEffect("appear", x, y);
  audios.appear.playSound();
}

function spawnEffect(effectName, x, y) {
  if (effectName === "appear") {
    // Use Animation for appear effect with default animation type (index 0)
    const animation = new Animation(
      x,
      y,
      particleSize * 6,
      particleSize * 6,
      ctx,
      4,
    );
    animation.isFinished = false;
    animation.isLoaded = true;
    appearEffect.push(animation);
    return;
  }

  const definition = effectDefinitions[effectName];

  if (!definition) {
    console.warn(`Unknown effect type: ${effectName}`);
    return;
  }

  appearEffect.push(
    new Effect(
      x,
      y,
      particleSize * 4,
      ctx,
      definition.filePrefix,
      definition.folderPath,
    ),
  );
}

function removeAppearEffect(effect, index) {
  if (effect.isFinished && effect.isLoaded && index >= 0) {
    appearEffect.splice(index, 1);
  }
}
/*
setup();
draw();
*/
