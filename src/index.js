const BPS = 10_000n;

function integer(value, field, minimum = 0n, maximum) {
  if (typeof value !== 'bigint' && !Number.isSafeInteger(value)) {
    throw new TypeError(`${field} must be a safe integer or bigint`);
  }
  const result = BigInt(value);
  if (result < minimum || (maximum !== undefined && result > maximum)) {
    throw new RangeError(`${field} must be at least ${minimum}${maximum === undefined ? '' : ` and at most ${maximum}`}`);
  }
  return result;
}

function roundHalfUp(numerator, denominator) {
  return (numerator + denominator / 2n) / denominator;
}

function grossUp(cents, actualBps, targetBps) {
  return actualBps < targetBps ? roundHalfUp(cents * targetBps, actualBps) : cents;
}

/** Calculate a controllable expense ceiling from the anchor-year allowed pool. */
export function calculateCapCents({ mode, anchorCents, annualIncreaseBps, yearsSinceAnchor }) {
  const anchor = integer(anchorCents, 'anchorCents');
  const rate = integer(annualIncreaseBps, 'annualIncreaseBps', 0n, BPS);
  const years = integer(yearsSinceAnchor, 'yearsSinceAnchor', 0n, 1000n);

  switch (mode) {
    case 'cumulative':
      return roundHalfUp(anchor * (BPS + rate * years), BPS);
    case 'compounded':
      return roundHalfUp(anchor * (BPS + rate) ** years, BPS ** years);
    default:
      throw new RangeError('Cap mode must be cumulative or compounded');
  }
}

/** Normalize the expense pools, apply the lease limits, and reconcile posted advances. */
export function reconcileCam({
  propertyArea,
  tenantArea,
  fixedControllableCents = 0n,
  variableControllableCents = 0n,
  fixedUncontrollableCents = 0n,
  variableUncontrollableCents = 0n,
  actualOccupancyBps = BPS,
  targetOccupancyBps = BPS,
  cap = null,
  baseYearStopCents = 0n,
  advancesCents = 0n,
}) {
  const area = integer(propertyArea, 'propertyArea', 1n);
  const leased = integer(tenantArea, 'tenantArea', 1n, area);
  const actual = integer(actualOccupancyBps, 'actualOccupancyBps', 1n, BPS);
  const target = integer(targetOccupancyBps, 'targetOccupancyBps', 1n, BPS);
  const fixedControllable = integer(fixedControllableCents, 'fixedControllableCents');
  const variableControllable = integer(variableControllableCents, 'variableControllableCents');
  const fixedUncontrollable = integer(fixedUncontrollableCents, 'fixedUncontrollableCents');
  const variableUncontrollable = integer(variableUncontrollableCents, 'variableUncontrollableCents');
  const stop = integer(baseYearStopCents, 'baseYearStopCents');
  const advances = integer(advancesCents, 'advancesCents');

  const grossedVariableControllableCents = grossUp(variableControllable, actual, target);
  const grossedVariableUncontrollableCents = grossUp(variableUncontrollable, actual, target);
  const normalizedControllableCents = fixedControllable + grossedVariableControllableCents;
  const normalizedUncontrollableCents = fixedUncontrollable + grossedVariableUncontrollableCents;
  const capCents = cap === null ? null : calculateCapCents(cap);
  const allowedControllableCents = capCents !== null && capCents < normalizedControllableCents
    ? capCents
    : normalizedControllableCents;
  const recoverableCents = allowedControllableCents + normalizedUncontrollableCents;
  const appliedStopCents = stop < recoverableCents ? stop : recoverableCents;
  const billablePoolCents = recoverableCents - appliedStopCents;
  const tenantChargeCents = roundHalfUp(billablePoolCents * leased, area);

  return {
    shareNumerator: leased,
    shareDenominator: area,
    grossedVariableControllableCents,
    grossedVariableUncontrollableCents,
    normalizedControllableCents,
    normalizedUncontrollableCents,
    capCents,
    capReductionCents: normalizedControllableCents - allowedControllableCents,
    allowedControllableCents,
    recoverableCents,
    appliedStopCents,
    billablePoolCents,
    tenantChargeCents,
    advancesCents: advances,
    trueUpCents: tenantChargeCents - advances,
  };
}
