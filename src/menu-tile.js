/**
 * MenuTile - Simplified tile for menu display with wave animation support
 * Uses tile_01.svg (2 1/4 circles) and tile_02.svg (cross shape)
 */

export default class MenuTile {
  constructor(ctx, x, y, size, bgColor = "#000000") {
    this.ctx = ctx;
    this.x = x;
    this.y = y;
    this.size = size;
    this.color = bgColor;

    // Randomly choose between 2 tile types
    this.type = Math.floor(Math.random() * 2);

    this.img = new Image();
    this.img.src = this.imgByType(this.type);

    // Random initial rotation
    this.rotation = Math.floor(Math.random() * 4) * (Math.PI / 2);
    this.waveRotation = 0;
  }

  imgByType(type) {
    switch (type) {
      case 0:
        return "tile_01.svg";
      case 1:
        return "tile_02.svg";
      default:
        return "tile_01.svg";
    }
  }

  getCenter() {
    return {
      x: this.x + this.size / 2,
      y: this.y + this.size / 2,
    };
  }

  draw() {
    const posX = this.x + this.size / 2;
    const posY = this.y + this.size / 2;

    this.ctx.save();
    this.ctx.translate(posX, posY);
    this.ctx.rotate(this.rotation);
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);

    // Draw the tile SVG
    try {
      this.ctx.drawImage(
        this.img,
        -this.size / 2,
        -this.size / 2,
        this.size,
        this.size,
      );
    } catch (e) {
      // Silently fail if image hasn't loaded yet
    }

    this.ctx.restore();
  }

  drawWithWave(waveRotation) {
    const posX = this.x + this.size / 2;
    const posY = this.y + this.size / 2;

    this.ctx.save();
    this.ctx.translate(posX, posY);
    // Add wave rotation to base rotation
    this.ctx.rotate(this.rotation + waveRotation);
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);

    // Draw the tile SVG
    try {
      this.ctx.drawImage(
        this.img,
        -this.size / 2,
        -this.size / 2,
        this.size,
        this.size,
      );
    } catch (e) {
      // Silently fail if image hasn't loaded yet
    }

    this.ctx.restore();
  }
}
