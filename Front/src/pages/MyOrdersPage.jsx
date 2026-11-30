import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, Truck, CheckCircle2, Clock, XCircle, Copy, Check, Save, Loader2, RotateCcw, FileText } from 'lucide-react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

const STATUS_META = {
  PAID: { label: 'Pagado', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', icon: CheckCircle2 },
  PENDING: { label: 'Pendiente', color: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', icon: Clock },
  CANCELLED: { label: 'Cancelado', color: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300', icon: XCircle },
}

export default function MyOrdersPage() {
  const { user, isAdmin } = useAuth()
  const [tab, setTab] = useState('my') // 'my' | 'all'
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState(null)
  const [editing, setEditing] = useState({}) // { [orderId]: { status, trackingCode, saving } }

  async function fetchOrders(activeTab) {
    setLoading(true)
    try {
      const endpoint = activeTab === 'all' && isAdmin ? '/orders' : '/orders/my'
      const res = await api.get(endpoint)
      setOrders(Array.isArray(res.data) ? res.data : [])
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) fetchOrders(tab)
    else setLoading(false)
  }, [user, tab, isAdmin])

  function handleCopy(code, id) {
    navigator.clipboard?.writeText(code)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  async function handleAdminSave(order) {
    const draft = editing[order.id] || {}
    const nextStatus = draft.status ?? order.status
    const nextTracking = draft.trackingCode ?? order.trackingCode ?? ''

    setEditing((prev) => ({ ...prev, [order.id]: { ...draft, saving: true } }))
    try {
      const res = await api.patch(`/orders/${order.id}/status`, {
        status: nextStatus,
        trackingCode: nextTracking,
      })
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
    } catch (err) {
      alert(err.response?.data?.error || 'No se pudo actualizar el pedido')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  async function handleAdminInvoice(order) {
    if (!window.confirm(`¿Emitir ${order.billingInvoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'} en AFIP/ARCA para el pedido #${order.id}?`)) {
      return
    }
    setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: true } }))
    try {
      const res = await api.post(`/orders/${order.id}/invoice`)
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
      alert(
        `Comprobante emitido: ${res.data?.afip?.fullNumber || ''}\nCAE: ${res.data?.afip?.cae || 'N/A'} (${res.data?.afip?.status || ''})`,
      )
    } catch (err) {
      alert(err.response?.data?.error || 'Error al emitir factura en AFIP/ARCA')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  async function handleClientCancel(order) {
    const confirmText =
      order.status === 'PENDING'
        ? `¿Cancelar el pedido #${order.id}?`
        : `¿Solicitar la cancelación y devolución del dinero del pedido #${order.id} (Botón de Arrepentimiento)?`
    if (!window.confirm(confirmText)) return

    setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: true } }))
    try {
      const res = await api.post(`/orders/${order.id}/cancel`)
      alert(res.data?.message || 'Solicitud procesada.')
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
    } catch (err) {
      alert(err.response?.data?.error || 'No se pudo procesar la solicitud')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  async function handleAdminInvoice(order) {
    if (!window.confirm(`¿Emitir ${order.billingInvoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'} en AFIP/ARCA para el pedido #${order.id}?`)) {
      return
    }
    setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: true } }))
    try {
      const res = await api.post(`/orders/${order.id}/invoice`)
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
      alert(
        `Comprobante emitido: ${res.data?.afip?.fullNumber || ''}\nCAE: ${res.data?.afip?.cae || 'N/A'} (${res.data?.afip?.status || ''})`,
      )
    } catch (err) {
      alert(err.response?.data?.error || 'Error al emitir factura en AFIP/ARCA')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  async function handleAdminRefund(order) {
    if (
      !window.confirm(
        `¿Devolver $${Number(order.total).toLocaleString('es-AR')} ARS del pedido #${order.id} vía ${order.paymentProvider || 'pasarela'} y reponer el stock?`,
      )
    ) {
      return
    }
    setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: true } }))
    try {
      const res = await api.post(`/orders/${order.id}/refund`)
      alert(res.data?.message || 'Devolución completada.')
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Error al procesar la devolución')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  async function handleAdminInvoice(order) {
    if (!window.confirm(`¿Emitir ${order.billingInvoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'} en AFIP/ARCA para el pedido #${order.id}?`)) {
      return
    }
    setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: true } }))
    try {
      const res = await api.post(`/orders/${order.id}/invoice`)
      if (res.data?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...res.data.order } : o)))
      }
      alert(
        `Comprobante emitido: ${res.data?.afip?.fullNumber || ''}\nCAE: ${res.data?.afip?.cae || 'N/A'} (${res.data?.afip?.status || ''})`,
      )
    } catch (err) {
      alert(err.response?.data?.error || 'Error al emitir factura en AFIP/ARCA')
    } finally {
      setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], saving: false } }))
    }
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-8 shadow-sm space-y-4">
          <Package className="w-12 h-12 text-primary-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Iniciá sesión para ver tus pedidos</h1>
          <Link
            to="/login"
            className="inline-flex items-center px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold"
          >
            Iniciar sesión
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-6 h-6 text-primary-600" />
            Mis Pedidos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Consultá el estado de tus compras y el código de seguimiento de tu envío.
          </p>
        </div>

        {isAdmin && (
          <div className="flex rounded-xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-1">
            <button
              type="button"
              onClick={() => setTab('my')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'my' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Mis compras
            </button>
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'all' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Todos los pedidos (Admin)
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500">Cargando pedidos...</div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-12 text-center space-y-3">
          <Package className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="font-medium text-slate-700 dark:text-slate-300">Todavía no hay pedidos registrados.</p>
          <Link to="/" className="inline-block text-sm font-semibold text-primary-600 hover:underline">
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const meta = STATUS_META[order.status] || STATUS_META.PENDING
            const StatusIcon = meta.icon
            const draft = editing[order.id] || {}

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-mz-darkBorder">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      Pedido #{order.id}
                      {tab === 'all' && order.buyerEmail && (
                        <span className="ml-2 text-xs font-normal text-slate-500">({order.buyerEmail})</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(order.createdAt).toLocaleString('es-AR')} · {order.paymentProvider || 'PAYWAY'} ·{' '}
                      {order.billingInvoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'}
                      {order.invoiceCae && (
                        <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-400">
                          · {order.invoiceFullNumber} (CAE: {order.invoiceCae})
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${meta.color}`}>
                      <StatusIcon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      ${Number(order.total).toLocaleString('es-AR')} ARS
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-1.5 text-sm">
                  {(order.items || []).map((it) => (
                    <div key={it.id} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                      <span>
                        {it.quantity}× {it.productName}
                      </span>
                      <span className="font-medium">${Number(it.unitPrice * it.quantity).toLocaleString('es-AR')}</span>
                    </div>
                  ))}
                  {order.shippingCost > 0 && (
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs pt-1">
                      <span>Envío ({order.shippingCarrier || 'Correo'})</span>
                      <span>${Number(order.shippingCost).toLocaleString('es-AR')}</span>
                    </div>
                  )}
                </div>

                {/* Envío y Tracking */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-mz-darkSurface flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Truck className="w-4 h-4 text-primary-600 shrink-0" />
                    <div>
                      <p className="font-semibold">{order.shippingCarrier || 'Retiro en sucursal'}</p>
                      {order.shippingAddress && (
                        <p className="text-slate-500 dark:text-slate-400">
                          {order.shippingAddress}, {order.shippingCity} (CP {order.shippingPostalCode})
                        </p>
                      )}
                    </div>
                  </div>

                  {order.trackingCode ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-primary-700 dark:text-mz-peachLight bg-white dark:bg-mz-darkCard px-2.5 py-1 rounded-lg border border-mz-border dark:border-mz-darkBorder">
                        Seguimiento: {order.trackingCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(order.trackingCode, order.id)}
                        className="p-1.5 rounded-lg border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard hover:text-primary-600"
                        title="Copiar código"
                      >
                        {copiedId === order.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-400">Sin código de seguimiento aún</span>
                  )}
                </div>

                {/* Botón de Cancelación / Arrepentimiento para el cliente */}
                {tab === 'my' && order.status !== 'CANCELLED' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-mz-darkBorder flex justify-end">
                    <button
                      type="button"
                      disabled={draft.saving}
                      onClick={() => handleClientCancel(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-semibold transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {order.status === 'PENDING'
                        ? 'Cancelar pedido'
                        : 'Solicitar devolución (Arrepentimiento)'}
                    </button>
                  </div>
                )}

                {/* Panel rápido de Admin para cambiar estado / cargar tracking / devolver dinero */}
                {isAdmin && tab === 'all' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-mz-darkBorder flex flex-wrap items-center gap-2">
                    <select
                      value={draft.status ?? order.status}
                      onChange={(e) =>
                        setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], status: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-2.5 py-1.5 text-xs text-black dark:text-white"
                    >
                      <option value="PENDING">Pendiente</option>
                      <option value="PAID">Pagado</option>
                      <option value="CANCELLED">Cancelado</option>
                    </select>
                    <input
                      type="text"
                      value={draft.trackingCode ?? order.trackingCode ?? ''}
                      onChange={(e) =>
                        setEditing((prev) => ({ ...prev, [order.id]: { ...prev[order.id], trackingCode: e.target.value } }))
                      }
                      placeholder="Código de seguimiento (envía mail al guardar)"
                      className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-3 py-1.5 text-xs text-black dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={draft.saving}
                      onClick={() => handleAdminSave(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      {draft.saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Guardar y avisar
                    </button>
                    {order.status === 'PAID' && !order.invoiceCae && (
                      <button
                        type="button"
                        disabled={draft.saving}
                        onClick={() => handleAdminInvoice(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Facturar AFIP
                      </button>
                    )}
                    {order.status === 'PAID' && (
                      <button
                        type="button"
                        disabled={draft.saving}
                        onClick={() => handleAdminRefund(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Devolver dinero
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
