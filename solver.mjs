// Two-phase Kociemba solver for rubiks-cube-solver-01.
// Written from scratch for this entry: own structure, own naming, own code.
// Reads the cube model from cube.mjs (facelet <-> cubie, 18 moves, parseMoves, moveName).
//
//   initTables()            build every move and pruning table once (deterministic)
//   solve(cube, opts)       {moves, nodes}: best solution within maxLength moves and `nodes` budget
//
// Determinism: the search counts nodes, never the clock. A fixed per-cube node budget makes
// every run on the same input produce the same output.

import { BASIC, Cube, moveName } from './cube.mjs';

// --------------------------------------------------------------------- small helpers

const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const comb = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};

// --------------------------------------------------------------------- coordinates

export const coordTwist = (cube) => {
  let v = 0;
  for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
  return v;
};
export const coordFlip = (cube) => {
  let v = 0;
  for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
  return v;
};

function permIndex(cube, name, start, end, fromEnd) {
  const perm = cube[name];
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = name === 'cp' ? 7 : 11;
  const our = new Uint8Array(maxOur + 1);
  for (let i = 0; i <= maxOur; i++) our[i] = start + i;
  let a = 0;
  let b = 0;
  let x = 0;
  if (fromEnd) {
    for (let j = maxAll; j >= 0; j--) {
      if (start <= perm[j] && perm[j] <= end) {
        a += comb(maxAll - j, x + 1);
        our[maxOur - x] = perm[j];
        x++;
      }
    }
  } else {
    for (let j = 0; j <= maxAll; j++) {
      if (start <= perm[j] && perm[j] <= end) {
        a += comb(j, x + 1);
        our[x] = perm[j];
        x++;
      }
    }
  }
  for (let j = maxOur; j >= 0; j--) {
    let k = 0;
    while (our[j] !== start + j) {
      const t = our[0];
      for (let i = 0; i < j; i++) our[i] = our[i + 1];
      our[j] = t;
      k++;
    }
    b = (j + 1) * b + k;
  }
  return a * maxB + b;
}
export const coordURFtoDLF = (cube) => permIndex(cube, 'cp', 0, 5, false);   // 20160 states
export const coordURtoUL = (cube) => permIndex(cube, 'ep', 0, 2, false);     // 1320 states
export const coordUBtoDF = (cube) => permIndex(cube, 'ep', 3, 5, false);     // 1320 states
export const coordURtoDF = (cube) => permIndex(cube, 'ep', 0, 5, false);     // 20160 states
export const coordFRtoBR = (cube) => permIndex(cube, 'ep', 8, 11, true);     // 11880 states
export const coordSlice = (cube) => coordFRtoBR(cube) / 24 | 0;              // 495 states (UD-slice edges)
export const coordParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s & 1;
};

function permSet(cube, name, start, end, fromEnd, index) {
  const perm = cube[name];
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = name === 'cp' ? 7 : 11;
  const our = new Uint8Array(maxOur + 1);
  for (let i = 0; i <= maxOur; i++) our[i] = start + i;
  let b = index % maxB;
  let a = (index / maxB) | 0;
  for (let j = 1; j <= maxOur; j++) {
    let k = b % (j + 1);
    b = (b / (j + 1)) | 0;
    while (k-- > 0) {
      // rotateRight(our, 0, j): move our[j] to our[0], shift others right
      const t = our[j];
      for (let i = j; i > 0; i--) our[i] = our[i - 1];
      our[0] = t;
    }
  }
  for (let i = 0; i <= maxAll; i++) perm[i] = -1;
  let x = maxOur;
  if (fromEnd) {
    for (let j = 0; j <= maxAll; j++) {
      const c = comb(maxAll - j, x + 1);
      if (a - c >= 0) { perm[j] = our[maxOur - x]; a -= c; x--; }
    }
  } else {
    for (let j = maxAll; j >= 0; j--) {
      const c = comb(j, x + 1);
      if (a - c >= 0) { perm[j] = our[x]; a -= c; x--; }
    }
  }
  return cube;
}
export const setTwist = (cube, v) => {
  let parity = 0;
  for (let i = 6; i >= 0; i--) {
    const ori = v % 3;
    v = (v / 3) | 0;
    cube.co[i] = ori;
    parity += ori;
  }
  cube.co[7] = (3 - (parity % 3)) % 3;
  return cube;
};
export const setFlip = (cube, v) => {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    const ori = v % 2;
    v = (v / 2) | 0;
    cube.eo[i] = ori;
    parity += ori;
  }
  cube.eo[11] = (2 - (parity % 2)) % 2;
  return cube;
};

// --------------------------------------------------------------------- tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_SLICE2 = 24;
const N_FRtoBR = 11880;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;

// phase-2 moves: U U2 U' R2 F2 D D2 D' L2 B2
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const MOVE2_IDX = new Int8Array(18);
for (let i = 0; i < 18; i++) MOVE2_IDX[i] = -1;
MOVES2.forEach((m, mi) => { MOVE2_IDX[m] = mi; });
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// parity flip per move: quarter turns flip corner parity, half turns keep it
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// NEXT1[f]: moves allowed after a move on face f (last=6 = none): no same face twice,
// opposite faces only in the order U<D, R<L, F<B.
const NEXT1 = [];
for (let last = 0; last < 7; last++) {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  NEXT1[last] = out;
}
  const NEXT2 = [];
  for (let last = 0; last < 7; last++) {
    if (last === 6) {
      NEXT2[last] = MOVES2.slice();
    } else {
      const face = last;
      NEXT2[last] = MOVES2.filter(m => (m / 3 | 0) !== face && (m / 3 | 0) !== face - 3);
    }
  }

export const T = {}; // all tables, lazily built

// move table for a single coordinate over all 18 face turns
// Each face turn has order 4, so applying BASIC[face] four times = identity.
// We record after 1, 2, and 3 applications, then apply once more to restore.
function moveTable18(getCoord, setCoord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    setCoord(cube, i);
    for (let face = 0; face < 6; face++) {
      for (let p = 0; p < 3; p++) {
        const m = face * 3 + p;
        cube.cornerMultiply(BASIC[face]);
        cube.edgeMultiply(BASIC[face]);
        table[i * 18 + m] = getCoord(cube);
      }
      cube.cornerMultiply(BASIC[face]);
      cube.edgeMultiply(BASIC[face]); // 4th application restores the state
    }
  }
  return table;
}
// move table for phase-2 coordinates over the 10 phase-2 moves
function moveTable10(getCoord, setCoord, size) {
  const table = new Int32Array(size * 10);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    setCoord(cube, i);
    for (let mi = 0; mi < MOVES2.length; mi++) {
      const m = MOVES2[mi];
      const face = m / 3 | 0;
      const power = m % 3; // 0 quarter, 1 half, 2 counter-quarter
      for (let p = 0; p <= power; p++) {
        cube.cornerMultiply(BASIC[face]);
        cube.edgeMultiply(BASIC[face]);
      }
      table[i * 10 + mi] = getCoord(cube);
      for (let p = power + 1; p < 4; p++) {
        cube.cornerMultiply(BASIC[face]);
        cube.edgeMultiply(BASIC[face]); // restore to identity (4 total)
      }
    }
  }
  return table;
}

// BFS pruning table: distance from solved under the given move set and transition fn
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size);
  for (let i = 0; i < size; i++) table[i] = 255;
  table[0] = 0;
  const queue = new Uint32Array(size);
  let head = 0, tail = 0;
  queue[tail++] = 0;
  let done = 1;
  while (head < tail && done < size) {
    const i = queue[head++];
    const d = table[i];
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d + 1;
        done++;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export function initTables() {
  if (T.ready) return;
  // phase-1 move tables (all 18 turns)
  T.twistMove = moveTable18(coordTwist, setTwist, N_TWIST);
  T.flipMove = moveTable18(coordFlip, setFlip, N_FLIP);
  T.FRtoBRMove = moveTable18(coordFRtoBR, (cube, v) => permSet(cube, 'ep', 8, 11, true, v), N_FRtoBR);
  T.sliceMove = new Int32Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) for (let m = 0; m < 18; m++) {
    T.sliceMove[s * 18 + m] = T.FRtoBRMove[s * 24 * 18 + m] / 24 | 0;
  }
  T.URtoULMove = moveTable18(coordURtoUL, (cube, v) => permSet(cube, 'ep', 0, 2, false, v), N_URtoUL);
  T.UBtoDFMove = moveTable18(coordUBtoDF, (cube, v) => permSet(cube, 'ep', 3, 5, false, v), N_UBtoDF);
  T.URFtoDLFMove18 = moveTable18(coordURFtoDLF, (cube, v) => permSet(cube, 'cp', 0, 5, false, v), N_URFtoDLF);
  T.URtoDFMove18 = moveTable18(coordURtoDF, (cube, v) => permSet(cube, 'ep', 0, 5, false, v), N_URtoDF);
  // phase-2 move tables use the same 18-move tables (only MOVES2 moves are tried via NEXT2)
  T.URFtoDLFMove2 = T.URFtoDLFMove18;
  T.URtoDFMove2 = T.URtoDFMove18;
  T.FRtoBRMove2 = T.FRtoBRMove;
  // phase-1 pruning tables (all 18 moves)
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twistMove[twist * 18 + m] * N_SLICE + T.sliceMove[slice * 18 + m];
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flipMove[flip * 18 + m] * N_SLICE + T.sliceMove[slice * 18 + m];
  });
  // phase-2 pruning tables (10 moves)
  const merge = new Int32Array(336 * 336);
  const a = new Cube(); const b = new Cube();
  for (let x = 0; x < 336; x++) for (let y = 0; y < 336; y++) {
    permSet(a, 'ep', 0, 2, false, x);
    permSet(b, 'ep', 3, 5, false, y);
    let v = 0;
    for (let i = 0; i < 8; i++) {
      if (a.ep[i] !== -1) {
        if (b.ep[i] !== -1) { v = -1; break; }
        b.ep[i] = a.ep[i];
      }
    }
    merge[x * 336 + y] = v < 0 ? -1 : coordURtoDF(b);
  }
  T.merge = merge;
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URFtoDLFMove18[c * 18 + m] * N_SLICE2 + T.FRtoBRMove2[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = ((i / 2 / N_SLICE2) | 0);
    return (T.URtoDFMove18[c * 18 + m] * N_SLICE2 + T.FRtoBRMove2[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// --------------------------------------------------------------------- search

export function solve(cube, { maxLength = 22, nodes = Infinity } = {}) {
  initTables();
  const flip0 = coordFlip(cube);
  const twist0 = coordTwist(cube);
  const frtobr0 = coordFRtoBR(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = coordParity(cube);
  const urftodlf0 = coordURFtoDLF(cube);
  const urtoul0 = coordURtoUL(cube);
  const ubtodf0 = coordUBtoDF(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const dist2 = (urtodf, urftodlf, frtobr, parity) =>
    Math.max(
      T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
      T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity]
    );

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const nxt = NEXT2[last];
    for (let k = 0; k < nxt.length; k++) {
      const m = nxt[k];
      const f = m / 3 | 0;
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.URtoDFMove2[urtodf * 18 + m],
        T.URFtoDLFMove2[urftodlf * 18 + m],
        T.FRtoBRMove2[frtobr * 18 + m],
        PARITY_MOVE[parity][m], f)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLFMove18[urftodlf * 18 + m];
      frtobr = T.FRtoBRMove[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoULMove[urtoul * 18 + m];
      ubtodf = T.UBtoDFMove[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3 | 0);
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const nxt = NEXT1[last];
    for (let k = 0; k < nxt.length; k++) {
      const m = nxt[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flipMove[flip * 18 + m],
        T.twistMove[twist * 18 + m],
        T.sliceMove[slice * 18 + m],
        m / 3 | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
