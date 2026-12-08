/**
 * @file        useWhatsAppAccess.js
 * @description Whether the signed-in admin may see WhatsApp History. The backend decides (SUPER_ADMIN AND the explicit
 *              admin allowlist); this only hides the navigation item and the routes. Kept in memory for the tab's
 *              session (never in localStorage) and cleared when the admin changes. Fails closed: any error → no access.
 */
import { useEffect, useState } from 'react'
import { getWhatsAppAccess } from '../api/whatsapp'

const NO_ACCESS = Object.freeze({ canView: false, canErase: false, accessEnabled: false })
let cached = { adminId: null, promise: null }

export function loadWhatsAppAccess(adminId) {
  if (!adminId) return Promise.resolve(NO_ACCESS)
  if (cached.adminId !== adminId || !cached.promise) {
    cached = { adminId, promise: getWhatsAppAccess().then((a) => ({ ...NO_ACCESS, ...a })).catch(() => NO_ACCESS) }
  }
  return cached.promise
}

/** @returns {{ loading: boolean, canView: boolean, canErase: boolean, accessEnabled: boolean }} */
export function useWhatsAppAccess(adminId) {
  const [state, setState] = useState({ loading: true, ...NO_ACCESS })
  useEffect(() => {
    let alive = true
    loadWhatsAppAccess(adminId).then((a) => { if (alive) setState({ loading: false, ...a }) })
    return () => { alive = false }
  }, [adminId])
  return state
}
