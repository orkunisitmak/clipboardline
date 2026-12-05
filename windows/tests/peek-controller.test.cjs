'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PeekController, PEEK_DURATION_MS, RETRACT_DELAY_MS } = require('../lib/peek-controller.cjs');
const { CLOSE_MS } = require('../lib/shelf-motion.cjs');

function createClock() {
  let time = 1000;
  let nextId = 1;
  const timers = new Map();

  const setTimeout = (fn, delay) => {
    const id = nextId++;
    const handle = { id, unref() {} };
    timers.set(id, { at: time + delay, fn });
    return handle;
  };

  const clearTimeout = (handle) => {
    if (handle && timers.has(handle.id)) timers.delete(handle.id);
  };

  const advance = (ms) => {
    const target = time + ms;
    while (true) {
      let earliest = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.at <= target && (!earliest || entry.at < earliest.at || (entry.at === earliest.at && id < earliest.id))) {
          earliest = { id, ...entry };
        }
      }
      if (!earliest) break;
      timers.delete(earliest.id);
      time = earliest.at;
      earliest.fn();
    }
    time = target;
  };

  return { setTimeout, clearTimeout, now: () => time, advance, pending: () => timers.size };
}

test('PeekController requires an onExpire callback', () => {
  assert.throws(() => new PeekController(), TypeError);
});

test('timed peek keeps total duration including close motion under 2000ms unless canceled', () => {
  assert.equal(PEEK_DURATION_MS, 1500);
  assert.ok(PEEK_DURATION_MS + CLOSE_MS < 2000);
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  assert.equal(peek.start(7, PEEK_DURATION_MS), true);
  assert.equal(peek.active, true);
  assert.equal(peek.held, false);
  assert.equal(peek.generation, 7);

  clock.advance(PEEK_DURATION_MS - 1);
  assert.deepEqual(expired, []);
  assert.equal(peek.active, true);

  clock.advance(1);
  assert.deepEqual(expired, [7]);
  assert.equal(peek.active, false);
  assert.equal(peek.generation, null);
  assert.equal(clock.pending(), 0);
});

test('cancel stops scheduled expiration and is idempotent', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  peek.start(3);
  clock.advance(500);
  assert.equal(peek.cancel(), true);
  assert.equal(peek.cancel(), false);
  assert.equal(peek.active, false);
  assert.equal(clock.pending(), 0);

  clock.advance(5000);
  assert.deepEqual(expired, []);
});

test('hold pauses expiration indefinitely and release retracts after 500ms once initial deadline passes', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  peek.start(4);
  clock.advance(600);
  assert.equal(peek.hold(), true);
  assert.equal(peek.held, true);
  assert.equal(clock.pending(), 0);

  clock.advance(10000);
  assert.deepEqual(expired, []);
  assert.equal(peek.active, true);

  assert.equal(peek.release(), true);
  assert.equal(peek.held, false);
  clock.advance(RETRACT_DELAY_MS - 1);
  assert.deepEqual(expired, []);
  clock.advance(1);
  assert.deepEqual(expired, [4]);
  assert.equal(peek.active, false);
});

test('brief hover and early release still respects the remainder of the peek window', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  peek.start(5);
  clock.advance(200);
  peek.hold();
  clock.advance(200);
  peek.release();

  clock.advance(PEEK_DURATION_MS - 401);
  assert.deepEqual(expired, []);
  clock.advance(1);
  assert.deepEqual(expired, [5]);
});

test('second capture renews deadline and preserves active hover hold until released', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  peek.start(9);
  clock.advance(500);
  peek.hold();
  clock.advance(1000);

  // Renew while pointer remains hovered on shelf controls/cards.
  assert.equal(peek.start(9, PEEK_DURATION_MS), true);
  assert.equal(peek.held, true);
  assert.equal(clock.pending(), 0);

  clock.advance(500);
  assert.deepEqual(expired, []);

  // Releasing 500ms after renewal still waits the remaining portion of the renewed peek.
  assert.equal(peek.release(), true);
  clock.advance(PEEK_DURATION_MS - 501);
  assert.deepEqual(expired, []);
  clock.advance(1);
  assert.deepEqual(expired, [9]);
});

test('non-hovered renewal extends expiration and new generation supersedes old generation', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  peek.start(1);
  clock.advance(PEEK_DURATION_MS - 400);
  peek.start(1, PEEK_DURATION_MS);
  clock.advance(600);
  assert.deepEqual(expired, []);

  // Supersede with a newer window generation.
  peek.start(2, 100);
  clock.advance(100);
  assert.deepEqual(expired, [2]);

  assert.equal(peek.start(3, 0), false);
  assert.equal(peek.active, false);
});

test('pending reveal preserves hover hold on commit and cancels cleanly on early focus or release', () => {
  const clock = createClock();
  const expired = [];
  const peek = new PeekController({
    onExpire: (generation) => expired.push(generation),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  // Hover arriving while show() awaits preparation holds the committed peek immediately.
  peek.beginPending(10);
  assert.equal(peek.pending, true);
  assert.equal(peek.hold(), true);
  assert.equal(peek.pendingHeld, true);
  assert.equal(peek.commitPending(10, PEEK_DURATION_MS), true);
  assert.equal(peek.pending, false);
  assert.equal(peek.active, true);
  assert.equal(peek.held, true);
  assert.equal(clock.pending(), 0);
  clock.advance(PEEK_DURATION_MS * 2);
  assert.deepEqual(expired, []);

  assert.equal(peek.release(), true);
  clock.advance(PEEK_DURATION_MS);
  assert.deepEqual(expired, [10]);

  // Early release while still pending clears pendingHeld before commit.
  peek.beginPending(11);
  assert.equal(peek.hold(), true);
  assert.equal(peek.release(), true);
  assert.equal(peek.pendingHeld, false);
  assert.equal(peek.commitPending(11, PEEK_DURATION_MS), true);
  assert.equal(peek.held, false);
  clock.advance(PEEK_DURATION_MS);
  assert.deepEqual(expired, [10, 11]);

  // Focus/promotion or drag canceling during pending show prevents any peek timer from starting.
  peek.beginPending(12);
  assert.equal(peek.cancel(), false);
  assert.equal(peek.pending, false);
  assert.equal(peek.commitPending(12, PEEK_DURATION_MS), false);
  assert.equal(peek.active, false);
  assert.equal(clock.pending(), 0);
  clock.advance(PEEK_DURATION_MS * 2);
  assert.deepEqual(expired, [10, 11]);
});

test('auto-retract cancels only when focus arrives during expiration close, preserving explicit hides', () => {
  const clock = createClock();
  const peek = new PeekController({
    onExpire: () => {},
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now
  });

  // Focus arriving while auto-retract close animation runs cancels only the matching generation.
  peek.beginRetract(4);
  assert.equal(peek.retracting, true);
  assert.equal(peek.cancelRetractOnFocus(3, false), false);
  assert.equal(peek.cancelRetractOnFocus(4, true), false);
  assert.equal(peek.cancelRetractOnFocus(4, false), true);
  assert.equal(peek.retracting, false);
  assert.equal(peek.cancelRetractOnFocus(4, false), false);

  // Explicit hide overrides pending auto-retract so focus no longer keeps the window open.
  peek.beginRetract(5);
  assert.equal(peek.clearRetract(), true);
  assert.equal(peek.retracting, false);
  assert.equal(peek.cancelRetractOnFocus(5, false), false);

  // Completing the retract clears retract tracking cleanly for that generation.
  peek.beginRetract(6);
  assert.equal(peek.clearRetract(5), false);
  assert.equal(peek.clearRetract(6), true);
  assert.equal(peek.retracting, false);
});
