/* The converter: reads AAMA/ASTM DXF or Illustrator (.ai) files, cuts the notches in and
   writes the DXF LightBurn opens. Pure functions only, so the same code runs in the page and in a test. */
const OTL = (() => {
  const DEFAULTS = { notch: "t", v_width_mm: 3.0, t_width_mm: 5.0, depth_mm: 6.0, drill_mm: 1.5, marks: false, unfold: true };
  const CUT_LAYERS = new Set(["1", "11"]);
  const NOTCH_LAYERS = new Set(["4", "80", "81", "82", "83"]);
  const DRILL_LAYERS = new Set(["13"]);
  const MARK_LAYERS = new Set(["14", "8", "7", "6"]);
  const UNITS = { 0: 1.0, 1: 25.4, 2: 304.8, 4: 1.0, 5: 10.0, 6: 1000.0 };
  const RAD = Math.PI / 180;

  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  function pmod(a, b) {                       // (Python's float %)
    let r = a % b;
    if (r !== 0) { if ((b < 0) !== (r < 0)) r += b; } else r = b < 0 ? -0 : 0;
    return r;
  }
  function toFloat(v, def) {
    if (typeof v === "number") return v;
    if (v === null || v === undefined) return def;
    const s = String(v).trim().replace(/_/g, "");
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return Number(s);
    if (/^[+-]?(inf|infinity)$/i.test(s)) return s[0] === "-" ? -Infinity : Infinity;
    if (/^[+-]?nan$/i.test(s)) return NaN;
    return def;
  }

  // --- reading the DXF ---
  function pairs(text) {
    const clean = String(text ?? "").replace(/^\uFEFF/, "");
    const lines = clean.split(/\r\n|\n|\r/);
    while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    const out = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const c = lines[i].trim();
      if (c === "") continue;
      if (!/^[+-]?\d+$/.test(c)) throw new Error("this is not a text DXF (save it as DXF - AAMA or ASTM)");
      const code = parseInt(c, 10);
      const val = lines[i + 1].trim();
      out.push([code, val]);
      if (code === 0 && val === "EOF") break;
    }
    return out;
  }
  class Ent {
    constructor(kind) { this.kind = kind; this.codes = []; this.vertices = []; }
    get(code, def) { for (const [c, v] of this.codes) if (c === code) return v; return def; }
    num(code, def = 0.0) { return toFloat(this.get(code, def), def); }
    get layer() { return String(this.get(8, "0")).trim(); }
  }
  function entities(prs) {
    const header = {}, blocks = new Map(), ents = [];
    let section = null, cur = null, block = null, poly = null, vr = null, target = ents;
    for (const [code, val] of prs) {
      if (code === 0) {
        cur = new Ent(val);
        if (val === "SECTION" || val === "ENDSEC") section = null;
        else if (val === "BLOCK") { block = cur; block.items = []; target = block.items; }
        else if (val === "ENDBLK") {
          if (block !== null) blocks.set(block.get(2, ""), [[block.num(10), block.num(20)], block.items]);
          block = null; target = ents;
        }
        else if (val === "VERTEX" && poly !== null) poly.vertices.push(cur);
        else if (val === "SEQEND") poly = null;
        else if (section === "ENTITIES" || section === "BLOCKS") { target.push(cur); if (val === "POLYLINE") poly = cur; }
        continue;
      }
      if (cur === null) continue;
      if (cur.kind === "SECTION" && code === 2) { section = val; continue; }
      if (section === "HEADER") { if (code === 9) vr = val; else if (vr) header[vr] = val; continue; }
      cur.codes.push([code, val]);
    }
    return [header, blocks, ents];
  }

  // --- placing what blocks hold ---
  function compose(outer, inner) {
    const [a, b, c, d, e, f] = inner, [A, B, C, D, E, F] = outer;
    return [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  const apply = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  function turn(m, v) {
    const x = m[0] * v[0] + m[2] * v[1], y = m[1] * v[0] + m[3] * v[1];
    const n = Math.hypot(x, y) || 1.0;
    return [x / n, y / n];
  }
  function flat(blocks, ents, m = [1, 0, 0, 1, 0, 0], depth = 0, out = []) {
    for (const e of ents) {
      if (e.kind === "INSERT" && depth < 16) {
        const name = e.get(2, "");
        if (!blocks.has(name)) continue;
        const [[bx, by], items] = blocks.get(name);
        const sx = e.num(41, 1.0) || 1.0, sy = e.num(42, 1.0) || 1.0;
        const r = e.num(50, 0.0) * RAD, cs = Math.cos(r), sn = Math.sin(r);
        const ix = e.num(10), iy = e.num(20);
        let l = [cs * sx, sn * sx, -sn * sy, cs * sy, 0.0, 0.0];
        l = [l[0], l[1], l[2], l[3], ix - (l[0] * bx + l[2] * by), iy - (l[1] * bx + l[3] * by)];
        flat(blocks, items, compose(m, l), depth + 1, out);
      } else out.push([e, m]);
    }
    return out;
  }
  function bulgePts(p, q, b) {
    if (!Number.isFinite(b) || Math.abs(b) < 1e-9) return [];
    const th = 4 * Math.atan(b), c = dist(p, q);
    if (!Number.isFinite(c) || c < 1e-12) return [];
    const tn = Math.tan(th / 2);
    if (!Number.isFinite(tn) || Math.abs(tn) < 1e-9) return [];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    const nx = -(q[1] - p[1]) / c, ny = (q[0] - p[0]) / c;
    const h = c / 2 / tn;
    const cx = mx + nx * h, cy = my + ny * h;
    const a0 = Math.atan2(p[1] - cy, p[0] - cx), r = Math.hypot(p[0] - cx, p[1] - cy);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 1e-12) return [];
    const n = Math.min(256, Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 36))));
    const out = [];
    for (let k = 1; k < n; k++) out.push([cx + r * Math.cos(a0 + th * k / n), cy + r * Math.sin(a0 + th * k / n)]);
    return out;
  }
  function polyPts(e, m) {
    let pts = [], bul = [], closed;
    if (e.kind === "POLYLINE") {
      for (const v of e.vertices) {
        if (Math.trunc(v.num(70, 0)) & 16) continue;               // (a spline's frame point, not on the line)
        const vx = v.num(10, NaN), vy = v.num(20, NaN);
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
        pts.push([vx, vy]);
        const bv = v.num(42, 0.0);
        bul.push(Number.isFinite(bv) ? bv : 0.0);
      }
      closed = !!(Math.trunc(e.num(70, 0)) & 1);
    } else {
      const xs = [], ys = [], rawBul = [];
      let k = -1;
      for (const [c, v] of e.codes) {
        if (c === 10) { xs.push(toFloat(v, NaN)); rawBul.push(0.0); k += 1; }
        else if (c === 20) ys.push(toFloat(v, NaN));
        else if (c === 42 && k >= 0 && k < rawBul.length) {
          const bv = toFloat(v, 0.0);
          rawBul[k] = Number.isFinite(bv) ? bv : 0.0;
        }
      }
      const n = Math.min(xs.length, ys.length);
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue;
        pts.push([xs[i], ys[i]]);
        bul.push(rawBul[i] ?? 0.0);
      }
      closed = !!(Math.trunc(e.num(70, 0)) & 1);
    }
    if (pts.length > 2 && dist(pts[0], pts[pts.length - 1]) < 1e-9) { pts = pts.slice(0, -1); bul = bul.slice(0, -1); closed = true; }
    const full = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      full.push(pts[i]);
      if (i + 1 < n || closed) full.push(...bulgePts(pts[i], pts[(i + 1) % n], bul[i]));
    }
    return [full.map(p => apply(m, p)), closed];
  }

  // --- reading a CAD Illustrator export (.ai, Illustrator 3/5 PostScript text) ---
  // Its layers: CUT (each piece's cut line), SEW (its sew line), DRAW (grain and internal lines), all in PostScript
  // points (1/72 inch: 0.3528 mm; the "Area" each piece is labelled with is its sew line's area at that scale) with y up,
  // as the DXF. Each path names its piece (%AI3_Note). No notches, drill holes or mirror lines are written into it.
  const AI_CURVE_MM = 0.05;                                         // (a curve made lines: within 0.05 mm of it)
  const AI_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  function isAi(text) {                // (an Illustrator 3-8 file: PostScript text with Illustrator's comments)
    const head = String(text ?? "").replace(/^\uFEFF/, "").slice(0, 6000);
    return head.replace(/^\s+/, "").startsWith("%!PS-Adobe") && (head.includes("%AI5_") || head.includes("%AI3_") || head.includes("Adobe Illustrator"));
  }
  function aiBezier(p0, p1, p2, p3) {  // (as many even steps as keep each within AI_CURVE_MM of the curve)
    const ax = p0[0] - 2 * p1[0] + p2[0], ay = p0[1] - 2 * p1[1] + p2[1];
    const bx = p1[0] - 2 * p2[0] + p3[0], by = p1[1] - 2 * p2[1] + p3[1];
    const dd = Math.max(Math.sqrt(ax * ax + ay * ay), Math.sqrt(bx * bx + by * by));
    const n = Math.min(200, Math.max(1, Math.ceil(Math.sqrt(0.75 * dd / AI_CURVE_MM))));
    const out = [];
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
      out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
    }
    out.push(p3);
    return out;
  }
  function area(poly) {
    const n = poly.length; let a = 0.0;
    for (let i = 0; i < n; i++) a += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1];
    return Math.abs(a) / 2;
  }
  function readAi(text) {
    const pieces = [], marks = [], cutLines = [], pieceGrp = [], pieceLayer = [], markGrp = [];
    const names = [], groups = new Map(), areas = new Map(), sews = new Map();
    const layers = [], closedOps = ["s", "f", "F", "b", "B", "n"];
    let note = "", label = "", path = [], skip = 0;
    const grp = () => { if (!groups.has(note)) { groups.set(note, names.length); names.push(note); } return groups.get(note); };
    const inner = line => line.slice(line.indexOf("(") + 1, line.lastIndexOf(")")).trim();
    for (const raw of text.split(/\r\n|\n|\r/)) {
      const line = raw.trim();
      if (line.startsWith("%")) {
        if (["%%BeginProlog", "%%BeginSetup", "%%BeginResource", "%%BeginProcSet"].some(x => line.startsWith(x))) skip += 1;
        else if (["%%EndProlog", "%%EndSetup", "%%EndResource", "%%EndProcSet"].some(x => line.startsWith(x))) skip = Math.max(0, skip - 1);
        else if (line.startsWith("%AI3_Note:")) note = line.slice(10).trim();
        continue;
      }
      const tok = line ? line.split(/\s+/) : [];
      if (skip || !tok.length) continue;
      const op = tok[tok.length - 1];
      if (op === "Lb") layers.push("");
      else if (op === "LB") { if (layers.length) layers.pop(); }
      else if (op === "Ln" && line.includes("(") && line.includes(")")) { if (layers.length) layers[layers.length - 1] = inner(line); }
      else if (op === "Tx" && line.includes("(") && line.includes(")")) {
        const said = inner(line);
        if (said.startsWith("Piece Name:")) label = said.slice(11).trim();
        else if (said.startsWith("Area:") && label) {
          const v = said.slice(5).split("sq.m").join("").trim();
          if (AI_NUM.test(v)) areas.set(label, Number(v));
        }
      } else if (tok.slice(0, -1).every(t => AI_NUM.test(t))) {
        const v = tok.slice(0, -1).map(t => Number(t) * 25.4 / 72);
        const cur = path.length ? path[path.length - 1] : null;
        if (op === "m" && v.length === 2) path = [[v[0], v[1]]];
        else if ((op === "l" || op === "L") && v.length === 2 && cur !== null) path.push([v[0], v[1]]);
        else if ((op === "c" || op === "C") && v.length === 6 && cur !== null) path.push(...aiBezier(cur, [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]));
        else if ((op === "v" || op === "V") && v.length === 4 && cur !== null) path.push(...aiBezier(cur, cur, [v[0], v[1]], [v[2], v[3]]));
        else if ((op === "y" || op === "Y") && v.length === 4 && cur !== null) path.push(...aiBezier(cur, [v[0], v[1]], [v[2], v[3]], [v[2], v[3]]));
        else if (["S", "s", "F", "f", "B", "b", "N", "n"].includes(op) && !v.length) {
          let pts = [];
          for (const p of path) if (!pts.length || dist(p, pts[pts.length - 1]) > 1e-9) pts.push(p);
          let closed = closedOps.includes(op);
          if (pts.length > 2 && dist(pts[0], pts[pts.length - 1]) < 1e-6) { pts = pts.slice(0, -1); closed = true; }
          let layer = "";
          for (let i = layers.length - 1; i >= 0; i--) if (layers[i]) { layer = layers[i]; break; }
          layer = layer.toUpperCase();
          if (layer === "CUT") {
            if (closed && pts.length >= 3) { pieces.push(pts); pieceGrp.push(grp()); pieceLayer.push("1"); }
            else if (pts.length >= 2) cutLines.push(closed ? pts.concat(pts.slice(0, 1)) : pts);
          } else if (pts.length >= 2) {
            marks.push(closed ? pts.concat(pts.slice(0, 1)) : pts); markGrp.push(grp());
            if (layer === "SEW" && closed && pts.length >= 3) { if (!sews.has(note)) sews.set(note, []); sews.get(note).push(pts); }
          }
          path = [];
        }
      }
    }
    // (halves drawn on a fold, with no mirror line to unfold them by: their labelled area twice their sew line's)
    const halves = [];
    for (const n of pieceGrp) {
      const nm = names[n], short = nm.replace(/_\d+$/, "");
      if (areas.has(nm) && sews.has(nm) && !halves.includes(short)) {
        const a = Math.max(...sews.get(nm).map(p => area(p))) / 1e6;
        if (Math.abs(areas.get(nm) - 2 * a) < 0.05 * areas.get(nm)) halves.push(short);
      }
    }
    return { units: 4, k: 1.0, pieces, notches: [], drills: [], marks, pieceGrp, pieceLayer, drillGrp: [], markGrp, folds: new Map(),
             cut_lines: cutLines, ai: true, names, halves };
  }

  // --- the pattern ---
  function readPattern(text) {
    const clean = String(text ?? "").replace(/^\uFEFF/, "");
    if (isAi(clean)) return readAi(clean);
    if (clean.trimStart().startsWith("%PDF")) throw new Error("this .ai is a PDF (Illustrator 9 or later) - export it again as legacy .ai or DXF");
    const [header, blocks, ents] = entities(pairs(clean));
    const code = Math.trunc(toFloat(header["$INSUNITS"] || 0, 0));
    const k = UNITS[code] !== undefined ? UNITS[code] : 1.0;
    const pieces = [], notches = [], drills = [], marks = [];
    // (which top-level entity / piece each came from; a piece's mirror lines)
    const pieceGrp = [], pieceLayer = [], drillGrp = [], markGrp = [], folds = new Map();
    for (let g = 0; g < ents.length; g++) for (const [e, m] of flat(blocks, [ents[g]])) {
      const L = e.layer;
      if (CUT_LAYERS.has(L) && (e.kind === "POLYLINE" || e.kind === "LWPOLYLINE")) {
        const [pts, closed] = polyPts(e, m);
        if (closed && pts.length >= 3) { pieces.push(pts); pieceGrp.push(g); pieceLayer.push(L); }
        else if (pts.length >= 2) { marks.push(pts); markGrp.push(g); }
      } else if (CUT_LAYERS.has(L) && e.kind === "CIRCLE") {
        drills.push([apply(m, [e.num(10), e.num(20)]), e.num(40) * Math.hypot(m[0], m[1])]); drillGrp.push(g);
      } else if (NOTCH_LAYERS.has(L)) {
        if (e.kind === "POINT") {
          const z = e.num(30, 0.0) * k;
          let way = null;
          if (e.codes.some(([c]) => c === 50)) {
            const a = e.num(50) * RAD;
            way = turn(m, [Math.cos(a), Math.sin(a)]);
          }
          const wd = e.num(230, 0.0) * k;                          // (z = notch depth, 230 = notch width / T-bar)
          notches.push({ at: apply(m, [e.num(10), e.num(20)]), depth: (z > 0 && z <= 50) ? z : null, way,
                         width: (wd > 0 && wd <= 50 && Math.abs(wd - 1.0) > 1e-9) ? wd : null, grp: g });
        } else if (e.kind === "LINE") {
          notches.push({ line: [apply(m, [e.num(10), e.num(20)]), apply(m, [e.num(11), e.num(21)])], grp: g });
        }
      } else if (DRILL_LAYERS.has(L) && (e.kind === "POINT" || e.kind === "CIRCLE")) {
        drills.push([apply(m, [e.num(10), e.num(20)]), null]); drillGrp.push(g);
      } else if (MARK_LAYERS.has(L)) {
        if (e.kind === "POLYLINE" || e.kind === "LWPOLYLINE") {
          const [pts, closed] = polyPts(e, m);
          marks.push(closed ? pts.concat(pts.slice(0, 1)) : pts); markGrp.push(g);
        } else if (e.kind === "LINE") {
          const a = apply(m, [e.num(10), e.num(20)]), b = apply(m, [e.num(11), e.num(21)]);
          marks.push([a, b]); markGrp.push(g);
          if (L === "6" && dist(a, b) > 1e-9) { if (!folds.has(g)) folds.set(g, []); folds.get(g).push([a, b]); }
        }
      }
    }
    return { units: code, k, pieces, notches, drills, marks, pieceGrp, pieceLayer, drillGrp, markGrp, folds };
  }

  // --- a half piece drawn on a fold ---
  function reflect(a, b, p) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    const fx = a[0] + t * dx, fy = a[1] + t * dy;
    return [2 * fx - p[0], 2 * fy - p[1]];
  }
  function reflectDir(a, b, v) {
    const [dx, dy] = unit([b[0] - a[0], b[1] - a[1]]);
    const d = v[0] * dx + v[1] * dy;
    return [2 * d * dx - v[0], 2 * d * dy - v[1]];
  }
  function offLine(a, b, p) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / (Math.hypot(dx, dy) || 1e-18);
  }
  function unfoldPoly(poly, a, b, tol) {
    const n = poly.length;
    const on = poly.map(p => offLine(a, b, p) < tol);
    if (n < 3 || on.every(x => x)) return null;
    let j = null;
    for (let jj = 0; jj < n; jj++) if (on[jj] && on[(jj + 1) % n]) { j = jj; break; }
    if (j === null) return null;
    let s = j, e = (j + 1) % n;
    while (on[pmod(s - 1, n)] && pmod(s - 1, n) !== e) s = pmod(s - 1, n);
    while (on[(e + 1) % n] && (e + 1) % n !== s) e = (e + 1) % n;
    const chain = [poly[e]]; let i = e;
    while (i !== s) { i = (i + 1) % n; chain.push(poly[i]); }
    const back = chain.slice().reverse().map(p => reflect(a, b, p));
    return chain.concat(back.slice(1, -1));
  }
  function unfold(pat) {
    const tol = 0.02 / pat.k;
    const pieces = pat.pieces.slice(), used = new Map();
    pat.pieces.forEach((pts, n) => {
      const g = pat.pieceGrp[n];
      if (pat.pieceLayer[n] !== "1" || used.has(g)) return;
      for (const [a, b] of (pat.folds.get(g) || [])) {
        const full = unfoldPoly(pts, a, b, tol);
        if (full) { pieces[n] = full; used.set(g, [a, b]); break; }
      }
    });
    pat.pieces.forEach((pts, n) => {                            // (cut-outs inside a piece made whole)
      const g = pat.pieceGrp[n];
      if (pat.pieceLayer[n] === "1" || !used.has(g)) return;
      const [a, b] = used.get(g);
      const full = unfoldPoly(pts, a, b, tol);
      if (full) pieces[n] = full;
      else pieces.push(pts.slice().reverse().map(p => reflect(a, b, p)));
    });
    const notches = pat.notches.slice();
    for (const nt of pat.notches) {
      if (!used.has(nt.grp)) continue;
      const [a, b] = used.get(nt.grp);
      if (nt.line) {
        if (nt.line.every(p => offLine(a, b, p) < tol)) continue;
        notches.push({ line: nt.line.map(p => reflect(a, b, p)), grp: null });
      } else {
        if (offLine(a, b, nt.at) < tol) continue;               // (on the fold: one notch, not two)
        notches.push(Object.assign({}, nt, { at: reflect(a, b, nt.at), way: nt.way != null ? reflectDir(a, b, nt.way) : null, grp: null }));
      }
    }
    const drills = pat.drills.slice();
    pat.drills.forEach(([c, r], n) => {
      const g = pat.drillGrp[n];
      if (used.has(g) && offLine(used.get(g)[0], used.get(g)[1], c) >= tol) drills.push([reflect(used.get(g)[0], used.get(g)[1], c), r]);
    });
    const marks = pat.marks.slice();
    pat.marks.forEach((pts, n) => {
      const g = pat.markGrp[n];
      if (!used.has(g)) return;
      const [a, b] = used.get(g);
      if (pts.every(p => offLine(a, b, p) < tol)) return;       // (the fold line itself, or a line along it)
      if (pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-9) {
        const full = unfoldPoly(pts.slice(0, -1), a, b, tol);
        if (full) { marks[n] = full.concat(full.slice(0, 1)); return; }
      }
      marks.push(pts.slice().reverse().map(p => reflect(a, b, p)));
    });
    return Object.assign({}, pat, { pieces, notches, drills, marks, unfolded: used.size });
  }
  function inside(poly, p) {
    const [x, y] = p; let c = false; const n = poly.length;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n];
      if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) * (x2 - x1) / (y2 - y1)) c = !c;
    }
    return c;
  }
  function foot(a, b, q) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L2 = (dx * dx + dy * dy) || 1e-18;
    const t = Math.max(0.0, Math.min(1.0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2));
    const f = [a[0] + t * dx, a[1] + t * dy];
    return [t, f, dist(f, q)];
  }
  function unit(v) {
    const n = Math.hypot(v[0], v[1]);
    return n > 1e-12 ? [v[0] / n, v[1] / n] : [0.0, 0.0];
  }
  function cmpTuple(A, B) {
    const a = [A[0], A[1][0], A[1][1], A[2][0], A[2][1]], b = [B[0], B[1][0], B[1][1], B[2][0], B[2][1]];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }
  function notched(poly, cs, half) {
    const n = poly.length;
    let cum = [0.0];
    for (let i = 0; i < n; i++) cum.push(cum[cum.length - 1] + dist(poly[i], poly[(i + 1) % n]));
    const P = cum[cum.length - 1];
    if (P <= 0) return poly.slice();
    let ev = [];
    for (const [i, t, f, way, depth] of cs) {
      const sp = cum[i] + t * (cum[i + 1] - cum[i]);
      ev.push([sp, f, [f[0] + way[0] * depth, f[1] + way[1] * depth]]);
    }
    // (start at a corner no V covers)
    const covered = x => half ? ev.some(([sp]) => Math.min(pmod(x - sp, P), pmod(sp - x, P)) < half - 1e-9) : false;
    let j = 0;
    for (let jj = 0; jj < n; jj++) if (!covered(cum[jj])) { j = jj; break; }
    poly = poly.slice(j).concat(poly.slice(0, j));
    const shift = cum[j];
    cum = [0.0];
    for (let i = 0; i < n; i++) cum.push(cum[cum.length - 1] + dist(poly[i], poly[(i + 1) % n]));
    ev = ev.map(([sp, f, tip]) => [pmod(sp - shift, P), f, tip]).sort(cmpTuple);
    const at = x => {
      x = Math.min(Math.max(x, 0.0), P);
      let idx = n - 1;
      for (let i = 0; i < n; i++) if (cum[i + 1] >= x) { idx = i; break; }
      const i = Math.max(0, Math.min(n - 1, idx));
      const seg = cum[i + 1] - cum[i];
      const u = seg > 1e-12 ? (x - cum[i]) / seg : 0.0;
      const a = poly[i], b = poly[(i + 1) % n];
      return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
    };
    const cuts = []; let lastEnd = -1.0;
    for (const [sp, f, tip] of ev) {
      if (half && sp - half > lastEnd + 1e-9 && sp + half < P) {
        cuts.push([sp - half, sp + half, [at(sp - half), tip, at(sp + half)]]);
        lastEnd = sp + half;
      } else {
        cuts.push([sp, sp, [f, tip, f]]);                            // (a slit: in and back out along itself)
        lastEnd = Math.max(lastEnd, sp);
      }
    }
    const out = []; let e = 0, skip = -1.0;
    for (let i = 0; i < n; i++) {
      while (e < cuts.length && cuts[e][0] <= cum[i] + 1e-9 && i > 0) {
        out.push(...cuts[e][2]); skip = Math.max(skip, cuts[e][1]); e += 1;
      }
      if (!(cum[i] < skip - 1e-9)) out.push(poly[i]);
    }
    while (e < cuts.length) { out.push(...cuts[e][2]); e += 1; }
    return out;
  }
  function convert(pat, s) {
    s = Object.assign({}, DEFAULTS, s || {});
    if (s.unfold !== false) pat = unfold(pat);
    const k = pat.k || 1.0, tol = 0.2 / k, pieces = pat.pieces;
    const cuts = pieces.map(() => []);
    const seen = []; let made = 0, twins = 0;
    for (const nt of pat.notches) {
      const q = nt.line ? nt.line[0] : nt.at;
      const ends = nt.line ? nt.line : [q];
      let best = null;
      pieces.forEach((poly, n) => {
        for (let i = 0; i < poly.length; i++) for (const e of ends) {
          const [t, f, d] = foot(poly[i], poly[(i + 1) % poly.length], e);
          if (best === null || d < best[0]) best = [d, n, i, t, f, e];
        }
      });
      if (best === null || best[0] > tol) { twins += 1; continue; }   // (the sew line's copy, or on no piece)
      const [, n, i, t, f, mouth] = best;
      if (seen.some(g => g.n === n && dist(f, g.f) < 0.05 / k)) continue; // (given twice on same piece: cut once)
      seen.push({ n, f });
      const poly = pieces[n], L = poly.length;
      const a = poly[i], b = poly[(i + 1) % L];
      const eps = 0.01 / k;
      const ins = v => inside(poly, [f[0] + v[0] * eps, f[1] + v[1] * eps]);
      let way, depth;
      if (nt.line) {
        const other = mouth === nt.line[0] ? nt.line[1] : nt.line[0];
        way = unit([other[0] - f[0], other[1] - f[1]]); depth = dist(other, f) * k;
        if (!ins(way)) { way = null; depth = null; }
      } else {
        way = nt.way; depth = nt.depth;
        if (way != null && !ins(way)) way = null;
      }
      if (way == null) {
        const [tx, ty] = unit([b[0] - a[0], b[1] - a[1]]);
        let cands = [[-ty, tx], [ty, -tx]];
        // (at a corner: halfway between its two sides)
        const atEnd = dist(f, b) < 1e-6 / k || t >= 1 - 1e-9;
        const atStart = dist(f, a) < 1e-6 / k || t <= 1e-9;
        if (atEnd || atStart) {
          const pPrev = atStart ? poly[pmod(i - 1, L)] : a;
          const pNext = atStart ? b : poly[(i + 2) % L];
          const corner = atStart ? a : b;
          const u = unit([pPrev[0] - corner[0], pPrev[1] - corner[1]]), w = unit([pNext[0] - corner[0], pNext[1] - corner[1]]);
          const bis = unit([u[0] + w[0], u[1] + w[1]]);
          if (!(bis[0] === 0 && bis[1] === 0)) cands = [bis, [-bis[0], -bis[1]], ...cands];
        }
        way = cands.find(c => ins(c)) || cands[0];
      }
      const safeDepth = Number.isFinite(depth) && depth > 0 ? depth : (Number(s.depth_mm) > 0 ? Number(s.depth_mm) : DEFAULTS.depth_mm);
      const safeWidth = Number.isFinite(nt.width) && nt.width > 0 ? nt.width : (Number(s.t_width_mm) > 0 ? Number(s.t_width_mm) : DEFAULTS.t_width_mm);
      depth = safeDepth / k;
      const width = safeWidth / k;
      cuts[n].push([i, t, f, way, depth, width]);
      made += 1;
    }
    const outPieces = [], lines = (pat.cut_lines || []).map(p => p.slice());   // (an Illustrator file's open CUT paths)
    const half = s.notch === "v" ? s.v_width_mm / 2 / k : 0.0;
    pieces.forEach((poly, idx) => {
      let cs = cuts[idx];
      if (s.notch === "t") {
        // a T: its stem cut in from the edge, its bar across the stem's end - each a line of its own; the outline left whole
        for (const [, , f, way, depth, width] of cs) {
          const tip = [f[0] + way[0] * depth, f[1] + way[1] * depth], h = width / 2;
          lines.push([f, tip]);
          lines.push([[tip[0] - way[1] * h, tip[1] + way[0] * h], [tip[0] + way[1] * h, tip[1] - way[0] * h]]);
        }
        cs = [];
      }
      const pts = notched(poly, cs, half);
      const clean = [];
      for (const p of pts) if (!clean.length || dist(p, clean[clean.length - 1]) > 1e-7) clean.push(p);
      if (clean.length > 1 && dist(clean[0], clean[clean.length - 1]) <= 1e-7) clean.pop();
      outPieces.push(clean);
    });
    const drills = pat.drills.map(([c, r]) => [c, (Number.isFinite(r) && r > 0) ? r : (Number(s.drill_mm) > 0 ? Number(s.drill_mm) : DEFAULTS.drill_mm) / 2 / k]);
    return { pieces: outPieces, lines, drills, marks: s.marks ? pat.marks : [], made, twins, unfolded: pat.unfolded || 0 };
  }

  // --- writing the DXF LightBurn opens ---
  function fmt(x) {
    if (!Number.isFinite(x)) x = 0;
    const s = x.toFixed(6);
    return (Object.is(x, -0) ? "-" : "") + s;
  }
  function writeDxf(res, units) {
    const L = [];
    const w = (c, v) => { L.push(String(c), String(v)); };
    w(0, "SECTION"); w(2, "HEADER"); w(9, "$ACADVER"); w(1, "AC1009"); w(9, "$INSUNITS"); w(70, units || 4); w(0, "ENDSEC");
    w(0, "SECTION"); w(2, "TABLES"); w(0, "TABLE"); w(2, "LAYER"); w(70, 2);
    for (const [name, colour] of [["CUT", 1], ["MARK", 5]]) { w(0, "LAYER"); w(2, name); w(70, 0); w(62, colour); w(6, "CONTINUOUS"); }
    w(0, "ENDTAB"); w(0, "ENDSEC");
    w(0, "SECTION"); w(2, "ENTITIES");
    const poly = (pts, layer, colour, closed) => {
      w(0, "POLYLINE"); w(8, layer); w(62, colour); w(66, 1); w(10, fmt(0)); w(20, fmt(0)); w(30, fmt(0)); w(70, closed ? 1 : 0);
      for (const [x, y] of pts) { w(0, "VERTEX"); w(8, layer); w(10, fmt(x)); w(20, fmt(y)); w(30, fmt(0)); }
      w(0, "SEQEND"); w(8, layer);
    };
    for (const pts of res.pieces) poly(pts, "CUT", 1, true);
    for (const pts of res.lines || []) poly(pts, "CUT", 1, false);
    for (const [[x, y], r] of res.drills) { w(0, "CIRCLE"); w(8, "CUT"); w(62, 1); w(10, fmt(x)); w(20, fmt(y)); w(30, fmt(0)); w(40, fmt(r)); }
    for (const pts of res.marks) poly(pts, "MARK", 5, false);
    w(0, "ENDSEC"); w(0, "EOF");
    return L.join("\r\n") + "\r\n";
  }
  function run(text, s) {
    const pat = readPattern(text);
    if (!pat.pieces.length && pat.ai) throw new Error("no closed cut line on a CUT layer in this Illustrator file");
    if (!pat.pieces.length) throw new Error("no piece's cut line in it (layer 1) - export it as DXF, AAMA or ASTM");
    const res = convert(pat, s);
    if (pat.ai) {
      const said = `${res.pieces.length} pieces` + (res.lines.length ? `, ${res.lines.length} cut lines` : "")
        + (res.marks.length ? `, ${res.marks.length} marked lines` : "")
        + " - Illustrator export: no notches (export DXF AAMA/ASTM for them)"
        + (pat.halves.length ? `; halves, not unfolded (no fold line in it): ${pat.halves.join(", ")}` : "");
      return { dxf: writeDxf(res, pat.units), said, res, pat };
    }
    const said =`${res.pieces.length} pieces` + (res.unfolded ? ` (${res.unfolded} unfolded)` : "") + `, ${res.made} notches cut`
      + (res.drills.length ? `, ${res.drills.length} drill holes` : "")
      + (res.marks.length ? `, ${res.marks.length} marked lines` : "")
      + (res.twins ? ` (${res.twins} sew-line notches left out)` : "");
    return { dxf: writeDxf(res, pat.units), said, res, pat };
  }
  const outName = name => String(name || "pattern").replace(/\.[^.\\/]*$/, "") + " - LightBurn.dxf";
  return { DEFAULTS, run, outName };
})();
export { OTL };
export default OTL;

export const SAMPLE = (() => {
    const L = [];
    const w = (...a) => { for (let i = 0; i < a.length; i += 2) L.push(String(a[i]), String(a[i + 1])); };
    const lw = (layer, pts) => { w(0, "LWPOLYLINE", 8, layer, 90, pts.length, 70, 1); for (const [x, y] of pts) w(10, x, 20, y); };
    const notch = (x, y, ang) => w(0, "POINT", 8, "4", 10, x, 20, y, 30, 7, 50, ang, 230, 5);
    w(0, "SECTION", 2, "ENTITIES");
    lw("1", [[0, 0], [220, 0], [220, 160], [170, 205], [50, 205], [0, 160]]);
    lw("14", [[10, 10], [210, 10], [210, 156], [166, 195], [54, 195], [10, 156]]);
    notch(110, 0, 90); notch(220, 80, 180); notch(0, 80, 0); notch(110, 205, 270);
    notch(110, 10, 90); notch(210, 80, 180);
    w(0, "POINT", 8, "13", 10, 110, 20, 105);
    w(0, "LINE", 8, "7", 10, 110, 20, 40, 11, 110, 21, 170);
    w(0, "ENDSEC", 0, "EOF");
    return L.join("\n");
  })();
