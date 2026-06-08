import Sound from "./sound.js";
import Path from "./path.js";

export default class Tile {
  constructor(ctx, x, y, size, bgColor = "#000000") {
    this.ctx = ctx;
    this.x = x;
    this.y = y;
    this.size = size;
    this.img = new Image();
    this.curveStrength = 0.42;
    this.overlayImg = new Image();
    this.overlayImg.src = "tile_overlay.png";

    this.highlightImg = new Image();
    this.highlightImg.crossOrigin = "anonymous";

    this.numberOfTypes = 2;
    this.type = Math.floor(Math.random() * this.numberOfTypes);
    this.img.src = this.imgByType(this.type);
    this.highlightImg.src = this.getHighlightImageByType(this.type);

    // Add error handler to prevent broken image errors
    this.highlightImg.onerror = () => {
      console.warn(`Failed to load highlight image: ${this.highlightImg.src}`);
    };

    this.sound = new Sound("rotate.wav", {
      volumeVariationRange: [0.1, 0.5],
      pitchVariationRange: [0.8, 1.2],
    });

    this.isHovered = false;
    this.color = bgColor;
    this.rotation = Math.floor(Math.random() * 4) * (Math.PI / 2);
    this.targetRotation = this.rotation;
    this.hasRotatedOnHover = false;
    this.isRotating = false;
    this.isMenuHighlight = false;
    this.interactive = true;

    this.connectionPoints = [];
    this.rotatedConnectionPoints = [];

    this.pathSettingsByType = {
      0: {
        strokeStyle: "#111",
        lineWidth: 2,
        pathType: "curve",
        curveStrength: -this.curveStrength,
      },
      1: {
        strokeStyle: "#111",
        lineWidth: 2,
        pathType: "curve",
        curveStrength: this.curveStrength,
      },
      2: {
        strokeStyle: "#111",
        lineWidth: 2,
        pathType: "line",
      },
      3: {
        strokeStyle: "#111",
        lineWidth: 2,
        pathType: "line",
      },
    };

    this.pathsByType = new Map();
    this.isConnected = false;

    this.setup();
    this.updateConnectionPoints();
    this.rotateTile();
  }

  imgByType(type) {
    switch (type) {
      default:
        return "tile.png";
      case 0:
      case 3: // Type 3 uses type 0 base tile
        return "tile_01.png";
      case 1:
      case 4: // Type 4 uses type 1 base tile
        return "tile_02.png";
    }
  }

  getHighlightImageByType(type) {
    switch (type) {
      default:
        return "tile_01_Highlights.svg";
      case 0:
        return "tile_01_Highlights.svg";
      case 3: // Type 3 has its own highlight image
        return "tile_03_Highlights.svg";
      case 1:
        return "tile_02_Highlights.svg";
      case 4: // Type 4 has its own highlight image
        return "tile_04_Highlights.svg";
    }
  }

  setup() {
    this.generatePoints();
  }

  setVariant(type, rotationIndex = 0) {
    this.type = type;
    this.img.src = this.imgByType(this.type);
    this.highlightImg.src = this.getHighlightImageByType(this.type);

    this.connectionPoints = [];
    this.rotatedConnectionPoints = [];
    this.pathsByType.clear();

    this.generatePoints();

    this.rotation = rotationIndex * (Math.PI / 2);
    this.targetRotation = this.rotation;
    this.isRotating = false;
    this.hasRotatedOnHover = false;

    this.updateConnectionPoints();
  }

  generatePoints() {
    switch (this.type) {
      default:
        return;
      case 0:
      case 3: // Type 3 uses same connection points as type 0
        this.setConnectionPoints(0, this.x, this.y + this.size / 2);
        this.setConnectionPoints(0, this.x + this.size / 2, this.y + this.size);
        this.setConnectionPoints(1, this.x + this.size / 2, this.y);
        this.setConnectionPoints(1, this.x + this.size, this.y + this.size / 2);
        break;
      case 1:
      case 4: // Type 4 uses same connection points as type 1
        this.setConnectionPoints(2, this.x, this.y + this.size / 2);
        this.setConnectionPoints(2, this.x + this.size, this.y + this.size / 2);
        this.setConnectionPoints(3, this.x + this.size / 2, this.y);
        this.setConnectionPoints(3, this.x + this.size / 2, this.y + this.size);
        break;
    }
  }

  getCenter() {
    return {
      x: this.x + this.size / 2,
      y: this.y + this.size / 2,
    };
  }

  rotatePoint(point, rotation = this.rotation) {
    const center = this.getCenter();
    const offsetX = point.x - center.x;
    const offsetY = point.y - center.y;

    return {
      x: center.x + offsetX * Math.cos(rotation) - offsetY * Math.sin(rotation),
      y: center.y + offsetX * Math.sin(rotation) + offsetY * Math.cos(rotation),
    };
  }

  updateConnectionPoints(rotation = this.rotation) {
    this.rotatedConnectionPoints = this.connectionPoints.map((point) => ({
      ...this.rotatePoint(point, rotation),
      type: point.type,
      isConnected: false,
    }));
  }

  draw() {
    const posX = this.x + this.size / 2;
    const posY = this.y + this.size / 2;

    this.ctx.save();
    this.ctx.translate(posX, posY);
    this.ctx.rotate(this.rotation);
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
    this.drawTileImg(-this.size / 2, -this.size / 2, this.size);
    this.ctx.restore();
  }

  overlayPath() {
    if (this.type === 1 || this.type === 4) {
      const posX = this.x + this.size / 2;
      const posY = this.y + this.size / 2;
      this.ctx.save();
      this.ctx.translate(posX, posY);
      this.ctx.rotate(this.rotation);

      if (this.overlayImg.complete) {
        this.ctx.drawImage(
          this.overlayImg,
          -this.size / 2,
          -this.size / 2,
          this.size,
          this.size,
        );
      }

      this.ctx.restore();
    }
  }

  drawHighlight(opacity = 1.0) {
    // Only draw if image is loaded and not broken
    if (
      !this.highlightImg ||
      !this.highlightImg.complete ||
      this.highlightImg.naturalWidth === 0
    ) {
      return;
    }

    const posX = this.x + this.size / 2;
    const posY = this.y + this.size / 2;

    this.ctx.save();
    this.ctx.translate(posX, posY);
    this.ctx.rotate(this.rotation);
    this.ctx.globalAlpha = opacity;

    try {
      this.ctx.drawImage(
        this.highlightImg,
        -this.size / 2,
        -this.size / 2,
        this.size,
        this.size,
      );
    } catch (e) {
      // Silently fail if there's any drawing error
      console.warn(`Failed to draw highlight for tile: ${e.message}`);
    }

    this.ctx.restore();
  }

  getPathForType(type) {
    if (!this.pathsByType.has(type)) {
      const settings =
        this.pathSettingsByType[type] ?? this.pathSettingsByType[0];
      this.pathsByType.set(type, new Path(this.ctx, [], settings));
    }

    return this.pathsByType.get(type);
  }

  setPathSettingsForType(type, settings = {}) {
    const currentSettings = this.pathSettingsByType[type] ?? {};
    this.pathSettingsByType[type] = { ...currentSettings, ...settings };

    if (this.pathsByType.has(type)) {
      const path = this.pathsByType.get(type);
      path.setStyle(this.pathSettingsByType[type]);

      if (settings.pathType !== undefined) {
        path.setPathType(settings.pathType);
      }

      if (settings.curveStrength !== undefined) {
        path.curveStrength = settings.curveStrength;
      }
    }
  }

  drawPathsByType() {
    const groupedPoints = this.rotatedConnectionPoints.reduce(
      (groups, point) => {
        const key = point.type ?? "default";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(point);
        return groups;
      },
      new Map(),
    );

    groupedPoints.forEach((points, type) => {
      this.getPathForType(type).setPath(points);
    });
  }

  lerp(start, stop, amt) {
    return start + (stop - start) * amt;
  }

  isPointInside(px, py) {
    return (
      px >= this.x &&
      px <= this.x + this.size &&
      py >= this.y &&
      py <= this.y + this.size
    );
  }

  drawTileImg(x, y, size) {
    if (this.img.complete) {
      this.ctx.drawImage(this.img, x, y, size, size);
    }
  }

  startRotation() {
    if (this.isRotating || this.interactive === false) return;

    this.sound.playSound();
    this.targetRotation = this.rotation + Math.PI / 2;
    this.isRotating = true;
    this.hasRotatedOnHover = true;
  }

  rotateTile() {
    requestAnimationFrame(() => this.rotateTile());

    if (this.isHovered && !this.hasRotatedOnHover && !this.isRotating) {
      this.startRotation();
    }

    if (!this.isHovered) {
      this.hasRotatedOnHover = false;
    }

    if (this.isRotating) {
      this.rotation = this.lerp(this.rotation, this.targetRotation, 0.1);
      this.updateConnectionPoints();

      if (Math.abs(this.targetRotation - this.rotation) < 0.001) {
        const fullTurn = Math.PI * 2;
        this.rotation =
          ((this.targetRotation % fullTurn) + fullTurn) % fullTurn;
        this.targetRotation = this.rotation;
        this.isRotating = false;
        this.updateConnectionPoints();
      }
    }
  }

  setConnectionPoints(type, x, y) {
    this.connectionPoints.push({ type, x, y });
  }

  isConnectedTo(tile) {
    const points = this.rotatedConnectionPoints;
    const tilePoints = tile.rotatedConnectionPoints;

    return points.some((point) =>
      tilePoints.some((tilePoint) => this.pointsMatch(point, tilePoint)),
    );
  }

  pointsMatch(point, tilePoint) {
    return (
      Math.abs(point.x - tilePoint.x) < 0.5 &&
      Math.abs(point.y - tilePoint.y) < 0.5
    );
  }

  resetPointConnections() {
    this.rotatedConnectionPoints.forEach((point) => {
      point.isConnected = false;
    });
  }

  markConnectedPointsWith(tile) {
    this.rotatedConnectionPoints.forEach((point) => {
      tile.rotatedConnectionPoints.forEach((tilePoint) => {
        if (this.pointsMatch(point, tilePoint)) {
          point.isConnected = true;
          tilePoint.isConnected = true;
        }
      });
    });
  }

  updateTileConnectionState() {
    this.isConnected = this.rotatedConnectionPoints.some(
      (point) => point.isConnected,
    );
  }

  visualizeConnectionPoints() {
    this.ctx.save();

    this.rotatedConnectionPoints.forEach((point) => {
      this.ctx.fillStyle = point.isConnected ? "#00ff00" : "#ff0000";
      this.ctx.beginPath();
      this.ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
      this.ctx.fill();
    });

    this.ctx.restore();
  }
}
