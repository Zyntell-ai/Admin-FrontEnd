/**
 * @file        AppointmentPaymentsCard.jsx
 * @module      Business Detail — clinic-direct appointment payments
 * @project     Admin-FrontEnd
 * @layer       Component
 * @description The clinic's booking-payment configuration and health, read-only: enabled, policy, amount, Razorpay
 *              connection (masked key id only), last verification, webhook health and counts. The only action is an
 *              audited pause / allow switch. Admins never see a secret and can never change the amount, the credentials
 *              or where the clinic's money goes (patients pay the clinic's own Razorpay account).
 */
import { useState, useEffect, useCallback } from 'react'
import { getBusinessAppointmentPayments, setAppointmentPaymentsDisabled, resetMerchantPin } from '../../api/appointmentPayments'
import { useToast } from '../../context/ToastContext'

const rupees = (paise) => (Number.isInteger(paise) ? `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—')
const when = (v) => {
  if (!v) return '—'
  const d = v._seconds ? new Date(v._seconds * 1000) : new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}
const CONNECTION = { NOT_CONNECTED: 'Not connected', UNVERIFIED: 'Saved, not tested', CONNECTED: 'Connected', INVALID: 'Invalid / failed' }

function Row({ label, value, warn }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-slate-400">{label}</span>
      <span className={warn ? 'text-amber-300' : 'text-slate-200'}>{value}</span>
    </div>
  )
}

export default function AppointmentPaymentsCard({ businessId }) {
  const { addToast } = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try { setData(await getBusinessAppointmentPayments(businessId)) }
    catch (err) { setError(err.response?.status === 403 ? 'Your role cannot view clinic payment settings.' : 'Could not load appointment payments.') }
  }, [businessId])
  useEffect(() => { load() }, [load])

  const toggle = async (disabled) => {
    const reason = disabled ? window.prompt('Reason for pausing this clinic\'s appointment payments (recorded in the audit log):') : null
    if (disabled && !reason) return
    setBusy(true)
    try { await setAppointmentPaymentsDisabled(businessId, { disabled, reason }); addToast(disabled ? 'Appointment payments paused' : 'Appointment payments allowed again', 'success'); load() }
    catch (err) { addToast(err.response?.data?.error || 'Could not change the setting', 'error') }
    finally { setBusy(false) }
  }

  const resetPin = async () => {
    const reason = window.prompt('Reset the pinned Razorpay account? The clinic\'s payments are turned off until it verifies its webhook again. Reason (recorded in the audit log):')
    if (!reason) return
    setBusy(true)
    try { await resetMerchantPin(businessId, { reason }); addToast('Merchant account pin reset — the clinic must verify its webhook again', 'success'); load() }
    catch (err) { addToast(err.response?.status === 403 ? 'Only Super Admins and Admins can reset the pin.' : (err.response?.data?.error || 'Could not reset the pin'), 'error') }
    finally { setBusy(false) }
  }

  const c = data?.config
  const s = data?.summary
  return (
    <div className="card p-5">
      <h4 className="section-title mb-3">Appointment payments (clinic-direct)</h4>
      {error ? <p className="text-xs text-red-400">{error}</p> : !data ? <p className="text-xs text-slate-400">Loading…</p> : (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Row label="Enabled by clinic" value={c.enabled ? 'Yes' : 'No'} />
            <Row label="Policy" value={c.mode === 'OPTIONAL' ? 'Optional' : 'Required before confirmation'} />
            <Row label="Amount" value={c.amountDisplay || '—'} />
            <Row label="Razorpay" value={`${CONNECTION[c.connection.status] || c.connection.status}${c.connection.keyMode ? ` (${c.connection.keyMode})` : ''}`} warn={c.connection.status === 'INVALID'} />
            <Row label="Key ID" value={c.connection.keyIdMasked || '—'} />
            <Row label="Last verification" value={when(c.connection.lastVerifiedAt)} />
            <Row label="Webhook verified" value={c.connection.webhookVerified ? `Yes (${when(c.connection.webhookVerifiedAt)})` : (c.connection.verificationStatus || 'No')} warn={!c.connection.webhookVerified} />
            <Row label="Merchant account pinned" value={c.connection.merchantAccountPinned ? 'Yes' : 'Not yet (webhook not verified)'} />
            <Row label="Last webhook" value={when(c.connection.webhookLastEventAt)} />
            {c.connection.lastError && <Row label="Connection error" value={c.connection.lastError} warn />}
            {c.connection.webhookLastError && <Row label="Webhook error" value={c.connection.webhookLastError} warn />}
            {!c.platformEnabled && <p className="text-[11px] text-amber-300">The platform-wide switch is off: no clinic takes payments yet.</p>}
            {!c.encryptionReady && <p className="text-[11px] text-red-400">The credential encryption key is not configured on the server.</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <Row label="Requests" value={s.total} />
            <Row label="Pending" value={s.pending} />
            <Row label="Failed / expired" value={s.failed + s.expired} />
            <Row label="Paid" value={`${s.paid + s.refundPending + s.refunded} · ${rupees(s.paidPaise)}`} />
            <Row label="Refund required" value={`${s.refundPending} · ${rupees(s.refundPendingPaise)}`} warn={s.refundPending > 0} />
            <Row label="Link failures" value={s.linkFailures} warn={s.linkFailures > 0} />
            <Row label="Duplicate payments" value={`${s.duplicatePayments || 0} · ${rupees(s.duplicatePaidPaise || 0)}`} warn={(s.duplicatePayments || 0) > 0} />
            <Row label="Duplicates to refund" value={s.duplicateRefundsOutstanding || 0} warn={(s.duplicateRefundsOutstanding || 0) > 0} />
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">Secrets are never shown here. The amount and credentials can only be changed by the clinic.</p>
            <div className="flex gap-2">
              {c.connection.merchantAccountPinned && <button disabled={busy} onClick={resetPin} className="btn-ghost text-xs">Reset account pin</button>}
              {c.adminDisabled
                ? <button disabled={busy} onClick={() => toggle(false)} className="btn-ghost text-xs">Allow payments again</button>
                : <button disabled={busy} onClick={() => toggle(true)} className="btn-ghost text-xs text-red-300">Pause payments</button>}
            </div>
          </div>
          {c.adminDisabled && <p className="text-[11px] text-amber-300">Paused by Zyntell{c.adminDisabledReason ? `: ${c.adminDisabledReason}` : ''}.</p>}
        </div>
      )}
    </div>
  )
}
