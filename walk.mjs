// All distances are in mm at the interface. Keep integer tenths internally,
// including when adding signed amounts of ease over many intervals.
function tenths(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const scaled = value * 10;
  return Number.isSafeInteger(scaled) && scaled / 10 === value ? BigInt(scaled) : null;
}

function mm(ticks) {
  const value = Number(ticks) / 10;
  return tenths(value) === ticks ? value : null;
}

function review(rule, message) {
  return { status: "REVIEW", rule, message, segments: [], totals: null };
}

function readMarks(points) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const seen = new Set();
  const marks = [];
  let previous = null;
  for (const point of points) {
    if (!point || typeof point !== "object" || Array.isArray(point)) return null;
    const { id } = point;
    if (typeof id !== "string" || !id || id.trim() !== id || seen.has(id)) return null;
    const at = tenths(point.mm);
    if (at === null || (previous === null ? at !== 0n : at <= previous)) return null;
    marks.push({ id, at });
    seen.add(id);
    previous = at;
  }
  return marks;
}

function within(value, limit) {
  return value >= -limit && value <= limit;
}

/**
 * Compare two measured stitching lines at corresponding marks.
 * Ease always follows A's intervals, even when B is reversed.
 * A positive residual means B is longer than A plus the intended ease.
 */
export function walk(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) || input.basis !== "stitch") {
    return review("datum", "Measure both pieces along the stitching line and confirm the measurement basis.");
  }
  if (input.direction !== "same" && input.direction !== "reverse") {
    return review("direction", "Confirm whether B runs in the same or opposite direction as A.");
  }

  const a = readMarks(input.a);
  const b = readMarks(input.b);
  if (!a || !b) {
    return review("marks", "Use unique mark IDs and at least two positions per piece. Start at 0 and increase in steps of 0.1 mm or larger, with at most one decimal place.");
  }
  const lengthA = a[a.length - 1].at;
  const lengthB = b[b.length - 1].at;
  if (input.direction === "reverse") {
    // Only the private copy changes. Validate raw positions before reversing.
    b.reverse();
    for (const mark of b) mark.at = lengthB - mark.at;
  }
  if (a.length !== b.length || a.some((mark, i) => mark.id !== b[i].id)) {
    return review("marks", "Match every mark ID, including both endpoints, in the selected walking direction.");
  }

  const limit = tenths(input.tolerance);
  if (limit === null || limit < 0n) {
    return review("allowance", "Enter a non-negative tolerance in mm with at most one decimal place.");
  }
  if (!Array.isArray(input.ease) || input.ease.length !== a.length - 1) {
    return review("allowance", "Enter the intended ease for every interval in A order. Use 0 for no ease.");
  }

  const segments = [];
  let totalEase = 0n;
  for (let i = 1; i < a.length; i++) {
    const ease = tenths(input.ease[i - 1]);
    if (ease === null) {
      return review("allowance", "Use signed numbers for ease in mm, with at most one decimal place.");
    }
    const spanA = a[i].at - a[i - 1].at;
    const spanB = b[i].at - b[i - 1].at;
    if (spanA + ease <= 0n) {
      return review("allowance", "Each planned length on B must remain positive after ease.");
    }
    const residual = spanB - spanA - ease;
    const segment = {
      from: a[i - 1].id, to: a[i].id,
      a: mm(spanA), b: mm(spanB), ease: mm(ease),
      residual: mm(residual), ok: within(residual, limit),
    };
    if (segment.a === null || segment.b === null) {
      return review("marks", "An interval is too large to report accurately in tenths of a millimeter.");
    }
    if (segment.residual === null) {
      return review("allowance", "An interval difference is too large to report accurately.");
    }
    segments.push(segment);
    totalEase += ease;
  }

  const net = lengthB - lengthA - totalEase;
  const totals = { a: mm(lengthA), b: mm(lengthB), ease: mm(totalEase), residual: mm(net) };
  if (totals.ease === null || totals.residual === null) {
    return review("allowance", "The total is too large to report accurately in tenths of a millimeter.");
  }
  if (segments.every(segment => segment.ok)) {
    return { status: "PASS", rule: "fit", message: "Every interval is within tolerance after ease.", segments, totals };
  }
  if (within(net, limit)) {
    return { status: "CHECK", rule: "balance", message: "The total is within tolerance, but individual intervals are out. Check the position of the intervening marks.", segments, totals };
  }
  return { status: "CHECK", rule: "drift", message: "The total and at least one interval exceed tolerance after ease. Recheck the marked intervals.", segments, totals };
}
