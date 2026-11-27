import { reconcileCam } from './lib.js';

const form = document.querySelector('#calculator');
const report = document.querySelector('#report');
const errorMessage = document.querySelector('#error');
const ledger = document.querySelector('#ledger');
const whole = new Intl.NumberFormat('en-US');

function integer(data, name, label) {
  const value = data.get(name).trim();
  if (!/^[0-9]+$/.test(value)) throw new Error(`${label} needs a whole number.`);
  return BigInt(value);
}

function hundredths(data, name, label) {
  const value = data.get(name).trim();
  if (!/^(?:[0-9]+(?:\.[0-9]{0,2})?|\.[0-9]{1,2})$/.test(value)) {
    throw new Error(`${label} needs a number with up to two decimal places.`);
  }
  const [units, fraction = ''] = value.split('.');
  return BigInt(units || '0') * 100n + BigInt(fraction.padEnd(2, '0'));
}

function money(cents) {
  const amount = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}$${whole.format(amount / 100n)}.${String(amount % 100n).padStart(2, '0')}`;
}

function render(result) {
  const balance = result.trueUpCents;
  document.querySelector('#status').textContent = balance > 0n ? 'Tenant owes' : balance < 0n ? 'Tenant credit' : 'Settled';
  document.querySelector('#total').textContent = money(balance < 0n ? -balance : balance);
  const rows = [
    ['Tenant area share', `${whole.format(result.shareNumerator)} / ${whole.format(result.shareDenominator)}`],
    ['Variable controllable after gross-up', money(result.grossedVariableControllableCents)],
    ['Variable uncontrollable after gross-up', money(result.grossedVariableUncontrollableCents)],
    ['Normalized controllable pool', money(result.normalizedControllableCents)],
    ['Controllable cap', result.capCents === null ? 'No cap' : money(result.capCents)],
    ['Cap reduction', money(result.capReductionCents)],
    ['Allowed controllable pool', money(result.allowedControllableCents)],
    ['Normalized uncontrollable pool', money(result.normalizedUncontrollableCents)],
    ['Recoverable building pool', money(result.recoverableCents)],
    ['Base-year stop applied', money(result.appliedStopCents)],
    ['Billable building pool', money(result.billablePoolCents)],
    ['Tenant charge', money(result.tenantChargeCents)],
    ['Tenant advances', money(result.advancesCents)],
  ];
  ledger.replaceChildren(...rows.map(([label, value]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const amount = document.createElement('dd');
    term.textContent = label;
    amount.textContent = value;
    row.append(term, amount);
    return row;
  }));
}

function update() {
  try {
    const data = new FormData(form);
    const mode = data.get('capMode');
    const cap = mode === 'none' ? null : {
      mode,
      anchorCents: hundredths(data, 'anchor', 'Anchor pool'),
      annualIncreaseBps: hundredths(data, 'increase', 'Annual cap increase'),
      yearsSinceAnchor: integer(data, 'years', 'Years from anchor'),
    };
    const result = reconcileCam({
      propertyArea: integer(data, 'propertyArea', 'Property area'),
      tenantArea: integer(data, 'tenantArea', 'Tenant area'),
      actualOccupancyBps: hundredths(data, 'actual', 'Actual occupancy'),
      targetOccupancyBps: hundredths(data, 'target', 'Gross-up target'),
      fixedControllableCents: hundredths(data, 'fixedControllable', 'Fixed controllable cost'),
      variableControllableCents: hundredths(data, 'variableControllable', 'Variable controllable cost'),
      fixedUncontrollableCents: hundredths(data, 'fixedUncontrollable', 'Fixed uncontrollable cost'),
      variableUncontrollableCents: hundredths(data, 'variableUncontrollable', 'Variable uncontrollable cost'),
      baseYearStopCents: hundredths(data, 'stop', 'Base-year stop'),
      advancesCents: hundredths(data, 'advances', 'Tenant advances'),
      cap,
    });
    render(result);
    errorMessage.hidden = true;
    report.hidden = false;
  } catch (error) {
    report.hidden = true;
    errorMessage.hidden = false;
    errorMessage.textContent = error.message;
  }
}

function toggleCap() {
  const disabled = form.elements.namedItem('capMode').value === 'none';
  for (const name of ['anchor', 'increase', 'years']) {
    form.elements.namedItem(name).disabled = disabled;
  }
}

form.elements.namedItem('capMode').addEventListener('change', toggleCap);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  update();
});
toggleCap();
update();
