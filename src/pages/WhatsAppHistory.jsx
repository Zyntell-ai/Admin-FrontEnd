/**
 * @file        WhatsAppHistory.jsx
 * @module      WhatsApp History — conversation list
 * @project     Admin-FrontEnd
 * @layer       Page
 * @description Internal Zyntell view of patient WhatsApp TEXT conversations (no media). Only for admins the backend
 *              grants it (SUPER_ADMIN on the explicit allowlist); every list request is audited by the backend. Shows the
 *              business, a masked customer number (the full number is never sent to the browser), the last message
 *              preview / time / direction and the message count, with a business filter and "load more" pagination.
 *              The authorised erasure of one customer's history is available to admins with erase access.
 */
import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquare, RefreshCw, ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react'
import Layout from '../components/layout/Layout'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getBusinesses } from '../api/admin'
import { listWhatsAppThreads, eraseWhatsAppCustomer } from '../api/whatsapp'
import { useWhatsAppAccess } from '../utils/useWhatsAppAccess'

const PAGE_SIZE = 25
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

/** Erasure of ONE customer's complete history — explicit confirmation + reason; the number is never stored in the UI */
function ErasurePanel({ businesses, onErased }) {
  const { addToast } = useToast()
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState('')
  const [businessId, setBusinessId] = useState('')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const reset = () => { setPhone(''); setBusinessId(''); setReason(''); setConfirmed(false) }

  const erase = async () => {
    setBusy(true)
    try {
      const r = await eraseWhatsAppCustomer({ phone: phone.trim(), businessId, reason: reason.trim() })
      addToast(`Erased ${r.messagesDeleted} message(s) in ${r.threadsDeleted} conversation(s)`, 'success')
      reset(); setOpen(false); onErased()
    } catch (err) {
      addToast(err.response?.data?.error || 'Erasure failed', 'error')
    } finally { setBusy(false) }
  }

  if (!open) {
    return <button className="btn-ghost text-xs px-3 py-1.5 text-red-400 flex items-center gap-1.5" onClick={() => setOpen(true)}><Trash2 size={13} /> Erase a customer's history</button>
  }
  return (
    <div className="card p-4 space-y-2 border border-red-500/30">
      <p className="text-sm font-semibold text-red-300">Erase a customer's WhatsApp history</p>
      <p className="text-[11px] text-slate-400">Permanently deletes every stored message of this customer — in all businesses, or only the selected one. This cannot be undone and is audited.</p>
      <input className="input-field w-full text-xs" placeholder="Customer WhatsApp number" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} autoComplete="off" />
      <select className="input-field w-full text-xs" value={businessId} onChange={(e) => setBusinessId(e.target.value)} disabled={busy}>
        <option value="">All businesses</option>
        {businesses.map((b) => <option key={b.id} value={b.id}>{b.name || b.id}</option>)}
      </select>
      <textarea className="input-field w-full text-xs" rows={2} maxLength={500} placeholder="Reason (3–500 characters)" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
      <label className="flex items-center gap-2 text-[11px] text-slate-300">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} />
        I understand this permanently deletes this customer's conversation history.
      </label>
      <div className="flex gap-2">
        <button className="btn-ghost text-xs px-3 py-1.5 text-red-400" disabled={busy || !confirmed || !phone.trim() || reason.trim().length < 3} onClick={erase}>Erase permanently</button>
        <button className="btn-ghost text-xs px-3 py-1.5" disabled={busy} onClick={() => { reset(); setOpen(false) }}>Cancel</button>
      </div>
    </div>
  )
}

export default function WhatsAppHistory() {
  const { admin } = useAuth()
  const access = useWhatsAppAccess(admin?.id)
  const [businesses, setBusinesses] = useState([])
  const [businessId, setBusinessId] = useState('')
  const [threads, setThreads] = useState([])
  const [cursor, setCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    getBusinesses({ limit: 500 }).then((d) => setBusinesses(d.businesses || [])).catch(() => setBusinesses([]))
  }, [])

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const d = await listWhatsAppThreads({ businessId, limit: PAGE_SIZE })
      setThreads(d.threads || []); setCursor(d.nextCursor || null)
    } catch (err) {
      setThreads([]); setCursor(null); setError(err.response?.data?.error || 'Conversations could not be loaded')
    } finally { setLoading(false) }
  }, [businessId])

  useEffect(() => { if (access.canView && access.accessEnabled) load() }, [access.canView, access.accessEnabled, load])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const d = await listWhatsAppThreads({ businessId, cursor, limit: PAGE_SIZE })
      setThreads((t) => [...t, ...(d.threads || [])]); setCursor(d.nextCursor || null)
    } catch (err) { setError(err.response?.data?.error || 'More conversations could not be loaded') } finally { setLoadingMore(false) }
  }

  return (
    <Layout>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2"><MessageSquare size={20} /> WhatsApp History</h1>
            <p className="text-xs text-slate-400 mt-1">Patient WhatsApp text conversations — internal Zyntell use only. Every view is audited. Images and other media are never stored.</p>
          </div>
          {access.canView && access.accessEnabled && (
            <button className="btn-ghost text-xs px-3 py-1.5 flex items-center gap-1.5" onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
          )}
        </div>

        {access.loading ? <p className="text-sm text-slate-400">Checking access…</p>
          : !access.canView ? <div className="card p-5 text-sm text-slate-300">You do not have access to WhatsApp History.</div>
            : !access.accessEnabled ? <div className="card p-5 text-sm text-amber-300">WhatsApp History access is switched off.</div>
              : (
                <>
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="text-xs text-slate-400" htmlFor="wa-business">Business</label>
                    <select id="wa-business" className="input-field text-xs min-w-[220px]" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
                      <option value="">All businesses</option>
                      {businesses.map((b) => <option key={b.id} value={b.id}>{b.name || b.id}</option>)}
                    </select>
                  </div>

                  {access.canErase && <ErasurePanel businesses={businesses} onErased={load} />}

                  {loading ? <p className="text-sm text-slate-400">Loading conversations…</p>
                    : error ? <div className="card p-5 space-y-2"><p className="text-sm text-amber-300">{error}</p><button className="btn-ghost text-xs px-3 py-1.5" onClick={load}>Try again</button></div>
                      : threads.length === 0 ? <div className="card p-5 text-sm text-slate-400">No conversations recorded{businessId ? ' for this business' : ''}.</div>
                        : (
                          <div className="card overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-white/[0.06]">
                                  <th className="px-4 py-2">Business</th><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Last message</th>
                                  <th className="px-4 py-2">When</th><th className="px-4 py-2 text-right">Messages</th>
                                </tr>
                              </thead>
                              <tbody>
                                {threads.map((t) => (
                                  <tr key={t.threadId} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                                    <td className="px-4 py-2 text-slate-200">{t.businessName || t.businessId}</td>
                                    <td className="px-4 py-2 font-mono text-xs text-slate-300">{t.customerPhoneMasked || '—'}</td>
                                    <td className="px-4 py-2 max-w-[360px]">
                                      <Link to={`/whatsapp/${encodeURIComponent(t.businessId)}/${encodeURIComponent(t.threadId)}`} className="flex items-center gap-1.5 text-indigo-300 hover:underline">
                                        {t.lastMessageDirection === 'INBOUND'
                                          ? <ArrowDownLeft size={13} className="text-emerald-400 flex-shrink-0" aria-label="Incoming" />
                                          : <ArrowUpRight size={13} className="text-sky-400 flex-shrink-0" aria-label="Outgoing" />}
                                        <span className="truncate">{t.lastMessagePreview || '—'}</span>
                                      </Link>
                                      {t.failedOutboundCount > 0 && <span className="text-[10px] text-red-400">{t.failedOutboundCount} failed message(s)</span>}
                                    </td>
                                    <td className="px-4 py-2 text-xs text-slate-400 whitespace-nowrap">{when(t.lastMessageAt)}</td>
                                    <td className="px-4 py-2 text-right text-slate-300">{t.messageCount}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {cursor && (
                              <div className="p-3 text-center">
                                <button className="btn-ghost text-xs px-3 py-1.5" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button>
                              </div>
                            )}
                          </div>
                        )}
                </>
              )}
      </div>
    </Layout>
  )
}
