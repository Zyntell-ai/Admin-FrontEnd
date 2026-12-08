/**
 * @file        whatsapp.js
 * @module      WhatsApp History API
 * @project     Admin-FrontEnd
 * @layer       API
 * @description Admin-only WhatsApp Conversation History (text only). Every call goes through the authenticated backend
 *              (never Firestore); the backend enforces SUPER_ADMIN + an explicit admin allowlist, business ownership and
 *              audits every request. Responses are no-store; nothing here is cached or persisted in the browser.
 */
import apiClient from './client.js'

/** → { canView, canErase, accessEnabled } */
export async function getWhatsAppAccess() {
  const res = await apiClient.get('/admin/whatsapp/access')
  return res.data
}

/** Conversation list, newest first → { threads, nextCursor } */
export async function listWhatsAppThreads({ businessId, cursor, limit } = {}) {
  const res = await apiClient.get('/admin/whatsapp/threads', { params: { businessId: businessId || undefined, cursor: cursor || undefined, limit } })
  return res.data
}

/** One conversation header (only under its own business) → { thread } */
export async function getWhatsAppThread(businessId, threadId) {
  const res = await apiClient.get(`/admin/businesses/${encodeURIComponent(businessId)}/whatsapp/threads/${encodeURIComponent(threadId)}`)
  return res.data
}

/** A page of messages, oldest → newest; pass `before` (olderCursor) to load older ones → { messages, olderCursor } */
export async function listWhatsAppMessages(businessId, threadId, { before, limit } = {}) {
  const res = await apiClient.get(`/admin/businesses/${encodeURIComponent(businessId)}/whatsapp/threads/${encodeURIComponent(threadId)}/messages`, {
    params: { before: before || undefined, limit },
  })
  return res.data
}

/** Authorised erasure of one customer's complete history (all businesses, or one) → { threadsDeleted, messagesDeleted } */
export async function eraseWhatsAppCustomer({ phone, businessId, reason }) {
  const res = await apiClient.post('/admin/whatsapp/erasure', { phone, businessId: businessId || undefined, reason, confirm: true })
  return res.data
}
