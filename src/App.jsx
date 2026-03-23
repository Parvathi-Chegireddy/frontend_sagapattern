import { useState, useEffect, useCallback, useRef } from 'react'
import LoginPage  from './LoginPage.jsx'
import MainLayout from './MainLayout.jsx'

/* ─────────────────────────────────────────────────────────────
   Module-level refresh lock
   Ensures only ONE /api/profile/refresh call is in-flight at a
   time, even when React StrictMode double-invokes effects or
   multiple components trigger a refresh concurrently.
───────────────────────────────────────────────────────────── */
let _refreshPromise = null

function callRefresh() {
  if (_refreshPromise) return _refreshPromise
  _refreshPromise = fetch('/api/profile/refresh', {
    method: 'POST',
    credentials: 'include',
  }).finally(() => {
    _refreshPromise = null
  })
  return _refreshPromise
}

export default function App() {
  const [profile,     setProfile]     = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [loading,     setLoading]     = useState(true)
  const [page,        setPage]        = useState('profile') // profile | orders | payments | admin

  const refreshTimerRef  = useRef(null)
  const hasRestoredRef   = useRef(false) // guard against StrictMode double-invoke

  /* ── Restore session on mount ───────────────────────────── */
  useEffect(() => {
    // StrictMode mounts → unmounts → remounts in development.
    // Without this guard the refresh endpoint gets called twice
    // simultaneously (visible in your gateway logs as duplicate
    // POST /api/profile/refresh entries).
    if (hasRestoredRef.current) return
    hasRestoredRef.current = true

    const restore = async () => {
      // Handle OAuth2 callback redirect
      if (window.location.pathname === '/oauth2/callback') {
        const p = new URLSearchParams(window.location.search)
        setProfile({
          username:    p.get('username')    || 'User',
          displayName: p.get('displayName') || p.get('username') || 'User',
          email:       p.get('email')       || '',
          avatar:      p.get('avatar')      || '',
          role:        p.get('role')        || 'ROLE_USER',
          roleLabel:   p.get('roleLabel')   || 'USER',
          loginMethod: p.get('loginMethod') || 'oauth2',
          methodLabel: p.get('methodLabel') || 'OAuth2',
          provider:    p.get('provider')    || 'oauth2',
        })
        window.history.replaceState({}, '', '/')
        setLoading(false)
        return
      }

      // Regular session restore via refresh cookie
      try {
        const res = await callRefresh() // uses the deduplication lock
        if (res.ok) {
          const data = await res.json()
          setAccessToken(data.accessToken)
          setProfile({
            username:    data.username,
            displayName: data.username,
            email:       '',
            avatar:      '',
            role:        '',
            roleLabel:   'USER',
            methodLabel: 'Session',
            loginMethod: 'regular',
          })
        }
      } catch (_) {
        // No valid session — stay on login page
      }
      setLoading(false)
    }

    restore()
  }, [])

  /* ── Auto-refresh access token every 14 min ────────────── */
  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const res = await callRefresh() // uses the deduplication lock
        if (res.ok) {
          const data = await res.json()
          setAccessToken(data.accessToken)
          scheduleRefresh()
        } else {
          handleLogout()
        }
      } catch (_) {
        handleLogout()
      }
    }, 14 * 60 * 1000)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (profile) scheduleRefresh()
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    }
  }, [profile, scheduleRefresh])

  /* ── Auth fetch helper — passed down to all pages ──────── */
  const authFetch = useCallback((url, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    }
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`
    return fetch(url, { ...options, headers, credentials: 'include' })
  }, [accessToken])

  /* ── Login / Logout ─────────────────────────────────────── */
  const handleLoginSuccess = useCallback((data) => {
    setAccessToken(data.accessToken || null)
    setProfile(data)
    setPage('profile')
  }, [])

  const handleLogout = useCallback(async () => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {})
    setProfile(null)
    setAccessToken(null)
    setPage('profile')
  }, [])

  /* ── Render ─────────────────────────────────────────────── */
  if (loading) return (
    <div className="page">
      <div className="card" style={{ textAlign: 'center', padding: '48px' }}>
        <span className="spinner" style={{ display: 'inline-block' }} />
        <p className="footer-note" style={{ marginTop: '16px' }}>Restoring session...</p>
      </div>
      <div className="bg-grid" aria-hidden="true" />
    </div>
  )

  if (!profile) return <LoginPage onLoginSuccess={handleLoginSuccess} />

  return (
    <MainLayout
      profile={profile}
      setProfile={setProfile}
      accessToken={accessToken}
      authFetch={authFetch}
      page={page}
      setPage={setPage}
      onLogout={handleLogout}
    />
  )
}