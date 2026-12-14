const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "../game/engine.js"), "utf8");
require("../game/engine.js");
const { SchoolEngine } = globalThis;

const level = {
  name: "Пустой коридор", chapter: 1, intro: "Тишина.", outro: "Звонок.", hint: "Оставь эхо.",
  rows: [
    "#########",
    "#S.a.A.E#",
    "#..######",
    "#########",
  ],
};

function frame(sim, dt, dx, dy) {
  sim.update(dt);
  assert.equal(sim.move(dx, dy), true);
}

function locations(sim) {
  return sim.snapshot().echoes.map(({ x, y }) => [x, y]);
}

test("engine loads as an ordinary browser script without DOM or module loader", () => {
  const box = vm.createContext({});
  vm.runInContext(script, box);
  assert.equal(typeof box.SchoolEngine, "function");
  const sim = new box.SchoolEngine(level);
  assert.equal(sim.snapshot().player.x, 1);
  assert.equal(sim.snapshot().timeLeft, 30);
  assert.equal(sim.snapshot().name, "Пустой коридор");
});

test("rejects malformed, sparse or nonrectangular levels with missing or duplicate key cells", () => {
  for (const rows of [[], ["S?E"], ["S.E\n"], ["SS.E"], ["SEE"], ["###"], ["S.E", "#"], ["S.E", , "###"]]) {
    assert.throws(() => new SchoolEngine({rows}), TypeError);
  }
  assert.throws(() => new SchoolEngine(null), TypeError);
});

test("keeps coordinates in bounds; blocked and diagonal moves do not create an echo", () => {
  const sim = new SchoolEngine({rows: ["SE"]});
  assert.equal(sim.move(-1, 0), false);
  assert.equal(sim.move(0, -1), false);
  assert.equal(sim.move(0, 1), false);
  assert.equal(sim.move(1, 1), false);
  assert.equal(sim.move(0.5, 0.5), false);
  assert.equal(sim.move(NaN, 1), false);
  assert.equal(sim.commitEcho(), false);
  assert.equal(sim.undoEcho(), false);
  assert.deepEqual(sim.snapshot().player, {x: 0, y: 0});
});

test("replays original timings; echo holds its last plate until the cycle ends", () => {
  const sim = new SchoolEngine(level);
  frame(sim, 2, 1, 0);
  frame(sim, 1, 1, 0);
  assert.equal(sim.snapshot().plates.a, true);
  assert.equal(sim.commitEcho(), true);
  assert.equal(sim.snapshot().time, 0);
  assert.deepEqual(locations(sim), [[1, 1]]);
  sim.update(1.99);
  assert.equal(sim.snapshot().gates.A, false);
  sim.update(0.01);
  assert.deepEqual(locations(sim), [[2, 1]]);
  sim.update(1);
  assert.deepEqual(locations(sim), [[3, 1]]);
  assert.equal(sim.snapshot().echoes[0].finished, true);
  assert.equal(sim.snapshot().gates.A, true);
  sim.update(26.99);
  assert.deepEqual(locations(sim), [[3, 1]]);
  sim.update(0.01);
  assert.deepEqual(locations(sim), [[1, 1]]);
  assert.equal(sim.snapshot().gates.A, false);
  assert.equal(sim.snapshot().time, 0);
  assert.equal(sim.snapshot().echoCount, 1);
});

test("a player cannot leave an immediately adjacent plate and slip through its gate alone", () => {
  const sim = new SchoolEngine({rows: ["######", "#SaAE#", "######"]});
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.snapshot().gates.A, true);
  assert.equal(sim.move(1, 0), false);
  assert.equal(sim.commitEcho(), true);
  assert.equal(sim.snapshot().gates.A, true); // the recorded first move was at t=0
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.snapshot().won, true);
  const end = sim.snapshot();
  assert.equal(sim.update(120), false);
  assert.equal(sim.move(-1, 0), false);
  assert.deepEqual(sim.snapshot(), end);
});

test("allows exit from a gate cell after the replay walks away from its plate", () => {
  const sim = new SchoolEngine({rows: ["######", "#SaAE#", "######"]});
  frame(sim, 1, 1, 0);
  frame(sim, 1, -1, 0);
  assert.equal(sim.commitEcho(), true);
  sim.update(1);
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.move(1, 0), true);
  sim.update(1);
  assert.equal(sim.snapshot().gates.A, false);
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.snapshot().won, true);
});

test("records an unfinished route at thirty seconds and rewinds the player exactly once", () => {
  const sim = new SchoolEngine(level);
  frame(sim, 3, 1, 0);
  sim.update(26.99);
  assert.equal(sim.snapshot().echoCount, 0);
  sim.update(0.01);
  const state = sim.snapshot();
  assert.equal(state.time, 0);
  assert.equal(state.echoCount, 1);
  assert.equal(state.attempt, 2);
  assert.equal(state.lastReset, "timeout-echo");
  assert.deepEqual(state.player, state.start);
  assert.deepEqual(locations(sim), [[1, 1]]);
  sim.update(3);
  assert.deepEqual(locations(sim), [[2, 1]]);
});

test("three echoes are the cap; undo discards the latest; retry and restart have distinct scope", () => {
  const sim = new SchoolEngine(level);
  for (const dt of [0.25, 1, 2]) {
    frame(sim, dt, 1, 0);
    assert.equal(sim.commitEcho(), true);
  }
  frame(sim, 0.5, 0, 1);
  assert.equal(sim.snapshot().echoCount, 3);
  assert.equal(sim.snapshot().canCommit, false);
  assert.equal(sim.commitEcho(), false);
  sim.update(30);
  assert.equal(sim.snapshot().echoCount, 3);
  assert.equal(sim.snapshot().lastReset, "timeout");
  const original = sim.snapshot().echoes.map(echo => echo.id);
  assert.equal(sim.undoEcho(), true);
  assert.deepEqual(sim.snapshot().echoes.map(echo => echo.id), original.slice(0, 2));
  assert.deepEqual(sim.snapshot().player, sim.snapshot().start);
  frame(sim, 1, 1, 0);
  assert.equal(sim.resetAttempt(), true);
  assert.equal(sim.snapshot().echoCount, 2);
  assert.equal(sim.snapshot().canCommit, false);
  assert.equal(sim.restart(), true);
  assert.equal(sim.snapshot().echoCount, 0);
  assert.equal(sim.snapshot().time, 0);
  assert.equal(sim.snapshot().attempt, 1);
  assert.equal(sim.snapshot().lastReset, "restart");
});

test("timing and ordering stay deterministic across frame segmentation and empty timeouts", () => {
  const a = new SchoolEngine(level);
  const b = new SchoolEngine(level);
  for (const sim of [a, b]) frame(sim, 2, 1, 0);
  a.update(89.25);
  for (const dt of [13, 15, 30, 30, 1.25]) b.update(dt);
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.equal(a.snapshot().attempt, 4);
  assert.equal(a.snapshot().time, 1.25);
  assert.equal(a.snapshot().echoCount, 1);
});

test("neither rejected input nor snapshot reads advance time", () => {
  const sim = new SchoolEngine(level);
  sim.update(2.5);
  for (const dt of [NaN, -4, 0, Infinity, "3", undefined]) {
    assert.equal(sim.update(dt), false);
  }
  for (let i = 0; i < 10; i++) assert.equal(sim.snapshot().time, 2.5);
});

test("recorded points and board cannot be altered through snapshots or the source array", () => {
  const rows = [...level.rows];
  const sim = new SchoolEngine({...level, rows});
  frame(sim, 0.5, 1, 0);
  assert.equal(sim.commitEcho(), true);
  const snapshot = sim.snapshot();
  snapshot.start.x = 999;
  snapshot.player.x = 999;
  snapshot.plates.a = true;
  snapshot.rows[1] = '#########';
  snapshot.echoes[0].x = 999;
  rows[1] = '#########';
  assert.equal(sim.snapshot().player.x, 1);
  assert.equal(sim.snapshot().echoes[0].x, 1);
  assert.equal(sim.snapshot().gates.A, false);
  assert.equal(sim.move(1, 0), true);
  assert.equal(sim.snapshot().player.x, 2);
});

test("two characters replay in parallel and independently control two gates", () => {
  const sim = new SchoolEngine({ rows: [
    "#########",
    "#S.aAB.E#",
    "#..b#####",
    "#########",
  ]});
  frame(sim, 0.5, 1, 0);
  frame(sim, 0.5, 1, 0);
  assert.equal(sim.commitEcho(), true);
  frame(sim, 0.5, 0, 1);
  frame(sim, 0.5, 1, 0);
  frame(sim, 0.5, 1, 0);
  assert.equal(sim.commitEcho(), true);
  sim.update(2);
  assert.deepEqual(sim.snapshot().plates, {a: true, b: true, c: false});
  assert.deepEqual(sim.snapshot().gates, {A: true, B: true, C: false});
  for (let i = 0; i < 6; i++) assert.equal(sim.move(1, 0), true);
  assert.equal(sim.snapshot().won, true);
});

