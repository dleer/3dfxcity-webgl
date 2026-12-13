// IndexedFaceSet -> triangle soup (pos3, normal3, uv2), plus helpers.
(function (G) {
  'use strict';

  function arr(v) { return v === undefined || v === null ? [] : (Array.isArray(v) ? v : [v]); }
  function num(v, d) { return typeof v === 'number' ? v : d; }

  // Ear clipping on a polygon given as 3D points (flat array) and index list; returns triangle index triples
  function triangulate(P, idx, nx, ny, nz) {
    const n = idx.length;
    if (n === 3) return [0, 1, 2];
    // project to 2D by dropping dominant axis
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    let u, v;
    if (ax >= ay && ax >= az) { u = 1; v = 2; } else if (ay >= az) { u = 2; v = 0; } else { u = 0; v = 1; }
    const sgn = ((ax >= ay && ax >= az) ? nx : (ay >= az ? ny : nz)) < 0 ? -1 : 1;
    const X = new Float64Array(n), Y = new Float64Array(n);
    for (let i = 0; i < n; i++) { X[i] = P[idx[i] * 3 + u]; Y[i] = P[idx[i] * 3 + v] * sgn; }
    // orientation of the projected polygon
    let area = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += X[i] * Y[j] - X[j] * Y[i]; }
    const ccw = area > 0;
    const rem = []; for (let i = 0; i < n; i++) rem.push(i);
    const out = [];
    let guard = 0;
    while (rem.length > 3 && guard++ < 10000) {
      let clipped = false;
      for (let k = 0; k < rem.length; k++) {
        const a = rem[(k + rem.length - 1) % rem.length], b = rem[k], c = rem[(k + 1) % rem.length];
        const cr = (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
        if ((ccw && cr <= 1e-12) || (!ccw && cr >= -1e-12)) continue;
        let inside = false;
        for (const q of rem) {
          if (q === a || q === b || q === c) continue;
          const d1 = (X[q] - X[b]) * (Y[a] - Y[b]) - (X[a] - X[b]) * (Y[q] - Y[b]);
          const d2 = (X[q] - X[c]) * (Y[b] - Y[c]) - (X[b] - X[c]) * (Y[q] - Y[c]);
          const d3 = (X[q] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[q] - Y[a]);
          if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) { inside = true; break; }
        }
        if (inside) continue;
        out.push(a, b, c);
        rem.splice(k, 1);
        clipped = true;
        break;
      }
      if (!clipped) { // degenerate: fall back to fan on remainder
        for (let k = 1; k + 1 < rem.length; k++) out.push(rem[0], rem[k], rem[k + 1]);
        return out;
      }
    }
    if (rem.length === 3) out.push(rem[0], rem[1], rem[2]);
    return out;
  }

  // Returns {pos, nrm, uv, count, bmin, bmax} or null
  function buildIFS(ifs) {
    const f = ifs.fields;
    const coordNode = f.coord;
    if (!coordNode || !coordNode.fields) return null;
    const P = arr(coordNode.fields.point);
    const ci = arr(f.coordIndex);
    if (!P.length || !ci.length) return null;
    const ccw = f.ccw !== false;
    const crease = num(f.creaseAngle, 0);
    const tcNode = f.texCoord;
    const TC = tcNode && tcNode.fields ? arr(tcNode.fields.point) : null;
    const tci = f.texCoordIndex ? arr(f.texCoordIndex) : null;
    const nNode = f.normal;
    const NR = nNode && nNode.fields ? arr(nNode.fields.vector) : null;
    const nIdx = f.normalIndex ? arr(f.normalIndex) : null;
    const nPerVertex = f.normalPerVertex !== false;

    const colNode = f.color;
    const CL = colNode && colNode.fields ? arr(colNode.fields.color) : null; // per-face or per-vertex colours
    const cIdx = f.colorIndex && arr(f.colorIndex).length ? arr(f.colorIndex) : null;
    const cPerVertex = f.colorPerVertex !== false;

    // split into faces: arrays of corner positions inside ci
    const faces = [];
    let start = 0;
    for (let i = 0; i <= ci.length; i++) {
      if (i === ci.length || ci[i] < 0) {
        if (i - start >= 3) faces.push([start, i - start]);
        start = i + 1;
      }
    }
    const nf = faces.length;
    // face normals (Newell)
    const FN = new Float32Array(nf * 3);
    for (let fi = 0; fi < nf; fi++) {
      const s = faces[fi][0], c = faces[fi][1];
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < c; k++) {
        const a = ci[s + k] * 3, b = ci[s + (k + 1) % c] * 3;
        const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2];
        x += (ay - by) * (az + bz); y += (az - bz) * (ax + bx); z += (ax - bx) * (ay + by);
      }
      const l = Math.hypot(x, y, z) || 1;
      FN[fi * 3] = x / l; FN[fi * 3 + 1] = y / l; FN[fi * 3 + 2] = z / l;
    }
    // smoothing support
    let head = null, nextF = null;
    if (!NR && crease > 0) {
      head = new Int32Array(P.length / 3).fill(-1);
      nextF = new Int32Array(ci.length).fill(-1); // linked list over corners
      for (let fi = 0; fi < nf; fi++) {
        const s = faces[fi][0], c = faces[fi][1];
        for (let k = 0; k < c; k++) { const v = ci[s + k]; nextF[s + k] = head[v]; head[v] = s + k; }
      }
    }
    const cornerFace = crease > 0 && head ? new Int32Array(ci.length) : null;
    if (cornerFace) for (let fi = 0; fi < nf; fi++) { const s = faces[fi][0], c = faces[fi][1]; for (let k = 0; k < c; k++) cornerFace[s + k] = fi; }
    const cosCrease = Math.cos(crease);

    let tris = 0;
    for (const fc of faces) tris += fc[1] - 2;
    const pos = new Float32Array(tris * 9), nrm = new Float32Array(tris * 9), uv = new Float32Array(tris * 6);
    const col = CL ? new Float32Array(tris * 9) : null;
    let o = 0, ou = 0;
    const bmin = [1e30, 1e30, 1e30], bmax = [-1e30, -1e30, -1e30];

    for (let fi = 0; fi < nf; fi++) {
      const s = faces[fi][0], c = faces[fi][1];
      const idx = ci.slice(s, s + c);
      const fnx = FN[fi * 3], fny = FN[fi * 3 + 1], fnz = FN[fi * 3 + 2];
      const tri = triangulate(P, idx, fnx, fny, fnz);
      for (let t = 0; t < tri.length; t += 3) {
        const order = ccw ? [0, 1, 2] : [0, 2, 1];
        for (let q = 0; q < 3; q++) {
          const corner = tri[t + order[q]];
          const vi = idx[corner];
          const px = P[vi * 3], py = P[vi * 3 + 1], pz = P[vi * 3 + 2];
          pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz;
          if (px < bmin[0]) bmin[0] = px; if (py < bmin[1]) bmin[1] = py; if (pz < bmin[2]) bmin[2] = pz;
          if (px > bmax[0]) bmax[0] = px; if (py > bmax[1]) bmax[1] = py; if (pz > bmax[2]) bmax[2] = pz;
          // normal
          let nx, ny, nz;
          if (NR) {
            let ni;
            if (nPerVertex) ni = nIdx ? nIdx[s + corner] : ci[s + corner]; else ni = nIdx ? nIdx[fi] : fi;
            nx = NR[ni * 3]; ny = NR[ni * 3 + 1]; nz = NR[ni * 3 + 2];
            if (nx === undefined) { nx = fnx; ny = fny; nz = fnz; }
          } else if (cornerFace) {
            nx = 0; ny = 0; nz = 0;
            for (let cc = head[vi]; cc >= 0; cc = nextF[cc]) {
              const gf = cornerFace[cc];
              const gx = FN[gf * 3], gy = FN[gf * 3 + 1], gz = FN[gf * 3 + 2];
              if (gf === fi || gx * fnx + gy * fny + gz * fnz >= cosCrease) { nx += gx; ny += gy; nz += gz; }
            }
            const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          } else { nx = fnx; ny = fny; nz = fnz; }
          if (!ccw && !NR) { nx = -nx; ny = -ny; nz = -nz; }
          nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = nz;
          if (col) {
            let k = cPerVertex ? (cIdx ? cIdx[s + corner] : ci[s + corner]) : (cIdx ? cIdx[fi] : fi);
            if (CL[k * 3] === undefined) k = 0;
            col[o] = CL[k * 3]; col[o + 1] = CL[k * 3 + 1]; col[o + 2] = CL[k * 3 + 2];
          }
          o += 3;
          if (TC) {
            const ti = tci ? tci[s + corner] : ci[s + corner];
            uv[ou] = TC[ti * 2] || 0; uv[ou + 1] = TC[ti * 2 + 1] || 0;
          }
          ou += 2;
        }
      }
    }
    return { pos: pos.subarray(0, o), nrm: nrm.subarray(0, o), uv: uv.subarray(0, ou), col: col && col.subarray(0, o), count: o / 3, bmin, bmax, solid: f.solid !== false };
  }

  G.Geom = { buildIFS };
})(window);
