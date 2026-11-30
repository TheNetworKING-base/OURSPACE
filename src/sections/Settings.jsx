import { useEffect, useState } from 'react'
import { Bell, Copy, Home as HomeIcon, KeyRound, LogOut, Palette, ShieldCheck, Trash2, Upload, UserRound, Users } from 'lucide-react'
import { updatePassword, signOut } from 'firebase/auth'
import { auth, destroy, getInvite, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { relativeTime } from '../lib/utils'
import {
  Avatar, Badge, Button, Card, Field, Input, PageHeader, Select, Toggle, useToast,
} from '../components/UI'

const ACCENTS = [
  { id: 'sage', label: 'Sage', color: '#7f9685' },
  { id: 'blue', label: 'Dusty blue', color: '#7d94a9' },
  { id: 'beige', label: 'Warm beige', color: '#d9c5a6' },
  { id: 'rose', label: 'Dusty rose', color: '#c8848e' },
]

async function copyText(value) {
  if (!value) return false
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch { /* try the fallback below */ }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-1000px'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.focus()
    area.select()
    area.setSelectionRange(0, value.length)
    const copied = document.execCommand('copy')
    document.body.removeChild(area)
    return copied
  } catch { return false }
}

const DB_RULES = `{
  "rules": {
    ".read": false,
    ".write": false,
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid == $uid",
        ".write": "auth != null && auth.uid == $uid"
      }
    },
    "inviteCodes": {
      ".read": "auth != null",
      "$code": { ".write": "auth != null && (!data.exists() || (newData.child('householdId').val() == data.child('householdId').val() && newData.child('name').val() == data.child('name').val()))" }
    },
    "households": {
      "$householdId": {
        ".read": "auth != null && root.child('households/' + $householdId + '/members/' + auth.uid).exists()",
        ".write": "auth != null && (!data.exists() || root.child('households/' + $householdId + '/members/' + auth.uid).exists())",
        "members": {
          "$uid": {
            ".read": "auth != null && ($uid == auth.uid || root.child('households/' + $householdId + '/members/' + auth.uid).exists())",
            ".write": "auth != null && $uid == auth.uid && (!data.exists() || data.child('uid').val() == auth.uid)"
          }
        }
      }
    }
  }
}`

export default function Settings() {
  const { me, partner, household, householdId, data, setTheme } = useApp()
  const toast = useToast()
  const [profile, setProfile] = useState({ name: '', photoURL: '', accent: 'sage' })
  const [householdName, setHouseholdName] = useState('')
  const [password, setPassword] = useState({ next: '', confirm: '' })
  const [joinCode, setJoinCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [saving, setSaving] = useState(false)
  const prefs = me?.preferences || {}

  useEffect(() => {
    setProfile({ name: me?.name || '', photoURL: me?.photoURL || '', accent: prefs.accent || 'sage' })
    setHouseholdName(household?.name || '')
  }, [me?.name, me?.photoURL, prefs.accent, household?.name])

  const saveProfile = async (event) => {
    event.preventDefault()
    if (profile.name.trim().length < 2) { toast('Enter your name', 'error'); return }
    setSaving(true)
    try {
      await patch(`users/${me.uid}`, { name: profile.name.trim(), photoURL: profile.photoURL.trim(), 'preferences/accent': profile.accent })
      await patch(`households/${householdId}/members/${me.uid}`, { name: profile.name.trim(), photoURL: profile.photoURL.trim() })
      toast('Profile updated')
    } catch (err) { toast(err.message, 'error') }
    finally { setSaving(false) }
  }

  const saveHousehold = async (event) => {
    event.preventDefault()
    if (householdName.trim().length < 2) { toast('Enter a household name', 'error'); return }
    try { await patch(`households/${householdId}`, { name: householdName.trim() }); toast('Household updated') }
    catch (err) { toast(err.message, 'error') }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    if (password.next.length < 6) { toast('Use at least 6 characters', 'error'); return }
    if (password.next !== password.confirm) { toast('Passwords do not match', 'error'); return }
    try { await updatePassword(auth.currentUser, password.next); setPassword({ next: '', confirm: '' }); toast('Password changed') }
    catch (err) { toast(err.message, 'error') }
  }

  const copyCode = async () => {
    const code = household?.inviteCode || ''
    if (!code) { toast('Invite code is still loading — see Database setup below', 'info'); return }
    const copied = await copyText(code)
    toast(copied ? 'Invite code copied' : 'Could not copy — tap the code and copy it manually', copied ? 'success' : 'info')
  }

  const copyRules = async () => {
    const copied = await copyText(DB_RULES)
    toast(copied ? 'Database rules copied' : 'Select the rules and copy them manually', copied ? 'success' : 'info')
  }

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const image = new Image()
          image.onload = () => {
            const size = 256
            const canvas = document.createElement('canvas')
            canvas.width = size
            canvas.height = size
            const ctx = canvas.getContext('2d')
            const scale = Math.max(size / image.width, size / image.height)
            const width = image.width * scale
            const height = image.height * scale
            ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
            resolve(canvas.toDataURL('image/jpeg', 0.82))
          }
          image.onerror = reject
          image.src = reader.result
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      setProfile((current) => ({ ...current, photoURL: dataUrl }))
      toast('Photo ready — tap Save profile')
    } catch { toast('Could not read that image', 'error') }
  }

  const joinPartner = async (event) => {
    event.preventDefault()
    const code = joinCode.trim().toUpperCase()
    if (code.length < 6) { toast('Enter the 6-character invite code', 'error'); return }
    setJoining(true)
    try {
      const invite = (await getInvite(code)).val()
      if (!invite?.householdId) { toast('No household found with that code', 'error'); return }
      if (Number(invite.seats || 1) >= 2) { toast('That household already has two members', 'error'); return }
      if (householdId && householdId !== invite.householdId) {
        await destroy(`households/${householdId}/members/${me.uid}`).catch(() => {})
      }
      await patch(`users/${me.uid}`, { householdId: invite.householdId })
      await patch(`households/${invite.householdId}/members/${me.uid}`, {
        uid: me.uid, name: me.name || 'Member', email: me.email || '', photoURL: me.photoURL || '',
        role: 'member', joinedAt: stamp(),
      })
      await patch(`inviteCodes/${code}`, { seats: 2 }).catch(() => {})
      toast('Joined — reloading your space…')
      setTimeout(() => window.location.reload(), 800)
    } catch (err) { toast(err?.message || 'Could not join that household', 'error') }
    finally { setJoining(false) }
  }

  const addPartner = () => {
    if (!household?.inviteCode) { toast('Invite code is still loading — try again in a moment', 'info'); return }
    sessionStorage.setItem('ourspace.partnerJoin', JSON.stringify({
      householdId, inviteCode: household.inviteCode, name: household.name,
    }))
    toast('Enter a username and password for the new profile')
    signOut(auth)
  }

  const setPref = (key, value) => patch(`users/${me.uid}/preferences`, { [key]: value }).catch((err) => toast(err.message, 'error'))
  const partnerOnline = Boolean((data.presence || []).find((p) => p.id === partner?.uid)?.online)
  const memberList = data.members || []

  return (
    <>
      <PageHeader title="Settings" subtitle="Make this space feel like yours." />
      <div className="grid grid--dashboard">
        <div className="stack">
          <Card title="Your profile" subtitle="How you appear to your partner" icon={UserRound}>
            <div className="row" style={{ marginBottom: 18 }}>
              <Avatar name={profile.name || me?.name} src={profile.photoURL} size={76} />
              <div><strong>{me?.name}</strong><p className="small muted">{me?.email}</p><Badge tone="sage">Household member</Badge></div>
            </div>
            <form onSubmit={saveProfile} className="form-grid">
              <Field label="Display name" required><Input value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} /></Field>
              <div className="field field--full">
                <span className="field__label">Profile picture</span>
                <div className="photo-upload">
                  <Avatar name={profile.name || me?.name} src={profile.photoURL} size={62} />
                  <div className="photo-upload__actions">
                    <label className="btn btn--secondary btn--sm" htmlFor="photo-upload"><Upload size={15} /> Choose photo</label>
                    <input id="photo-upload" type="file" accept="image/*" onChange={uploadPhoto} hidden />
                    {profile.photoURL && (
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => setProfile((p) => ({ ...p, photoURL: '' }))}>
                        <Trash2 size={15} /> Remove
                      </button>
                    )}
                    <span className="field__hint">JPG or PNG. We square it and resize it for you.</span>
                  </div>
                </div>
              </div>
              <div className="field field--full"><span className="field__label">Accent colour</span><div className="field-row">{ACCENTS.map((accent) => <button type="button" key={accent.id} className={`swatch ${profile.accent === accent.id ? 'is-selected' : ''}`} style={{ background: accent.color }} onClick={() => setProfile((p) => ({ ...p, accent: accent.id }))} aria-label={accent.label} title={accent.label} />)}</div></div>
              <div className="field--full"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button></div>
            </form>
          </Card>

          <Card title="Household" subtitle="The two of you, in one place" icon={HomeIcon}>
            <form onSubmit={saveHousehold} className="form-grid" style={{ marginBottom: 18 }}>
              <Field label="Household name" required><Input value={householdName} onChange={(e) => setHouseholdName(e.target.value)} /></Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}><Button type="submit" variant="secondary">Save name</Button></div>
            </form>
            <div className="divider" />
            <p className="small muted" style={{ marginBottom: 8 }}>Invite code — share it with your partner so they can join this household.</p>
            <div className="row"><span className="invite-code">{household?.inviteCode || '——————'}</span><Button variant="secondary" icon={Copy} onClick={copyCode}>Copy</Button></div>
            <div className="divider" />
            <div className="stack" style={{ gap: 10 }}>
              {memberList.map((member) => (
                <div className="settings-row" key={member.id}>
                  <Avatar name={member.name} src={member.photoURL} size={38} online={member.id === me?.uid ? true : partnerOnline} />
                  <div className="settings-row__info"><strong>{member.name}{member.id === me?.uid ? ' (you)' : ''}</strong><small>{member.email} · joined {relativeTime(member.joinedAt)}</small></div>
                  <Badge tone="sage">{member.role || 'member'}</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Account" subtitle="Sign in details and security" icon={ShieldCheck}>
            <div className="settings-row"><div className="settings-row__info"><strong>Email address</strong><small>{me?.email}</small></div></div>
            <form onSubmit={changePassword} className="form-grid" style={{ marginTop: 14 }}>
              <Field label="New password"><Input type="password" value={password.next} onChange={(e) => setPassword((p) => ({ ...p, next: e.target.value }))} autoComplete="new-password" /></Field>
              <Field label="Confirm new password"><Input type="password" value={password.confirm} onChange={(e) => setPassword((p) => ({ ...p, confirm: e.target.value }))} autoComplete="new-password" /></Field>
              <div className="field--full"><Button type="submit" variant="secondary" icon={KeyRound}>Change password</Button></div>
            </form>
            <div className="divider" />
            <Button variant="danger" icon={LogOut} onClick={() => signOut(auth)}>Sign out</Button>
          </Card>
        </div>

        <div className="stack">
          <Card title="Database setup" subtitle="One-time fix if changes show permission denied" icon={ShieldCheck}>
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>Show the 3-step fix</summary>
              <div className="stack" style={{ gap: 10, marginTop: 12 }}>
                <p className="small muted" style={{ lineHeight: 1.6 }}>1. Open the Firebase rules page and sign in. 2. Replace everything there with the rules copied below. 3. Click Publish, then reload OURSPACE.</p>
                <Button variant="secondary" icon={Copy} onClick={copyRules}>Copy database rules</Button>
                <a className="btn btn--primary" href="https://console.firebase.google.com/project/share-it-f7896/database/share-it-f7896-default-rtdb/rules" target="_blank" rel="noreferrer">Open Firebase rules</a>
              </div>
            </details>
          </Card>

          <Card title="Preferences" subtitle="The little details that make it yours" icon={Palette}>
            <Toggle checked={prefs.theme === 'dark'} onChange={(checked) => { setPref('theme', checked ? 'dark' : 'light'); setTheme(checked ? 'dark' : 'light') }} label="Dark mode" description="A softer look for the evenings" />
            <Toggle checked={prefs.notifications !== false} onChange={(checked) => setPref('notifications', checked)} label="Notifications" description="In-app updates when your partner adds something" />
            <div className="settings-row"><div className="settings-row__info"><strong>Currency</strong><small>All amounts are shown in South African Rand</small></div><Select value="ZAR" onChange={() => {}} aria-label="Currency"><option value="ZAR">ZAR — South African Rand (R)</option></Select></div>
          </Card>

          <Card title="Your partner" subtitle="A quick look at the other half of your space" icon={Users}>
            {partner ? (
              <div className="row"><Avatar name={partner.name} src={partner.photoURL} size={56} online={partnerOnline} /><div><strong>{partner.name}</strong><p className="small muted">{partner.email}</p><Badge tone={partnerOnline ? 'sage' : 'neutral'}>{partnerOnline ? 'Online now' : 'Away'}</Badge></div></div>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                <EmptyPartner />
                <Button icon={Users} onClick={addPartner}>Add partner profile</Button>
              </div>
            )}
          </Card>

          {!partner && (
            <Card title="Join your partner" subtitle="Have a code from them? Add it here" icon={Users}>
              <form onSubmit={joinPartner} className="stack" style={{ gap: 10 }}>
                <Field label="Invite code" hint="Six characters, from their Settings page"><input className="input code-input" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC234" maxLength={6} autoCapitalize="characters" spellCheck={false} /></Field>
                <Button type="submit" disabled={joining}>{joining ? 'Joining…' : 'Join household'}</Button>
              </form>
            </Card>
          )}

          <Card title="About OURSPACE" subtitle="A private digital home for two" icon={Bell}>
            <p className="small muted" style={{ lineHeight: 1.7 }}>Your data lives in a private household in Firebase Realtime Database. Only the two members of this household can see it. Changes sync live between your devices.</p>
            <div className="divider" />
            <div className="row row--between small muted"><span>Household</span><strong>{household?.name}</strong></div>
            <div className="row row--between small muted" style={{ marginTop: 6 }}><span>Members</span><strong>{memberList.length} of 2</strong></div>
          </Card>
        </div>
      </div>
    </>
  )
}

function EmptyPartner() {
  return <p className="small muted">Share the invite code with your partner to add them to this household.</p>
}
