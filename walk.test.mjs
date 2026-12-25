import { test } from "node:test";
import assert from "node:assert/strict";
import { walk } from "./walk.mjs";

function example() {
  return {
    basis: "stitch", direction: "reverse", tolerance: 1,
    a: [{ id: "S", mm: 0 }, { id: "N1", mm: 80 }, { id: "E", mm: 200 }],
    b: [{ id: "E", mm: 0 }, { id: "N1", mm: 110 }, { id: "S", mm: 200 }],
    ease: [0, 0],
  };
}

function expectReview(input, rule) {
  const result = walk(input);
  assert.equal(result.status, "REVIEW");
  assert.equal(result.rule, rule);
  assert.ok(result.message.length > 0);
  assert.deepEqual(result.segments, []);
  assert.equal(result.totals, null);
}

test("matching total lengths can hide opposite errors between notches", () => {
  const input = example();
  const before = structuredClone(input);
  const result = walk(input);
  assert.equal(result.status, "CHECK");
  assert.equal(result.rule, "balance");
  assert.deepEqual(result.segments, [
    { from: "S", to: "N1", a: 80, b: 90, ease: 0, residual: 10, ok: false },
    { from: "N1", to: "E", a: 120, b: 110, ease: 0, residual: -10, ok: false },
  ]);
  assert.deepEqual(result.totals, { a: 200, b: 200, ease: 0, residual: 0 });
  assert.deepEqual(input, before);
});

test("reversing B uses its own length, while signed ease stays in A order", () => {
  const input = example();
  input.b[2].mm = 203.4;
  input.ease = [13.4, -10];
  input.tolerance = 0;
  const result = walk(input);
  const forward = walk({
    ...input, direction: "same",
    b: [{ id: "S", mm: 0 }, { id: "N1", mm: 93.4 }, { id: "E", mm: 203.4 }],
  });
  assert.deepEqual(result, forward);
  assert.equal(result.status, "PASS");
  assert.equal(result.rule, "fit");
  assert.deepEqual(result.totals, { a: 200, b: 203.4, ease: 3.4, residual: 0 });
  assert.deepEqual(result.segments.map(s => s.residual), [0, 0]);
});

test("exact tenths and the smallest seam of two marks work at zero tolerance", () => {
  const result = walk({
    basis: "stitch", direction: "same", tolerance: 0,
    a: [{ id: "左", mm: 0 }, { id: "右", mm: 0.1 }],
    b: [{ id: "左", mm: 0 }, { id: "右", mm: 0.3 }],
    ease: [0.2],
  });
  assert.equal(result.status, "PASS");
  assert.deepEqual(result.totals, { a: 0.1, b: 0.3, ease: 0.2, residual: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

test("both signs include exact tolerance, and PASS depends on intervals alone", () => {
  for (const sign of [-1, 1]) {
    const input = example();
    input.tolerance = 0.1;
    input.ease = sign === 1 ? [9.9, -10.1] : [10.1, -9.9];
    const result = walk(input);
    assert.equal(result.status, "PASS");
    assert.equal(result.rule, "fit");
    assert.deepEqual(result.segments.map(s => s.residual), [sign * 0.1, sign * 0.1]);
    assert.equal(result.totals.residual, sign * 0.2);
  }
});

test("total tolerance boundary separates balance from drift on either side", () => {
  for (const [ease, net, rule] of [
    [[8.9, -9.9], 1, "balance"],
    [[11.1, -10.1], -1, "balance"],
    [[8.9, -10], 1.1, "drift"],
    [[11.1, -10], -1.1, "drift"],
  ]) {
    const result = walk({ ...example(), ease });
    assert.equal(result.status, "CHECK");
    assert.equal(result.rule, rule);
    assert.equal(result.totals.residual, net);
    assert.deepEqual(result.segments.map(s => s.ok), [false, true]);
  }
});

test("review priority follows basis, direction, marks, then allowances", () => {
  for (const input of [undefined, null, [], {}, { basis: "cut" }, { basis: "unknown" }]) {
    expectReview(input, "datum");
  }
  for (const direction of [undefined, "unknown", "sideways", false]) {
    expectReview({ basis: "stitch", direction }, "direction");
  }
  expectReview({ basis: "stitch", direction: "same" }, "marks");
  expectReview({ ...example(), direction: "same", tolerance: -1 }, "marks");
});

test("mark IDs must be present, unique, case-sensitive, and aligned", () => {
  for (const id of ["", "  ", " N1", "N1 ", null, 1, "S", "E"]) {
    const input = example();
    input.a[1].id = input.b[1].id = id;
    expectReview(input, "marks");
  }
  const input = example();
  input.b[1].id = "n1";
  expectReview(input, "marks");
  input.b.splice(1, 1);
  expectReview(input, "marks");
});

test("reject malformed arrays and bad cumulative measurements before reversing", () => {
  for (const side of ["a", "b"]) {
    for (const points of [null, {}, [], [{ id: "X", mm: 0 }], Array(3), [null, null, null]]) {
      expectReview({ ...example(), [side]: points }, "marks");
    }
    for (const [index, value] of [[0, 1], [0, -1], [1, 0], [1, -1], [1, 200], [1, 201],
      [1, 0.01], [1, Infinity], [1, NaN], [1, null], [1, "80"], [1, false], [2, 1e20]]) {
      const input = example();
      input[side][index].mm = value;
      expectReview(input, "marks");
    }
  }
});

test("require explicit valid ease in every slot and a nonnegative tolerance", () => {
  for (const ease of [undefined, null, "0,0", [], [0], [0, 0, 0], [0, ,]]) {
    expectReview({ ...example(), ease }, "allowance");
  }
  for (const value of [undefined, "0", false, null, Infinity, NaN, 0.08, 1e20]) {
    expectReview({ ...example(), ease: [0, value] }, "allowance");
    expectReview({ ...example(), tolerance: value }, "allowance");
  }
  expectReview({ ...example(), tolerance: -0.1 }, "allowance");
  expectReview({ ...example(), ease: [-80, 0], tolerance: 100 }, "allowance");
  expectReview({ ...example(), ease: [-81, 0], tolerance: 100 }, "allowance");
  expectReview({ ...example(), ease: [5e14, 5e14] }, "allowance");
});

test("675 signed cases preserve direction, residual sums, and per-interval decisions", () => {
  // Build both walks directly from span lengths in tenths, independently of
  // the production code's transform of cumulative positions.
  const marks = (ids, spans) => {
    let position = 0;
    return ids.map((id, i) => {
      if (i) position += spans[i - 1];
      return { id, mm: position / 10 };
    });
  };
  const ids = ["S", "N1", "N2", "E"];
  const spansA = [231, 115, 402];
  const a = marks(ids, spansA);
  const cases = [];
  for (const delta of [-3, -1, 0, 1, 3]) {
    for (const ease of [-1, 0, 1]) cases.push({ delta, ease });
  }
  let count = 0;
  const observed = new Set();
  for (const left of cases) {
    for (const right of cases) {
      const deltas = [left.delta, left.delta + right.delta, right.delta];
      const ease = [left.ease, left.ease + right.ease, right.ease];
      const spansB = spansA.map((span, i) => span + deltas[i]);
      const expected = deltas.map((delta, i) => delta - ease[i]);
      for (const limit of [0, 1, 2]) {
        const common = { basis: "stitch", a, ease: ease.map(t => t / 10), tolerance: limit / 10 };
        const same = walk({ ...common, direction: "same", b: marks(ids, spansB) });
        const reverse = walk({
          ...common, direction: "reverse", b: marks([...ids].reverse(), [...spansB].reverse()),
        });
        assert.deepEqual(reverse, same);
        const actual = same.segments.map(s => s.residual * 10);
        assert.deepEqual(actual, expected);
        const sum = actual.reduce((total, t) => total + t, 0);
        assert.equal(same.totals.residual * 10, sum);
        const within = expected.map(t => Math.abs(t) <= limit);
        assert.deepEqual(same.segments.map(s => s.ok), within);
        const pass = within.every(Boolean);
        assert.equal(same.status, pass ? "PASS" : "CHECK");
        assert.equal(same.rule, pass ? "fit" : Math.abs(sum) <= limit ? "balance" : "drift");
        observed.add(same.status + (Math.abs(sum) <= limit ? "-in" : "-out"));
        count++;
      }
    }
  }
  assert.equal(count, 675);
  assert.deepEqual(observed, new Set(["PASS-in", "PASS-out", "CHECK-in", "CHECK-out"]));
});
