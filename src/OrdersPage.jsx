import { useState, useEffect, useCallback } from 'react'
import { PageHeader, StatusBadge, EmptyState } from './Components.jsx'

export default function OrdersPage({ authFetch }) {
  const [orders,   setOrders]   = useState([])
  const [loading,  setLoading]  = useState(true)
  const [placing,  setPlacing]  = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [form,     setForm]     = useState({ productName: '', quantity: 1, amount: '' })
  const [msg,      setMsg]      = useState({ text: '', type: '' })

  const loadOrders = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch('/api/orders')
      if (res.ok) setOrders(await res.json())
    } catch (_) {}
    setLoading(false)
  }, [authFetch])

  useEffect(() => { loadOrders() }, [loadOrders])

  const handlePlaceOrder = async () => {
    if (!form.productName.trim()) { setMsg({ text: 'Product name is required.', type: 'error' }); return }
    if (!form.amount || Number(form.amount) <= 0) { setMsg({ text: 'Amount must be greater than 0.', type: 'error' }); return }

    setMsg({ text: '', type: '' })
    setPlacing(true)

    try {
      const res  = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          productName: form.productName.trim(),
          quantity:    Number(form.quantity),
          amount:      Number(form.amount),
        })
      })
      const data = await res.json()

      if (res.ok || res.status === 201) {
        const status = data.status
        if (status === 'CONFIRMED') {
          setMsg({ text: `Order confirmed! Payment ID: ${data.paymentId}`, type: 'success' })
        } else if (status === 'CANCELLED') {
          setMsg({ text: `Order cancelled — ${data.cancellationReason}`, type: 'error' })
        } else {
          setMsg({ text: `Order created with status: ${status}`, type: 'success' })
        }
        setForm({ productName: '', quantity: 1, amount: '' })
        setShowForm(false)
        loadOrders()
      } else {
        setMsg({ text: data.message || `Failed (HTTP ${res.status})`, type: 'error' })
      }
    } catch (_) {
      setMsg({ text: 'Network error.', type: 'error' })
    } finally { setPlacing(false) }
  }

  return (
    <div className="content-page">
      <PageHeader
        title="Orders"
        subtitle="Place and track your orders"
        action={
          <button className="btn-primary btn-sm" onClick={() => { setShowForm(s => !s); setMsg({text:'',type:''}) }}>
            {showForm ? 'CANCEL' : '+ NEW ORDER'}
          </button>
        }
      />

      {msg.text && (
        <div className={msg.type === 'error' ? 'error-box' : 'success-box'} style={{marginBottom:'16px'}}>
          {msg.text}
        </div>
      )}

      {/* ── Place Order Form ────────────────────────────── */}
      {showForm && (
        <div className="content-card" style={{marginBottom:'20px'}}>
          <h3 className="card-section-title">New Order</h3>
          <p className="card-section-sub">Amount &gt; 10,000 will trigger saga compensation (cancelled)</p>
          <div className="form-inline">
            <div className="field">
              <label className="label">PRODUCT</label>
              <input className="input" placeholder="e.g. Laptop"
                value={form.productName}
                onChange={e => setForm(f => ({...f, productName: e.target.value}))}/>
            </div>
            <div className="field">
              <label className="label">QTY</label>
              <input className="input" type="number" min="1"
                value={form.quantity}
                onChange={e => setForm(f => ({...f, quantity: e.target.value}))}
                style={{width:'80px'}}/>
            </div>
            <div className="field">
              <label className="label">AMOUNT (₹)</label>
              <input className="input" type="number" min="1" placeholder="e.g. 999"
                value={form.amount}
                onChange={e => setForm(f => ({...f, amount: e.target.value}))}/>
            </div>
            <button className="btn-primary" onClick={handlePlaceOrder} disabled={placing}
              style={{alignSelf:'flex-end',marginBottom:'0'}}>
              {placing ? <span className="spinner"/> : 'PLACE ORDER'}
            </button>
          </div>
        </div>
      )}

      {/* ── Orders List ─────────────────────────────────── */}
      {loading ? (
        <div className="content-card"><div className="skeleton-block"/><div className="skeleton-block"/></div>
      ) : orders.length === 0 ? (
        <EmptyState message="No orders yet. Place your first order above." />
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Product</th>
                <th>Qty</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Payment ID</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.orderId}>
                  <td className="mono">#{o.orderId}</td>
                  <td>{o.productName}</td>
                  <td>{o.quantity}</td>
                  <td className="mono">₹{Number(o.amount).toLocaleString()}</td>
                  <td><OrderStatusBadge status={o.status}/></td>
                  <td className="mono">{o.paymentId
                    ? <span title={o.paymentId}>{o.paymentId.substring(0,16)}…</span>
                    : <span className="muted">—</span>}
                  </td>
                  <td className="muted">{fmtDate(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function OrderStatusBadge({ status }) {
  const map = {
    CONFIRMED:  { color: 'teal',  label: 'Confirmed' },
    CANCELLED:  { color: 'red',   label: 'Cancelled' },
    PROCESSING: { color: 'amber', label: 'Processing' },
    PENDING:    { color: 'gray',  label: 'Pending' },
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