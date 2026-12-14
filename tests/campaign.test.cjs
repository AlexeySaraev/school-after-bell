"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../game/levels.js");
require("../game/engine.js");

const { SCHOOL_LEVELS: levels, SchoolEngine: Engine } = globalThis;
const directions = { W: [0, 0], D: [0, 1], U: [0, -1], R: [1, 0], L: [-1, 0] };

// Each pair is [target tile, trace at 250 ms per action]. A lowercase target
// means commit the run (hold the last position); E means finish. W is a wait.
// These witnesses are checked in the production engine, not merely drawn on a map.
const witnesses = [
  [["E","RDDDRRD"]],
  [["a","RRUULL"],["E","RWRRRRRDDRR"]],
  [["a","RRUULLUU"],["E","RRUUURRDDDRRRUUURRRU"]],
  [["a","RRUURRUUURRR"],["E","RWWWWWRRRRRRRUUURRUUU"]],
  [["a","RRDDLLDDDRRR"],["E","RWWWWWRRRRRRRRRRRDDDLLLDDDL"]],
  [["a","RUUURRUUURRRDDDD"],["E","RWWWWWWWWRRRRRRRRRRRUUULLLUUURRRU"]],
  [["a","RRUUULL"],["b","RRRRDDDLL"],["E","RWRRRRRRRRRDDD"]],
  [["a","RDDDDDL"],["b","RRRRRRD"],["E","RRRRRRRRRRRDDDRDDDLLLLLLL"]],
  [["a","RRDDDLL"],["b","RWWRRRRRRUUURRRD"],["E","RWWRRRRRRRRRRDRDDLLL"]],
  [["b","DDRRRRUURRR"],["a","DWWDDDDDDRRRUUURRRUU"],["E","DWWDDDDDDRRRRRRRRRRRRUUUUULLL"]],
  [["a","RRUUUURRR"],["b","RRRRDDDLLLD"],["E","RWWWWRRRRRRRRRDDDD"]],
  [["b","UURRRRRDDRR"],["a","UWUUUUUURRRRRDDRRRDDDRR"],["E","UWWWWWUUUUUURRRRRRRRRRRRRDDDDDDDLL"]],
  [["a","RUUUUL"],["b","RRRDDDLLLD"],["c","RRRRRUUURRU"],["E","RRRRRRRRRRRRDDDDLLL"]],
  [["a","RRRRUURRUUU"],["b","RUUUUURRUUU"],["c","RRRRUURRURRRUU"],["E","RWRRRRRRRRRRRRRUUUUUUULLLU"]],
  [["a","RRDDDDLLDD"],["b","RRRRDDDDDDDRRU"],["c","RWWWWWWRRRRRRRRRRDDDLLLDDDRR"],["E","RWWWWWWWWWWWWWWWWRRRRRRRRRRRRRDDDDDDDDLLLL"]],
  [["a","RUUUURRRUUUU"],["c","RWWWWWWRRRRRRUUULLD"],["b","RWWWWWWWWWRRRRRRRRRRRRURUULLLUULL"],["E","RWWWWWWWWWWWWWWRRRRRRRRRRRRURUUUUUULLLLU"]],
  [["a","RUUUURRR"],["b","RWWWWWRRRRDDDLLD"],["c","RWWWWWWWWWRRRRRRRUUURRRU"],["E","RWWWWWWWWWWWWRRRRRRRRRRRRRDDDDLLLL"]],
  [["c","RRDDDDDDDLLDD"],["a","RWWWWWWWWWRRRRRDDDDDLL"],["b","RWWWWWWWWWWWWWWWRRRRRRRRRDDDDRRDD"],["E","RWWWWWWWWWWWWWWWWWWWWWRRRRRRRRRRRRRDDDDDDDDDLLLLLL"]],
  [["b","RUUUUURRUUUULLL"],["c","RWWWWWWWWWWWWRRRRURRUUUULL"],["a","RWWWWWWWWWWWWWWWWWWRRRRRRRRUUUURRUUULLL"],["E","RWWWWWWWWWWWWWWWWWWWRRRRRRRRUUUURRRRRUUUUULLLL"]],
  [["a","RDDDDRRDDDLLL"],["b","RWWWWWWWWWWRRRRDDDRRDDDLL"],["c","RWWWWWWWWWWWWWWWWWRRRRRRRRRDDRRDDDDLL"],["E","RWWWWWWWWWWWWWWWWWRRRRRRRRRDDRRDDRRDDDDDLLLLLL"]],
  [["a","RUUUURRRR"],["c","RDDDDRRRRD"],["b","RWWWWWWRRRRUURRRRUURRR"],["E","RWWWWWWWWWWWWRRRRRRRRRRRRRRDDDDDLLLLL"]],
  [["b","RUUUUUUUUL"],["a","RWWWWWWWRRRRUUUULLUURRR"],["c","RWWWWWWWWWWWWWWWWRRRRRRRRUUUURRUUURR"],["E","RWWWWWWWWWWWWWWWWWWWWWWWWWWRRRRRRRRRRRRRRUUUUUUUUULLLLL"]],
  [["c","RRDDDLLDDDDDRRR"],["b","RWWWWWWWWWWWRRRRRDDDLLDDDRR"],["a","RWWWWWWWWWWWWWWWWWWWWRRRRRRRRDDDDRRDDDLL"],["E","RWWWWWWWWWWWWWWWWWWWWWWWWWWRRRRRRRRRRRRRRDDDDDDDDDLLLLLLL"]],
  [["a","RUUUUURRRUUUULLL"],["b","RWWWWWWWWWWWWRRRRRUUURRUUULLUU"],["c","RWWWWWWWWWWWWWWWWWWWWWRRRRRRRRRRUUURRUUUULLLDD"],["E","RWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWRRRRRRRRRRRRRRRUUUUUUUUULLLLL"]],
];

const tileAt = (rows, [x, y]) => rows[y]?.[x] ?? "#";
const pointKey = ([x, y]) => x + "," + y;
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

function positionOf(rows, char) {
  const y = rows.findIndex(row => row.includes(char));
  assert.ok(y >= 0, "missing tile " + char);
  return [rows[y].indexOf(char), y];
}

function reachable(rows, start, held) {
  const points = [start];
  const visited = new Set([pointKey(start)]);
  for (const [x, y] of points) {
    for (const [dx, dy] of Object.values(directions)) {
      const next = [x + dx, y + dy];
      const char = tileAt(rows, next);
      const key = pointKey(next);
      if (visited.has(key) || char === "#" || (/[ABC]/.test(char) && !held.has(char.toLowerCase()))) continue;
      visited.add(key);
      points.push(next);
    }
  }
  return visited;
}

/** Breadth-first search over position and play time with recorded echo positions. */
function findTimedRoute(rows, start, end, echoes, horizon) {
  if (samePoint(start, end)) return [];
  let layer = [{ p: start, trace: [] }];
  for (let tick = 0; tick <= horizon; tick++) {
    const next = new Map();
    const held = new Set(echoes.map(route => tileAt(rows, route[Math.min(tick, route.length - 1)])));
    for (const { p, trace } of layer) {
      for (const [action, [dx, dy]] of Object.entries(directions)) {
        // The real UI starts its timer on the first successful move.
        if (tick === 0 && action === "W") continue;
        const point = [p[0] + dx, p[1] + dy];
        const char = tileAt(rows, point);
        if (char === "#" || (action !== "W" && /[ABC]/.test(char) && !held.has(char.toLowerCase()))) continue;
        if (char === "E" && tileAt(rows, end) !== "E") continue;
        const path = [...trace, action];
        if (samePoint(point, end)) return path;
        const key = pointKey(point);
        if (!next.has(key)) next.set(key, { p: point, trace: path });
      }
    }
    layer = [...next.values()];
  }
  return null;
}

function finishCampaignRoom(level, targets, seconds, knownWitness) {
  const engine = new Engine(level);
  const { rows } = level;
  const start = positionOf(rows, "S");
  const echoes = [];
  const horizon = Math.floor((Engine.DURATION - 0.01) / seconds);
  for (const [index, target] of targets.entries()) {
    const expected = positionOf(rows, target);
    const trace = findTimedRoute(rows, start, expected, echoes, horizon);
    assert.ok(trace, level.name + " has no timed route to " + target + " at " + seconds + " s/action");
    if (knownWitness) assert.equal(trace.join(""), knownWitness[index][1]);
    const replay = [];
    for (const [step, action] of trace.entries()) {
      if (step > 0) engine.update(seconds);
      if (action !== "W") assert.equal(engine.move(...directions[action]), true, "blocked at " + target + ":" + step);
      const { player, attempt, time } = engine.snapshot();
      assert.equal(attempt, index + 1, "attempt timed out");
      assert.ok(time < Engine.DURATION);
      replay.push([player.x, player.y]);
    }
    assert.ok(samePoint(replay.at(-1), expected));
    if (target !== "E") {
      assert.equal(engine.snapshot().won, false);
      assert.equal(engine.commitEcho(), true);
      assert.equal(engine.snapshot().echoCount, index + 1);
      echoes.push(replay);
    }
  }
  assert.ok(engine.snapshot().won);
  assert.equal(engine.snapshot().echoCount, targets.length - 1);
}

test("four complete chapters and all tutorial entry points", () => {
  assert.equal(levels.length, 24);
  assert.equal(witnesses.length, levels.length);
  assert.equal(new Set(levels.map(room => room.name)).size, levels.length);
  for (const [index, room] of levels.entries()) {
    assert.equal(room.chapter, 1 + Math.floor(index / 6));
    for (const field of ["name", "intro", "outro", "hint"]) assert.ok(typeof room[field] === "string" && room[field].trim().length > 2);
    const counts = index === 0 ? 0 : index < 6 ? 1 : index < 12 ? 2 : 3;
    assert.equal(witnesses[index].length, counts + 1);
  }
});

for (const [index, room] of levels.entries()) {
  test("campaign " + (index + 1) + ": " + room.name, () => {
    const witness = witnesses[index];
    const targets = witness.map(([target]) => target);
    const plates = targets.slice(0, -1);
    const flat = room.rows.join("");
    assert.equal(new Set(room.rows.map(row => row.length)).size, 1);
    assert.equal((flat.match(/S/g) ?? []).length, 1);
    assert.equal((flat.match(/E/g) ?? []).length, 1);
    assert.match(flat, /^[#.SEabcABC]+$/);
    assert.ok(room.rows.every(row => row[0] === "#" && row.at(-1) === "#"));
    assert.match(room.rows[0], /^#+$/);
    assert.match(room.rows.at(-1), /^#+$/);
    for (const p of "abc") {
      const gates = flat.includes(p.toUpperCase());
      assert.equal((flat.match(new RegExp(p, "g")) ?? []).length, Number(gates));
      assert.equal(plates.includes(p), gates);
    }

    const start = positionOf(room.rows, "S");
    const exit = pointKey(positionOf(room.rows, "E"));
    const allOpen = reachable(room.rows, start, new Set(plates));
    assert.equal(allOpen.size, flat.replaceAll("#", "").length, "unreachable floor");
    for (const missing of plates) {
      const rest = new Set(plates.filter(p => p !== missing));
      assert.equal(reachable(room.rows, start, rest).has(exit), false, "gate " + missing + " can be bypassed");
    }
    finishCampaignRoom(room, targets, 0.25, witness);
    finishCampaignRoom(room, targets, 0.45);
  });
}
