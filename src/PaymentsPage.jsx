import { useState, useEffect, useCallback } from 'react'
import { PageHeader, StatusBadge, EmptyState } from './Components.jsx'

export default function PaymentsPage({ authFetch }) {
  const [payments, setPayments] = useState([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState('')

  const loadPayments = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch('/api/payment/my')
      if (res.ok) {
        setPayments(await res.json())
      } else {
        setError('Could not load payments.')
      }
    } catch (_) {
      setError('Payment service unreachable.')
    }
    setLoading(false)
  }, [authFetch])

  useEffect(() => { loadPayments() }, [loadPayments])

  const totals = payments.reduce((acc, p) => {
    if (p.status === 'SUCCESS')   acc.success   += Number(p.amount)
    if (p.status === 'FAILED')    acc.failed    += Number(p.amount)
    if (p.status === 'CANCELLED') acc.cancelled += Number(p.amount)
    return acc
  }, { success: 0, failed: 0, cancelled: 0 })

  return (
    <div className="content-page">
      <PageHeader title="Payments" subtitle="Your payment history from all orders" />

      {error && <div className="error-box" style={{marginBottom:'16px'}}>{error}</div>}

      {/* ── Summary cards ──────────────────────────────── */}
      {payments.length > 0 && (
        <div className="stats-row">
          <StatCard label="Total Paid"     value={`₹${totals.success.toLocaleString()}`}   color="teal" />
          <StatCard label="Failed"         value={`₹${totals.failed.toLocaleString()}`}    color="red" />
          <StatCard label="Cancelled"      value={`₹${totals.cancelled.toLocaleString()}`} color="amber" />
          <StatCard label="Total Payments" value={payments.length}                          color="gray" />
        </div>
      )}

      {loading ? (
        <div className="content-card"><div className="skeleton-block"/><div className="skeleton-block"/></div>
      ) : payments.length === 0 ? (
        <EmptyState message="No payments yet. Place an order to see payments here." />
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Payment ID</th>
                <th>Order ID</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Message</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p, i) => (
                <tr key={p.paymentId || i}>
                  <td className="mono" style={{fontSize:'11px'}}>{p.paymentId || '—'}</td>
                  <td className="mono">#{p.orderId}</td>
                  <td className="mono">₹{Number(p.amount).toLocaleString()}</td>
                  <td><PayStatusBadge status={p.status}/></td>
                  <td className="muted" style={{maxWidth:'160px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                    {p.message || '—'}
                  </td>
                  <td className="muted">{fmtDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, color }) {
  const colors = {
    teal:  { bg: '#0a1f18', border: '#0f6e56', text: '#5DCAA5' },
    red:   { bg: '#1f0a0a', border: '#A32D2D', text: '#f87171' },
    amber: { bg: '#1a1400', border: '#854F0B', text: '#EF9F27' },
    gray:  { bg: '#141414', border: '#2a2a2a', text: '#888780' },
  }
  const c = colors[color] || colors.gray
  return (
    <div className="stat-card" style={{background:c.bg, borderColor:c.border}}>
      <span className="stat-value" style={{color:c.text}}>{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}

function PayStatusBadge({ status }) {
  const map = {
    SUCCESS:   { color: 'teal',  label: 'Success' },
    FAILED:    { color: 'red',   label: 'Failed' },
    CANCELLED: { color: 'amber', label: 'Cancelled' },
    PENDING:   { color: 'gray',  label: 'Pending' },
  }
  const { color, label } = map[status] || { color: 'gray', label: status }
  return <StatusBadge text={label} color={color} />
}

function fmtDate(dt) {
  if (!dt) return '—'
  return new Date(dt).toLocaleString('en-IN', {
    day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'
  })
}