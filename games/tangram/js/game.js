const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const difficultySelect = document.getElementById("difficultySelect");
const levelSelect = document.getElementById("levelSelect");
const winBanner = document.getElementById("winBanner");

// Grid unit scale (1 unit in JSON = 42 pixels on canvas)
const UNIT = 42;
const SNAP_THRESHOLD = 18; // pixels

const PIECE_DEFS = {
    large_tri_1: { color: "#ef4444", pts: [[0, 0], [4, 0], [2, 2]] },
    large_tri_2: { color: "#3b82f6", pts: [[0, 0], [4, 0], [2, 2]] },
    medium_tri: { color: "#10b981", pts: [[0, 0], [2, 0], [2, 2]] },
    small_tri_1: { color: "#f59e0b", pts: [[0, 0], [2, 0], [1, 1]] },
    small_tri_2: { color: "#8b5cf6", pts: [[0, 0], [2, 0], [1, 1]] },
    square: { color: "#ec4899", pts: [[0, 0], [1, 1], [0, 2], [-1, 1]] },
    parallelogram: { color: "#06b6d4", pts: [[0, 0], [2, 0], [3, 1], [1, 1]] }
};

let allLevels = [];
let filteredLevels = [];
let currentLevel = null;
let targetScreenPoly = [];
let targetOrigin = { x: 0, y: 0 };

let pieces = [];
let selectedPiece = null;
let draggingPiece = null;
let dragOffset = { x: 0, y: 0 };
let showHint = false;

// Load JSON dataset
async function initGame() {
    try {
        const res = await fetch("tangram_levels.json");
        const data = await res.json();
        allLevels = data.levels || [];
        filterByDifficulty("easy");
    } catch (err) {
        console.error("JSON load error:", err);
        alert("tangram_levels.json load nahi ho paayi. Local server (Live Server) par run karein.");
    }
}

function filterByDifficulty(diff) {
    filteredLevels = allLevels.filter(l => l.difficulty === diff);
    levelSelect.innerHTML = "";
    filteredLevels.forEach((lvl, idx) => {
        const opt = document.createElement("option");
        opt.value = idx;
        opt.textContent = `Level ${idx + 1} (${lvl.id})`;
        levelSelect.appendChild(opt);
    });
    if (filteredLevels.length > 0) {
        loadLevel(0);
    }
}

function loadLevel(index) {
    currentLevel = filteredLevels[index];
    winBanner.classList.add("hidden");
    showHint = false;

    // Center target silhouette in upper area of canvas
    const rawPoly = currentLevel.target_polygon;
    const maxX = Math.max(...rawPoly.map(p => p[0]));
    const maxY = Math.max(...rawPoly.map(p => p[1]));

    targetOrigin = {
        x: Math.round((canvas.width - maxX * UNIT) / 2),
        y: Math.round((360 - maxY * UNIT) / 2) + 20
    };

    targetScreenPoly = rawPoly.map(([ux, uy]) => [
        targetOrigin.x + ux * UNIT,
        targetOrigin.y + uy * UNIT
    ]);

    // Spawn 7 pieces in the bottom tray
    const keys = Object.keys(PIECE_DEFS);
    pieces = keys.map((key, i) => ({
        name: key,
        color: PIECE_DEFS[key].color,
        basePts: PIECE_DEFS[key].pts,
        x: 90 + i * 100,
        y: 490,
        angle: 0,
        flip: false
    }));

    selectedPiece = pieces[0];
    draw();
}

function getWorldVertices(piece) {
    const rad = (piece.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    return piece.basePts.map(([bx, by]) => {
        const fx = piece.flip ? -bx : bx;
        const rx = (fx * cos - by * sin) * UNIT + piece.x;
        const ry = (fx * sin + by * cos) * UNIT + piece.y;
        return [rx, ry];
    });
}

function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-10) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function snapPiece(piece) {
    // Snap piece vertices to target silhouette vertices or other pieces' vertices
    const myVerts = getWorldVertices(piece);
    const snapTargets = [...targetScreenPoly];

    pieces.forEach(other => {
        if (other !== piece) {
            snapTargets.push(...getWorldVertices(other));
        }
    });

    let bestDist = SNAP_THRESHOLD;
    let shiftX = 0;
    let shiftY = 0;

    for (const [mx, my] of myVerts) {
        for (const [tx, ty] of snapTargets) {
            const dist = Math.hypot(tx - mx, ty - my);
            if (dist < bestDist) {
                bestDist = dist;
                shiftX = tx - mx;
                shiftY = ty - my;
            }
        }
    }

    piece.x += shiftX;
    piece.y += shiftY;
}

// function checkWin() {
// // Verify every piece's sample points lie inside target silhouette and don't overlap each other
// const allCentroids = [];

// for (const piece of pieces) {
//     const verts = getWorldVertices(piece);
//     const cx = verts.reduce((s, v) => s + v[0], 0) / verts.length;
//     const cy = verts.reduce((s, v) => s + v[1], 0) / verts.length;

//     // Check centroid and midpoints toward vertices are inside target silhouette
//     if (!pointInPolygon(cx, cy, targetScreenPoly)) return false;
//     for (const [vx, vy] of verts) {
//         const mx = (cx + vx) / 2;
//         const my = (cy + vy) / 2;
//         if (!pointInPolygon(mx, my, targetScreenPoly)) return false;
//     }

//     // Check against overlap with already checked pieces
//     for (const [ox, oy] of allCentroids) {
//         if (Math.hypot(cx - ox, cy - oy) < 12) return false;
//     }
//     allCentroids.push([cx, cy]);
// }

// winBanner.classList.remove("hidden");
// return true;
// }

// --- SAT (Separating Axis Theorem) for Convex Polygons ---
function getEdges(poly) {
    const edges = [];
    for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];
        edges.push([p2[0] - p1[0], p2[1] - p1[1]]);
    }
    return edges;
}

function projectPolygon(poly, axis) {
    let min = Infinity;
    let max = -Infinity;
    for (const [x, y] of poly) {
        const proj = x * axis[0] + y * axis[1];
        if (proj < min) min = proj;
        if (proj > max) max = proj;
    }
    return [min, max];
}

function polygonsOverlapSAT(polyA, polyB, tolerance = 2.0) {
    // Tolerance (in pixels) allows pieces to touch edge-to-edge after snapping
    const edges = [...getEdges(polyA), ...getEdges(polyB)];

    for (const [ex, ey] of edges) {
        const len = Math.hypot(ex, ey);
        if (len < 1e-6) continue;
        // Unit normal axis
        const axis = [-ey / len, ex / len];
        const [minA, maxA] = projectPolygon(polyA, axis);
        const [minB, maxB] = projectPolygon(polyB, axis);

        const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
        if (overlap <= tolerance) {
            // Separating axis found -> no significant overlap
            return false;
        }
    }
    return true; // Overlapping on all axes
}

function isPointInsideOrOnEdge(px, py, poly, edgeTol = 3.0) {
    if (pointInPolygon(px, py, poly)) return true;

    // Also allow points sitting directly on the outer silhouette boundary
    for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) continue;
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
        const projX = x1 + t * dx;
        const projY = y1 + t * dy;
        if (Math.hypot(px - projX, py - projY) <= edgeTol) {
            return true;
        }
    }
    return false;
}

function hasAnyPieceOverlap() {
    const polys = pieces.map(p => getWorldVertices(p));
    for (let i = 0; i < polys.length; i++) {
        for (let j = i + 1; j < polys.length; j++) {
            if (polygonsOverlapSAT(polys[i], polys[j], 2.5)) {
                return true;
            }
        }
    }
    return false;
}

function checkWin() {
    // 1. Reject immediately if any two pieces overlap each other
    if (hasAnyPieceOverlap()) {
        return false;
    }

    // 2. Verify every piece lies completely inside the target silhouette
    for (const piece of pieces) {
        const verts = getWorldVertices(piece);
        const cx = verts.reduce((s, v) => s + v[0], 0) / verts.length;
        const cy = verts.reduce((s, v) => s + v[1], 0) / verts.length;

        if (!isPointInsideOrOnEdge(cx, cy, targetScreenPoly)) return false;

        for (const [vx, vy] of verts) {
            if (!isPointInsideOrOnEdge(vx, vy, targetScreenPoly)) return false;
            const midX = (cx + vx) / 2;
            const midY = (cy + vy) / 2;
            if (!isPointInsideOrOnEdge(midX, midY, targetScreenPoly)) return false;
        }
    }

    winBanner.classList.remove("hidden");
    return true;
}

function drawPolygon(pts, fillStyle, strokeStyle = "#0f172a", lineWidth = 2, dashed = false) {
    ctx.save();
    ctx.beginPath();
    if (dashed) ctx.setLineDash([6, 6]);
    pts.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw target silhouette
    drawPolygon(targetScreenPoly, "#0f172a", "#38bdf8", 3);

    // 2. Draw optional hint outlines from JSON solution
    if (showHint && currentLevel.solution) {
        currentLevel.solution.forEach(sol => {
            const hintPts = sol.vertices.map(([ux, uy]) => [
                targetOrigin.x + ux * UNIT,
                targetOrigin.y + uy * UNIT
            ]);
            drawPolygon(hintPts, null, "rgba(255,255,255,0.45)", 1.5, true);
        });
    }

    // 3. Draw tray divider
    ctx.strokeStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(20, 410);
    ctx.lineTo(canvas.width - 20, 410);
    ctx.stroke();

    // 4. Draw all 7 pieces
    pieces.forEach(piece => {
        const verts = getWorldVertices(piece);
        const isSelected = piece === selectedPiece;
        drawPolygon(
            verts,
            piece.color,
            isSelected ? "#ffffff" : "#0f172a",
            isSelected ? 3 : 1.5
        );
    });

    // Inside draw() -> pieces.forEach(...)
    const allWorldPolys = pieces.map(p => getWorldVertices(p));

    pieces.forEach((piece, idx) => {
        const verts = allWorldPolys[idx];
        const isSelected = piece === selectedPiece;
        const isOverlapping = allWorldPolys.some(
            (otherVerts, j) => idx !== j && polygonsOverlapSAT(verts, otherVerts, 2.5)
        );

        const strokeColor = isOverlapping
            ? "#ff0055"
            : isSelected
                ? "#ffffff"
                : "#0f172a";

        drawPolygon(verts, piece.color, strokeColor, isSelected || isOverlapping ? 3 : 1.5);
    });
}

// Pointer / Mouse / Touch Interaction
function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
}

canvas.addEventListener("pointerdown", e => {
    const pos = getPointerPos(e);
    for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        if (pointInPolygon(pos.x, pos.y, getWorldVertices(p))) {
            selectedPiece = p;
            draggingPiece = p;
            dragOffset = { x: pos.x - p.x, y: pos.y - p.y };
            // Bring clicked piece to front
            pieces.splice(i, 1);
            pieces.push(p);
            draw();
            return;
        }
    }
});

canvas.addEventListener("pointermove", e => {
    if (!draggingPiece) return;
    const pos = getPointerPos(e);
    draggingPiece.x = pos.x - dragOffset.x;
    draggingPiece.y = pos.y - dragOffset.y;
    draw();
});

canvas.addEventListener("pointerup", () => {
    if (!draggingPiece) return;
    snapPiece(draggingPiece);
    draggingPiece = null;
    draw();
    checkWin();
});

// Toolbar Buttons
document.getElementById("rotateLeftBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    selectedPiece.angle = (selectedPiece.angle - 45 + 360) % 360;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("rotateRightBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    selectedPiece.angle = (selectedPiece.angle + 45) % 360;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("flipBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    selectedPiece.flip = !selectedPiece.flip;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("hintBtn").addEventListener("click", () => {
    showHint = !showHint;
    draw();
});

document.getElementById("resetBtn").addEventListener("click", () => {
    loadLevel(Number(levelSelect.value));
});

document.getElementById("nextLevelBtn").addEventListener("click", () => {
    const nextIdx = (Number(levelSelect.value) + 1) % filteredLevels.length;
    levelSelect.value = nextIdx;
    loadLevel(nextIdx);
});

difficultySelect.addEventListener("change", e => filterByDifficulty(e.target.value));
levelSelect.addEventListener("change", e => loadLevel(Number(e.target.value)));

initGame();