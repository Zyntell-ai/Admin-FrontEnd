/**
 * @file        WhatsAppConversation.jsx
 * @module      WhatsApp History — conversation viewer
 * @project     Admin-FrontEnd
 * @layer       Page
 * @description One patient WhatsApp TEXT conversation in chronological chat bubbles: customer on the left; AI, system
 *              and business messages on the right with their sender label. Each bubble shows its time, direction and the
 *              delivery status where known — "Accepted by Twilio" is NOT "Delivered". Template messages show their
 *              template name and variables (the rendered text is not available and is never invented); failed and
 *              not-sent messages are marked clearly. Older messages load on demand. Every page request is audited by
 *              the backend, which also enforces that the conversation belongs to the business in the URL.
 */
import { useState, useEffect, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, FileText, AlertTriangle } from 'lucide-react'
import clsx from 'clsx'
import Layout from '../components/layout/Layout'
import { useAuth } from '../context/AuthContext'
import { getWhatsAppThread, listWhatsAppMessages } from '../api/whatsapp'
import { useWhatsAppAccess } from '../utils/useWhatsAppAccess'

const PAGE_SIZE = 50
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const SENDER_LABEL = { CUSTOMER: 'Customer', AI: 'AI receptionist', SYSTEM: 'Zyntell system', BUSINESS: 'Business' }
const STATUS_LABEL = {
  RECEIVED: 'Received',
  ACCEPTED: 'Accepted by Twilio (delivery not confirmed)',
  UNCONFIRMED: 'Send outcome unknown — not resent',
  SEND_FAILED: 'Failed to send',
  NOT_SENT: 'Not sent',
  SENT: 'Sent', DELIVERED: 'Delivered', READ: 'Read', FAILED: 'Failed', UNDELIVERED: 'Undelivered',
}
const FAILED = new Set(['SEND_FAILED', 'NOT_SENT', 'FAILED', 'UNDELIVERED'])
const ORIGIN_LABEL = {
  ai_reply: 'AI reply', language_menu: 'Language menu', welcome: 'Welcome', help: 'Help', capacity_refusal: 'Capacity notice',
  error_reply: 'Error reply', missed_call_recovery: 'Missed-call recovery', voice_followup: 'Voice-call follow-up',
  booking_confirmation: 'Booking confirmation', missed_call_invite: 'Missed-call invite', reengagement: 'Re-engagement',
  'reminder_day-before': 'Reminder (day before)', 'reminder_day-of': 'Reminder (day of)', 'reminder_thirty-minute': 'Reminder (30 min)',
  reminder_review: 'Review request',
}

function Bubble({ m }) {
  const inbound = m.direction === 'INBOUND'
  const failed = FAILED.has(m.deliveryStatus)
  return (
    <div className={clsx('flex', inbound ? 'justify-start' : 'justify-end')}>
      <div className={clsx('max-w-[75%] rounded-xl px-3 py-2 space-y-1 border',
        failed ? 'border-red-500/50 bg-red-500/10'
          : inbound ? 'border-white/[0.08] bg-white/[0.04]' : 'border-indigo-500/30 bg-indigo-500/10')}>
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-slate-400">
          {inbound ? <ArrowDownLeft size={11} className="text-emerald-400" aria-label="Incoming" /> : <ArrowUpRight size={11} className="text-sky-400" aria-label="Outgoing" />}
          <span>{inbound ? 'Incoming' : 'Outgoing'} · {SENDER_LABEL[m.senderType] || m.senderType}</span>
          {!inbound && m.origin && <span className="normal-case text-slate-500">· {ORIGIN_LABEL[m.origin] || m.origin}</span>}
        </div>
        {m.messageType === 'TEMPLATE' ? (
          <div className="space-y-1">
            <p className="text-xs text-amber-200 flex items-center gap-1"><FileText size={12} /> Template: {m.template?.key || 'template'}</p>
            <p className="text-[11px] text-slate-400">Rendered text not available — template variables:</p>
            <ul className="text-[11px] text-slate-300 list-disc pl-4">
              {Object.entries(m.template?.variables || {}).map(([k, v]) => <li key={k}>{`{{${k}}}`} = {v}</li>)}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-slate-100 whitespace-pre-wrap break-words">{m.text}</p>
        )}
        <div className={clsx('flex items-center gap-1.5 text-[10px]', failed ? 'text-red-300' : 'text-slate-500')}>
          {failed && <AlertTriangle size={11} />}
          <span>{when(m.at)}</span>
          {m.deliveryStatus && <span>· {STATUS_LABEL[m.deliveryStatus] || m.deliveryStatus}</span>}
          {m.error?.code && <span>· code {m.error.code}</span>}
          {m.error?.reason && <span>· {m.error.reason}</span>}
        </div>
      </div>
    </div>
  )
}

export default function WhatsAppConversation() {
  const { businessId, threadId } = useParams()
  const { admin } = useAuth()
  const access = useWhatsAppAccess(admin?.id)
  const [thread, setThread] = useState(null)
  const [messages, setMessages] = useState([])
  const [olderCursor, setOlderCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [t, page] = await Promise.all([getWhatsAppThread(businessId, threadId), listWhatsAppMessages(businessId, threadId, { limit: PAGE_SIZE })])
      setThread(t.thread); setMessages(page.messages || []); setOlderCursor(page.olderCursor || null)
    } catch (err) {
      setThread(null); setMessages([]); setOlderCursor(null)
      setError(err.response?.status === 404 ? 'Conversation not found' : err.response?.data?.error || 'The conversation could not be loaded')
    } finally { setLoading(false) }
  }, [businessId, threadId])

  useEffect(() => { if (access.canView && access.accessEnabled) load() }, [access.canView, access.accessEnabled, load])

  const loadOlder = async () => {
    setLoadingOlder(true)
    try {
      const page = await listWhatsAppMessages(businessId, threadId, { before: olderCursor, limit: PAGE_SIZE })
      setMessages((m) => [...(page.messages || []), ...m]); setOlderCursor(page.olderCursor || null)
    } catch (err) { setError(err.response?.data?.error || 'Older messages could not be loaded') } finally { setLoadingOlder(false) }
  }

  return (
    <Layout>
      <div className="space-y-4 max-w-4xl">
        <Link to="/whatsapp" className="text-xs text-indigo-300 hover:underline flex items-center gap-1"><ArrowLeft size={13} /> All conversations</Link>
        {access.loading ? <p className="text-sm text-slate-400">Checking access…</p>
          : !access.canView ? <div className="card p-5 text-sm text-slate-300">You do not have access to WhatsApp History.</div>
            : !access.accessEnabled ? <div className="card p-5 text-sm text-amber-300">WhatsApp History access is switched off.</div>
              : loading ? <p className="text-sm text-slate-400">Loading conversation (this access is audited)…</p>
                : error ? <div className="card p-5 space-y-2"><p className="text-sm text-amber-300">{error}</p><button className="btn-ghost text-xs px-3 py-1.5" onClick={load}>Try again</button></div>
                  : (
                    <>
                      <div className="card p-4">
                        <p className="text-sm font-semibold text-white">{thread?.businessName || thread?.businessId}</p>
                        <p className="text-xs text-slate-400 font-mono">{thread?.customerPhoneMasked}</p>
                        <p className="text-[11px] text-slate-500 mt-1">{thread?.messageCount} message(s) stored · started {when(thread?.startedAt)} · text only, no media</p>
                      </div>
                      <div className="card p-4 space-y-3">
                        {olderCursor && (
                          <div className="text-center"><button className="btn-ghost text-xs px-3 py-1.5" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder ? 'Loading…' : 'Load older messages'}</button></div>
                        )}
                        {messages.length === 0 ? <p className="text-sm text-slate-400">No messages stored.</p>
                          : messages.map((m) => <Bubble key={m.messageId} m={m} />)}
                      </div>
                    </>
                  )}
      </div>
    </Layout>
  )
}
