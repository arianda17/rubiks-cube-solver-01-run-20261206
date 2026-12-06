// Rubik's Cube two-phase solver entry for make.fun (rubiks-cube-solver-01-run-20261206).
//
// Reads MAKEFUN_INPUT_DIR (default /input) and MAKEFUN_OUTPUT_DIR (default /output), loops
// i001..i010 in sorted order, solves each cube with a fixed per-cube node budget, and writes
// /output/<id>/solution.txt. Deterministic: the search counts nodes, never the clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './solver.mjs';

// Fixed per-cube search node budget (deterministic, same every run). Tuned so the 10-cube
// wall stays comfortably inside ~20 s on this machine.
const NODES_PER_CUBE = Number(process.env.MAKEFUN_NODES_PER_CUBE ?? '6000000');
const MAX_LENGTH = 22;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solve(cube, { maxLength: MAX_LENGTH, nodes: NODES_PER_CUBE });
  const solution = (moves ?? []).map(moveName).join(' ');
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), solution + '\n');
}
