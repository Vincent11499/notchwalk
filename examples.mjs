// Original synthetic measurements. Cumulative values are in millimetres.
const point = (id, mm) => ({ id, mm });
const line = (n, end = 200) => [point("Start", 0), point("N", n), point("End", end)];
const baseline = {
  basis: "stitch", direction: "same", tolerance: 1,
  a: line(80), b: line(90), ease: [0, 0]
};
export const cases = {
  balance: baseline,
  drift: { ...baseline, b: line(80, 206), ease: [0, 2] },
  fit: { ...baseline, b: line(86, 206), ease: [6, 0] },
  datum: { ...baseline, basis: "cut" },
  direction: { ...baseline, direction: "unknown" },
  marks: { ...baseline, b: [point("Start", 0), point("End", 200)] },
  allowance: { ...baseline, ease: [0] }
};

// Only the rule title travels to MCP. No measurements or user labels.
export const queries = {
  "balance": "Cancelling errors between notches",
  "drift": "Persistent length difference",
  "fit": "Interval acceptance after ease",
  "datum": "Stitching line reference",
  "direction": "Opposite starting ends",
  "marks": "Landmark sequence check",
  "allowance": "Signed ease schedule"
};
