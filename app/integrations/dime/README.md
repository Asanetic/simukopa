# Dime integration

Reusable parts (no app imports, copy this folder to another platform):

| File | Runs on | Purpose |
|---|---|---|
| `client.js` | server only | token cache, customer search and registration, products, loan apply, enroll, lock toggle, device state, masked call log |
| `interpret.js` | both | did the phone really apply LOCK / UNLOCK, EAT times |
| `DimeResultView.jsx` | browser | readable grid for any result (React + Bootstrap classes) |

This platform's glue: `app/api/dimev3/dime/route.js` (database + auth) and `app/dimev3/dime/` (popups + actions).

## Settings (`.env.local`, never `.env`, which is tracked by git)

```
DIME_CONSUMER_KEY=
DIME_CONSUMER_SECRET=
DIME_BASE_URL=https://back.dimeapp.co.ke
DIME_SAMPLE=true               # live only when exactly "false"
DIME_ALLOW_LOAN_APPLY=false    # must be "true" for live loan applications
DIME_ENROLL_EXPIRY_DAYS=30     # used when the loan reply has no next due date
# DIME_LOG_FILE=             # default logs/dime-calls.log; set to empty to turn logging off
```

Restart the app after changing them. The log holds customer ID numbers: protect it.

## Use elsewhere

```js
const dime = createDimeClient(dimeConfigFromEnv());          // keep one instance (token cache)
const result = await dime.deviceState({ imei });             // never throws
const verdict = interpretDeviceState(result.data, 'LOCK');   // verdict.applied: true | false | null
```

Pass `{ logger }` as the second argument to log somewhere other than a file.

## Behaviour to know

- `loans/disburse` and `loans/approve` are refused by the client.
- Registration (`partner/customers/register`) has no sample switch: sample mode simulates it. Dime has no customer update endpoint.
- Customer search always reads real data. ID / phone use `/api/v1/customers/` (any Loans customer); names use `partner/customers/lookup` (only customers linked to your partner application).
- `loans/apply` is never sent in sample mode (the API has no sample switch for it).
- Redirects are reported, not followed. TLS certificates are verified (the PHP turned this off).
- Enrollment is skipped unless the loan reply is clearly successful and has a loan id.

## Unclear in Dime_APIs.yaml (confirm with Dime)

1. `loans/apply`: no `sample` parameter.
2. `loans/apply`: the reply `data` has no schema, so the loan id field and status values are assumed (`loan_id` or `id`).
3. `loans/apply`: 202 has no description. It is treated as pending approval.
4. `loans/apply`: nothing says which products pay out, and there is no idempotency key.
5. `loans/apply`: `amount` is a decimal string; where it should come from (device price, deposit deducted?) is not stated.
6. `loans/apply`: how a customer must be registered or activated first is not stated.
7. `enroll`: `expiration` is required, but what happens to the phone when it passes is not explained.
8. `device/state`: no response schema. Field names (`lockTypeSwitch`, `serverLockTypeSwitch`, `lastConnectTime`, ...) come from the PHP.
9. `lock/toggle`: no max length or allowed values for `reason` / `toggled_by`.
10. `products`: the YAML shows no reply schema beyond the example, and no filter for "financing a device" products.
11. `token`: whether the reply is top level or inside `data` (both are accepted).
