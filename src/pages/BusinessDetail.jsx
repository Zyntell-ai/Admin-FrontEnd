/**
 * @file        BusinessDetail.jsx
 * @module      Business Detail
 * @project     Admin-FrontEnd
 * @layer       Page
 * @description Displays a detailed profile for a single business including revenue summary, inline field editing, commission ledger, active alerts, and invoice history tabs.
 *
 * @updated     2026-05-29
 * @version     1.0.0
 *
 * @dependencies
 *   - React (useState, useEffect, useCallback)
 *   - react-router-dom: useParams, useNavigate
 *   - Layout: ../components/layout/Layout
 *   - Modal: ../components/ui/Modal
 *   - ToastContext: ../context/ToastContext
 *   - Admin API: getBusinessProfile, updateBusiness, suspendBusiness (../api/admin)
 *   - lucide-react: ArrowLeft, MapPin, Tag, Star, Ban, AlertOctagon, Unlock, TrendingUp, MessageSquare, Edit2, Check, X, CheckCircle, Clock, Activity, Zap, Phone, RefreshCw, AlertTriangle, DollarSign, FileText
 *   - recharts: LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
 *   - clsx
 *
 * @sideEffects
 *   - Fetches business profile (including revenue summary, commission ledger, alerts, invoices) on mount
 *   - Calls updateBusiness for inline field edits
 *   - Calls suspendBusiness to disable business access (notifies owner via WhatsApp)
 *   - Displays toast notifications for all admin actions
 */

/*
 * ╔══════════════════════════════════════════╗
 * ║           SDLC LIFECYCLE STATUS          ║
 * ╠══════════════════════════════════════════╣
 * ║ Planning     : ✅ Complete               ║
 * ║ Design       : ✅ Complete               ║
 * ║ Development  : ✅ Complete               ║
 * ║ Testing      : ⚠️  Partial              ║
 * ║ Deployment   : ✅ Complete               ║
 * ║ Maintenance  : 🔄 Active                ║
 * ╚══════════════════════════════════════════╝
 */

// ─────────────────────────────────────────
// IMPORTS & DEPENDENCIES
// ─────────────────────────────────────────
import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Layout from '../components/layout/Layout'
import Modal from '../components/ui/Modal'
import { useToast } from '../context/ToastContext'
import { isValidBusinessId, getBusinessProfile, updateBusiness, suspendBusiness, getFeatureOverrides, saveFeatureOverrides, changePlan, getPlanHistory, getExotelHealth, setHealthcareClassification, decideHealthcareRequest } from '../api/admin'
import {
  ArrowLeft, MapPin, Tag, Star, Ban, AlertOctagon,
  Unlock, TrendingUp, MessageSquare, Edit2, Check,
  X, CheckCircle, Clock, Activity, Zap, Phone,
  RefreshCw, AlertTriangle, DollarSign, FileText
} from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import clsx from 'clsx'
import { deriveStatus } from '../utils/businessStatus'
import CallInvestigationCard from '../components/business/CallInvestigationCard'
import KnowledgeRetrievalCard from '../components/business/KnowledgeRetrievalCard'
import AppointmentPaymentsCard from '../components/business/AppointmentPaymentsCard'

// ─────────────────────────────────────────
// CONSTANTS & CONFIG
// ─────────────────────────────────────────
const TABS = ['Overview', 'Commission Ledger', 'Alerts', 'Invoice History', 'Feature Control', 'Plan History']

// Feature keys with human-readable labels (mirrors plans.js)
// Features that every plan includes and no override can switch off — shown read-only so the admin is never told an
// override disables them. The appointment check-in OTP (showupVerification) is RETIRED (2026-12): it is shown read-only
// as retired; an existing stored override value is left untouched and has no effect.
const ALWAYS_ON_FEATURES = {
  showupVerification: 'Retired — appointment check-in OTP is no longer used (an override has no effect)',
}

const FEATURE_LABELS = {
  whatsappBot:          'WhatsApp AI Bot',
  virtualNumber:        'Virtual Number',
  missedCallToWhatsApp: 'Missed Call → WhatsApp',
  aiVoiceAgent:         'AI Voice Agent',
  leadQualification:    'Lead Qualification',
  showupVerification:   'OTP Check-in (retired)',
  analyticsDashboard:   'Analytics Dashboard',
  multilingualSupport:  'Multilingual (Telugu/Hindi/English)',
  leadAuctionAccess:    'Lead Auction Access',
  customBotPersona:     'Custom Bot Persona',
  apiAccess:            'API Access',
  conversationCap:      'Conversation Cap (per month, -1=unlimited)',
  existingNumberForwarding: 'Existing Number Forwarding (beta)',
}

// deriveStatus — shared with Businesses (utils/businessStatus.js): suspension, then signup application, then trial/active

/**
 * @function    HealthcareCard
 * @purpose     Phase 2 — the business's healthcare classification (authoritative for its AI safety rules) and the owner's
 *              pending change request. Only signup approvers (SUPER_ADMIN / ADMIN) may change or decide; every action is
 *              audited by the backend. Also shows the business's own configured emergency contact (read-only).
 */
function HealthcareCard({ businessId, business, settings, onSaved }) {
  const { addToast } = useToast()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const value = business?.isHealthcare === true ? true : business?.isHealthcare === false ? false : null
  const request = business?.healthcareClassificationRequest
  const pending = request?.status === 'PENDING'
  const contact = settings?.emergencyContact

  const run = async (fn, ok) => {
    setBusy(true)
    try { await fn(); addToast(ok, 'success'); setNote(''); onSaved?.() }
    catch (err) { addToast(err.response?.data?.error || 'Action failed', 'error') }
    finally { setBusy(false) }
  }

  return (
    <div className="card p-5">
      <h4 className="section-title mb-3">Healthcare classification</h4>
      <p className="text-xs text-white mb-1">
        {value === true ? '🩺 Healthcare provider — strict medical-safety rules on voice and WhatsApp'
          : value === false ? 'Not a healthcare provider' : 'Not classified yet (legacy business — behaves as before)'}
      </p>
      {business?.healthcareClassification?.source && (
        <p className="text-[11px] text-slate-500 mb-3">Set via {business.healthcareClassification.source.replace(/_/g, ' ')}</p>
      )}

      {pending && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 mb-3 space-y-1">
          <p className="text-xs text-amber-300">Owner requests: {request.requestedValue ? 'Healthcare provider' : 'Not a healthcare provider'}</p>
          <p className="text-[11px] text-slate-400">Reason: {request.reason}</p>
        </div>
      )}

      <label className="block text-[11px] text-slate-400 mb-1">{pending ? 'Decision note (required to reject)' : 'Note (optional)'}</label>
      <input className="input-field w-full text-xs py-1 mb-3" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />

      {pending ? (
        <div className="flex gap-2 flex-wrap">
          <button className="btn-primary text-xs px-3 py-1.5" disabled={busy}
            onClick={() => run(() => decideHealthcareRequest(businessId, 'approve', note.trim()), 'Request approved — classification updated')}>Approve request</button>
          <button className="btn-ghost text-xs px-3 py-1.5 text-red-400" disabled={busy || note.trim().length < 3}
            onClick={() => run(() => decideHealthcareRequest(businessId, 'reject', note.trim()), 'Request rejected')}>Reject request</button>
        </div>
      ) : (
        <div className="flex gap-2 flex-wrap">
          {value !== true && <button className="btn-primary text-xs px-3 py-1.5" disabled={busy}
            onClick={() => run(() => setHealthcareClassification(businessId, true, note.trim()), 'Classified as healthcare provider')}>Mark as healthcare</button>}
          {value !== false && <button className="btn-ghost text-xs px-3 py-1.5" disabled={busy}
            onClick={() => run(() => setHealthcareClassification(businessId, false, note.trim()), 'Classified as not healthcare')}>Mark as not healthcare</button>}
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-white/[0.06]">
        <p className="text-[11px] text-slate-500 mb-1">Emergency contact (set by the business)</p>
        <p className="text-xs text-white">{contact ? `${contact.name} · ${contact.phone}${contact.note ? ` — ${contact.note}` : ''}` : 'Not configured — the AI never invents one'}</p>
      </div>
    </div>
  )
}

/**
 * @function    LocationCard
 * @purpose     Admin view/edit of the canonical business location (Phase 5) via the restricted admin
 *              business endpoint. Manual coordinates are available here for admin/debugging.
 */
function LocationCard({ businessId, location, readiness, onSaved }) {
  const { addToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)

  const startEdit = () => {
    setForm({
      addressLine1: location?.addressLine1 || '', addressLine2: location?.addressLine2 || '',
      locality: location?.locality || '', city: location?.city || '', state: location?.state || '',
      pincode: location?.pincode || '',
      latitude: location?.latitude ?? '', longitude: location?.longitude ?? '',
    })
    setEditing(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      const num = (v) => (v === '' || v === null ? null : Number(v))
      await updateBusiness(businessId, {
        location: {
          addressLine1: form.addressLine1.trim() || null, addressLine2: form.addressLine2.trim() || null,
          locality: form.locality.trim() || null, city: form.city.trim(), state: form.state.trim() || null,
          pincode: form.pincode.trim() || null, latitude: num(form.latitude), longitude: num(form.longitude),
        },
      })
      addToast('Location updated', 'success')
      setEditing(false)
      onSaved()
    } catch (err) {
      addToast(err.response?.data?.error || 'Could not update the location', 'error')
    } finally {
      setSaving(false)
    }
  }

  const field = (key, label, extra = {}) => (
    <label key={key} className="block">
      <span className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</span>
      <input className="input-field w-full mt-1 text-xs" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} {...extra} />
    </label>
  )

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-4">
        <h4 className="section-title mb-0">Location</h4>
        {!editing && <button className="btn-ghost text-xs px-3 py-1" onClick={startEdit}>Edit</button>}
      </div>
      {!editing ? (
        <div className="space-y-1 text-xs">
          {[location?.addressLine1, location?.addressLine2, location?.locality, location?.city, location?.state, location?.pincode]
            .filter(Boolean).map((line, i) => <p key={i} className="text-white">{line}</p>)}
          <p className="text-slate-500 pt-1">
            Pin: {location?.latitude != null ? `${Number(location.latitude).toFixed(5)}, ${Number(location.longitude).toFixed(5)}` : 'not set'}
          </p>
          <p className={readiness?.complete ? 'text-emerald-400' : 'text-amber-400'}>
            {readiness?.complete ? '✓ Location complete' : '⚠ Map pin missing — required before go-live'}
          </p>
          {location?.legacy && <p className="text-slate-500">(from legacy settings — not yet migrated)</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {field('addressLine1', 'Address line 1', { maxLength: 200 })}
          {field('addressLine2', 'Address line 2', { maxLength: 200 })}
          <div className="grid grid-cols-2 gap-2">
            {field('locality', 'Locality', { maxLength: 100 })}
            {field('city', 'City *', { maxLength: 100 })}
            {field('state', 'State', { maxLength: 100 })}
            {field('pincode', 'PIN code', { maxLength: 6 })}
            {field('latitude', 'Latitude (−90…90)', { type: 'number', step: 'any' })}
            {field('longitude', 'Longitude (−180…180)', { type: 'number', step: 'any' })}
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button className="btn-ghost text-xs px-3 py-1.5" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn-primary text-xs px-3 py-1.5" disabled={saving || form.city.trim().length < 2} onClick={save}>
              {saving ? 'Saving…' : 'Save location'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function BusinessDetail() {
  // ─────────────────────────────────────────
  // STATE & HOOKS
  // ─────────────────────────────────────────
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast } = useToast()

  const [data, setData]             = useState(null)
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const [activeTab, setActiveTab]   = useState('Overview')
  const [actionModal, setActionModal] = useState(null)
  const [suspendReason, setSuspendReason] = useState('')
  const [suspending, setSuspending] = useState(false)
  const [editField, setEditField]   = useState(null)
  const [editValues, setEditValues] = useState({})
  const [saving, setSaving]         = useState(false)

  // [STATE]: Feature Control tab
  const [featureData, setFeatureData]       = useState(null)
  const [featureLoading, setFeatureLoading] = useState(false)
  const [featureError, setFeatureError]     = useState(false)   // prevents infinite retry on 404
  const [overrideDraft, setOverrideDraft]   = useState({})
  const [savingFeatures, setSavingFeatures] = useState(false)

  // [STATE]: Plan History tab
  const [planHistory, setPlanHistory]       = useState(null)
  const [planHistoryLoading, setPlanHistoryLoading] = useState(false)
  const [planHistoryError, setPlanHistoryError] = useState(false)

  // [STATE]: Admin plan change modal
  const [showChangePlan, setShowChangePlan] = useState(false)
  const [newPlan, setNewPlan]               = useState('')
  const [planChangeReason, setPlanChangeReason] = useState('')
  const [changingPlan, setChangingPlan]     = useState(false)

  // [STATE]: Exotel health (loaded lazily on Overview tab)
  const [exotelHealth, setExotelHealth]     = useState(null)

  // ─────────────────────────────────────────
  // CORE LOGIC / HANDLER FUNCTIONS
  // ─────────────────────────────────────────

  /**
   * @function    fetchData
   * @purpose     Fetches complete business profile including ledger, alerts, and invoices
   * @returns {Promise<void>}
   */
  const fetchData = useCallback(async () => {
    // [GUARD]: No request without a valid business id (e.g. a /businesses/undefined link)
    if (!isValidBusinessId(id)) {
      setData(null)
      setError('Invalid business link — open the business from the Businesses list.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      // [API CALL]: Load full business profile with all sub-collections
      const res = await getBusinessProfile(id)
      setData(res)
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to load business profile'
      setError(msg)
      addToast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchData() }, [fetchData])

  // [BUSINESS RULE]: Load Exotel health once on mount — non-blocking, non-fatal
  useEffect(() => {
    getExotelHealth()
      .then(d => setExotelHealth(d))
      .catch(() => setExotelHealth({ ok: false }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // [BUSINESS RULE]: Load feature data once when Feature Control tab is activated.
  // featureError flag prevents infinite retries if the backend returns 404 (not deployed yet).
  useEffect(() => {
    if (activeTab !== 'Feature Control' || !isValidBusinessId(id)) return
    if (featureData || featureLoading || featureError) return
    setFeatureLoading(true)
    getFeatureOverrides(id)
      .then(d => { setFeatureData(d); setOverrideDraft(d.featureOverrides || {}) })
      .catch(err => {
        setFeatureError(true)
        addToast(err.response?.data?.error || 'Could not load features — backend may need a deploy', 'error')
      })
      .finally(() => setFeatureLoading(false))
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  // [BUSINESS RULE]: Load plan history once when Plan History tab is activated.
  useEffect(() => {
    if (activeTab !== 'Plan History' || !isValidBusinessId(id)) return
    if (planHistory || planHistoryLoading || planHistoryError) return
    setPlanHistoryLoading(true)
    getPlanHistory(id)
      .then(d => setPlanHistory(d.history || []))
      .catch(err => {
        setPlanHistoryError(true)
        addToast(err.response?.data?.error || 'Could not load plan history', 'error')
      })
      .finally(() => setPlanHistoryLoading(false))
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * @function    handleSuspend
   * @purpose     Submits a suspension request for the business with a required reason
   * @returns {Promise<void>}
   */
  const handleSuspend = async () => {
    // [VALIDATION]: Reason is mandatory before suspending a business
    if (!suspendReason.trim()) { addToast('Please provide a reason', 'error'); return }
    setSuspending(true)
    try {
      // [ADMIN ACTION]: Suspend business and trigger WhatsApp notification to owner
      await suspendBusiness(id, suspendReason)
      addToast('Business suspended', 'success')
      setActionModal(null)
      setSuspendReason('')
      fetchData()
    } catch (err) {
      addToast(err.response?.data?.error || 'Suspend failed', 'error')
    } finally {
      setSuspending(false)
    }
  }

  /**
   * @function    handleSaveField
   * @purpose     Saves a single edited field value to the business record
   * @param  {string} field - The field key to update (e.g. 'name')
   * @returns {Promise<void>}
   */
  const handleSaveField = async (field) => {
    setSaving(true)
    try {
      // [ADMIN ACTION]: Patch a single business field via admin API
      await updateBusiness(id, { [field]: editValues[field] })
      addToast(`${field} updated`, 'success')
      setEditField(null)
      fetchData()
    } catch (err) {
      addToast(err.response?.data?.error || 'Update failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  /**
   * @function    handleSaveFeatures
   * @purpose     Saves the override draft to the backend — changes take effect immediately
   */
  const handleSaveFeatures = async () => {
    setSavingFeatures(true)
    try {
      await saveFeatureOverrides(id, overrideDraft)
      addToast('Feature overrides saved', 'success')
      // Refresh feature data to show updated audit log
      const refreshed = await getFeatureOverrides(id)
      setFeatureData(refreshed)
      setOverrideDraft(refreshed.featureOverrides || {})
    } catch (err) {
      addToast(err.response?.data?.error || 'Save failed', 'error')
    } finally {
      setSavingFeatures(false)
    }
  }

  /**
   * @function    handleChangePlan
   * @purpose     Admin-changes the business plan and refreshes data
   */
  const handleChangePlan = async () => {
    if (!newPlan) { addToast('Select a plan', 'error'); return }
    setChangingPlan(true)
    try {
      await changePlan(id, newPlan, planChangeReason || 'Manual admin change')
      addToast(`Plan changed to ${newPlan}`, 'success')
      setShowChangePlan(false)
      setNewPlan('')
      setPlanChangeReason('')
      setPlanHistory(null) // Force reload
      fetchData()
    } catch (err) {
      addToast(err.response?.data?.error || 'Plan change failed', 'error')
    } finally {
      setChangingPlan(false)
    }
  }

  if (loading) {
    return (
      <Layout title="Business Detail">
        <div className="card p-6 mb-5 animate-pulse">
          <div className="flex items-start gap-5">
            <div className="w-14 h-14 rounded-xl bg-white/5" />
            <div className="flex-1">
              <div className="h-6 w-48 bg-white/5 rounded mb-2" />
              <div className="h-4 w-64 bg-white/5 rounded" />
            </div>
          </div>
        </div>
      </Layout>
    )
  }

  if (error || !data) {
    return (
      <Layout title="Business Detail">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-5 transition-colors">
          <ArrowLeft size={14} /> Back
        </button>
        <div className="card p-12 text-center">
          <AlertTriangle size={32} className="text-red-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-white mb-1">Failed to load business</p>
          <p className="text-xs text-slate-500 mb-4">{error}</p>
          <button onClick={fetchData} className="btn-primary mx-auto"><RefreshCw size={13} /> Retry</button>
        </div>
      </Layout>
    )
  }

  // [DATA TRANSFORM]: Destructure profile response with safe defaults
  const { business: biz, revenueSummary, commissionLedger = [], activeAlerts = [], invoiceHistory = [] } = data
  const bStatus = deriveStatus(biz)
  const categoryIcon = { Healthcare: '🏥', Restaurant: '🍽️', 'Real Estate': '🏢', Beauty: '💅', Education: '🎓' }

  // Build revenue chart from invoiceHistory
  // [DATA TRANSFORM]: Reverse invoice history to show chronological order in chart
  const revenueChart = invoiceHistory.slice().reverse().map(inv => ({
    month: inv.month?.slice(5) || '—',
    revenue: inv.total || 0,
  }))

  // ─────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────
  return (
    <Layout title={biz.name}>
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-5 transition-colors">
        <ArrowLeft size={14} /> Back to Businesses
      </button>

      {/* Hero */}
      <div className="card p-6 mb-5">
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-xl bg-indigo-600/15 border border-indigo-500/20 flex items-center justify-center text-2xl flex-shrink-0">
            {categoryIcon[biz.category] || '🏢'}
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {editField === 'name' ? (
                    <div className="flex items-center gap-2">
                      <input autoFocus value={editValues.name || biz.name}
                        onChange={e => setEditValues(v => ({ ...v, name: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter') handleSaveField('name'); if (e.key === 'Escape') setEditField(null) }}
                        className="input-field text-xl py-1 px-2 font-bold" />
                      <button onClick={() => handleSaveField('name')} disabled={saving}
                        className="w-7 h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                        <Check size={13} className="text-emerald-400" />
                      </button>
                      <button onClick={() => setEditField(null)} className="w-7 h-7 rounded-lg bg-red-500/20 flex items-center justify-center">
                        <X size={13} className="text-red-400" />
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => { setEditField('name'); setEditValues({ name: biz.name }) }} className="group flex items-center gap-2">
                      <h1 className="page-title">{biz.name}</h1>
                      <Edit2 size={13} className="text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity mt-1" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-4 text-sm flex-wrap">
                  <span className="flex items-center gap-1 text-slate-400"><Tag size={12} /> {biz.category}</span>
                  <span className="flex items-center gap-1 text-slate-400"><MapPin size={12} /> {biz.city}</span>
                  <span className="flex items-center gap-1 text-slate-400"><Phone size={12} /> {biz.phone || '—'}</span>
                  <span className="flex items-center gap-1 text-slate-400"><Star size={12} /> {biz.plan?.toUpperCase()}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={clsx('badge text-xs px-2.5 py-1',
                  bStatus === 'active' ? 'badge-green' : bStatus === 'trial' ? 'badge-yellow' : ['pending', 'signup'].includes(bStatus) ? 'badge-indigo' : 'badge-red')}>
                  ● {bStatus}
                </span>
                {bStatus === 'active' && (
                  <button onClick={() => setActionModal('suspend')}
                    className="flex items-center gap-1.5 text-xs text-red-400 border border-red-500/20 bg-red-500/10 px-3 py-1.5 rounded-lg hover:bg-red-500/20 transition-all">
                    <Ban size={12} /> Suspend
                  </button>
                )}
                <button onClick={fetchData} className="btn-ghost gap-1 text-xs">
                  <RefreshCw size={11} /> Refresh
                </button>
              </div>
            </div>

            {/* Revenue Summary */}
            {revenueSummary && (
              <div className="grid grid-cols-5 gap-4 mt-5 pt-4 border-t border-white/[0.05]">
                {[
                  { label: 'Booking Comm.', value: `₹${(revenueSummary.bookingCommissions || 0).toLocaleString()}`, color: 'text-indigo-400' },
                  { label: 'Showup Comm.', value: `₹${(revenueSummary.showupCommissions || 0).toLocaleString()}`, color: 'text-emerald-400' },
                  { label: 'Lead Comm.', value: `₹${(revenueSummary.leadCommissions || 0).toLocaleString()}`, color: 'text-amber-400' },
                  { label: 'Plan Fees', value: `₹${(revenueSummary.planFees || 0).toLocaleString()}`, color: 'text-white' },
                  { label: 'Total Revenue', value: `₹${(revenueSummary.total || 0).toLocaleString()}`, color: 'metric-gold' },
                ].map(({ label, value, color }) => (
                  <div key={label}>
                    <p className="stat-label">{label}</p>
                    <p className={clsx('text-lg font-bold font-display mt-1', color)}>{value}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-0 border-b border-white/[0.06] mb-5">
        {TABS.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={clsx('px-4 py-2.5 text-sm font-medium transition-all border-b-2 -mb-px flex items-center gap-2',
              activeTab === tab ? 'text-white border-indigo-500 bg-indigo-500/5' : 'text-slate-400 border-transparent hover:text-slate-200')}>
            {tab}
            {/* [BUSINESS RULE]: Show alert count badge only when there are active alerts */}
            {tab === 'Alerts' && activeAlerts.length > 0 && (
              <span className="bg-red-500/20 text-red-400 text-[10px] px-1.5 py-0.5 rounded-full">{activeAlerts.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'Overview' && (
        <div className="grid grid-cols-12 gap-5">
          {/* Left: Info */}
          <div className="col-span-5 space-y-4">
            <div className="card p-5">
              <h4 className="section-title mb-4">Business Info</h4>
              {[
                { label: 'Name', value: biz.name },
                { label: 'Email', value: biz.email },
                { label: 'Phone', value: biz.phone },
                { label: 'City', value: biz.city },
                { label: 'Category', value: biz.category },
                { label: 'Sub-category', value: biz.subCategory || '—' },
                { label: 'Plan', value: biz.plan?.toUpperCase() },
                { label: 'Status', value: bStatus },
                { label: 'Trial Active', value: biz.isTrialActive ? 'Yes' : 'No' },
                // [BUSINESS RULE]: Entitlements as the backend enforces them (plan + overrides) — never a local plan table
                { label: 'Missed Call Recovery', value: data.effectiveFeatures ? (data.effectiveFeatures.missedCallToWhatsApp ? '✓ Enabled' : '✗ Not enabled') : '—' },
                { label: 'AI Voice Receptionist', value: data.effectiveFeatures ? (data.effectiveFeatures.aiVoiceAgent ? '✓ Enabled' : '✗ Not enabled') : '—' },
                { label: 'Exotel API', value: exotelHealth === null ? 'Checking…' : exotelHealth?.ok ? '✓ Healthy' : '✗ Unreachable' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between py-2 border-b border-white/[0.04] last:border-0">
                  <span className="text-xs text-slate-500">{label}</span>
                  <span className="text-xs text-white font-medium">{value || '—'}</span>
                </div>
              ))}
            </div>

            <LocationCard businessId={id} location={data.location} readiness={data.locationReadiness} onSaved={fetchData} />
            <HealthcareCard businessId={id} business={biz} settings={data.settings} onSaved={fetchData} />
            <CallInvestigationCard businessId={id} />
            <KnowledgeRetrievalCard businessId={id} />
            <AppointmentPaymentsCard businessId={id} />
          </div>

          {/* Right: Revenue Chart */}
          <div className="col-span-7 space-y-4">
            <div className="card p-5">
              <h4 className="section-title mb-4">Revenue by Month (Invoice History)</h4>
              {revenueChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={revenueChart} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                    <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} />
                    <Tooltip contentStyle={{ background: '#0F1629', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} itemStyle={{ color: '#fff' }} formatter={v => [`₹${v.toLocaleString()}`, 'Revenue']} />
                    <Line type="monotone" dataKey="revenue" stroke="#4F46E5" strokeWidth={2.5} dot={false}
                      activeDot={{ r: 5, fill: '#4F46E5', stroke: '#818CF8', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-slate-500 text-sm">No invoice history yet</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Commission Ledger Tab */}
      {activeTab === 'Commission Ledger' && (
        <div className="card overflow-hidden">
          {commissionLedger.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">No commission records</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    {['Type', 'Amount', 'Status', 'Category', 'Triggered By', 'Date'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {commissionLedger.map((c) => (
                    <tr key={c.id} className="border-b border-white/[0.04] table-row-hover">
                      <td className="px-4 py-3">
                        <span className={clsx('badge text-[10px]', { BOOKING: 'badge-indigo', SHOWUP: 'badge-green', LEAD: 'badge-yellow', ADJUSTMENT: 'badge-gray' }[c.type] || 'badge-gray')}>
                          {c.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold metric-gold">₹{(c.amount || 0).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={clsx('badge text-[10px]', { CONFIRMED: 'badge-green', PENDING: 'badge-indigo', DISPUTED: 'badge-red', WAIVED: 'badge-gray' }[c.status] || 'badge-gray')}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-xs">{c.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-400 text-xs">{c.triggeredBy || '—'}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {c.createdAt?.toDate ? c.createdAt.toDate().toLocaleDateString() : (c.createdAt || '—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Alerts Tab */}
      {activeTab === 'Alerts' && (
        <div className="space-y-3">
          {activeAlerts.length === 0 ? (
            <div className="card p-12 text-center text-slate-500 text-sm">No active alerts</div>
          ) : activeAlerts.map(alert => (
            <div key={alert.id} className="card p-4 border border-amber-500/20">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <AlertOctagon size={14} className="text-amber-400" />
                    <span className="text-sm font-semibold text-white">{alert.type}</span>
                    <span className="badge badge-yellow text-[10px]">{alert.status}</span>
                  </div>
                  <p className="text-xs text-slate-400">{alert.notes || 'No notes'}</p>
                </div>
                <span className="text-[10px] text-slate-500">
                  {alert.createdAt?.toDate ? alert.createdAt.toDate().toLocaleDateString() : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invoice History Tab */}
      {activeTab === 'Invoice History' && (
        <div className="card overflow-hidden">
          {invoiceHistory.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">No invoice history</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    {['Month', 'Plan', 'Base Fee', 'Commissions', 'Total', 'Status'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {invoiceHistory.map(inv => (
                    <tr key={inv.id} className="border-b border-white/[0.04] table-row-hover">
                      <td className="px-4 py-3 text-white font-medium">{inv.month}</td>
                      <td className="px-4 py-3"><span className="badge badge-indigo">{inv.plan?.toUpperCase()}</span></td>
                      <td className="px-4 py-3 text-slate-300">₹{(inv.baseFee || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-slate-300">₹{((inv.bookingCommissions || 0) + (inv.showupCommissions || 0) + (inv.leadCommissions || 0)).toLocaleString()}</td>
                      <td className="px-4 py-3 font-semibold metric-gold">₹{(inv.total || 0).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={clsx('badge text-[10px]', { PAID: 'badge-green', PENDING: 'badge-indigo', OVERDUE: 'badge-red' }[inv.status] || 'badge-gray')}>
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Feature Control Tab ─────────────────────────────── */}
      {activeTab === 'Feature Control' && (
        <div className="space-y-5">
          {/* Plan change shortcut */}
          <div className="card p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">Current Plan: <span className="text-indigo-400 uppercase">{biz.plan}</span></p>
              <p className="text-xs text-slate-500 mt-0.5">Change plan without payment (admin override)</p>
            </div>
            <button onClick={() => setShowChangePlan(true)} className="btn-primary text-xs px-3 py-1.5">Change Plan</button>
          </div>

          {featureLoading ? (
            <div className="card p-8 text-center text-slate-500 text-sm animate-pulse">Loading features…</div>
          ) : featureError ? (
            <div className="card p-8 text-center">
              <p className="text-sm text-red-400 mb-1">Could not load feature overrides</p>
              <p className="text-xs text-slate-500 mb-4">The backend may not have been deployed with the new routes yet.</p>
              <button
                onClick={() => { setFeatureError(false); setFeatureLoading(false); setFeatureData(null) }}
                className="btn-ghost text-xs"
              >
                Retry
              </button>
            </div>
          ) : featureData ? (
            <>
              {/* Feature override table */}
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
                  <h4 className="section-title mb-0">Feature Overrides</h4>
                  <button onClick={handleSaveFeatures} disabled={savingFeatures} className="btn-primary text-xs px-3 py-1.5">
                    {savingFeatures ? 'Saving…' : 'Save Overrides'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.06]">
                        {['Feature', 'Plan Default', 'Admin Override'].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(FEATURE_LABELS).map(([key, label]) => {
                        const planVal   = featureData.planFeatures?.[key]
                        const overrideVal = overrideDraft[key]
                        const isNumeric = key === 'conversationCap'
                        const alwaysOn  = ALWAYS_ON_FEATURES[key]

                        return (
                          <tr key={key} className="border-b border-white/[0.04] table-row-hover">
                            <td className="px-4 py-3 text-white text-xs">{label}</td>
                            <td className="px-4 py-3 text-xs text-slate-400">
                              {isNumeric
                                ? (planVal === -1 ? '∞ Unlimited' : planVal)
                                : planVal ? <span className="text-emerald-400">✓ Enabled</span> : <span className="text-slate-500">✗ Disabled</span>}
                            </td>
                            <td className="px-4 py-3">
                              {alwaysOn ? (
                                <span className="text-xs text-emerald-400">{alwaysOn}</span>
                              ) : isNumeric ? (
                                // [UI]: Numeric override — text input for conversation cap
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    value={overrideVal ?? ''}
                                    placeholder="Plan default"
                                    onChange={e => {
                                      const v = e.target.value === '' ? undefined : Number(e.target.value)
                                      setOverrideDraft(d => { const n = { ...d }; if (v === undefined) delete n[key]; else n[key] = v; return n })
                                    }}
                                    className="input-field w-28 text-xs py-1"
                                  />
                                  {overrideVal !== undefined && (
                                    <button onClick={() => setOverrideDraft(d => { const n = { ...d }; delete n[key]; return n })} className="text-xs text-slate-500 hover:text-red-400">Clear</button>
                                  )}
                                </div>
                              ) : (
                                // [UI]: Toggle override — Default / Force On / Force Off
                                <select
                                  value={overrideVal === undefined ? 'default' : overrideVal ? 'on' : 'off'}
                                  onChange={e => {
                                    const v = e.target.value
                                    setOverrideDraft(d => {
                                      const n = { ...d }
                                      if (v === 'default') delete n[key]
                                      else n[key] = v === 'on'
                                      return n
                                    })
                                  }}
                                  className="input-field text-xs py-1 w-36"
                                >
                                  <option value="default">Default (follow plan)</option>
                                  <option value="on">Force ON</option>
                                  <option value="off">Force OFF</option>
                                </select>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Audit log */}
              {featureData.auditLog?.length > 0 && (
                <div className="card p-5">
                  <h4 className="section-title mb-4">Feature Change Audit Log (last 10)</h4>
                  <div className="space-y-2">
                    {featureData.auditLog.map((entry, i) => (
                      <div key={entry.id || i} className="flex items-start justify-between py-2 border-b border-white/[0.04] last:border-0">
                        <div>
                          <p className="text-xs text-white font-medium">
                            Changed by <span className="text-indigo-400">{entry.changedBy}</span>
                            {entry.changedByRole && <span className="text-slate-500"> ({entry.changedByRole})</span>}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Overrides: {Object.keys(entry.overrides || {}).length === 0 ? 'All cleared' : Object.entries(entry.overrides || {}).map(([k, v]) => `${k}=${v}`).join(', ')}
                          </p>
                        </div>
                        <span className="text-[10px] text-slate-500 shrink-0 ml-4">
                          {entry.changedAt?.toDate ? entry.changedAt.toDate().toLocaleString() : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="card p-8 text-center text-slate-500 text-sm">Could not load feature data</div>
          )}
        </div>
      )}

      {/* ── Plan History Tab (Task 8) ────────────────────────── */}
      {activeTab === 'Plan History' && (
        <div className="card overflow-hidden">
          {planHistoryLoading ? (
            <div className="p-8 text-center text-slate-500 text-sm animate-pulse">Loading plan history…</div>
          ) : !planHistory || planHistory.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">No plan changes recorded</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    {['From', 'To', 'Changed By', 'Reason', 'Date'].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {planHistory.map((entry, i) => (
                    <tr key={entry.id || i} className="border-b border-white/[0.04] table-row-hover">
                      <td className="px-4 py-3"><span className="badge badge-gray text-[10px]">{entry.fromPlan?.toUpperCase()}</span></td>
                      <td className="px-4 py-3"><span className="badge badge-indigo text-[10px]">{entry.toPlan?.toUpperCase()}</span></td>
                      <td className="px-4 py-3 text-slate-300 text-xs">{entry.changedBy || '—'}</td>
                      <td className="px-4 py-3 text-slate-400 text-xs">{entry.reason || '—'}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {entry.changedAt?.toDate ? entry.changedAt.toDate().toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Change Plan Modal */}
      <Modal isOpen={showChangePlan} onClose={() => setShowChangePlan(false)} title="Change Business Plan" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-slate-400">Change the plan without requiring payment. This is immediate and logged.</p>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">New Plan</label>
            <select value={newPlan} onChange={e => setNewPlan(e.target.value)} className="input-field w-full text-sm">
              <option value="">— Select plan —</option>
              {['trial', 'starter', 'growth', 'pro'].map(p => (
                <option key={p} value={p}>{p.toUpperCase()}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Reason</label>
            <textarea
              value={planChangeReason}
              onChange={e => setPlanChangeReason(e.target.value)}
              placeholder="Reason for manual plan change..."
              rows={2}
              className="input-field w-full resize-none text-sm"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleChangePlan} disabled={changingPlan || !newPlan} className="flex-1 btn-primary justify-center flex items-center gap-2">
              {changingPlan ? 'Changing…' : 'Confirm Change'}
            </button>
            <button onClick={() => setShowChangePlan(false)} className="btn-ghost flex-1 justify-center">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* Suspend Modal */}
      <Modal isOpen={actionModal === 'suspend'} onClose={() => setActionModal(null)} title="Suspend Business" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-slate-400">
            Suspending <span className="text-white font-semibold">{biz.name}</span> will disable their access. The owner will be notified via WhatsApp.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Reason *</label>
            <textarea
              value={suspendReason}
              onChange={e => setSuspendReason(e.target.value)}
              placeholder="Provide a clear reason for suspension..."
              rows={3}
              className="input-field w-full resize-none text-sm"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleSuspend} disabled={suspending || !suspendReason.trim()}
              className="flex-1 btn-danger justify-center flex items-center gap-2">
              {suspending ? <><RefreshCw size={13} className="animate-spin" /> Suspending...</> : <><Ban size={13} /> Confirm Suspend</>}
            </button>
            <button onClick={() => setActionModal(null)} className="btn-ghost flex-1 justify-center">Cancel</button>
          </div>
        </div>
      </Modal>
    </Layout>
  )
}
