import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { bind, read, run } from "./evidence.mjs";
import { walk } from "./walk.mjs";
import { cases, queries } from "./examples.mjs";
const pin = read("proof/pin.json");

test("one synthetic decision and one distinctive card for each rule", () => {
  assert.deepEqual(Object.keys(queries), Object.keys(cases));
  for (const [rule, input] of Object.entries(cases)) {
    const result = walk(input);
    assert.equal(result.rule, rule);
    const card = readFileSync("cards/" + rule + "/SKILL.md", "utf8");
    assert.equal(card.split("\n")[0], "# " + queries[rule]);
    const bundle = read("proof/" + rule + "/bundle.json");
    bind(rule, bundle, pin, bundle.receipt.returned[0].objectId);
  }
});

test("a legitimate citation for the same pack can answer the wrong question", () => {
  const file = "proof/fit/bundle.json";
  const good = run("cli", "receipt", "verify", file, "--pack", "proof/notchwalk.v5");
  assert.equal(good.ok, true);
  const other = read("proof/balance/bundle.json").receipt.returned[0].objectId;
  assert.throws(() => bind("balance", read(file), pin, other), /different rule/);
  assert.throws(() => bind("fit", read(file), pin, other), assert.AssertionError);
});

test("same lengths, different design intent changes the evidence to retrieve", () => {
  const measured = cases.fit;
  assert.equal(walk(measured).rule, "fit");
  const unplanned = walk({...measured, ease: [0, 0]});
  assert.equal(unplanned.rule, "drift");
  assert.deepEqual(unplanned.segments.map(s => s.residual), [6, 0]);
});

test("the portable worksheet includes the latest code, cards and citations", () => {
  execFileSync(process.execPath, ["viewer.mjs", "--check"]);
});

test("the JSON interface cites the same card for either direction without sending labels", () => {
  const reversed = read("seam.example.json");
  reversed.a[1].id = reversed.b[1].id = "private_sample_mark";
  const out = JSON.parse(execFileSync(process.execPath, ["check.mjs", "-"], {
    input: JSON.stringify(reversed), encoding: "utf8"
  }));
  assert.equal(out.evaluation.rule, "balance");
  assert.equal(out.evaluation.segments[0].to, "private_sample_mark");
  assert.ok(!JSON.stringify(out.ruleEvidence).includes("private_sample_mark"));
  assert.deepEqual(out.ruleEvidence.citation, read("proof/balance/cite.json"));
});
