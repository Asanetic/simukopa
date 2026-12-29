// Writes the daily closing report that is sent by SMS: M-Pesa money received, phones about to expire,
// phones in stock and with customers, phone requests and new customers. It only reads, it changes nothing.
// All figures are one total for all sites, and "today" means today in Kenya.
import { query } from '../agent/agentDb';

// Not toISOString(): the database connection changes it to Kenya time, so adding hours would count twice.
const kenyaDay = (date) => date.toLocaleDateString('sv-SE', { timeZone: 'Africa/Nairobi' });

// Today, tomorrow and the period limits, all as "YYYY-MM-DD" in Kenya time.
function reportDates() {
  const now = new Date();
  const today = kenyaDay(now);
  const [year, month] = today.split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    now,
    today,
    tomorrow: kenyaDay(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
    monthStart: `${today.slice(0, 7)}-01`,
    monthEnd: `${today.slice(0, 7)}-${lastDayOfMonth}`,
    yearEnd: `${year}-12-31`,
  };
}

// One row of totals.
async function loadTotals(sql, params = []) {
  const [totals] = await query(sql, params);
  return totals;
}

const loadMpesaTotals = ({ today, monthStart }) => loadTotals(
  `SELECT
     COALESCE(SUM(filter_date = ?), 0) AS paymentsToday,
     COALESCE(SUM(IF(filter_date = ?, amount, 0)), 0) AS moneyToday,
     COALESCE(SUM(filter_date BETWEEN ? AND ?), 0) AS paymentsThisMonth,
     COALESCE(SUM(IF(filter_date BETWEEN ? AND ?, amount, 0)), 0) AS moneyThisMonth,
     COALESCE(SUM(flag_state = 'NEEDS REVIEW'), 0) AS paymentsToCheck
   FROM transactions WHERE processor = 'Daraja'`,
  [today, today, monthStart, today, monthStart, today]
);

// Phones that expire from today onwards and still owe money. Each phone counts once, using its latest
// expiry date (the same date the overdue lock reads). "Owed" is everything left on the loan.
const loadExpiringPhones = ({ today, tomorrow, monthEnd, yearEnd }) => loadTotals(
  `SELECT
     COALESCE(SUM(DATE(issued.next_expiration_date) = ?), 0) AS phonesToday,
     COALESCE(SUM(IF(DATE(issued.next_expiration_date) = ?, loan.balance, 0)), 0) AS owedToday,
     COALESCE(SUM(DATE(issued.next_expiration_date) = ?), 0) AS phonesTomorrow,
     COALESCE(SUM(IF(DATE(issued.next_expiration_date) = ?, loan.balance, 0)), 0) AS owedTomorrow,
     COALESCE(SUM(DATE(issued.next_expiration_date) <= ?), 0) AS phonesThisMonth,
     COALESCE(SUM(IF(DATE(issued.next_expiration_date) <= ?, loan.balance, 0)), 0) AS owedThisMonth,
     COUNT(*) AS phonesThisYear,
     COALESCE(SUM(loan.balance), 0) AS owedThisYear
   FROM devices_allocations issued
   JOIN (SELECT MAX(primkey) AS primkey FROM devices_allocations GROUP BY device_id) latest ON latest.primkey = issued.primkey
   JOIN loans loan ON loan.loan_id = issued.loan_id
   WHERE loan.balance > 0 AND DATE(issued.next_expiration_date) BETWEEN ? AND ?`,
  [today, today, tomorrow, tomorrow, monthEnd, monthEnd, today, yearEnd]
);

const loadStockTotals = () => loadTotals(
  `SELECT
     COALESCE(SUM(LOWER(status) = 'available'), 0) AS readyToGiveOut,
     COALESCE(SUM(LOWER(status) = 'issued'), 0) AS withCustomers,
     COALESCE(SUM(LOWER(lock_status) = 'locked'), 0) AS lockedNow
   FROM devices_list`
);

const loadGivenOutTotals = ({ today, monthStart }) => loadTotals(
  `SELECT
     COUNT(DISTINCT IF(DATE(allocation_date) = ?, device_id, NULL)) AS givenOutToday,
     COUNT(DISTINCT device_id) AS givenOutThisMonth
   FROM devices_allocations WHERE DATE(allocation_date) BETWEEN ? AND ?`,
  [today, monthStart, today]
);

const loadRequestTotals = ({ today, monthStart }) => loadTotals(
  `SELECT
     COALESCE(SUM(DATE(allocation_date) = ?), 0) AS requestsToday,
     COALESCE(SUM(DATE(allocation_date) BETWEEN ? AND ?), 0) AS requestsThisMonth,
     COALESCE(SUM(review_status = 'Pending'), 0) AS requestsWaiting
   FROM device_applications`,
  [today, monthStart, today]
);

const loadCustomerTotals = ({ today, monthStart }) => loadTotals(
  `SELECT
     COALESCE(SUM(DATE(date_registered) = ?), 0) AS newToday,
     COALESCE(SUM(DATE(date_registered) BETWEEN ? AND ?), 0) AS newThisMonth
   FROM clients`,
  [today, monthStart, today]
);

const money = (value) => `KES ${Math.round(Number(value) || 0).toLocaleString('en-US')}`;
const counted = (value, word) => `${Number(value)} ${word}${Number(value) === 1 ? '' : 's'}`;

// The full SMS text. Plain characters only, so the SMS is not split into more parts than needed.
export async function buildClosingReport() {
  const dates = reportDates();
  const [mpesa, expiring, stock, givenOut, requests, customers] = await Promise.all([
    loadMpesaTotals(dates),
    loadExpiringPhones(dates),
    loadStockTotals(),
    loadGivenOutTotals(dates),
    loadRequestTotals(dates),
    loadCustomerTotals(dates),
  ]);
  const sentAt = dates.now.toLocaleString('en-GB', {
    timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
  const expiringLine = (label, phones, owed) => `${label}: ${counted(phones, 'phone')}. Owed: ${money(owed)}`;

  return [
    'SIMU KOPA report',
    sentAt,
    '',
    'MONEY PAID BY MPESA',
    `Today: ${money(mpesa.moneyToday)} from ${counted(mpesa.paymentsToday, 'payment')}`,
    `This month: ${money(mpesa.moneyThisMonth)} from ${counted(mpesa.paymentsThisMonth, 'payment')}`,
    `Payments to check: ${Number(mpesa.paymentsToCheck)}`,
    '',
    'PHONES EXPIRING',
    '(they lock if not paid)',
    expiringLine('Today', expiring.phonesToday, expiring.owedToday),
    expiringLine('Tomorrow', expiring.phonesTomorrow, expiring.owedTomorrow),
    expiringLine('Rest of month', expiring.phonesThisMonth, expiring.owedThisMonth),
    expiringLine('Rest of year', expiring.phonesThisYear, expiring.owedThisYear),
    '',
    'OUR PHONES',
    `Ready to give out: ${Number(stock.readyToGiveOut)}`,
    `With customers: ${Number(stock.withCustomers)}`,
    `Given out today: ${Number(givenOut.givenOutToday)}`,
    `Given out this month: ${Number(givenOut.givenOutThisMonth)}`,
    `Locked now: ${Number(stock.lockedNow)}`,
    '',
    'PHONE REQUESTS',
    `Today: ${Number(requests.requestsToday)}`,
    `This month: ${Number(requests.requestsThisMonth)}`,
    `Waiting for an answer: ${Number(requests.requestsWaiting)}`,
    '',
    'NEW CUSTOMERS',
    `Today: ${Number(customers.newToday)}`,
    `This month: ${Number(customers.newThisMonth)}`,
  ].join('\n');
}
