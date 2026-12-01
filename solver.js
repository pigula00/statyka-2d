/*
 * Solver statyki płaskich układów prętowych – metoda przemieszczeń (MES).
 * Elementy: pręt ramy (belka Eulera-Bernoulliego z siłą osiową), pręt kratownicy
 * (przeguby na obu końcach), przeguby na końcach prętów (kondensacja statyczna).
 * Jednostki: m, kN, kNm. E [GPa], A [cm²], I [cm⁴].
 * Konwencja: oś Y globalna w górę. Lokalna oś x od węzła początkowego do końcowego,
 * lokalna oś y obrócona o +90°.
 * Siły przekrojowe: N > 0 – rozciąganie, T > 0 – obraca element zgodnie z ruchem wskazówek
 * zegara, M > 0 – rozciąga włókna po stronie lokalnej osi -y ("spody").
 */
(function (root) {
  'use strict';

  const UNIT = { E: 1e6, A: 1e-4, I: 1e-8 }; // GPa→kN/m², cm²→m², cm⁴→m⁴

  const SUPPORT_DOFS = {
    none: [0, 0, 0],
    fixed: [1, 1, 1],
    pin: [1, 1, 0],
    rollerX: [0, 1, 0],
    rollerY: [1, 0, 0],
    sliderX: [0, 1, 1],
    sliderY: [1, 0, 1],
  };

  const GP = [
    [-0.8611363115940526, 0.3478548451374538],
    [-0.3399810435848563, 0.6521451548625461],
    [0.3399810435848563, 0.6521451548625461],
    [0.8611363115940526, 0.3478548451374538],
  ];

  const DOF_NAMES = ['przesuw X', 'przesuw Y', 'obrót'];

  function num(v, def) {
    const x = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(x) ? x : def === undefined ? 0 : def;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function hermite(s, L) {
    const s2 = s * s, s3 = s2 * s;
    return [1 - 3 * s2 + 2 * s3, L * (s - 2 * s2 + s3), 3 * s2 - 2 * s3, L * (-s2 + s3)];
  }

  function zeros(n, m) { return Array.from({ length: n }, () => new Array(m).fill(0)); }

  function localStiffness(EA, EI, L) {
    const k = zeros(6, 6);
    const a = EA / L, b = 12 * EI / (L * L * L), c = 6 * EI / (L * L), d = 4 * EI / L, e = 2 * EI / L;
    k[0][0] = a; k[0][3] = -a; k[3][0] = -a; k[3][3] = a;
    k[1][1] = b; k[1][2] = c; k[1][4] = -b; k[1][5] = c;
    k[2][1] = c; k[2][2] = d; k[2][4] = -c; k[2][5] = e;
    k[4][1] = -b; k[4][2] = -c; k[4][4] = b; k[4][5] = -c;
    k[5][1] = c; k[5][2] = e; k[5][4] = -c; k[5][5] = d;
    return k;
  }

  /** Obciążenia pręta przeliczone do układu lokalnego. */
  function elementLocalLoads(model, el, L, c, s) {
    const dist = [], pts = [], moms = [];
    for (const ld of model.elemLoads || []) {
      if (ld.elem !== el.id) continue;
      if (ld.kind === 'dist') {
        const x1 = clamp(num(ld.a, 0), 0, L);
        const x2 = ld.b === null || ld.b === undefined || ld.b === '' ? L : clamp(num(ld.b, L), 0, L);
        if (x2 - x1 < 1e-9) continue;
        const q1 = num(ld.q1, 0), q2 = num(ld.q2, q1);
        let gx1 = 0, gy1 = 0, gx2 = 0, gy2 = 0;
        if (ld.dir === 'local') {
          dist.push({ x1, x2, qx1: 0, qx2: 0, qy1: q1, qy2: q2 });
          continue;
        } else if (ld.dir === 'gx') { gx1 = q1; gx2 = q2; }
        else if (ld.dir === 'gyp') { gy1 = q1 * Math.abs(c); gy2 = q2 * Math.abs(c); }
        else { gy1 = q1; gy2 = q2; }
        dist.push({
          x1, x2,
          qx1: gx1 * c + gy1 * s, qx2: gx2 * c + gy2 * s,
          qy1: -gx1 * s + gy1 * c, qy2: -gx2 * s + gy2 * c,
        });
      } else if (ld.kind === 'moment') {
        moms.push({ a: clamp(num(ld.a, L), 0, L), m: num(ld.M, 0) });
      } else if (ld.kind === 'point') {
        const a = clamp(num(ld.a, L / 2), 0, L);
        const Fx = num(ld.Fx, 0), Fy = num(ld.Fy, 0);
        if (ld.local) pts.push({ a, px: Fx, py: Fy });
        else pts.push({ a, px: Fx * c + Fy * s, py: -Fx * s + Fy * c });
      }
    }
    return { dist, pts, moms };
  }

  /** Zastępcze (zgodne) obciążenia węzłowe w układzie lokalnym. */
  function equivLoads(L, dist, pts, moms) {
    const p = new Array(6).fill(0);
    for (const d of dist) {
      const len = d.x2 - d.x1, mid = (d.x1 + d.x2) / 2;
      for (const [g, w] of GP) {
        const x = mid + g * len / 2, ww = w * len / 2, t = (x - d.x1) / len, s = x / L;
        const qx = d.qx1 + (d.qx2 - d.qx1) * t, qy = d.qy1 + (d.qy2 - d.qy1) * t;
        const H = hermite(s, L);
        p[0] += ww * (1 - s) * qx; p[3] += ww * s * qx;
        p[1] += ww * H[0] * qy; p[2] += ww * H[1] * qy; p[4] += ww * H[2] * qy; p[5] += ww * H[3] * qy;
      }
    }
    for (const q of pts) {
      const s = q.a / L, H = hermite(s, L);
      p[0] += (1 - s) * q.px; p[3] += s * q.px;
      p[1] += H[0] * q.py; p[2] += H[1] * q.py; p[4] += H[2] * q.py; p[5] += H[3] * q.py;
    }
    // moment skupiony: p_i = M · dN_i/dx
    for (const q of moms || []) {
      const s = q.a / L;
      p[1] += q.m * (-6 * s + 6 * s * s) / L;
      p[2] += q.m * (1 - 4 * s + 3 * s * s);
      p[4] += q.m * (6 * s - 6 * s * s) / L;
      p[5] += q.m * (-2 * s + 3 * s * s);
    }
    return p;
  }

  function invSmall(m) {
    if (m.length === 1) return [[1 / m[0][0]]];
    const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
    return [[m[1][1] / det, -m[0][1] / det], [-m[1][0] / det, m[0][0] / det]];
  }

  /** Kondensacja statyczna uwolnionych stopni swobody (przeguby). */
  function condense(k, p, rel) {
    if (!rel.length) return { kc: k, pc: p, inv: null, keep: [0, 1, 2, 3, 4, 5] };
    const keep = [0, 1, 2, 3, 4, 5].filter(i => !rel.includes(i));
    const inv = invSmall(rel.map(i => rel.map(j => k[i][j])));
    const kc = zeros(6, 6), pc = new Array(6).fill(0);
    for (const i of keep) {
      for (const j of keep) {
        let v = k[i][j];
        for (let a = 0; a < rel.length; a++)
          for (let b = 0; b < rel.length; b++) v -= k[i][rel[a]] * inv[a][b] * k[rel[b]][j];
        kc[i][j] = v;
      }
      let v = p[i];
      for (let a = 0; a < rel.length; a++)
        for (let b = 0; b < rel.length; b++) v -= k[i][rel[a]] * inv[a][b] * p[rel[b]];
      pc[i] = v;
    }
    return { kc, pc, inv, keep };
  }

  function transMatrix(c, s) {
    const T = zeros(6, 6);
    for (const o of [0, 3]) {
      T[o][o] = c; T[o][o + 1] = s;
      T[o + 1][o] = -s; T[o + 1][o + 1] = c;
      T[o + 2][o + 2] = 1;
    }
    return T;
  }

  /** Siły przekrojowe w odległości x od początku pręta. */
  function sectionForces(er, x) {
    const f = er.f;
    let N = -f[0], V = f[1], M = -f[2] + f[1] * x;
    for (const d of er.loads.dist) {
      if (x <= d.x1) continue;
      const len = d.x2 - d.x1, t = Math.min(x, d.x2) - d.x1, dd = x - d.x1;
      const kx = (d.qx2 - d.qx1) / len, ky = (d.qy2 - d.qy1) / len;
      N -= d.qx1 * t + kx * t * t / 2;
      V += d.qy1 * t + ky * t * t / 2;
      M += d.qy1 * (dd * t - t * t / 2) + ky * (dd * t * t / 2 - t * t * t / 3);
    }
    for (const q of er.loads.moms || []) if (x > q.a) M -= q.m;
    for (const p of er.loads.pts) {
      if (x > p.a) { N -= p.px; V += p.py; M += p.py * (x - p.a); }
    }
    return { N, V, M };
  }

  function solve(model) {
    const nodes = model.nodes || [];
    const elements = model.elements || [];
    if (!elements.length) return { error: 'Brak prętów – narysuj konstrukcję lub użyj generatora.' };
    const n = nodes.length;
    const idx = new Map();
    nodes.forEach((nd, i) => idx.set(nd.id, i));
    const nd = 3 * n;
    const K = new Float64Array(nd * nd);
    const P = new Float64Array(nd);
    const E = [];

    for (let ei = 0; ei < elements.length; ei++) {
      const el = elements[ei];
      const i = idx.get(el.n1), j = idx.get(el.n2);
      if (i === undefined || j === undefined) return { error: `Pręt ${ei + 1} odwołuje się do nieistniejącego węzła.` };
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      if (L < 1e-9) return { error: `Pręt ${ei + 1} ma zerową długość.` };
      const c = dx / L, s = dy / L;
      const Ev = num(el.E) * UNIT.E, EA = Ev * num(el.A) * UNIT.A;
      let EI = Ev * num(el.I) * UNIT.I;
      if (!(EA > 0)) return { error: `Pręt ${ei + 1}: moduł E i pole A muszą być dodatnie.` };
      const truss = el.type === 'truss';
      if (!(EI > 0)) {
        if (truss) EI = EA * L * L * 1e-4;
        else return { error: `Pręt ${ei + 1}: moment bezwładności I musi być dodatni.` };
      }
      const rel = [];
      if (truss || el.h1) rel.push(2);
      if (truss || el.h2) rel.push(5);
      const kl = localStiffness(EA, EI, L);
      const loads = elementLocalLoads(model, el, L, c, s);
      const pl = equivLoads(L, loads.dist, loads.pts, loads.moms);
      const cd = condense(kl, pl, rel);
      const T = transMatrix(c, s);
      // kg = Tᵀ kc T,  pg = Tᵀ pc
      const kg = zeros(6, 6), pg = new Array(6).fill(0);
      const tmp = zeros(6, 6);
      for (let r = 0; r < 6; r++)
        for (let q = 0; q < 6; q++) {
          let v = 0;
          for (let m = 0; m < 6; m++) v += cd.kc[r][m] * T[m][q];
          tmp[r][q] = v;
        }
      for (let r = 0; r < 6; r++) {
        for (let q = 0; q < 6; q++) {
          let v = 0;
          for (let m = 0; m < 6; m++) v += T[m][r] * tmp[m][q];
          kg[r][q] = v;
        }
        let v = 0;
        for (let m = 0; m < 6; m++) v += T[m][r] * cd.pc[m];
        pg[r] = v;
      }
      const dofs = [3 * i, 3 * i + 1, 3 * i + 2, 3 * j, 3 * j + 1, 3 * j + 2];
      for (let r = 0; r < 6; r++) {
        P[dofs[r]] += pg[r];
        for (let q = 0; q < 6; q++) K[dofs[r] * nd + dofs[q]] += kg[r][q];
      }
      E.push({ id: el.id, index: ei, el, i, j, L, c, s, EA, EI, kl, pl, rel, cd, T, loads, dofs });
    }

    for (const ld of model.nodeLoads || []) {
      const i = idx.get(ld.node);
      if (i === undefined) continue;
      P[3 * i] += num(ld.Fx); P[3 * i + 1] += num(ld.Fy); P[3 * i + 2] += num(ld.M);
    }

    const fixed = new Uint8Array(nd), auto = new Uint8Array(nd);
    nodes.forEach((node, i) => {
      const f = SUPPORT_DOFS[node.sup || 'none'] || SUPPORT_DOFS.none;
      for (let k = 0; k < 3; k++) if (f[k]) fixed[3 * i + k] = 1;
    });
    let maxDiag = 0;
    for (let d = 0; d < nd; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d * nd + d]));
    const warnings = [];
    for (let d = 0; d < nd; d++) {
      if (fixed[d]) continue;
      if (Math.abs(K[d * nd + d]) <= 1e-13 * maxDiag) {
        const ni = Math.floor(d / 3) + 1, k = d % 3;
        if (Math.abs(P[d]) > 1e-12) {
          return {
            error: k === 2
              ? `Moment skupiony w węźle ${ni}, w którym wszystkie pręty są połączone przegubowo – węzeł nie przenosi momentu. Przyłóż moment do pręta (narzędzie Moment → kliknij pręt przy węźle).`
              : `Węzeł ${ni} jest obciążony, ale nie jest połączony z konstrukcją.`,
            badNode: nodes[ni - 1].id,
          };
        }
        fixed[d] = 1; auto[d] = 1;
      }
    }

    const free = [];
    for (let d = 0; d < nd; d++) if (!fixed[d]) free.push(d);
    const m = free.length;
    const A = new Float64Array(m * m), bvec = new Float64Array(m), diag0 = new Float64Array(m);
    for (let r = 0; r < m; r++) {
      for (let q = 0; q < m; q++) A[r * m + q] = K[free[r] * nd + free[q]];
      bvec[r] = P[free[r]];
      diag0[r] = A[r * m + r];
    }
    // Eliminacja Gaussa (macierz symetryczna dodatnio określona dla układu stabilnego)
    for (let k = 0; k < m; k++) {
      const piv = A[k * m + k];
      if (!(piv > 1e-9 * diag0[k])) {
        const d = free[k], ni = Math.floor(d / 3);
        return {
          error: `Układ geometrycznie zmienny (mechanizm) – sprawdź podpory i przeguby. Problem w węźle ${ni + 1} (${DOF_NAMES[d % 3]}).`,
          badNode: nodes[ni].id,
        };
      }
      for (let r = k + 1; r < m; r++) {
        const f = A[r * m + k] / piv;
        if (f === 0) continue;
        for (let q = k; q < m; q++) A[r * m + q] -= f * A[k * m + q];
        bvec[r] -= f * bvec[k];
      }
    }
    const x = new Float64Array(m);
    for (let r = m - 1; r >= 0; r--) {
      let v = bvec[r];
      for (let q = r + 1; q < m; q++) v -= A[r * m + q] * x[q];
      x[r] = v / A[r * m + r];
    }
    const U = new Float64Array(nd);
    free.forEach((d, r) => { U[d] = x[r]; });

    // Reakcje
    const reactions = [];
    let sumRx = 0, sumRy = 0;
    nodes.forEach((node, i) => {
      const f = SUPPORT_DOFS[node.sup || 'none'];
      if (!f || !(f[0] || f[1] || f[2])) return;
      const R = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const d = 3 * i + k;
        if (!f[k]) continue;
        let v = -P[d];
        for (let q = 0; q < nd; q++) v += K[d * nd + q] * U[q];
        R[k] = Math.abs(v) < 1e-10 ? 0 : v;
      }
      sumRx += R[0]; sumRy += R[1];
      reactions.push({ node: node.id, index: i, Rx: R[0], Ry: R[1], M: R[2], dofs: f });
    });
    let sumFx = 0, sumFy = 0;
    for (let i = 0; i < n; i++) { sumFx += P[3 * i]; sumFy += P[3 * i + 1]; }

    // Wyniki prętowe
    const max = { N: 0, V: 0, M: 0, d: 0 };
    for (let i = 0; i < n; i++) max.d = Math.max(max.d, Math.hypot(U[3 * i], U[3 * i + 1]));
    const elems = [];
    for (const e of E) {
      const ug = e.dofs.map(d => U[d]);
      const ul = new Array(6).fill(0);
      for (let r = 0; r < 6; r++) { let v = 0; for (let q = 0; q < 6; q++) v += e.T[r][q] * ug[q]; ul[r] = v; }
      if (e.rel.length) {
        const rhs = e.rel.map(ri => {
          let v = e.pl[ri];
          for (const q of e.cd.keep) v -= e.kl[ri][q] * ul[q];
          return v;
        });
        e.rel.forEach((ri, a) => {
          let v = 0;
          for (let b = 0; b < e.rel.length; b++) v += e.cd.inv[a][b] * rhs[b];
          ul[ri] = v;
        });
      }
      const f = new Array(6).fill(0);
      for (let r = 0; r < 6; r++) { let v = -e.pl[r]; for (let q = 0; q < 6; q++) v += e.kl[r][q] * ul[q]; f[r] = v; }
      const er = { id: e.id, index: e.index, L: e.L, c: e.c, s: e.s, EA: e.EA, EI: e.EI, f, ul, loads: e.loads, truss: e.el.type === 'truss' };

      // Punkty próbkowania
      const L = e.L, eps = L * 1e-6;
      const xs = [];
      const NS = 48;
      for (let k = 0; k <= NS; k++) xs.push(L * k / NS);
      for (const p of e.loads.pts) if (p.a > eps && p.a < L - eps) xs.push(p.a - eps, p.a + eps);
      for (const p of e.loads.moms) if (p.a > eps && p.a < L - eps) xs.push(p.a - eps, p.a + eps);
      for (const d of e.loads.dist) { if (d.x1 > eps && d.x1 < L - eps) xs.push(d.x1); if (d.x2 > eps && d.x2 < L - eps) xs.push(d.x2); }
      xs.sort((p, q) => p - q);
      const samples = [];
      for (const xx of xs) {
        if (samples.length && xx - samples[samples.length - 1].x < 1e-12) continue;
        const sf = sectionForces(er, xx);
        samples.push({ x: xx, N: sf.N, V: sf.V, M: sf.M, u: 0, v: 0 });
      }
      // Ugięcia: v'' = M/EI, u' = N/EA (całkowanie + korekta do wartości węzłowych)
      let th = ul[2];
      samples[0].u = ul[0]; samples[0].v = ul[1];
      for (let k = 1; k < samples.length; k++) {
        const s0 = samples[k - 1], s1 = samples[k], dx = s1.x - s0.x;
        const th1 = th + (s0.M + s1.M) / 2 / e.EI * dx;
        s1.v = s0.v + (th + th1) / 2 * dx;
        s1.u = s0.u + (s0.N + s1.N) / 2 / e.EA * dx;
        th = th1;
      }
      const last = samples[samples.length - 1];
      const dv = ul[4] - last.v, du = ul[3] - last.u;
      for (const sm of samples) {
        sm.v += dv * sm.x / L; sm.u += du * sm.x / L;
        max.N = Math.max(max.N, Math.abs(sm.N));
        max.V = Math.max(max.V, Math.abs(sm.V));
        max.M = Math.max(max.M, Math.abs(sm.M));
        max.d = Math.max(max.d, Math.hypot(sm.u, sm.v));
      }
      er.samples = samples;
      elems.push(er);
    }

    return {
      ok: true, U: Array.from(U), auto: Array.from(auto), reactions, elems, max, warnings,
      sum: { Fx: sumFx, Fy: sumFy, Rx: sumRx, Ry: sumRy },
      nodeIndex: idx,
    };
  }

  const api = { solve, sectionForces, UNIT, SUPPORT_DOFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Solver = api;
})(typeof window !== 'undefined' ? window : globalThis);
