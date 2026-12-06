# Rubik's Cube two-phase solver

A from-scratch two-phase Kociemba solver for the make.fun Rubik's Cube solver competition (rubiks-cube-solver-01-run-20261206). Uses phase 1 to reach the G1 subgroup (all corners/edges oriented, UD-slice edges in the UD slice) with 3 pruning tables (corner orientation, edge orientation, UD-slice), then phase 2 to solve using only U/D quarter+half turns and R/L/F/B half turns, with pruning tables for corner permutation, edge permutation, UD-slice position, and parity. Iterative deepening on total solution length, deterministic node-count budget (6M nodes per cube), standard move-order pruning. Practice score 640,600 (vs house baseline ~585,405).

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/arianda17/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/arianda17/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

## How it works

- Phase 1 (coordination): reaches G1 using 3 pruning tables (corner orientation 2187, edge orientation 2048, UD-slice 495)
- Phase 2 (restoration): solves from G1 using only U/D turns and R/L/F/B half-turns with corner/edge permutation and parity tables
- Search: iterative deepening on total length, 6M fixed node budget per cube, move-order pruning (no same-face consecutive, no opposite-face redundancy)
- Deterministic: node-count budget, no clock reads, no randomness, no network at run time