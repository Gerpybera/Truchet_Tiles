export default class Animation {
  constructor(x, y, width, height, ctx, index = 0) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.ctx = ctx;
    this.index = index;
    this.frameCount = 0;
    this.endFrame = 500; // Total frames for the animation
    this.particles = [];
    this.exploded = false;
    this.particleTTL = 100; // Particle time-to-live in frames
    this.gravity = 0;
    // this.index = Math.floor(Math.random() * 3); // Unique index for each animation
    this.setup();
  }
  setup() {
    this.setColor();
    this.update();
  }
  easeInCubic(t) {
    return t * t * t;
  }
  easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }
  update() {
    if (this.finish()) {
      return; // Stop animation if finished
    }
    this.draw();
    this.frameCount++;
    requestAnimationFrame(this.update.bind(this));
  }
  draw() {
    // this.ctx.clearRect(this.x, this.y, this.width, this.height);
    this.animationBaseIndex();
  }
  finish() {
    if (this.frameCount > this.endFrame) {
      return true;
    }
    return false;
  }
  setColor() {
    switch (this.index) {
      case 0:
        this.color = "rgb(255, 217, 0)";
        break;
      case 1:
        this.color = "rgb(255, 0, 98)";
        break;
      case 2:
        this.color = "rgb(255, 145, 0)";
        break;
      case 3:
        this.color = "rgb(0, 102, 255)";
        break;
      default:
        this.color = "rgb(255, 255, 255)";
    }
  }
  animationBaseIndex() {
    switch (this.index) {
      case 0:
        // this.rotatingSquare();
        this.endFrame = 150; // Shorter duration for wave expansion
        this.spiralPathAnimation();
        // this.circleExplosion();
        break;
      case 1:
        this.endFrame = 50; // Shorter duration for grid expansion
        this.expandingSquareGrid();
        break;
      case 2:
        this.particleExplosion();
        break;
      case 3:
        this.waveExpansion();
        break;
      case 4:
        this.endFrame = 80; // Shorter duration for circle explosion
        this.circleExplosion();
        break;
      default:
        return;
    }
  }
  rotatingSquare() {
    this.ctx.save();
    this.ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
    this.ctx.rotate((this.frameCount * Math.PI) / 180);
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(
      -this.width / 2,
      -this.height / 2,
      this.width,
      this.height,
    );
    this.ctx.restore();
  }
  circle(x, y, radius) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, 2 * Math.PI);
    this.ctx.fillStyle = this.color;
    this.ctx.fill();
    this.ctx.closePath();
  }
  expandingCircle() {
    const maxRadius = Math.min(this.width, this.height);
    const radius = (this.frameCount / 500) * maxRadius;
    this.circle(this.x + this.width / 2, this.y + this.height / 2, radius);
  }
  particleExplosion() {
    // Spawn particles once, then update & draw existing particles each frame
    if (!this.exploded) {
      this.spawnParticles(100);
      this.exploded = true;
    }

    this.updateParticles();
    this.drawParticles();
  }

  spawnParticles(count = 50) {
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 1 + 1;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const life = Math.floor(this.particleTTL * (0.6 + Math.random() * 0.8));
      const radius = Math.random() * 3 + 2;
      this.particles.push({ x: cx, y: cy, vx, vy, life, age: 0, radius });
    }
  }

  updateParticles() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += this.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.age++;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
      }
    }
  }

  drawParticles() {
    const ctx = this.ctx;
    const baseAlpha = 1;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const a = Math.max(0, 1 - p.age / p.life) * baseAlpha;
      ctx.save();
      ctx.globalAlpha = a;
      this.circle(p.x, p.y, p.radius);
      ctx.restore();
    }
  }
  waveExpansion() {
    const waveCount = 5;
    const maxRadius = Math.min(this.width, this.height) * 3;
    const radius = (this.frameCount / 100) * maxRadius;
    let baseAlpha = 1 - (radius / maxRadius) * 0.8; // Fade out as it expands
    if (baseAlpha < 0) baseAlpha = 0;
    for (let i = 0; i < waveCount; i++) {
      const waveRadius = radius - (i * maxRadius) / waveCount;
      if (waveRadius <= 0) continue; // skip invisible waves
      const waveAlpha = Math.max(0, baseAlpha * (1 - i / waveCount));
      this.ctx.save();
      this.ctx.globalAlpha = waveAlpha;
      this.ctx.strokeStyle = this.color;
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.arc(
        this.x + this.width / 2,
        this.y + this.height / 2,
        waveRadius,
        0,
        2 * Math.PI,
      );
      this.ctx.stroke();
      this.ctx.restore();
    }
  }
  spiralPathAnimation() {
    this.ctx.save();
    this.ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
    this.ctx.beginPath();
    this.ctx.strokeStyle = this.color;
    this.ctx.lineCap = "round";
    this.ctx.lineWidth = 5;

    const angleSpeed = 0.25;
    const travelFrames = this.endFrame * 0.9;
    const shrinkStartFrame = this.endFrame * 0.55;
    const shrinkDuration = Math.max(1, this.endFrame - shrinkStartFrame);
    const maxLimitAngle = travelFrames * angleSpeed;
    const maxRadius = Math.min(this.width, this.height);
    const expandRate = maxRadius / maxLimitAngle;

    // Calculate current position along the spiral
    const spiralProgress = Math.min(1, this.frameCount / travelFrames);
    const currentAngle = this.easeOutCubic(spiralProgress) * maxLimitAngle;

    let lineSegmentLength = 0.8; // Base length of the line segment

    if (this.frameCount >= shrinkStartFrame) {
      // Start shrinking before the spiral finishes so both motions overlap.
      const shrinkProgress =
        (this.frameCount - shrinkStartFrame) / shrinkDuration;
      const easedShrink = this.easeInCubic(Math.min(1, shrinkProgress * 3));
      lineSegmentLength = 0.8 * Math.max(0, 1 - easedShrink);
    }

    const lineStartAngle = Math.max(0, currentAngle - lineSegmentLength);
    const lineEndAngle = currentAngle;

    // Only draw if we have a valid segment
    if (lineStartAngle >= lineEndAngle) {
      this.ctx.restore();
      return;
    }

    // Draw the short line segment
    let first = true;
    for (let angle = lineStartAngle; angle <= lineEndAngle; angle += 0.02) {
      const r = angle * expandRate;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;

      if (first) {
        this.ctx.moveTo(px, py);
        first = false;
      } else {
        this.ctx.lineTo(px, py);
      }
    }

    // Ensure the stroke accurately terminates at the line end
    const finalR = lineEndAngle * expandRate;
    this.ctx.lineTo(
      Math.cos(lineEndAngle) * finalR,
      Math.sin(lineEndAngle) * finalR,
    );

    this.ctx.stroke();
    this.ctx.restore();
  }
  expandingSquareGrid() {
    const gridSize = 5;
    const cellSize = (Math.min(this.width, this.height) / gridSize) * 1.5;
    const centerX = this.x + this.width / 2;
    const centerY = this.y + this.height / 2;
    const halfGrid = Math.floor(gridSize / 2);

    this.ctx.save();
    this.ctx.translate(centerX, centerY);

    // Fade out near the end of the animation (last 10% of the total frames)
    let alpha = 1;
    const fadeFrames = Math.max(1, this.endFrame * 0.1);
    if (this.frameCount > this.endFrame - fadeFrames) {
      alpha = Math.max(0, (this.endFrame - this.frameCount) / fadeFrames);
    }
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = this.color;

    for (let row = -halfGrid; row <= halfGrid; row++) {
      for (let col = -halfGrid; col <= halfGrid; col++) {
        // Calculate distance from center to create the wave propagation
        const distance = Math.sqrt(row * row + col * col);
        const maxDist = Math.sqrt(8); // Math.sqrt(2^2 + 2^2) is the corner distance

        // Calculate progress of the animation (0 to 1) over its lifespan
        const progress = this.frameCount / this.endFrame;

        // Spread the start time based on distance (so the center starts first)
        const delay = (distance / maxDist) * 0.6;
        let waveProgress = (progress - delay) / 0.4; // 0.4 controls pulse duration

        // Clamp between 0 and 1 so it stops moving once finished
        waveProgress = Math.max(0, Math.min(1, waveProgress));

        // Sine wave mapped from 0 to PI makes it start at 0, peak at 1, and end back at 0
        const scale = Math.sin(waveProgress * Math.PI) * 0.8;
        const size = cellSize * scale;

        const xPos = col * cellSize;
        const yPos = row * cellSize;

        // Draw the square centered on its coordinate
        this.ctx.fillRect(xPos - size / 2, yPos - size / 2, size, size);
      }
    }
    this.ctx.restore();
  }
  circleExplosion() {
    const numberOfCircles = 8;
    const maxRadius = Math.min(this.width, this.height) / 2;
    const progress = this.frameCount / this.endFrame;
    const radius = progress * maxRadius;
    const alpha = 1;

    const centerX = this.x;
    const centerY = this.y;
    const circleRadius = 6; // Size of each circle
    const rotationSpeed = 0.02; // Rotation speed

    for (let i = 0; i < numberOfCircles; i++) {
      const baseAngle = (i / numberOfCircles) * Math.PI * 2;
      const rotatedAngle = baseAngle + this.frameCount * rotationSpeed;

      // Calculate absolute position of each circle expanding from center
      const x = centerX + Math.cos(rotatedAngle) * radius;
      const y = centerY + Math.sin(rotatedAngle) * radius;

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.circle(x, y, circleRadius);
      this.ctx.restore();
    }
  }
}
