import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  getDatabase, ref, set, update, push, remove, onValue, get, query,
  orderByChild, equalTo, serverTimestamp, onDisconnect,
} from 'firebase/database'
import { firebaseConfig } from './config'

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getDatabase(app)

export const dbRef = (path) => ref(db, path)
export const read = (path) => get(dbRef(path))

const changed = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ourspace:data-changed'))
}

export const write = async (path, value) => {
  await set(dbRef(path), value)
  changed()
}
export const patch = async (path, value) => {
  await update(dbRef(path), value)
  changed()
}
export const create = async (path, value) => {
  const node = push(dbRef(path))
  await set(node, value)
  changed()
  return node.key
}
export const destroy = async (path) => {
  await remove(dbRef(path))
  changed()
}
export const listen = (path, callback, onError) => onValue(dbRef(path), callback, onError)
export const stamp = () => serverTimestamp()
export const findByChild = (path, child, value) => get(query(dbRef(path), orderByChild(child), equalTo(value)))
export const getInvite = (code) => get(dbRef(`inviteCodes/${code}`))
export const readHousehold = (householdId) => get(dbRef(`households/${householdId}`))

export function makeCode(length = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(length)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes)
  else for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

export async function partnerUid(householdId, uid) {
  if (!householdId || !uid) return null
  const snap = await get(dbRef(`households/${householdId}/members`))
  const members = snap.val() || {}
  return Object.keys(members).find((key) => key !== uid) || null
}

export const notificationId = (type, entityId, recipient) => `${type}__${entityId || 'general'}__${recipient}`.replace(/[^a-zA-Z0-9_-]/g, '_')

export async function notify({ householdId, recipient, type, title, body, entityId = '' }) {
  if (!householdId || !recipient || !type) return
  const id = notificationId(type, entityId, recipient)
  await write(`households/${householdId}/notifications/${id}`, {
    id, recipient, type, title, body, entityId, read: false, createdAt: stamp(),
  })
}

export async function logActivity(householdId, actor, action, detail = '', icon = 'sparkles') {
  if (!householdId) return
  await create(`households/${householdId}/activity`, {
    actor, action, detail, icon, createdAt: stamp(),
  })
}

export async function setPresence(householdId, uid) {
  if (!householdId || !uid) return () => {}
  const node = dbRef(`households/${householdId}/presence/${uid}`)
  const offline = { online: false, lastSeen: stamp() }
  await set(node, { online: true, lastSeen: stamp() })
  const disconnect = onDisconnect(node)
  disconnect.set(offline).catch(() => {})
  return async () => {
    try { await disconnect.cancel() } catch { /* no-op */ }
    await set(node, offline).catch(() => {})
  }
}
