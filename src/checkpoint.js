import Effect from "./effect.js";
import Animation from "./animation.js";
import Sound from "./sound.js";
import AmbientSoundEngine from "./ambient-sound.js";

export default class Checkpoint {
  constructor(node = { x: 0, y: 0 }, ctx = null, radius = 20) {
    this.node = node ?? { x: 0, y: 0 };
    this.ctx = ctx;
    this.checkpointSprits = [
      // "checkpoint-test.png",
      "checkpoint.png",
      "checkpoint-1.png",
      "checkpoint-2.png",
      "checkpoint-3.png",
    ];
    this.checkPointGlow = new Image();
    this.checkPointGlow.src = "checkpoint_glow.png";
    this.type = Math.floor(Math.random() * this.checkpointSprits.length);
    // this.type = 0; // Default to the first sprite for consistent testing
    this.img = new Image();
    this.img.src = this.checkpointSprits[this.type];
    // this.img.onload = () => {
    //   console.log("Checkpoint image loaded successfully.");
    // };
    this.interactionSound = new Sound("interact.mp3", {
      volumeVariationRange: [0.05, 0.1],
      pitchVariationRange: [0.9, 1.1],
    });
    this.delaySound = new Sound(this.choseSound(), {
      volumeVariationRange: [0.8, 1.2],
      pitchVariationRange: [0.9, 1.1],
    });
    this.radius = radius;
    this.color = "rgba(255, 0, 0, 0.5)";
    this.audio = new Audio("placeholder.wav");
    this.hasCollided = false;
    this.isAlive = true;
    this.anchor = null;
    this.progress = 0;
    this.rotation = 0; // Rotation angle based on path direction
    this.collisionEffect = null;
    this.collisionEffectStartedAt = 0;
    this.collisionEffectDuration = 1000;
    this.noteIndex = Math.floor(Math.random() * 8);
    this.codeAnimation = [];
    this.timeDelayMillis = 200;
  }
  choseSound() {
    const sounds = [
      "delay3.mp3",
      "delay2.mp3",
      "delay4.mp3",
      "delay5.mp3",
      // "delay.mp3",
    ];
    // const randomSound = sounds[Math.floor(Math.random() * sounds.length)];
    const randomSound = sounds[this.type % sounds.length]; // Choose sound based on checkpoint type for consistency
    return randomSound;
  }

  lerp(start, end, t) {
    return start + (end - start) * t;
  }

  getCurveControlPoint(start, end, curveStrength = 0.42) {
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const normalX = -dy / length;
    const normalY = dx / length;
    const offset = length * curveStrength;

    return {
      x: midX + normalX * offset,
      y: midY + normalY * offset,
    };
  }

  getPointOnSegment(
    fromNode,
    toNode,
    pathType = "curve",
    curveStrength = 0.42,
    t = 0.5,
  ) {
    if (!fromNode || !toNode) return null;

    if (pathType === "line") {
      return {
        x: this.lerp(fromNode.x, toNode.x, t),
        y: this.lerp(fromNode.y, toNode.y, t),
      };
    }

    const control = this.getCurveControlPoint(fromNode, toNode, curveStrength);
    const oneMinusT = 1 - t;

    return {
      x:
        oneMinusT * oneMinusT * fromNode.x +
        2 * oneMinusT * t * control.x +
        t * t * toNode.x,
      y:
        oneMinusT * oneMinusT * fromNode.y +
        2 * oneMinusT * t * control.y +
        t * t * toNode.y,
    };
  }

  getTangentAngle(
    fromNode,
    toNode,
    pathType = "curve",
    curveStrength = 0.42,
    t = 0.5,
  ) {
    const delta = 0.01; // Small delta for tangent calculation
    const t1 = Math.max(0, t - delta);
    const t2 = Math.min(1, t + delta);

    const p1 = this.getPointOnSegment(
      fromNode,
      toNode,
      pathType,
      curveStrength,
      t1,
    );
    const p2 = this.getPointOnSegment(
      fromNode,
      toNode,
      pathType,
      curveStrength,
      t2,
    );

    if (!p1 || !p2) return 0;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.atan2(dy, dx);
  }

  updateFromAnchor() {
    if (!this.anchor?.tile) return false;

    const { tile, type } = this.anchor;
    const points = tile.rotatedConnectionPoints.filter(
      (point) => (point.type ?? "default") === type,
    );

    if (points.length < 2) return false;

    const settings =
      tile.pathSettingsByType[type] ?? tile.pathSettingsByType[0] ?? {};
    const pathType = settings.pathType ?? "curve";
    const curveStrength = settings.curveStrength ?? 0.42;

    const point = this.getPointOnSegment(
      points[0],
      points[1],
      pathType,
      curveStrength,
      this.progress,
    );

    if (!point) return false;

    this.setPosition(point.x, point.y);

    // Calculate rotation based on path type
    if (pathType === "curve") {
      // For curves, use the tangent at the checkpoint's progress point
      this.rotation = this.getTangentAngle(
        points[0],
        points[1],
        pathType,
        curveStrength,
        this.progress,
      );
    } else {
      // For lines, use the angle between endpoints
      const dx = points[1].x - points[0].x;
      const dy = points[1].y - points[0].y;
      this.rotation = Math.atan2(dy, dx);
    }

    return true;
  }

  placeRandomOnPath(graph) {
    const edges = [...(graph?.edgeByKey?.values?.() ?? [])];
    if (!edges.length) {
      return false;
    }

    const edge = edges[Math.floor(Math.random() * edges.length)];
    this.anchor = {
      tile: edge.tile,
      type: edge.type,
    };
    this.progress = Math.random();

    return this.updateFromAnchor();
  }

  setPosition(x, y) {
    if (!this.node) {
      this.node = { x: 0, y: 0 };
    }

    this.node.x = x;
    this.node.y = y;
  }

  draw(ctx, timestamp = performance.now()) {
    if (this.hasCollided) {
      if (this.collisionEffect) {
        this.collisionEffect.x = this.node.x;
        this.collisionEffect.y = this.node.y;
        this.collisionEffect.draw(timestamp);

        if (this.collisionEffect.isLoaded && this.collisionEffect.isFinished) {
          this.isAlive = false;
        }
      }

      // Draw all animations in the test array
      for (let i = this.codeAnimation.length - 1; i >= 0; i--) {
        if (this.codeAnimation[i].finish()) {
          this.codeAnimation.splice(i, 1); // Remove finished animations
          this.isAlive = false; // Kill checkpoint when animation is done
        } else {
          this.codeAnimation[i].draw();
        }
      }

      return;
    }

    // Draw the checkpoint image rotated based on path direction
    ctx.save();
    ctx.translate(this.node.x, this.node.y);
    ctx.rotate(this.rotation);
    // Flicker effect for glow
    ctx.globalAlpha = 0.5 + Math.random() * 0.4;
    ctx.drawImage(
      this.checkPointGlow,
      -this.radius * 2 * 1.33333333333,
      -this.radius * 2 * 1.33333333333,
      this.radius * 4 * 1.33333333333,
      this.radius * 4 * 1.33333333333,
    );
    ctx.globalAlpha = 1;
    ctx.drawImage(
      this.img,
      -this.radius * 2,
      -this.radius * 2,
      this.radius * 4,
      this.radius * 4,
    );
    // this.circle(ctx, 0, 0, this.radius, this.color); // Draw collision radius for debugging
    ctx.restore();
  }
  circle(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.closePath();
  }

  startCollisionEffect() {
    if (this.collisionEffect) return;

    this.collisionEffect = new Effect(
      this.node.x,
      this.node.y,
      this.radius * 4,
      this.ctx,
      "visual-02",
      "effects/visual_02",
    );
    this.collisionEffectStartedAt = performance.now();
    this.collisionEffect.lastFrameTime = this.collisionEffectStartedAt;
  }

  checkCollision(particle) {
    if (!particle) return false;

    const dx = particle.x - this.node.x;
    const dy = particle.y - this.node.y;
    const distance = Math.hypot(dx, dy);
    const collided = distance < this.radius + (particle.radius ?? 0);

    if (collided && !this.hasCollided) {
      this.hasCollided = true;
      // this.color = "rgba(0, 255, 0, 0.5)";
      // this.startCollisionEffect();
      this.codeAnimation.push(
        new Animation(
          this.node.x - this.radius * 2,
          this.node.y - this.radius * 2,
          this.radius * 4,
          this.radius * 4,
          this.ctx,
          this.type,
        ),
      );
      this.playSound();
    }

    return collided;
  }

  playSound() {
    this.interactionSound.playSound();
    AmbientSoundEngine.playChord(this.noteIndex, {
      volume: 0.3,
      duration: 2.5,
      reverbMix: 0.8,
    });
    setTimeout(() => {
      if (this.delaySound.audioFile) {
        this.delaySound.playSound();
      }
    }, this.timeDelayMillis);
  }
}
