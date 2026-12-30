/**
 * @file        appointmentPayments.js
 * @module      Admin API — clinic-direct appointment payments (monitoring)
 * @description Read-only payment monitoring plus the audited per-clinic disable switch. The backend never returns a clinic
 *              secret (key secret, webhook secret, encryption key) to the admin dashboard, and offers no way to change a
 *              clinic's amount, credentials or where its money goes.
 */
import apiClient from './client.js'

/** One clinic: configuration health (no secrets) + counts → { businessId, businessName, config, summary } */
export async function getBusinessAppointmentPayments(id) {
  const res = await apiClient.get(`/admin/businesses/${encodeURIComponent(id)}/appointment-payments`)
  return res.data
}

/** Audit trail of a clinic's payment configuration (field names only) → { entries } */
export async function getAppointmentPaymentAudit(id) {
  const res = await apiClient.get(`/admin/businesses/${encodeURIComponent(id)}/appointment-payments/audit`)
  return res.data
}

/** Pause / allow a clinic's appointment payments (audited) → { businessId, config } */
export async function setAppointmentPaymentsDisabled(id, { disabled, reason }) {
  const res = await apiClient.put(`/admin/businesses/${encodeURIComponent(id)}/appointment-payments/disabled`, { disabled, reason })
  return res.data
}

/** Audited recovery of an incorrectly pinned merchant account (SUPER_ADMIN / ADMIN; reason required) */
export async function resetMerchantPin(id, { reason }) {
  const res = await apiClient.post(`/admin/businesses/${encodeURIComponent(id)}/appointment-payments/reset-merchant-pin`, { reason })
  return res.data
}

/** Payment operations list across clinics → { payments } */
export async function listAppointmentPayments({ businessId, status, from, to, limit } = {}) {
  const res = await apiClient.get('/admin/appointment-payments', {
    params: { businessId: businessId || undefined, status: status || undefined, from: from || undefined, to: to || undefined, limit },
  })
  return res.data
}
