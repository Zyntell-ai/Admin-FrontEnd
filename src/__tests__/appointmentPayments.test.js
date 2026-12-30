// Run: npm test  (Node's built-in test runner — no extra dependencies)
// Clinic-direct appointment payments: admin monitoring without secrets, an audited pause switch, no amount changes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const api = stripComments(read('../api/appointmentPayments.js'))
const card = read('../components/business/AppointmentPaymentsCard.jsx')
const ops = read('../components/billing/AppointmentPaymentsOperations.jsx')

test('API: read-only monitoring + the audited disable switch; no amount or credential endpoints', () => {
  assert.match(api, /\/admin\/businesses\/\$\{encodeURIComponent\(id\)\}\/appointment-payments`/)
  assert.match(api, /appointment-payments\/disabled`, \{ disabled, reason \}/)
  assert.match(api, /'\/admin\/appointment-payments'/)
  assert.doesNotMatch(api, /amount|credentials|keySecret|webhookSecret/i)
})

test('card: health fields shown, secrets never referenced, pause needs a reason; placed on the business page', () => {
  for (const re of [/keyIdMasked/, /lastVerifiedAt/, /webhookLastEventAt/, /merchantAccountPinned/, /Refund required/, /Secrets are never shown here/]) assert.match(card, re)
  assert.doesNotMatch(card, /keySecret|webhookSecret|CLINIC_PAYMENT_CREDENTIALS_KEY/)
  assert.match(card, /if \(disabled && !reason\) return/)
  assert.match(read('../pages/BusinessDetail.jsx'), /<AppointmentPaymentsCard businessId=\{id\} \/>/)
})

test('operations list: filters by business, status and date; no phone numbers or links; on the Billing page', () => {
  for (const re of [/businessId/, /status/, /type="date"/, /webhookVerified/, /whatsappStatus/]) assert.match(ops, re)
  assert.doesNotMatch(ops, /customerPhone|shortUrl|redirectToken/)
  assert.match(ops, /not Zyntell revenue/)
  assert.match(read('../pages/Billing.jsx'), /<AppointmentPaymentsOperations \/>/)
})

test('audit fixes: audited pin reset (reason required, 403 explained), webhook verification and duplicate refunds shown', () => {
  assert.match(api, /reset-merchant-pin`, \{ reason \}/)
  assert.match(card, /if \(!reason\) return/)
  assert.match(card, /Only Super Admins and Admins can reset the pin/)
  for (const re of [/webhookVerified/, /Duplicates to refund/]) assert.match(card, re)
  assert.match(ops, /duplicateRefundsOutstanding/)
})
