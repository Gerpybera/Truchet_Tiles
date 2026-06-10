import Sound from "./sound.js";

export default class Particles {
  constructor(ctx, path = [], options = {}) {
    this.ctx = ctx;
    this.size = options.size ?? 8;
    this.speed = options.speed ?? 1.5;
    this.color = options.color ?? "#f00";
    this.onComplete = options.onComplete ?? null;
    this.trailLength = options.trailLength ?? 32;
    this.trailVisibleSegments = options.trailVisibleSegments ?? 14;
    this.trail = [];

    this.path = null;
    this.nodes = [];
    this.currentIndex = 0;
    this.currentNode = null;
    this.targetNode = null;
    this.previousNode = null;
    this.isWaiting = false;
    this.lastGraph = null;
    this.activeEdgeKey = null;
    this.segmentT = 0;
    this.segmentLength = 1;
    this.segmentType = "line";
    this.segmentCurveStrength = 0;
    this.activeEdge = null;
    this.activeSegmentDirection = null;
    this.wasEdgeTileRotating = false;
    this.x = 0;
    this.y = 0;
    this.isAlive = true;
    this.isDying = false;
    this.dyingVx = 0;
    this.dyingVy = 0;
    this.dyingFrames = 0;

    this.turnSound = new Sound("turn.mp3", {
      volumeVariationRange: [0.02, 0.05],
      pitchVariationRange: [0.9, 1.1],
    });
    this.turnSoundReverse = new Sound("turn-2.mp3", {
      volumeVariationRange: [0.02, 0.05],
      pitchVariationRange: [0.9, 1.1],
    });

    this.setPath(path);
    this.numberOFBehaviors = 5;
    this.index = Math.floor(Math.random() * this.numberOFBehaviors);
    this.setBehavior(this.index);
  }

  setPath(path = []) {
    this.path = path;
    const graph = this.normalizePath(path);

    this.nodes = graph.orderedNodes ?? graph.nodes ?? [];

    if (this.nodes.length < 2) {
      this.currentNode = null;
      this.targetNode = null;
      this.isAlive = false;
      return;
    }

    this.currentIndex = 0;
    this.currentNode = this.nodes[this.currentIndex] ?? null;
    this.targetNode = this.nodes[this.currentIndex + 1] ?? null;
    this.previousNode = null;
    this.isWaiting = false;
    this.activeEdgeKey = null;
    this.segmentT = 0;
    this.segmentLength = 1;
    this.activeEdge = null;
    this.activeSegmentDirection = null;

    this.x = this.currentNode.x;
    this.y = this.currentNode.y;
    this.trail = [{ x: this.x, y: this.y, isUnderlay: true }];
  }

  resetTrail(x = this.x, y = this.y) {
    this.trail = [{ x, y, isUnderlay: this.activeEdge?.type === 3 }];
  }

  recordTrailPoint(x = this.x, y = this.y) {
    // Store whether this point is on an underlay edge (type === 3)
    this.trail.push({ x, y, isUnderlay: this.activeEdge?.type === 3 });

    if (this.trail.length > this.trailLength) {
      this.trail.shift();
    }
  }

  setGraph(graph) {
    if (!this.isAlive || !graph?.openPaths?.length) return;

    this.lastGraph = graph;

    // Detect if a tile just finished rotating and reset direction for recalculation
    if (
      this.activeEdge &&
      this.wasEdgeTileRotating &&
      !this.activeEdge.tile?.isRotating
    ) {
      this.activeSegmentDirection = null;
    }
    this.wasEdgeTileRotating = this.activeEdge?.tile?.isRotating ?? false;

    if (this.activeEdge && this.segmentT > 0 && this.segmentT <= 1) {
      const liveEndpoints = this.getLiveSegmentEndpoints();
      if (liveEndpoints) {
        this.isWaiting = false;
        this.currentNode = liveEndpoints.start;
        this.targetNode = liveEndpoints.end;
        // Preserve progress during rotation so particle follows the segment endpoints
        this.syncSegmentGeometry(graph, { preserveProgress: true });
        const lockedPoint = this.getPointOnSegment(this.segmentT);
        this.x = lockedPoint.x;
        this.y = lockedPoint.y;
        return;
      }
    }

    const currentKey = this.currentNode?.key;
    const targetKey = this.targetNode?.key;
    const currentPath = this.findPathContainingNode(
      graph.openPaths,
      currentKey,
    );
    const bestPath = currentPath ?? this.findBestPath(graph.openPaths);

    if (!bestPath?.orderedNodes || bestPath.orderedNodes.length < 2) return;

    const nextNodes = bestPath.orderedNodes;
    const currentIndex = currentKey
      ? nextNodes.findIndex((node) => node.key === currentKey)
      : -1;

    this.nodes = nextNodes;

    if (currentIndex >= 0) {
      this.currentIndex = currentIndex;
      this.currentNode = this.nodes[this.currentIndex] ?? null;

      if (this.isWaiting) {
        if (
          !this.isNodeBlocked(this.targetNode) &&
          !this.isNodeBlocked(this.currentNode)
        ) {
          this.isWaiting = false;
          this.targetNode = this.findNextNodeFromCurrent(graph);
          this.syncSegmentGeometry(graph);
        }
        return;
      }

      const preservedTarget = targetKey
        ? nextNodes.find((node) => node.key === targetKey)
        : null;

      this.targetNode =
        preservedTarget && preservedTarget.key !== this.currentNode.key
          ? preservedTarget
          : this.findNextNodeFromCurrent(graph);

      if (!this.targetNode && this.currentNode?.tiles?.size) {
        this.isWaiting = true;
      }

      this.syncSegmentGeometry(graph);
      return;
    }

    const segmentIndex = this.findClosestSegmentIndex(this.nodes);
    this.currentIndex = Math.max(
      0,
      Math.min(segmentIndex, this.nodes.length - 2),
    );
    this.currentNode = this.nodes[this.currentIndex] ?? null;
    this.targetNode = this.nodes[this.currentIndex + 1] ?? null;
    this.syncSegmentGeometry(graph);
  }

  getEdgeKey(nodeA, nodeB) {
    if (!nodeA || !nodeB) return null;
    return nodeA.key < nodeB.key
      ? `${nodeA.key}|${nodeB.key}`
      : `${nodeB.key}|${nodeA.key}`;
  }

  getEdgeConfig(graph, nodeA, nodeB) {
    const edgeKey = this.getEdgeKey(nodeA, nodeB);
    if (!edgeKey) return { edgeKey: null, pathType: "line", curveStrength: 0 };

    const edge = graph?.edgeByKey?.get(edgeKey) ?? this.activeEdge;
    const pathType = edge?.pathType ?? "line";
    let curveStrength = edge?.curveStrength ?? 0;

    if (pathType === "curve" && edge?.fromKey && edge?.toKey) {
      const isForward =
        edge.fromKey === nodeA?.key && edge.toKey === nodeB?.key;
      curveStrength = isForward ? curveStrength : -curveStrength;
    }

    return {
      edgeKey,
      pathType,
      curveStrength,
      edge,
    };
  }

  buildNodeFromPoint(point, tile) {
    return {
      key: this.getKey(point.x, point.y),
      x: point.x,
      y: point.y,
      tiles: new Set(tile ? [tile] : []),
    };
  }

  getLiveSegmentEndpoints() {
    const tile = this.activeEdge?.tile;
    const type = this.activeEdge?.type;
    if (!tile || type === undefined || type === null) return null;

    const points = tile.rotatedConnectionPoints.filter(
      (point) => point.type === type,
    );
    if (points.length < 2) return null;

    const a = points[0];
    const b = points[1];

    if (this.activeSegmentDirection === null) {
      const directScore =
        Math.hypot(a.x - this.currentNode.x, a.y - this.currentNode.y) +
        Math.hypot(b.x - this.targetNode.x, b.y - this.targetNode.y);
      const swappedScore =
        Math.hypot(b.x - this.currentNode.x, b.y - this.currentNode.y) +
        Math.hypot(a.x - this.targetNode.x, a.y - this.targetNode.y);

      this.activeSegmentDirection = swappedScore < directScore ? -1 : 1;
    }

    if (this.activeSegmentDirection === -1) {
      return {
        start: this.buildNodeFromPoint(b, tile),
        end: this.buildNodeFromPoint(a, tile),
      };
    }

    return {
      start: this.buildNodeFromPoint(a, tile),
      end: this.buildNodeFromPoint(b, tile),
    };
  }

  getCurveControlPoint(start, end, curveStrength) {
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

  getPointOnSegment(t) {
    if (!this.currentNode || !this.targetNode) {
      return { x: this.x, y: this.y };
    }

    if (this.segmentType === "curve") {
      const control = this.getCurveControlPoint(
        this.currentNode,
        this.targetNode,
        this.segmentCurveStrength,
      );
      const inv = 1 - t;

      return {
        x:
          inv * inv * this.currentNode.x +
          2 * inv * t * control.x +
          t * t * this.targetNode.x,
        y:
          inv * inv * this.currentNode.y +
          2 * inv * t * control.y +
          t * t * this.targetNode.y,
      };
    }

    return {
      x: this.currentNode.x + (this.targetNode.x - this.currentNode.x) * t,
      y: this.currentNode.y + (this.targetNode.y - this.currentNode.y) * t,
    };
  }

  estimateSegmentLength(samples = 20) {
    let length = 0;
    let previous = this.getPointOnSegment(0);

    for (let i = 1; i <= samples; i += 1) {
      const t = i / samples;
      const current = this.getPointOnSegment(t);
      length += Math.hypot(current.x - previous.x, current.y - previous.y);
      previous = current;
    }

    return Math.max(length, 0.0001);
  }

  getClosestTOnCurrentSegment(samples = 30) {
    let bestT = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const point = this.getPointOnSegment(t);
      const distance = Math.hypot(point.x - this.x, point.y - this.y);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestT = t;
      }
    }

    return bestT;
  }

  syncSegmentGeometry(graph, options = {}) {
    if (!this.currentNode || !this.targetNode) return;
    const oldSegmentType = this.segmentType;

    const { edgeKey, pathType, curveStrength, edge } = this.getEdgeConfig(
      graph,
      this.currentNode,
      this.targetNode,
    );
    const previousEdgeKey = this.activeEdgeKey;
    this.activeEdge = edge ?? null;

    if (previousEdgeKey !== edgeKey) {
      this.activeSegmentDirection = null;
    }

    const liveEndpoints = this.getLiveSegmentEndpoints();
    if (liveEndpoints) {
      this.currentNode = liveEndpoints.start;
      this.targetNode = liveEndpoints.end;
    }

    this.activeEdgeKey = edgeKey;
    this.segmentType = pathType === "curve" ? "curve" : "line";
    this.segmentCurveStrength = curveStrength;
    this.segmentLength = this.estimateSegmentLength();

    if (options.preserveProgress) {
      return;
    }

    // Play a turn sound when entering a curved segment (only when not preserving progress)
    // Map tile curve types to sounds when possible: type 0 -> turnSound, type 1 -> turnSoundReverse
    try {
      // Consider it an entering-curve event when the edge changed and the new segment is a curve.
      const enteringCurve =
        previousEdgeKey !== edgeKey && this.segmentType === "curve";
      if (enteringCurve) {
        if (edge && edge.type !== undefined && edge.type !== null) {
          if (edge.type === 0) {
            this.turnSound?.playSound();
          } else if (edge.type === 1) {
            this.turnSoundReverse?.playSound();
          } else {
            // Fallback: use curveStrength sign
            if (this.segmentCurveStrength < 0) this.turnSound?.playSound();
            else this.turnSoundReverse?.playSound();
          }
        } else {
          if (this.segmentCurveStrength < 0) this.turnSound?.playSound();
          else this.turnSoundReverse?.playSound();
        }
      }
    } catch (e) {
      // ignore sound errors
    }

    const closestT = this.getClosestTOnCurrentSegment();

    if (previousEdgeKey === this.activeEdgeKey) {
      this.segmentT = Math.max(this.segmentT, closestT);
    } else {
      this.segmentT = closestT;
    }
  }

  findNextNodeFromCurrent(graph) {
    if (!this.currentNode || !graph?.nodeByKey) return null;

    const currentGraphNode = graph.nodeByKey.get(this.currentNode.key);
    if (!currentGraphNode) return null;

    const previousKey = this.previousNode?.key ?? null;
    const candidates = [...currentGraphNode.neighbors]
      .map((key) => graph.nodeByKey.get(key))
      .filter(Boolean)
      .filter((node) => node.key !== previousKey);

    if (candidates.length === 0) return null;

    if (this.targetNode) {
      const preserved = candidates.find(
        (node) => node.key === this.targetNode.key,
      );
      if (preserved) return preserved;
    }

    return candidates[0];
  }

  getCurrentGraphNode() {
    if (!this.currentNode || !this.lastGraph?.nodeByKey) return null;

    return this.lastGraph.nodeByKey.get(this.currentNode.key) ?? null;
  }

  isNodeBlocked(node) {
    if (!node?.tiles?.size) return false;

    return [...node.tiles].some((tile) => tile.isRotating);
  }

  findPathContainingNode(openPaths = [], key) {
    if (!key) return null;

    return (
      openPaths.find((path) =>
        path?.orderedNodes?.some((node) => node.key === key),
      ) ?? null
    );
  }

  normalizePath(path) {
    if (path && Array.isArray(path.orderedNodes)) {
      return path;
    }

    if (path && Array.isArray(path.nodes)) {
      return path;
    }

    if (Array.isArray(path)) {
      return this.buildGraphFromPoints(path);
    }

    return { nodes: [], startNode: null, endNode: null };
  }

  findBestPath(openPaths = []) {
    let bestPath = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    openPaths.forEach((path) => {
      if (!path?.orderedNodes?.length) return;

      const distance = this.getPathDistance(path.orderedNodes);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestPath = path;
      }
    });

    return bestPath;
  }

  getPathDistance(nodes = []) {
    if (nodes.length === 0) return Number.POSITIVE_INFINITY;

    return nodes.reduce((bestDistance, node) => {
      const distance = Math.hypot(node.x - this.x, node.y - this.y);
      return Math.min(bestDistance, distance);
    }, Number.POSITIVE_INFINITY);
  }

  findClosestSegmentIndex(nodes = []) {
    if (nodes.length < 2) return 0;

    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let index = 0; index < nodes.length - 1; index += 1) {
      const start = nodes[index];
      const end = nodes[index + 1];
      const distance = this.getDistanceToSegment(start, end);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }

    return bestIndex;
  }

  getDistanceToSegment(start, end) {
    const segmentX = end.x - start.x;
    const segmentY = end.y - start.y;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY || 1;
    const projection =
      ((this.x - start.x) * segmentX + (this.y - start.y) * segmentY) /
      lengthSquared;
    const t = Math.max(0, Math.min(1, projection));
    const closestX = start.x + segmentX * t;
    const closestY = start.y + segmentY * t;

    return Math.hypot(this.x - closestX, this.y - closestY);
  }

  buildGraphFromPoints(points = []) {
    const nodeByKey = new Map();

    points.forEach((point, index) => {
      const key = this.getKey(point.x, point.y);
      if (!nodeByKey.has(key)) {
        nodeByKey.set(key, {
          key,
          x: point.x,
          y: point.y,
          neighbors: new Set(),
        });
      }

      const node = nodeByKey.get(key);
      if (index > 0) {
        const previousPoint = points[index - 1];
        const previousKey = this.getKey(previousPoint.x, previousPoint.y);
        const previousNode = nodeByKey.get(previousKey);
        this.connectNodes(previousNode, node);
      }
    });

    const nodes = [...nodeByKey.values()];
    const endpoints = nodes.filter((node) => node.neighbors.size === 1);
    const startNode = endpoints[0] ?? nodes[0] ?? null;
    const endNode = endpoints[1] ?? startNode;

    return {
      nodes,
      startNode,
      endNode,
    };
  }

  connectNodes(nodeA, nodeB) {
    if (!nodeA || !nodeB || nodeA.key === nodeB.key) return;

    nodeA.neighbors.add(nodeB.key);
    nodeB.neighbors.add(nodeA.key);
  }

  findStartNode(nodes = []) {
    return nodes.find((node) => node.neighbors.size === 1) ?? nodes[0] ?? null;
  }

  getKey(x, y) {
    return `${x.toFixed(2)}:${y.toFixed(2)}`;
  }

  moveTowardTarget() {
    if (!this.currentNode || !this.targetNode || !this.isAlive) return false;

    if (this.isWaiting) {
      if (
        this.isNodeBlocked(this.currentNode) ||
        this.isNodeBlocked(this.targetNode)
      ) {
        return false;
      }

      this.isWaiting = false;
      // Reset segment direction when resuming after being stuck from tile rotation
      // so it gets recalculated based on the current geometry
      this.activeSegmentDirection = null;

      // Target node needs to be resolved now that rotation has finished and the graph gives new paths
      this.targetNode = this.findNextNodeFromCurrent(this.lastGraph ?? {});
      this.syncSegmentGeometry(this.lastGraph);

      return true;
    }

    if (this.segmentLength <= 0 || Number.isNaN(this.segmentLength)) {
      this.syncSegmentGeometry(this.lastGraph);
    }

    const step = this.speed / Math.max(this.segmentLength, 0.0001);
    this.segmentT = Math.min(1, this.segmentT + step);
    const point = this.getPointOnSegment(this.segmentT);
    this.x = point.x;
    this.y = point.y;
    this.recordTrailPoint(this.x, this.y);

    if (this.segmentT >= 1) {
      // If the tile is still rotating, keep particle locked to the rotating endpoint
      if (this.activeEdge?.tile?.isRotating) {
        const liveEndpoints = this.getLiveSegmentEndpoints();
        if (liveEndpoints) {
          this.x = liveEndpoints.end.x;
          this.y = liveEndpoints.end.y;
          return true;
        }
      }

      // If the tile just stopped rotating, force a fresh direction calculation for the next segment
      if (this.wasEdgeTileRotating) {
        this.activeSegmentDirection = null;
      }

      this.x = this.targetNode.x;
      this.y = this.targetNode.y;
      this.recordTrailPoint(this.x, this.y);

      // Capture the specific tile this particle just crossed (deterministic):
      // prefer the active edge's tile, otherwise find a tile shared by the
      // current segment endpoints (currentNode -> targetNode).
      let crossedTile = this.activeEdge?.tile ?? null;
      if (!crossedTile && this.currentNode && this.targetNode) {
        const aTiles = this.currentNode.tiles ?? new Set();
        const bTiles = this.targetNode.tiles ?? new Set();
        for (const t of aTiles) {
          if (bTiles.has(t)) {
            crossedTile = t;
            break;
          }
        }
      }

      this.previousNode = this.currentNode;
      this.currentNode = this.targetNode;
      this.segmentT = 0;

      // Only behavior index 0 should trigger tile turns, and pass the
      // captured tile so rotation is deterministic (no random selection).
      if (this.index === 0 && crossedTile) {
        try {
          this.turnTileAfterPassing(crossedTile);
        } catch (e) {
          // ignore errors from optional tile rotation
        }
      }

      this.activeEdgeKey = null;
      this.activeSegmentDirection = null;
      this.wasEdgeTileRotating = false;

      if (this.isNodeBlocked(this.currentNode)) {
        this.isWaiting = true;
        return false;
      }

      const nextNode = this.findNextNodeFromCurrent(this.lastGraph ?? {});

      if (!nextNode) {
        const currentGraphNode = this.getCurrentGraphNode();
        if (currentGraphNode?.isBoundary) {
          // Derive direction from the last two trail points so the extrapolation
          // follows the actual curve tangent instead of the straight node-to-node line.
          let dx, dy;
          if (this.trail.length >= 2) {
            const tail = this.trail[this.trail.length - 1];
            const prev = this.trail[this.trail.length - 2];
            dx = tail.x - prev.x;
            dy = tail.y - prev.y;
          } else {
            dx =
              this.currentNode.x - (this.previousNode?.x ?? this.currentNode.x);
            dy =
              this.currentNode.y - (this.previousNode?.y ?? this.currentNode.y);
          }
          const len = Math.hypot(dx, dy) || 1;
          this.dyingVx = (dx / len) * this.speed;
          this.dyingVy = (dy / len) * this.speed;
          this.isDying = true;
          this.isAlive = false;
          if (typeof this.onComplete === "function") {
            this.onComplete(this);
          }
          return false;
        }

        if ((currentGraphNode?.neighbors?.size ?? 0) > 0) {
          this.isWaiting = true;
          this.targetNode = null;
          return false;
        }

        this.isWaiting = true;
        this.targetNode = null;
        return false;
      }

      this.targetNode = nextNode;
      this.currentIndex = Math.max(
        0,
        this.nodes.findIndex((node) => node.key === this.currentNode?.key),
      );
      this.syncSegmentGeometry(this.lastGraph);
      return true;
    }

    return true;
  }

  draw() {
    if (this.trail.length > 1) {
      this.ctx.save();
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";
      const startIndex = Math.max(1, this.trail.length - 6);

      for (let index = startIndex; index < this.trail.length; index += 1) {
        const start = this.trail[index - 1];
        const end = this.trail[index];
        const alpha =
          (index - startIndex + 1) / (this.trail.length - startIndex + 1);

        this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.4})`;
        this.ctx.lineWidth = Math.max(1.25, this.size * (0.12 + alpha * 0.12));
        this.ctx.beginPath();
        this.ctx.moveTo(start.x, start.y);
        this.ctx.lineTo(end.x, end.y);
        this.ctx.stroke();
      }
      this.ctx.restore();
    }

    this.ctx.save();
    this.ctx.fillStyle = this.color;
    this.ctx.strokeStyle = this.color;
    this.ctx.lineWidth = 1;
    this.ctx.shadowColor = this.color;
    this.ctx.shadowBlur = 10;
    this.ctx.beginPath();
    this.ctx.arc(this.x, this.y, this.size / 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.closePath();
    this.ctx.restore();
  }
  drawOnOverlay() {
    // Draw the overlay based on the connection-point type, not the path styling.
    if (this.activeEdge?.type === 2) {
      this.draw();
    }
  }

  drawTrailUnderlay() {
    if (this.trail.length <= 1) return;

    this.ctx.save();
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = this.color;

    const startIndex = Math.max(
      1,
      this.trail.length - this.trailVisibleSegments,
    );
    const trailWidth = this.size;

    // Draw only segments that are under the overlay
    for (let index = startIndex; index < this.trail.length; index += 1) {
      const start = this.trail[index - 1];
      const end = this.trail[index];

      // Only draw if end point is underlay
      if (end.isUnderlay) {
        const alpha =
          (index - startIndex + 1) / (this.trail.length - startIndex + 1);

        this.ctx.globalAlpha = Math.min(0.75, 0.08 + alpha * 0.6);
        this.ctx.lineWidth = trailWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(start.x, start.y);
        this.ctx.lineTo(end.x, end.y);
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  }

  drawTrailOverlay() {
    if (this.trail.length <= 1) return;

    this.ctx.save();
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = this.color;

    const startIndex = Math.max(
      1,
      this.trail.length - this.trailVisibleSegments,
    );
    const trailWidth = this.size;

    // Draw only segments that are over the overlay
    for (let index = startIndex; index < this.trail.length; index += 1) {
      const start = this.trail[index - 1];
      const end = this.trail[index];

      // Only draw if end point is overlay (not underlay)
      if (!end.isUnderlay) {
        const alpha =
          (index - startIndex + 1) / (this.trail.length - startIndex + 1);

        this.ctx.globalAlpha = Math.min(0.75, 0.08 + alpha * 0.6);
        this.ctx.lineWidth = trailWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(start.x, start.y);
        this.ctx.lineTo(end.x, end.y);
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  }

  drawTrail() {
    // Legacy method - kept for compatibility, draws both underlay and overlay
    this.drawTrailUnderlay();
    this.drawTrailOverlay();
  }

  drawHead() {
    this.ctx.save();
    this.ctx.fillStyle = this.color;
    this.ctx.strokeStyle = this.color;
    this.ctx.lineWidth = 1;
    // this.ctx.shadowColor = this.color;
    // this.ctx.shadowBlur = 10;
    this.ctx.beginPath();
    this.ctx.arc(this.x, this.y, this.size / 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.closePath();
    this.ctx.restore();
  }

  update() {
    if (this.isDying) {
      // Extrapolate position in the last known direction so the trail slides
      // off the screen rather than vanishing instantly.
      this.x += this.dyingVx;
      this.y += this.dyingVy;
      this.recordTrailPoint(this.x, this.y);
      this.dyingFrames += 1;
      // Keep alive until the visible trail window has fully cycled through
      // to the off-screen extrapolated points.
      return this.dyingFrames <= this.trailVisibleSegments;
    }

    if (!this.isAlive) return false;

    this.moveTowardTarget();
    // isDying may have just been set inside moveTowardTarget; if so keep alive
    return this.isAlive || this.isDying;
  }
  getMouseDistance(mouseX, mouseY) {
    return Math.hypot(this.x - mouseX, this.y - mouseY);
  }

  setBehavior(index) {
    this.index = index;
    switch (this.index) {
      case 0:
        // this.color = "rgba(255, 0, 0, 0.5)";
        this.turnTileAfterPassing();
        break;
      case 1:
        // this.color = "rgba(0, 255, 0, 0.5)";
        this.size *= 1.5;
        this.speed *= 0.5;
        break;
      case 2:
        // this.color = "rgb(255, 255, 255)";
        this.size *= 0.75;
        this.speed *= Math.random() < 0.5 ? 1.25 : 2.0;
        break;
      case 3:
        // this.color = "rgba(0, 255, 255, 0.5)";
        break;
      case 4:
        // this.color = "rgba(255, 255, 0, 0.5)";
        this.trailLength = 100;
        this.trailVisibleSegments = this.trailLength * 0.5; // Show only the most recent half of the trail
        break;
      case 5:
        // this.color = "rgba(255, 0, 255, 0.5)";
        this.speed *= 0.7;
        this.size *= 1.25;
        this.trailLength = 230;
        this.trailVisibleSegments = this.trailLength * 0.5; // Show the entire trail (which is very short)
        break;
      default:
        return;
      // this.color = "rgba(255, 255, 255, 0.5)";
    }
  }
  turnTileAfterPassing(tileOverride) {
    // Use the supplied tile if provided (deterministic), otherwise fall back
    // to the shared/active tile resolution logic.
    let tile = tileOverride ?? null;

    if (!tile) {
      if (this.previousNode && this.currentNode) {
        const prevTiles = this.previousNode.tiles ?? new Set();
        const currTiles = this.currentNode.tiles ?? new Set();
        for (const t of prevTiles) {
          if (currTiles.has(t)) {
            tile = t;
            break;
          }
        }
      }
    }

    // Fallbacks: active edge's tile, then previous node, then current node
    if (!tile) tile = this.activeEdge?.tile ?? null;
    if (!tile) {
      if (this.previousNode?.tiles?.size)
        tile = [...this.previousNode.tiles][0];
      else if (this.currentNode?.tiles?.size)
        tile = [...this.currentNode.tiles][0];
    }

    if (!tile) return;
    if (tile.isRotating) return;

    // Decide rotation type: prefer edge type if available, otherwise randomize.
    const type =
      this.activeEdge &&
      this.activeEdge.type !== undefined &&
      this.activeEdge.type !== null
        ? this.activeEdge.type
        : Math.random() < 0.5
          ? 0
          : 1;

    // Random chance to rotate now; otherwise skip. This makes rotations feel sporadic.
    const shouldRotate = Math.random() < 0.5;
    if (!shouldRotate) return;

    // Random delay before starting rotation so timing feels organic.
    const delayMs = 0;
    setTimeout(() => {
      if (!tile.isRotating) {
        try {
          tile.startRotation(type);
        } catch (e) {
          // ignore tile errors
        }
      }
    }, delayMs);
  }
}
