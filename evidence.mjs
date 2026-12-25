import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { bin } from "./mount.mjs";
import { queries } from "./examples.mjs";

export const read = path => JSON.parse(readFileSync(path, "utf8"));
export const run = (name, ...args) => JSON.parse(execFileSync(
  process.execPath, [bin(name), ...args], { encoding: "utf8", timeout: 30000 }
));

// Check which rule was returned *after* the CLI verifies the bundle.
// An intact receipt from another rule in this very same pack is still wrong.
export function bind(rule, bundle, pin, objectId) {
  assert.deepEqual(bundle.pack, { byteSha256: pin.sha256, stateRoot: pin.stateRoot });
  assert.equal(bundle.redacted.caller, true);
  const { receipt } = bundle;
  assert.equal(receipt.query, queries[rule], "receipt is for a different rule");
  assert.equal(receipt.match, "all");
  assert.equal(receipt.hitCount, 1);
  assert.deepEqual(receipt.queryResult.hits, [{ objectId, kind: "chunk" }]);
  assert.deepEqual(receipt.returned.map(hit => hit.objectId), [objectId]);
  assert.equal(receipt.authorization.decision, "allow");
}

export function verify(dir, rule, pin, objectId) {
  const pack = join(dir, "notchwalk.v5");
  const file = join(dir, rule, "bundle.json");
  const cli = action => run("cli", "receipt", action, file, "--pack", pack);
  const verified = cli("verify");
  const citation = cli("cite");
  assert.equal(verified.ok, true);
  assert.equal(verified.integrity, "record-and-replay");
  assert.equal(verified.decision, "allow");
  assert.equal(verified.byteSha256, pin.sha256);
  assert.equal(verified.stateRoot, pin.stateRoot);
  assert.equal(citation.version, "knolo-verified-answer-v1");
  const bundle = read(file);
  assert.deepEqual(citation.pack, bundle.pack);
  assert.equal(verified.receiptId, bundle.receipt.receiptId);
  bind(rule, bundle, pin, objectId);
  return { verified, citation };
}
