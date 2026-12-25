// Local JSON in, structured diagnosis and verified rule citation out.
// The caller retains measurements. MCP only sees a public card title.
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { walk } from "./walk.mjs";
import { cases, queries } from "./examples.mjs";
import { withMount } from "./mount.mjs";
import { read, verify } from "./evidence.mjs";

const proof = fileURLToPath(new URL("./proof", import.meta.url));
const pin = read(join(proof, "pin.json"));
const arg = process.argv[2];
const input = arg ? JSON.parse(readFileSync(arg === "-" ? 0 : arg, "utf8")) : cases.balance;
const result = walk(input);
const {rule} = result;
const query = queries[rule];
const work = mkdtempSync(join(tmpdir(), "notchwalk-check-"));

try {
  const config = join(work, "config.json");
  writeFileSync(config, JSON.stringify({
    agentId: "tailor", auditDir: join(work, "audit"),
    mounts: [{
      id: "skills", path: join(proof, "notchwalk.v5"), ...pin,
      policyPath: join(proof, "policy.json"), agents: ["tailor"], principal: "box:reader"
    }]
  }));
  const hit = await withMount(config, async call => {
    const response = await call("knolo_search", {query, imageIds: ["skills"]});
    assert.equal(response.hits.length, 1);
    return response.hits[0];
  });
  const notePath = "cards/" + rule + "/SKILL.md";
  const note = readFileSync(new URL("./" + notePath, import.meta.url), "utf8").trimEnd();
  assert.equal(hit.match, "all");
  assert.equal(hit.stateRoot, pin.stateRoot);
  assert.ok(hit.excerpt.startsWith("source: " + notePath + "\n"));
  assert.equal(hit.excerpt.split("\n\n").slice(1).join("\n\n").trimEnd(), note);
  const {citation} = verify(proof, rule, pin, hit.objectId);
  console.log(JSON.stringify({
    evaluation: result,
    ruleEvidence: {query, path: notePath, note, objectId: hit.objectId, citation},
    scope: "The citation verifies retrieval of the rule only. Measurements and arithmetic are separate."
  }, null, 2));
} finally {
  rmSync(work, {recursive: true, force: true});
}
