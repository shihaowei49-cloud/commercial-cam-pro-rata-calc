# Commercial CAM pro-rata calculator

An MIT-licensed ESM library for reconciling a tenant's common area maintenance (CAM) bill under a commercial triple-net lease. It returns the building expense pools, adjustments, tenant charge, and signed true-up in integer cents.

[Interactive CAM calculator](https://shihaowei49-cloud.github.io/commercial-cam-pro-rata-calc/)

## Quick start

Use Node.js 20 or later, or import the ESM module in a modern browser. Run the example from a checkout.

```js
import { reconcileCam } from './src/index.js';

const statement = reconcileCam({
  propertyArea: 20_000,
  tenantArea: 2_000,
  fixedControllableCents: 2_000_000,
  variableControllableCents: 8_000_000,
  fixedUncontrollableCents: 4_000_000,
  actualOccupancyBps: 8_000,
  targetOccupancyBps: 10_000,
  cap: {
    mode: 'cumulative',
    anchorCents: 10_000_000,
    annualIncreaseBps: 500,
    yearsSinceAnchor: 3,
  },
  baseYearStopCents: 10_000_000,
  advancesCents: 500_000,
});

console.log(statement.tenantChargeCents); // 550000n ($5,500.00)
console.log(statement.trueUpCents);       //  50000n ($500.00 due)
```

## Inputs and calculation order

All numeric inputs accept a safe integer or a `bigint`. Money is in cents and rates are in basis points, where `500` is 5%. Each area's unit can be any common integer unit, such as square feet or hundredths of a square meter. Both areas must be positive, and tenant area may equal building area.

1. **Gross up variable expenses.** For each variable pool, multiply by target occupancy divided by actual occupancy when actual occupancy is below the target. Round each adjusted pool to cents, half up. Fixed expenses pass through at cost. Occupancy ranges from 1 to 10,000 basis points and defaults to 10,000 for both actual and target.
2. **Cap controllable expenses.** Add fixed controllable expenses to the grossed-up variable controllable pool. Cap that subtotal at the specified ceiling. The uncapped fixed and variable items add to the allowed subtotal to form the recoverable building pool.
3. **Apply the base-year stop.** Enter the stop in building-level cents. Subtract it from the recoverable pool, with a floor of zero. The caller supplies any base-year normalization required by the lease.
4. **Allocate and reconcile.** Multiply the remaining pool by the exact tenant-to-building area fraction, then round the tenant charge to cents, half up. Subtract tenant advances. A positive `trueUpCents` is due, a negative amount is a credit, and zero is settled.

All four expense inputs, the stop, and advances default to zero. Set `cap: null` or omit it for an uncapped lease. The result includes `shareNumerator`, `shareDenominator`, `normalizedControllableCents`, `capCents`, `capReductionCents`, `recoverableCents`, `appliedStopCents`, `billablePoolCents`, `tenantChargeCents`, `advancesCents`, and `trueUpCents`, plus the gross-up and allowed-pool subtotals. Money and area outputs are `bigint`. `capCents` is `null` when uncapped. To serialize a result to JSON, convert each `bigint` to a decimal string.

### Cap methods

`calculateCapCents(cap)` returns either ceiling in cents. Supply the allowed controllable pool for the anchor year and the number of elapsed years. Cap rates range from 0 to 10,000 basis points and the supported elapsed range is 0 to 1,000 years.

| Mode | Ceiling before cent rounding | $100,000 anchor, 5%, year 3 |
| --- | --- | ---: |
| `cumulative` | anchor × (1 + rate × years) | $115,000.00 |
| `compounded` | anchor × (1 + rate)^years | $115,762.50 |

Both modes round the final ceiling once. The compounded mode grows the contractual ceiling from the supplied anchor. For a lease that limits growth from each year's actual allowed expenses, use the preceding year's allowed pool as the anchor and set elapsed years to 1.

## Tests and Pages

Run `node --test` from the checkout. Serve the demo locally with `python3 -m http.server 8000 --directory docs` and visit `http://localhost:8000/`. For GitHub Pages, use the publication branch's `/docs` folder. If you edit the library, sync the Pages copy with `cp src/index.js docs/lib.js`.

Related workflows include reconciliation packs and rent ledgers. [CAMReconPack](https://camrecon.shihaoeth.site/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_3) · [RentLedgerPack](https://rentledger.shihaoeth.site/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_3)

[MIT license](./LICENSE)
