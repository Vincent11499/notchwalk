// Build in a fresh directory. Publish only the image, policy, pins and
// redacted per-rule receipts. A normal replay never changes the evidence.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { walk } from "./walk.mjs";
import { cases, queries } from "./examples.mjs";
import { read, run, verify } from "./evidence.mjs";
import { withMount } from "./mount.mjs";

const base = dirname(fileURLToPath(import.meta.url));
const saved = join(base, "proof");
const record = process.argv.includes("--record");
const home = mkdtempSync(join(tmpdir(), "notchwalk-"));
const save = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const work = join(home, "proof");

function build() {
  const config = join(home, "source.json");
  const output = join(home, "build");
  const cards = join(home, "cards");
  // Explicit allowlist. No machine skill discovery, even on the publisher.
  for (const rule of Object.keys(queries)) {
    const part = join("cards", rule, "SKILL.md");
    mkdirSync(join(cards, rule), { recursive: true });
    copyFileSync(join(base, part), join(home, part));
  }
  save(config, {
    output, grokHome: home, agentId: "tailor", agents: ["tailor"],
    scopes: { skills: {roots: [cards]}, files: {roots: []},
      transcripts: {roots: []}, memory: {roots: []} }
  });
  run("box", "build", "--config", config);
  const report = run("box", "export", "--config", config, "--out", work, "--license", "Apache-2.0");
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.images.map(i => i.scope), ["skills"]);
  const { sha256, stateRoot, chunks } = report.images[0];
  assert.equal(chunks, Object.keys(queries).length);
  const pin = {sha256, stateRoot};
  const path = join(work, "notchwalk.v5");
  const policyPath = join(work, "policy.json");
  copyFileSync(join(work, "skills.v5"), path);
  copyFileSync(join(output, "policy.json"), policyPath);
  const check = run("cli", "verify", path);
  assert.equal(check.verified, true);
  assert.equal(check.stateRoot, stateRoot);
  save(join(work, "pin.json"), pin);
  const cfg = join(home, "mount.json");
  save(cfg, {
    agentId: "tailor", auditDir: join(home, "audit"),
    mounts: [{id: "skills", path, policyPath, ...pin, agents: ["tailor"], principal: "box:reader"}]
  });
  return { cfg, pin };
}

async function replay() {
  const {cfg, pin} = build();
  const files = ["notchwalk.v5", "policy.json", "pin.json"];
  if (!record) {
    for (const file of files) {
      assert.ok(readFileSync(join(work, file)).equals(readFileSync(join(saved, file))),
        "Rebuild changed " + file);
    }
  }
  console.log("Rebuilt", pin);
  await withMount(cfg, async call => {
    for (const [expected, input] of Object.entries(cases)) {
      const {status, rule} = walk(input);
      assert.equal(rule, expected);
      const result = await call("knolo_search", {query: queries[rule], imageIds: ["skills"]});
      assert.equal(result.hits.length, 1);
      const [hit] = result.hits;
      assert.equal(hit.match, "all");
      assert.equal(hit.stateRoot, pin.stateRoot);
      const source = "cards/" + rule + "/SKILL.md";
      const body = readFileSync(join(base, source), "utf8").trimEnd();
      assert.ok(hit.excerpt.startsWith("source: " + source + "\n"));
      assert.equal(hit.excerpt.split("\n\n").slice(1).join("\n\n").trimEnd(), body);
      const dir = join(work, rule);
      mkdirSync(dir);
      const bundle = join(dir, "bundle.json");
      const receipt = run("cli", "receipt", "export", hit.receiptId,
        "--config", cfg, "--out", bundle, "--redact");
      assert.equal(receipt.redactedCaller, true);
      const {verified, citation} = verify(work, rule, pin, hit.objectId);
      save(join(dir, "verify.json"), verified);
      save(join(dir, "cite.json"), citation);
      const names = ["bundle.json", "verify.json", "cite.json"];
      files.push(...names.map(name => join(rule, name)));
      if (!record) {
        const past = verify(saved, rule, pin, hit.objectId);
        assert.deepEqual(read(join(saved, rule, "verify.json")), past.verified);
        assert.deepEqual(read(join(saved, rule, "cite.json")), past.citation);
      }
      console.log(status.padEnd(6), rule.padEnd(10), "1 exact card, verify + cite OK");
    }
  });
  if (record) {
    for (const file of files) {
      mkdirSync(dirname(join(saved, file)), {recursive: true});
      copyFileSync(join(work, file), join(saved, file));
    }
    console.log("Recorded new bundles. Rebuild the viewer with node viewer.mjs.");
  }
}

try { await replay(); }
finally { rmSync(home, { recursive: true, force: true }); }
