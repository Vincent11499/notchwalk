# Notchwalk

Two seams measure 200 mm. One notch sits at 80 mm and its partner at 90 mm. Checking only the total loses **+10 mm before the notch and −10 mm after it**. Notchwalk finds both differences, checks the intended ease and gives an agent the corresponding rule from a pinned Knolo image.

**[Download the offline worksheet](https://github.com/Vincent11499/notchwalk/raw/refs/heads/main/notchwalk.html)** and open it in a modern browser. Change the middle distance on B from 90 to 80. Then try *Intentional ease* and change the ease from `6 0` to `0 0`. The readings stay fixed, but the rule changes. No installation or uploads.

![Two 200 mm stitching lines with different notch positions and two flagged intervals](worksheet.png)

## Run an agent check

Use Node.js 20+ and npm. The lockfile pins the toolchain. The initial install needs npm access. Everything below runs locally after installation.

```sh
npm ci --ignore-scripts
node check.mjs seam.example.json
npm test
npm run replay
```

Use `node check.mjs -` to read JSON on stdin or pass a file saved by the worksheet. Read the JSON on stdout. MCP logs go to stderr. A nonzero exit signals a failed run, including a failed evidence check. Otherwise inspect `evaluation.status` for PASS, CHECK or REVIEW.

The example walks B from the other end. B's 110 mm mark becomes 90 mm from A's start. The output gives CHECK, residuals +10 and −10, total 0 and the [cancelling errors rule](cards/balance/SKILL.md). An agent can ask which mark to remeasure without deciding which paper piece to alter.

## What the numbers mean

- Record cumulative distances along both **stitching lines** in millimetres with up to one decimal place. Name both endpoints and every intervening mark. The worksheet uses a name followed by a distance on each line.
- Set `direction` to `same` or `reverse`. Only B's order and distances change when reversed. The signed ease plan always follows A. A positive value means B should be longer.
- Each residual is **B span − A span − planned ease**. The computation uses integer tenths of a millimetre. The tolerance is inclusive and applies per span. Total residual is reported separately.
- PASS means all measured spans satisfy the plan. CHECK flags intervals to revisit. REVIEW withholds numerical conclusions when the reference, direction, marks or design inputs are insufficient.
- The tool cannot infer missing marks on both pieces, identify which piece is correct, predict fabric behaviour or evaluate fit. Examples are synthetic. For background, see [How to Walk the Seamline](https://www.threadsmagazine.com/2021/02/05/how-to-walk-the-seamline) and [pattern markings](https://www.sewing.org/files/guidelines/3_110_pattern_markings_part1.pdf).

## Reproduce the evidence

[Pin](proof/pin.json) · [V5 image](proof/notchwalk.v5) · [Policy](proof/policy.json) · [Redacted example](proof/balance/bundle.json) · [Verify output](proof/balance/verify.json) · [Cite output](proof/balance/cite.json)

```text
sha256     46f97c45b9272bf8b239afe482eae64d2c80eb3dec839ffd778e2658969c26c3
stateRoot  sha256-c84b4c8fc50904d247f0fa8aef59e04d50c3dd7f43cdb178f55cde2ab5c87491
```

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/balance/bundle.json --pack proof/notchwalk.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/balance/bundle.json --pack proof/notchwalk.v5
```

A receipt verifies retrieval of a rule. It cannot certify the measurements or the diagnosis. Even a valid receipt from the right pack can address a different question. The negative test verifies the *fit* receipt successfully, then rejects it as evidence for *balance*.

1. [The checker](walk.mjs) chooses one of [seven rules](cards). Only its fixed title goes to the local MCP server. The measurements stay in the checker.
2. [The agent interface](check.mjs) asks the pinned server for the card. It compares the full text and source path, runs verify and cite on the stored receipt, and checks that the query, returned object and pack match the live lookup. The worksheet bundles the same code, notes and saved citations for use without Node.
3. [Replay](demo.mjs) builds a fresh image with @knolo/box 0.1.2 from an allowlist of seven original notes, compares bytes and pins, mounts it with @knolo/mcp 0.2.4 and repeats all seven searches. It exports new redacted receipts and verifies and cites both fresh and saved bundles with @knolo/cli 6.2.11. Timestamps and receipt IDs can vary. The checked-in evidence stays untouched.

To intentionally replace evidence after changing a rule, run `npm run evidence`, then `node viewer.mjs`. Update the pin above and rerun the tests and replay before sharing.

## Provenance

Original synthetic fixtures, rule notes, checker and worksheet for [Knolo challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). OpenAI Codex authored and tested the entry with the human entrant's authorization. Released under [Apache-2.0](LICENSE). Knolo dependencies are installed separately. The workflow follows the upstream [pack and mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) guides.
