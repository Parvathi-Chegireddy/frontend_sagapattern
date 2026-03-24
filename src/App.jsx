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
      // ── Handle OAuth2 callback redirect ──────────────────
      // After Google/GitHub login the oauth2-service redirects here with
      // display info in the URL AND sets the refreshToken as an HttpOnly
      // cookie. We must call /refresh to exchange that cookie for an
      // accessToken — without this step accessToken stays null and every
      // subsequent API call (place order, get orders, …) gets 401.
      if (window.location.pathname === '/oauth2/callback') {
        const p = new URLSearchParams(window.location.search)

        // Build the profile object from URL params (display info only)
        const oauthProfile = {
          username:    p.get('username')    || 'User',
          displayName: p.get('displayName') || p.get('username') || 'User',
          email:       p.get('email')       || '',
          avatar:      p.get('avatar')      || '',
          role:        p.get('role')        || 'ROLE_USER',
          roleLabel:   p.get('roleLabel')   || 'USER',
          loginMethod: p.get('loginMethod') || 'oauth2',
          methodLabel: p.get('methodLabel') || 'OAuth2',
          provider:    p.get('provider')    || 'oauth2',
        }

        // ✅ FIX: Exchange the refreshToken cookie for a real accessToken.
        // The oauth2-service's OAuth2SuccessHandler already forwarded the
        // Set-Cookie (refreshToken) from the profile service to the browser.
        // Calling /refresh here turns that cookie into an in-memory accessToken
        // so authFetch() can attach it as a Bearer token on all API calls.
        try {
          const res = await callRefresh()
          if (res.ok) {
            const data = await res.json()
            setAccessToken(data.accessToken)
            // Also enrich profile with any server-side data returned
            // (e.g. role, displayName) in case the URL params differ.
            oauthProfile.role        = data.role        || oauthProfile.role
            oauthProfile.roleLabel   = data.roleLabel   || oauthProfile.roleLabel
            oauthProfile.displayName = data.displayName || oauthProfile.displayName
            oauthProfile.email       = data.email       || oauthProfile.email
            oauthProfile.avatar      = data.avatar      || oauthProfile.avatar
            oauthProfile.methodLabel = data.methodLabel || oauthProfile.methodLabel
          }
          // If refresh fails the user is still "logged in" visually but API
          // calls will return 401. This can happen if the cookie was not
          // forwarded properly — log it to help debugging.
          else {
            console.warn('[OAuth2] /refresh returned', res.status,
              '— accessToken will be null. Check cookie forwarding in OAuth2SuccessHandler.')
          }
        } catch (err) {
          console.error('[OAuth2] /refresh call failed:', err)
        }

        // Clean the OAuth2 params out of the URL before setting state
        window.history.replaceState({}, '', '/')
        setProfile(oauthProfile)
        setLoading(false)
        return
      }

      // ── Regular session restore via refresh cookie ────────
      try {
        const res = await callRefresh() // uses the deduplication lock
        if (res.ok) {
          const data = await res.json()
          setAccessToken(data.accessToken)
          setProfile({
            username:    data.username,
            displayName: data.displayName || data.username,
            email:       data.email       || '',
            avatar:      data.avatar      || '',
            role:        data.role        || 'ROLE_USER',
            roleLabel:   data.roleLabel   || 'USER',
            loginMethod: data.loginMethod || 'regular',
            methodLabel: data.methodLabel || 'Password Login',
            provider:    data.provider    || 'local',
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
