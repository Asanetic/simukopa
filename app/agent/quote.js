// Loan figures from a Dime product's settings (used by the screens and the server).
// Interest is calculated flat on the loan amount; Dime's own reply wins once it has one.
const DAYS = { day: 1, week: 7, month: 30, year: 365 };
const days = (period) => DAYS[String(period || '').toLowerCase().replace(/(ly|s)$/, '').replace(/^dai$/, 'day')] || 0;
const money = (n) => Math.ceil(Math.round(n * 10000) / 100) / 100;

// paid by M-Pesa at application: 20% of the cash price plus a processing fee; the loan covers the rest
export const DEPOSIT_RATE = 0.2;
export const PROCESSING_FEE = 1000;
export function upfront(price) {
  const deposit = Math.ceil((Number(price) || 0) * DEPOSIT_RATE);
  return { deposit, fee: PROCESSING_FEE, due: deposit + PROCESSING_FEE, loan: money((Number(price) || 0) - deposit) };
}

export function quote(settings, amount) {
  const s = settings || {};
  const principal = Number(amount) || 0;
  const rate = Number(s.interest) || 0;
  const count = Number(s.num_of_repayments) || 0;
  const duration = (Number(s.duration_frequency) || 0) * days(s.duration_period);
  const periods = days(s.interest_period) ? duration / days(s.interest_period) : 0;
  if (!(principal > 0) || !count || !duration || (rate && !periods)) return null;

  const interest = s.interest_type === 'percentage' ? principal * (rate / 100) * periods : rate * periods;
  const total = money(principal + interest);
  const every = duration / count;
  const frequency = every <= 1.5 ? 'DAILY' : every <= 10 ? 'WEEKLY' : 'MONTHLY';
  const fees = money((Number(s.upfront_flat_fee) || 0) + principal * ((Number(s.upfront_percent_fee) || 0) / 100));

  return { principal, total, fees, count, frequency, installment: money(total / count), minimum: Number(s.minimum_amount) || 0 };
}

const PERIOD = { MONTHLY: ['Monthly', 'months'], WEEKLY: ['Weekly', 'weeks'], DAILY: ['Daily', 'days'] };
export const planLabel = ({ frequency, count }) => `${PERIOD[frequency][0]}, ${count} ${PERIOD[frequency][1]}`;

// searched and pre-selected when allocating, in the agent portal and the back office
export const DEFAULT_PRODUCT = 'Kopa Simu';
export const pickDefault = (list) => list.find((p) => String(p.name).toLowerCase() === DEFAULT_PRODUCT.toLowerCase()) || list[0];
