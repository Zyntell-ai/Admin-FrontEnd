/**
 * @file        AppointmentPaymentsOperations.jsx
 * @module      Billing — clinic-direct appointment payment operations
 * @project     Admin-FrontEnd
 * @layer       Component
 * @description Payment requests across clinics, newest first, filterable by business, status and date. Shows ids,
 *              amounts, states, webhook verification and the WhatsApp payment-request status — never a patient phone
 *              number, a payment link or a secret. This money belongs to the clinics; it is not Zyntell revenue.
 */
import { useState, useEffect, useCallback } from 'react'
import { listAppointmentPayments } from '../../api/appointmentPayments'

const STATUSES = ['', 'PAYMENT_PENDING', 'PAID', 'PAYMENT_FAILED', 'PAYMENT_EXPIRED', 'REFUND_PENDING', 'REFUNDED']
const when = (v) => {
  if (!v) return '—'
  const d = v._seconds ? new Date(v._seconds * 1000) : new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

export default function AppointmentPaymentsOperations() {
  const [filters, setFilters] = useState({ businessId: '', status: '', from: '', to: '' })
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }))

  const load = useCallback(async () => {
    setError(null)
    try { setRows((await listAppointmentPayments({ ...filters, limit: 100 })).payments) }
    catch (err) { setError(err.response?.status === 403 ? 'Your role cannot view payment operations.' : (err.response?.data?.error || 'Could not load payment operations.')) }
  }, [filters])
  useEffect(() => { load() }, [load])

  return (
    <div className="card p-5 mt-6">
      <h4 className="section-title mb-1">Clinic appointment payments</h4>
      <p className="text-[11px] text-slate-500 mb-3">Patients pay each clinic's own Razorpay account. This money is the clinics' — not Zyntell revenue.</p>
      <div className="flex flex-wrap gap-2 mb-3">
        <input className="input-field text-xs" placeholder="Business ID" value={filters.businessId} onChange={(e) => set('businessId', e.target.value.trim())} />
        <select className="input-field text-xs" value={filters.status} onChange={(e) => set('status', e.target.value)}>
          {STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}
        </select>
        <input type="date" className="input-field text-xs" value={filters.from} onChange={(e) => set('from', e.target.value)} />
        <input type="date" className="input-field text-xs" value={filters.to} onChange={(e) => set('to', e.target.value)} />
      </div>
      {error ? <p className="text-xs text-red-400">{error}</p> : !rows ? <p className="text-xs text-slate-400">Loading…</p> : !rows.length ? (
        <p className="text-xs text-slate-400">No payment requests.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-400 text-left">
                {['Business', 'Booking', 'Payment', 'Amount', 'Status', 'Appointment', 'Created', 'Paid', 'Webhook', 'WhatsApp', 'Issue'].map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.bookingId} className="border-t border-white/5 text-slate-200">
                  <td className="py-1.5 pr-3">{r.businessName || r.businessId}</td>
                  <td className="py-1.5 pr-3 font-mono">{r.bookingId}</td>
                  <td className="py-1.5 pr-3 font-mono">{r.razorpayPaymentId || '—'}</td>
                  <td className="py-1.5 pr-3">{r.amountDisplay}</td>
                  <td className="py-1.5 pr-3">{r.status}{r.late ? ` (${r.late === 'AFTER_CANCELLATION' ? 'late, cancelled' : 'late'})` : ''}</td>
                  <td className="py-1.5 pr-3">{r.appointmentStatus || '—'}</td>
                  <td className="py-1.5 pr-3">{when(r.createdAt)}</td>
                  <td className="py-1.5 pr-3">{when(r.paidAt)}</td>
                  <td className="py-1.5 pr-3">{r.webhookVerified ? 'Verified' : (r.lastEvent || '—')}</td>
                  <td className="py-1.5 pr-3">{r.whatsappStatus || '—'}{r.whatsappReason ? ` · ${r.whatsappReason}` : ''}</td>
                  <td className="py-1.5 pr-3 text-amber-300">{[r.lastError, r.duplicatePayments ? `${r.duplicatePayments} duplicate payment(s), ${r.duplicateRefundsOutstanding || 0} to refund` : null].filter(Boolean).join(' · ') || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
