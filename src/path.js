export default class Path {
  constructor(ctx, points = [], options = {}, pathType = "curve") {
    this.ctx = ctx;
    this.points = points;
    this.pathType = options.pathType ?? pathType;
    this.strokeStyle = options.strokeStyle ?? "#111";
    this.lineWidth = options.lineWidth ?? 3;
    this.curveStrength = options.curveStrength ?? 0.35;
  }

  setStyle(options = {}) {
    if (options.strokeStyle !== undefined)
      this.strokeStyle = options.strokeStyle;
    if (options.lineWidth !== undefined) this.lineWidth = options.lineWidth;
    if (options.pathType !== undefined) this.setPathType(options.pathType);
    if (options.curveStrength !== undefined)
      this.curveStrength = options.curveStrength;
  }

  groupPointsByType(points) {
    return points.reduce((groups, point) => {
      const key = point.type ?? "default";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(point);
      return groups;
    }, new Map());
  }

  setPath(points = this.points) {
    this.points = points;

    const groupedPoints = this.groupPointsByType(this.points);
    this.ctx.save();
    this.ctx.strokeStyle = this.strokeStyle;
    this.ctx.lineWidth = this.lineWidth;

    groupedPoints.forEach((typedPoints) => {
      if (typedPoints.length < 2) return;

      this.ctx.beginPath();
      if (this.pathType === "line") {
        this.drawLinePath(typedPoints);
      } else {
        this.drawCurvePath(typedPoints);
      }

      this.ctx.stroke();
    });

    this.ctx.restore();
  }

  drawLinePath(points) {
    this.ctx.moveTo(points[0].x, points[0].y);

    points.slice(1).forEach((point) => {
      this.ctx.lineTo(point.x, point.y);
    });
  }

  drawCurvePath(points) {
    if (points.length === 2) {
      const start = points[0];
      const end = points[1];
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const normalX = -dy / length;
      const normalY = dx / length;
      const offset = length * this.curveStrength;
      const controlX = midX + normalX * offset;
      const controlY = midY + normalY * offset;

      this.ctx.moveTo(start.x, start.y);
      this.ctx.quadraticCurveTo(controlX, controlY, end.x, end.y);
      return;
    }

    this.ctx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length - 1; i += 1) {
      const current = points[i];
      const next = points[i + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      this.ctx.quadraticCurveTo(current.x, current.y, midX, midY);
    }

    const last = points[points.length - 1];
    this.ctx.quadraticCurveTo(last.x, last.y, last.x, last.y);
  }

  setPathType(type) {
    switch ((type ?? "").toLowerCase()) {
      case "line":
        this.pathType = "line";
        break;
      case "curve":
        this.pathType = "curve";
        break;
      default:
        this.pathType = "curve";
    }
  }
}
