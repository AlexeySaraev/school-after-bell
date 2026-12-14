/* School After the Bell: deterministic grid/echo rules with no DOM, storage, or timers. */
(() => {
  "use strict";

  const DURATION = 30;
  const MAX_ECHOES = 3;
  const EPSILON = 1e-8;
  const INVALID_TILE = /[^#.SEabcABC]/;
  const KEYS = ["a", "b", "c"];

  function locate(level) {
    if (!level || !Array.isArray(level.rows) || level.rows.length < 1 || level.rows.length > 128) {
      throw new TypeError("Уровень должен содержать прямоугольное поле.");
    }
    const rows = level.rows.slice();
    const width = typeof rows[0] === "string" ? rows[0].length : 0;
    if (width < 1 || width > 128 || Array.from(rows).some(row => typeof row !== "string" || row.length !== width || INVALID_TILE.test(row))) {
      throw new TypeError("Строки уровня должны быть одинаковой длины и состоять из известных клеток.");
    }
    let start = null;
    let exit = null;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < width; x++) {
        const tile = rows[y][x];
        if (tile === "S") {
          if (start) throw new TypeError("На уровне должен быть ровно один старт.");
          start = {x, y};
        } else if (tile === "E") {
          if (exit) throw new TypeError("На уровне должен быть ровно один выход.");
          exit = {x, y};
        }
      }
    }
    if (!start || !exit) throw new TypeError("На уровне должны быть старт и выход.");
    return {rows, start, exit};
  }

  class SchoolEngine {
    static DURATION = DURATION;
    static MAX_ECHOES = MAX_ECHOES;

    #level;
    #rows;
    #start;
    #exit;
    #player;
    #echoes = [];
    #record = [];
    #time = 0;
    #won = false;
    #attempt = 1;
    #steps = 0;
    #nextId = 1;
    #lastReset = "start";

    constructor(level) {
      const {rows, start, exit} = locate(level);
      this.#level = {
        name: typeof level.name === "string" ? level.name : "",
        chapter: level.chapter,
        intro: typeof level.intro === "string" ? level.intro : "",
        outro: typeof level.outro === "string" ? level.outro : "",
        hint: typeof level.hint === "string" ? level.hint : "",
      };
      this.#rows = rows;
      this.#start = start;
      this.#exit = exit;
      this.#player = {...start};
    }

    /**
     * Execute one orthogonal keyboard/touch step at the current time. A gate needs a
     * continuing hold: the same body cannot release the adjacent plate and pass it.
     * Allow leaving a gate cell even if a replay releases its plate under the player.
     */
    move(dx, dy) {
      if (this.#won || !Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) + Math.abs(dy) !== 1) return false;
      const x = this.#player.x + dx;
      const y = this.#player.y + dy;
      const tile = this.#tile(x, y);
      if (tile === "#" || (tile >= "A" && tile <= "C" && !this.#echoHolds(tile.toLowerCase()))) return false;
      this.#player = {x, y};
      this.#steps = Math.min(Number.MAX_SAFE_INTEGER, this.#steps + 1);
      this.#record.push({at: this.#time, x, y});
      if (tile === "E") this.#won = true;
      return true;
    }

    /**
     * Advance real play seconds supplied by the host. A backgrounded/paused view
     * does not call this method. Crossed timeouts preserve the remaining frame time;
     * this makes update(35) equivalent to update(30) then update(5).
     */
    update(dtSeconds) {
      if (this.#won || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return false;
      const untilReset = DURATION - this.#time;
      if (dtSeconds < untilReset - EPSILON) {
        this.#advance(this.#time + dtSeconds);
        return true;
      }
      const excess = Math.max(0, dtSeconds - untilReset);
      const added = this.#storeEcho();
      this.#reset(added ? "timeout-echo" : "timeout");
      // Once the first timeout has reset the player, no input can occur during the
      // rest of this update. Skip whole empty cycles without a loop.
      const skipped = Math.floor((excess + EPSILON) / DURATION);
      this.#attempt = Math.min(Number.MAX_SAFE_INTEGER, this.#attempt + skipped);
      if (skipped > 0) this.#lastReset = "timeout";
      const remainder = excess % DURATION;
      if (remainder > EPSILON && remainder < DURATION - EPSILON) this.#advance(remainder);
      return true;
    }

    /** End the current attempt immediately to replay its useful movements as an echo. */
    commitEcho() {
      if (!this.#storeEcho()) return false;
      this.#reset("echo");
      return true;
    }

    /** Remove the most recently recorded echo, and start again at the bell. */
    undoEcho() {
      if (!this.#echoes.length) return false;
      this.#echoes.pop();
      this.#reset("undo");
      return true;
    }

    /** Discard only the uncommitted attempt. Existing recordings are preserved. */
    resetAttempt() {
      this.#reset("retry");
      return true;
    }

    /** Clear all recorded attempts and return to the original level start. */
    restart() {
      this.#echoes = [];
      this.#nextId = 1;
      this.#attempt = 0;
      this.#steps = 0;
      this.#reset("restart");
      return true;
    }

    snapshot() {
      const plates = {a: false, b: false, c: false};
      const current = this.#tile(this.#player.x, this.#player.y);
      if (KEYS.includes(current)) plates[current] = true;
      const echoes = this.#echoes.map(echo => {
        const tile = this.#tile(echo.x, echo.y);
        if (KEYS.includes(tile)) plates[tile] = true;
        return {id: echo.id, x: echo.x, y: echo.y, finished: echo.cursor === echo.route.length};
      });
      return {
        ...this.#level,
        rows: this.#rows.slice(),
        start: {...this.#start},
        exit: {...this.#exit},
        time: Number(this.#time.toFixed(9)),
        duration: DURATION,
        timeLeft: Number((DURATION - this.#time).toFixed(9)),
        player: {...this.#player},
        echoes,
        echoCount: echoes.length,
        maxEchoes: MAX_ECHOES,
        plates,
        gates: {A: plates.a, B: plates.b, C: plates.c},
        won: this.#won,
        attempt: this.#attempt,
        steps: this.#steps,
        loops: this.#attempt - 1,
        canCommit: this.#canStoreEcho(),
        canUndo: echoes.length > 0,
        lastReset: this.#lastReset,
      };
    }

    #tile(x, y) {
      return this.#rows[y]?.[x] ?? "#";
    }

    #echoHolds(plate) {
      return this.#echoes.some(echo => this.#tile(echo.x, echo.y) === plate);
    }

    #canStoreEcho() {
      return !this.#won && this.#record.length > 0 && this.#echoes.length < MAX_ECHOES;
    }

    #storeEcho() {
      if (!this.#canStoreEcho()) return false;
      this.#echoes.push({id: this.#nextId++, route: this.#record, cursor: 0, ...this.#start});
      return true;
    }

    #reset(reason) {
      this.#time = 0;
      this.#won = false;
      this.#player = {...this.#start};
      this.#record = [];
      this.#attempt = Math.min(Number.MAX_SAFE_INTEGER, this.#attempt + 1);
      this.#lastReset = reason;
      for (const echo of this.#echoes) {
        echo.cursor = 0;
        echo.x = this.#start.x;
        echo.y = this.#start.y;
      }
      // Moves recorded at t=0 already happened at the start of this cycle. This
      // also preserves gate state after a route recorded with an immediate keydown.
      this.#advance(0);
    }

    #advance(time) {
      this.#time = time;
      for (const echo of this.#echoes) {
        while (echo.cursor < echo.route.length && echo.route[echo.cursor].at <= time + EPSILON) {
          const point = echo.route[echo.cursor++];
          echo.x = point.x;
          echo.y = point.y;
        }
      }
    }
  }

  globalThis.SchoolEngine = SchoolEngine;
})();

