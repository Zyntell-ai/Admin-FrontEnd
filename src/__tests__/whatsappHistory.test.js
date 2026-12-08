// Run: npm test  (Node's built-in test runner — no extra dependencies)
// WhatsApp Conversation History (text only, admin-only): API module, access gating of nav + routes, list and viewer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('API: authenticated backend endpoints only (never Firestore), business id in the path for conversation content', () => {
  const api = read('../api/whatsapp.js')
  assert.match(api, /apiClient\.get\('\/admin\/whatsapp\/access'\)/)
  assert.match(api, /apiClient\.get\('\/admin\/whatsapp\/threads', \{ params: \{ businessId: businessId \|\| undefined, cursor: cursor \|\| undefined, limit \} \}\)/)
  assert.match(api, /\/admin\/businesses\/\$\{encodeURIComponent\(businessId\)\}\/whatsapp\/threads\/\$\{encodeURIComponent\(threadId\)\}\/messages/)
  assert.match(api, /apiClient\.post\('\/admin\/whatsapp\/erasure', \{ phone, businessId: businessId \|\| undefined, reason, confirm: true \}\)/)
  assert.doesNotMatch(api, /from ['"]firebase|getFirestore\(|localStorage\.|sessionStorage\./)
})

test('access: decided by the backend, fails closed, never persisted in the browser', () => {
  const hook = read('../utils/useWhatsAppAccess.js')
  assert.match(hook, /\.catch\(\(\) => NO_ACCESS\)/)
  assert.match(hook, /const NO_ACCESS = Object\.freeze\(\{ canView: false, canErase: false, accessEnabled: false \}\)/)
  assert.doesNotMatch(hook, /localStorage\.|sessionStorage\.|indexedDB\./)
})

test('navigation item and routes are hidden without access', () => {
  const nav = read('../components/layout/Sidebar.jsx')
  assert.match(nav, /\{ path: '\/whatsapp',\s+label: 'WhatsApp History', icon: MessageSquare, requires: 'whatsappHistory' \}/)
  assert.match(nav, /const navItems = NAV\.filter\(\(item\) => !item\.requires \|\| allowed\[item\.requires\]\)/)
  assert.match(nav, /\{navItems\.map\(/)
  const app = read('../App.jsx')
  assert.match(app, /if \(!access\.canView\) return <Navigate to="\/" replace \/>/)
  assert.match(app, /<Route path="\/whatsapp" element=\{<ProtectedRoute><WhatsAppRoute><WhatsAppHistory \/><\/WhatsAppRoute><\/ProtectedRoute>\} \/>/)
  assert.match(app, /<Route path="\/whatsapp\/:businessId\/:threadId" element=\{<ProtectedRoute><WhatsAppRoute><WhatsAppConversation \/><\/WhatsAppRoute><\/ProtectedRoute>\} \/>/)
})

test('list: business, masked number, preview, time, count, direction, business filter, pagination, states', () => {
  const page = read('../pages/WhatsAppHistory.jsx')
  for (const re of [/t\.businessName \|\| t\.businessId/, /t\.customerPhoneMasked/, /t\.lastMessagePreview/, /when\(t\.lastMessageAt\)/,
    /t\.messageCount/, /t\.lastMessageDirection === 'INBOUND'/, /All businesses/, /Load more/, /Loading conversations…/, /Try again/,
    /No conversations recorded/, /You do not have access to WhatsApp History\./, /WhatsApp History access is switched off\./]) assert.match(page, re)
  assert.doesNotMatch(page, /customerPhone[^M]/) // only the masked form exists in the UI
})

test('erasure: only with erase access, explicit confirmation and a reason', () => {
  const page = read('../pages/WhatsAppHistory.jsx')
  assert.match(page, /\{access\.canErase && <ErasurePanel/)
  assert.match(page, /disabled=\{busy \|\| !confirmed \|\| !phone\.trim\(\) \|\| reason\.trim\(\)\.length < 3\}/)
  assert.match(page, /cannot be undone and is audited/)
})

test('viewer: chronological bubbles, sender labels, direction, time, delivery status (accepted ≠ delivered), templates, failures, older pages', () => {
  const v = read('../pages/WhatsAppConversation.jsx')
  for (const re of [/CUSTOMER: 'Customer', AI: 'AI receptionist', SYSTEM: 'Zyntell system', BUSINESS: 'Business'/,
    /ACCEPTED: 'Accepted by Twilio \(delivery not confirmed\)'/, /inbound \? 'Incoming' : 'Outgoing'/, /when\(m\.at\)/,
    /Template: \{m\.template\?\.key \|\| 'template'\}/, /Rendered text not available/, /FAILED\.has\(m\.deliveryStatus\)/,
    /Load older messages/, /setMessages\(\(m\) => \[\.\.\.\(page\.messages \|\| \[\]\), \.\.\.m\]\)/, /this access is audited/]) assert.match(v, re)
  assert.doesNotMatch(v, /<img|MediaUrl|mediaUrl|dangerouslySetInnerHTML/)
})
