import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateCapCents, reconcileCam } from '../src/index.js';

const cap = { anchorCents: 10_000_000, annualIncreaseBps: 500, yearsSinceAnchor: 3 };
const lease = {
  propertyArea: 20_000,
  tenantArea: 2_000,
  fixedControllableCents: 2_000_000,
  variableControllableCents: 8_000_000,
  fixedUncontrollableCents: 4_000_000,
  actualOccupancyBps: 8_000,
  targetOccupancyBps: 10_000,
  baseYearStopCents: 10_000_000,
  advancesCents: 500_000,
};

test('cumulative and compounded caps share the anchor and diverge over three years', () => {
  assert.equal(calculateCapCents({ ...cap, mode: 'cumulative' }), 11_500_000n);
  assert.equal(calculateCapCents({ ...cap, mode: 'compounded' }), 11_576_250n);
  for (const mode of ['cumulative', 'compounded']) {
    assert.equal(calculateCapCents({ ...cap, mode, yearsSinceAnchor: 0 }), 10_000_000n);
    assert.equal(calculateCapCents({ ...cap, mode, yearsSinceAnchor: 1 }), 10_500_000n);
  }
  assert.equal(calculateCapCents({
    mode: 'compounded', anchorCents: 1, annualIncreaseBps: 4_000, yearsSinceAnchor: 2,
  }), 2n);
});

test('gross-up precedes the cap, stop, area share and signed true-up', () => {
  const result = reconcileCam({ ...lease, cap: { ...cap, mode: 'cumulative' } });
  assert.deepEqual(result, {
    shareNumerator: 2_000n,
    shareDenominator: 20_000n,
    grossedVariableControllableCents: 10_000_000n,
    grossedVariableUncontrollableCents: 0n,
    normalizedControllableCents: 12_000_000n,
    normalizedUncontrollableCents: 4_000_000n,
    capCents: 11_500_000n,
    capReductionCents: 500_000n,
    allowedControllableCents: 11_500_000n,
    recoverableCents: 15_500_000n,
    appliedStopCents: 10_000_000n,
    billablePoolCents: 5_500_000n,
    tenantChargeCents: 550_000n,
    advancesCents: 500_000n,
    trueUpCents: 50_000n,
  });
  assert.equal(reconcileCam({ ...lease, cap: { ...cap, mode: 'compounded' } }).trueUpCents, 57_625n);
});

test('variable uncapped costs gross up while fixed costs pass through', () => {
  const result = reconcileCam({
    ...lease,
    variableUncontrollableCents: 800n,
    cap: { ...cap, mode: 'cumulative', anchorCents: 0 },
  });
  assert.equal(result.recoverableCents, 4_001_000n);
  assert.equal(result.appliedStopCents, 4_001_000n);
  assert.equal(result.tenantChargeCents, 0n);
  assert.equal(result.trueUpCents, -500_000n);
});

test('occupancy at or above target leaves variable expenses unchanged', () => {
  for (const actualOccupancyBps of [8_000, 9_000, 10_000]) {
    const result = reconcileCam({ ...lease, actualOccupancyBps, targetOccupancyBps: 8_000 });
    assert.equal(result.capCents, null);
    assert.equal(result.normalizedControllableCents, 10_000_000n);
  }
});

test('cap ceiling never raises actual CAM and a covered tenant can close at zero', () => {
  const result = reconcileCam({
    propertyArea: 2,
    tenantArea: 1,
    fixedControllableCents: 1,
    cap: { ...cap, mode: 'cumulative' },
    advancesCents: 1,
  });
  assert.equal(result.capReductionCents, 0n);
  assert.equal(result.tenantChargeCents, 1n);
  assert.equal(result.trueUpCents, 0n);
});

test('safe numeric inputs and large bigint inputs retain integer-cent precision', () => {
  const result = reconcileCam({
    propertyArea: 2n, tenantArea: 1,
    fixedControllableCents: 9_007_199_254_740_993n,
    advancesCents: 4_503_599_627_370_496n,
  });
  assert.equal(result.tenantChargeCents, 4_503_599_627_370_497n);
  assert.equal(result.trueUpCents, 1n);
});

test('invalid area, occupancy, costs and caps are rejected', () => {
  for (const [override, message] of [
    [{ propertyArea: 0 }, /propertyArea/],
    [{ tenantArea: 20_001 }, /tenantArea/],
    [{ actualOccupancyBps: 0 }, /actualOccupancyBps/],
    [{ targetOccupancyBps: 10_001 }, /targetOccupancyBps/],
    [{ fixedControllableCents: Number.MAX_SAFE_INTEGER + 1 }, /fixedControllableCents/],
    [{ advancesCents: 1.5 }, /advancesCents/],
    [{ baseYearStopCents: -1n }, /baseYearStopCents/],
    [{ cap: { ...cap, mode: 'wrong' } }, /Cap mode/],
    [{ cap: { ...cap, mode: 'compounded', yearsSinceAnchor: 1_001 } }, /yearsSinceAnchor/],
  ]) {
    assert.throws(() => reconcileCam({ ...lease, ...override }), message);
  }
});
