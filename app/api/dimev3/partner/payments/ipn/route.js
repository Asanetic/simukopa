// POST /api/dimev3/partner/payments/ipn
// Receives a payment notification from Dime Loans, records it in
// loans_repayments, reduces loans.balance, SMSes the client and, when the
// payment covers at least one installment, moves the phone's expiry and UNLOCKs it on PayTrigger.
//
// Optional sender check: set DIME_IPN_SECRET in env; Dime must then send it
// in the "x-ipn-secret" header. Unset = no check (dev only).

import { NextResponse } from 'next/server';
import {
  magicRandomStr,
  mosyFlexQuickSel,
  mosySqlInsert,
  mosySqlUpdate,
} from '../../../../apiUtils/dataControl/dataUtils';
import { mosySendSMS } from '../../../../apiUtils/dataControl/send-sms';
import { updatePhoneForPayment } from '../loanPayment';

const esc = (v = '') => String(v).split('\\').join('\\\\').split("'").join("''");
const clean = (v) => String(v ?? '').trim();

function toSqlDateTime(input) {
  const d = input ? new Date(input) : new Date();
  const dt = isNaN(d.getTime()) ? new Date() : d;
  return dt.toISOString().slice(0, 19).replace('T', ' ');
}

const fail = (status, code, message) =>
  NextResponse.json({ status: 'error', code, message }, { status });

export async function POST(request) {
  try {
    const secret = process.env.DIME_IPN_SECRET;
    if (secret && request.headers.get('x-ipn-secret') !== secret) {
      return fail(401, '401.001', 'Unauthorized');
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return fail(400, '400.001', 'Invalid JSON body');
    }

    // Dime callback shape: transaction_id, receipt, amount, completion_date,
    // originator_reference; plus phone_number / loan_id when supplied.
    const reference = clean(body.transaction_id || body.reference || body.receipt);
    const receipt = clean(body.receipt);
    const amount = Number(body.amount);
    const phone = clean(body.phone_number || body.payee);
    const loanIdIn = clean(body.loan_id);
    const resultCode = body.code;

    if (!reference) return fail(400, '400.002', 'transaction_id is required');
    if (!Number.isFinite(amount) || amount <= 0) return fail(400, '400.003', 'Invalid amount');
    if (resultCode !== undefined && String(resultCode) !== '0' && String(resultCode) !== '200.001') {
      return fail(422, '422.001', 'Payment was not successful');
    }

    // Idempotency: same transaction already recorded -> ack, don't duplicate.
    const dup = await mosyFlexQuickSel(
      'loans_repayments',
      'payment_id',
      `WHERE ref_number='${esc(reference)}' LIMIT 1`,
      'r'
    );
    if (dup) {
      return NextResponse.json({ status: 'success', message: 'Duplicate ignored', reference });
    }

    // Resolve loan: explicit loan_id, else the client's latest loan by phone.
    let loan = null;
    if (loanIdIn) {
      loan = await mosyFlexQuickSel(
        'loans',
        'loan_id, client_id, device_id, balance, total_paid, installment_amount, payment_frequency, duration_type, hive_site_id, hive_site_name',
        `WHERE loan_id='${esc(loanIdIn)}' LIMIT 1`,
        'r'
      );
    } else if (phone) {
      const tail = phone.replace(/\D/g, '').slice(-9);
      if (tail.length === 9) {
        const client = await mosyFlexQuickSel(
          'clients',
          'client_id',
          `WHERE phone LIKE '%${esc(tail)}' LIMIT 1`,
          'r'
        );
        if (client) {
          loan = await mosyFlexQuickSel(
            'loans',
            'loan_id, client_id, device_id, balance, total_paid, installment_amount, payment_frequency, duration_type, hive_site_id, hive_site_name',
            `WHERE client_id='${esc(client.client_id)}' ORDER BY primkey DESC LIMIT 1`,
            'r'
          );
        }
      }
    }

    const fields = {
      payment_id: '?', payment_date: '?', paid_amount: '?', loan_id: '?',
      client_id: '?', device_id: '?', payment_mode: '?', previous_balance: '?',
      new_balance: '?', remark: '?', hive_site_id: '?', hive_site_name: '?',
      ref_number: '?',
    };
    const prev = loan ? Number(loan.balance) || 0 : 0;
    const row = {
      payment_id: magicRandomStr(7),
      payment_date: toSqlDateTime(body.completion_date),
      paid_amount: String(amount),
      loan_id: loan?.loan_id || loanIdIn,
      client_id: loan?.client_id || '',
      device_id: loan?.device_id || '',
      payment_mode: 'Dime IPN',
      previous_balance: loan ? String(prev) : '',
      new_balance: loan ? String(Math.max(prev - amount, 0)) : '',
      remark: loan
        ? `Dime IPN receipt ${receipt}`
        : `Dime IPN receipt ${receipt} - unmatched (phone ${phone.slice(-4) || 'n/a'})`,
      hive_site_id: loan?.hive_site_id || '',
      hive_site_name: loan?.hive_site_name || '',
      ref_number: reference,
    };

    await mosySqlInsert('loans_repayments', fields, row);

    // Best-effort follow-ups: the payment is already recorded, so none of these may fail the ack.
    const followUp = { balance_updated: false, sms_sent: false, unlocked: false };
    if (loan) {
      const newBalance = Math.max(prev - amount, 0);
      try {
        await mosySqlUpdate('loans', {
          balance: String(newBalance),
          total_paid: String((Number(loan.total_paid) || 0) + amount),
        }, {}, `loan_id='${esc(loan.loan_id)}'`);
        followUp.balance_updated = true;
      } catch (err) {
        console.error('IPN: loan balance not updated:', err.message);
      }

      const cleared = newBalance <= 0;
      try {
        const client = await mosyFlexQuickSel('clients', 'name, phone', `WHERE client_id='${esc(loan.client_id)}' LIMIT 1`, 'r');
        const to = clean(client?.phone) || phone;
        if (to) {
          const text = `Hello ${clean(client?.name) || 'Customer'}, we received your payment of KES ${amount}` +
            `${receipt ? ` (receipt ${receipt})` : ''}. ` +
            (cleared ? 'Your loan is fully paid. Thank you!' : `Remaining balance: KES ${newBalance}.`);
          followUp.sms_sent = (await mosySendSMS(to, text, loan, loan.client_id)).status === 'success';
        }
      } catch (err) {
        console.error('IPN: SMS not sent:', err.message);
      }

      // One installment (or more) paid -> move the expiry and unlock the phone
      if (loan.device_id) {
        try {
          const phoneNote = await updatePhoneForPayment(loan, amount, newBalance);
          followUp.unlocked = phoneNote.includes('unlock sent');
        } catch (err) {
          console.error('IPN: unlock failed:', err.message);
        }
      }
    }

    return NextResponse.json({
      status: 'success',
      message: 'Payment recorded',
      reference,
      matched: !!loan,
      ...followUp,
    });
  } catch (err) {
    console.error('Dime payments IPN error:', err);
    return fail(500, '500.001', 'Failed to record payment');
  }
}
