import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CreditCard, Loader2, CheckCircle2, ShoppingBag, ShieldCheck, Truck, MapPin, FileText } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'

const IVA_CONDITIONS = [
  { value: 'CONSUMIDOR_FINAL', label: 'Consumidor Final', suggestedType: 'FACTURA_B' },
  { value: 'MONOTRIBUTO', label: 'Responsable Monotributo', suggestedType: 'FACTURA_A' },
  { value: 'RESPONSABLE_INSCRIPTO', label: 'Responsable Inscripto (Empresa / RI)', suggestedType: 'FACTURA_A' },
  { value: 'EXENTO', label: 'IVA Sujeto Exento', suggestedType: 'FACTURA_B' },
]

function formatCuitInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`
}

const DEFAULT_PICKUP = {
  id: 'retiro_local',
  carrier: 'Retiro por local (Marcela Zelaya)',
  title: 'Retiro en sucursal',
  description: 'Sin costo. Te avisamos por correo cuando tu pedido esté listo.',
  eta: 'Listo en 24 hs hábiles',
  cost: 0,
  requiresAddress: false,
}

export default function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart()
  const { user } = useAuth()

  const [selectedMethod, setSelectedMethod] = useState(null) // 'card' | 'mp'
  const [paywayConfig, setPaywayConfig] = useState({ configured: false, env: 'sandbox', publicKey: null })
  const [loading, setLoading] = useState(false)
  const [mpLoading, setMpLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Envío y estimación por Código Postal
  const [postalCode, setPostalCode] = useState('')
  const [quotingShipping, setQuotingShipping] = useState(false)
  const [shippingError, setShippingError] = useState('')
  const [shippingOptions, setShippingOptions] = useState([DEFAULT_PICKUP])
  const [selectedShipping, setSelectedShipping] = useState(DEFAULT_PICKUP)
  const [shippingAddress, setShippingAddress] = useState('')
  const [shippingCity, setShippingCity] = useState('')
  const [shippingProvince, setShippingProvince] = useState('')

  // Datos de Facturación (copiado de Control Stock MZ)
  const [billingIva, setBillingIva] = useState('CONSUMIDOR_FINAL')
  const [billingName, setBillingName] = useState('')
  const [billingCuit, setBillingCuit] = useState('')

  const activeIvaRule = IVA_CONDITIONS.find((c) => c.value === billingIva) || IVA_CONDITIONS[0]
  const invoiceType = activeIvaRule.suggestedType
  const requiresCuit = billingIva === 'RESPONSABLE_INSCRIPTO' || billingIva === 'MONOTRIBUTO'

  const shippingCost = Number(selectedShipping?.cost || 0)
  const grandTotal = subtotal + shippingCost

  // Datos de tarjeta (Payway)
  const [cardNumber, setCardNumber] = useState('')
  const [cardHolder, setCardHolder] = useState('')
  const [expMonth, setExpMonth] = useState('')
  const [expYear, setExpYear] = useState('')
  const [cvv, setCvv] = useState('')
  const [dni, setDni] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState('1')
  const [installments, setInstallments] = useState('1')

  useEffect(() => {
    api
      .get('/payments/payway/config')
      .then((res) => setPaywayConfig(res.data))
      .catch(() => {})
  }, [])

  async function handleQuoteShipping(e) {
    e.preventDefault()
    setShippingError('')
    setQuotingShipping(true)
    try {
      const res = await api.post('/shipping/quote', {
        postalCode: postalCode.trim(),
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      })
      const opts = res.data?.options || [DEFAULT_PICKUP]
      setShippingOptions(opts)
      const stillExists = opts.find((o) => o.id === selectedShipping?.id)
      setSelectedShipping(stillExists || opts[0])
    } catch (err) {
      setShippingError(err.response?.data?.error || 'No se pudo calcular el envío')
    } finally {
      setQuotingShipping(false)
    }
  }

  function buildShippingPayload() {
    return {
      method: selectedShipping?.id || 'retiro_local',
      carrier: selectedShipping?.carrier || DEFAULT_PICKUP.carrier,
      cost: shippingCost,
      postalCode: postalCode.trim() || null,
      address: selectedShipping?.requiresAddress ? shippingAddress.trim() : null,
      city: selectedShipping?.requiresAddress ? shippingCity.trim() : null,
      province: selectedShipping?.requiresAddress ? shippingProvince.trim() : null,
    }
  }

  function buildBillingPayload() {
    return {
      ivaCondition: billingIva,
      invoiceType,
      name: billingName.trim() || user?.name || 'CONSUMIDOR FINAL',
      cuit: requiresCuit ? billingCuit.replace(/\D/g, '') : null,
    }
  }

  function validateBilling() {
    if (billingIva === 'RESPONSABLE_INSCRIPTO') {
      const digits = billingCuit.replace(/\D/g, '')
      if (digits.length !== 11) {
        return 'Para Responsable Inscripto debés ingresar un CUIT válido de 11 dígitos.'
      }
      if (!billingName.trim()) {
        return 'Ingresá la Razón Social o Nombre para la Factura A.'
      }
    }
    return null
  }

  async function handleCardSubmit(e) {
    e.preventDefault()
    if (items.length === 0) return
    setLoading(true)
    setError('')
    setSuccessMsg('')

    try {
      if (!paywayConfig.configured || !paywayConfig.publicKey) {
        setError('Faltan cargar las credenciales de Payway en el servidor.')
        setLoading(false)
        return
      }

      const cleanNumber = cardNumber.replace(/\s+/g, '')
      const deviceUniqueId = `mz_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      const paywayUrl =
        paywayConfig.env === 'production'
          ? 'https://ventasonline.payway.com.ar/api/v2/tokens'
          : 'https://developers.decidir.com/api/v2/tokens'

      const tokenRes = await fetch(paywayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: paywayConfig.publicKey,
        },
        body: JSON.stringify({
          card_number: cleanNumber,
          card_expiration_month: expMonth.padStart(2, '0'),
          card_expiration_year: expYear.slice(-2),
          security_code: cvv,
          card_holder_name: cardHolder.trim(),
          card_holder_identification: {
            type: 'dni',
            number: dni.trim(),
          },
          fraud_detection: {
            device_unique_identifier: deviceUniqueId,
          },
        }),
      })

      const tokenData = await tokenRes.json().catch(() => ({}))
      if (!tokenRes.ok || !tokenData.id) {
        setError(tokenData?.message || 'Error al validar la tarjeta')
        setLoading(false)
        return
      }

      const billingErr = validateBilling()
      if (billingErr) {
        setError(billingErr)
        setLoading(false)
        return
      }

      if (selectedShipping?.requiresAddress && (!shippingAddress.trim() || !shippingCity.trim())) {
        setError('Completá tu dirección y ciudad para el envío antes de pagar.')
        setLoading(false)
        return
      }

      const res = await api.post('/payments/payway/checkout', {
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        buyerEmail: user?.email || undefined,
        token: tokenData.id,
        bin: tokenData.bin || cleanNumber.slice(0, 6),
        paymentMethodId: Number(paymentMethodId),
        installments: Number(installments),
        deviceUniqueId,
        shipping: buildShippingPayload(),
        billing: buildBillingPayload(),
      })

      if (res.data?.ok) {
        setSuccessMsg(`¡Pago aprobado! Tu número de orden es #${res.data.orderId}.`)
        clearCart()
        setSelectedMethod(null)
      } else {
        setError(`Pago en estado: ${res.data?.paywayStatus || 'pendiente'}`)
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Error al procesar el pago')
    } finally {
      setLoading(false)
    }
  }

  async function handleMercadoPago() {
    if (items.length === 0) return
    const billingErr = validateBilling()
    if (billingErr) {
      setError(billingErr)
      return
    }
    if (selectedShipping?.requiresAddress && (!shippingAddress.trim() || !shippingCity.trim())) {
      setError('Completá tu dirección y ciudad para el envío antes de pagar.')
      return
    }
    setMpLoading(true)
    setError('')
    try {
      const res = await api.post('/payments/checkout', {
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        buyerEmail: user?.email || undefined,
        shipping: buildShippingPayload(),
        billing: buildBillingPayload(),
      })
      const redirectUrl = res.data.initPoint || res.data.sandboxInitPoint
      if (redirectUrl) {
        window.location.href = redirectUrl
      } else {
        setError('No se pudo obtener el enlace de pago de Mercado Pago.')
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Error al iniciar el pago con Mercado Pago')
    } finally {
      setMpLoading(false)
    }
  }

  if (successMsg) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-8 shadow-sm space-y-4">
          <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">¡Compra realizada!</h1>
          <p className="text-slate-600 dark:text-slate-300">{successMsg}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold transition-colors"
          >
            Volver a la tienda
          </Link>
        </div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-8 shadow-sm space-y-4">
          <ShoppingBag className="w-12 h-12 text-slate-400 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Tu carrito está vacío</h1>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold transition-colors"
          >
            Ver productos
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-primary-600 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al catálogo
      </Link>

      <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">
        Pasarela de Pago
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Columna izquierda: Resumen de compra */}
        <div className="lg:col-span-2 rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm h-fit space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Resumen de tu compra
          </h2>
          <div className="space-y-3 divide-y divide-slate-100 dark:divide-mz-darkBorder">
            {items.map(({ product, quantity }) => (
              <div key={product.id} className="flex items-center gap-3 pt-3 first:pt-0">
                <img
                  src={product.imageUrl || '/assets/products/placeholder.svg'}
                  alt={product.name}
                  className="w-14 h-14 rounded-lg object-cover bg-slate-100 dark:bg-mz-darkSurface shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {product.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cantidad: {quantity}
                  </p>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white shrink-0">
                  ${(product.price * quantity).toLocaleString('es-AR')}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-mz-darkBorder space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Subtotal</span>
              <span>${subtotal.toLocaleString('es-AR')} ARS</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Envío ({selectedShipping?.title || 'Retiro'})</span>
              <span className={shippingCost === 0 ? 'text-emerald-600 font-semibold' : ''}>
                {shippingCost === 0 ? 'Gratis' : `$${shippingCost.toLocaleString('es-AR')} ARS`}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-mz-darkBorder flex items-center justify-between text-lg font-bold text-slate-900 dark:text-white">
              <span>Total</span>
              <span>${grandTotal.toLocaleString('es-AR')} ARS</span>
            </div>
          </div>
        </div>

        {/* Columna derecha: Envío + Medios de pago */}
        <div className="lg:col-span-3 space-y-5">
          {/* Bloque de Envío y Estimación */}
          <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-primary-600" />
              Envío y entrega
            </h2>

            <form onSubmit={handleQuoteShipping} className="flex gap-2">
              <input
                type="text"
                maxLength={4}
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Tu código postal (ej: 1425)"
                className="flex-1 rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
              <button
                type="submit"
                disabled={quotingShipping || postalCode.length < 4}
                className="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors shrink-0"
              >
                {quotingShipping ? 'Calculando...' : 'Calcular envío'}
              </button>
            </form>

            {shippingError && (
              <p className="text-xs text-red-600 dark:text-red-400">{shippingError}</p>
            )}

            <div className="space-y-2">
              {shippingOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedShipping(opt)}
                  className={`w-full p-3.5 rounded-xl border-2 text-left flex items-center justify-between gap-3 transition-all ${
                    selectedShipping?.id === opt.id
                      ? 'border-primary-600 bg-primary-50/50 dark:bg-mz-darkSurface'
                      : 'border-slate-200 dark:border-mz-darkBorder hover:border-primary-400'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {opt.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {opt.carrier} · {opt.eta}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold shrink-0 ${
                      opt.cost === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {opt.cost === 0 ? 'Gratis' : `$${Number(opt.cost).toLocaleString('es-AR')}`}
                  </span>
                </button>
              ))}
            </div>

            {selectedShipping?.requiresAddress && (
              <div className="pt-2 space-y-2.5 border-t border-slate-100 dark:border-mz-darkBorder">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary-600" />
                  Datos de entrega
                </p>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Calle, altura, piso / depto"
                  className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    placeholder="Ciudad / Localidad"
                    className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white"
                  />
                  <input
                    type="text"
                    value={shippingProvince}
                    onChange={(e) => setShippingProvince(e.target.value)}
                    placeholder="Provincia"
                    className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bloque de Datos de Facturación */}
          <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                Datos de facturación
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-100 dark:bg-mz-darkSurface text-primary-700 dark:text-mz-peachLight">
                {invoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Condición frente al IVA
              </label>
              <select
                value={billingIva}
                onChange={(e) => setBillingIva(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                {IVA_CONDITIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {requiresCuit && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Razón Social / Nombre {billingIva === 'RESPONSABLE_INSCRIPTO' ? '*' : '(opcional)'}
                  </label>
                  <input
                    type="text"
                    required={billingIva === 'RESPONSABLE_INSCRIPTO'}
                    value={billingName}
                    onChange={(e) => setBillingName(e.target.value)}
                    placeholder="Ej: Estética SRL"
                    className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    CUIT {billingIva === 'RESPONSABLE_INSCRIPTO' ? '*' : '(opcional)'}
                  </label>
                  <input
                    type="text"
                    required={billingIva === 'RESPONSABLE_INSCRIPTO'}
                    maxLength={13}
                    value={billingCuit}
                    onChange={(e) => setBillingCuit(formatCuitInput(e.target.value))}
                    placeholder="20-12345678-9"
                    className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bloque de Medios de pago */}
          <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Elegí cómo querés pagar
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              Pago seguro
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Opción 1: Tarjeta de crédito / débito */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setError('')
                setSelectedMethod(selectedMethod === 'card' ? null : 'card')
              }}
              className={`w-full p-4 rounded-xl border-2 flex items-center justify-between transition-all ${
                selectedMethod === 'card'
                  ? 'border-primary-600 bg-primary-50/50 dark:bg-mz-darkSurface'
                  : 'border-slate-200 dark:border-mz-darkBorder hover:border-primary-400'
              }`}
            >
              <div className="flex items-center gap-3">
                <img
                  src="/assets/tarjeta-logo.png"
                  alt="Tarjeta"
                  className="h-8 w-auto object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
                <span className="font-semibold text-slate-900 dark:text-white">
                  Pagar con tarjeta de crédito / débito
                </span>
              </div>
            </button>

            {selectedMethod === 'card' && (
              <form
                onSubmit={handleCardSubmit}
                className="p-4 rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50/70 dark:bg-mz-darkSurface space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Tarjeta
                    </label>
                    <select
                      value={paymentMethodId}
                      onChange={(e) => setPaymentMethodId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-2.5 py-2 text-xs text-black dark:text-white"
                    >
                      <option value="1">Visa Crédito</option>
                      <option value="31">Visa Débito</option>
                      <option value="104">Mastercard Crédito</option>
                      <option value="105">Mastercard Débito</option>
                      <option value="65">American Express</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Cuotas
                    </label>
                    <select
                      value={installments}
                      onChange={(e) => setInstallments(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-2.5 py-2 text-xs text-black dark:text-white"
                    >
                      <option value="1">1 pago</option>
                      <option value="3">3 cuotas</option>
                      <option value="6">6 cuotas</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Número de tarjeta
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={19}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4507 9900 0000 4905"
                    className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nombre y apellido del titular
                  </label>
                  <input
                    type="text"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Como figura en la tarjeta"
                    className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Mes
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={2}
                      value={expMonth}
                      onChange={(e) => setExpMonth(e.target.value)}
                      placeholder="MM"
                      className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-2.5 py-2 text-sm text-black dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Año
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={expYear}
                      onChange={(e) => setExpYear(e.target.value)}
                      placeholder="AA"
                      className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-2.5 py-2 text-sm text-black dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      CVV
                    </label>
                    <input
                      type="password"
                      required
                      maxLength={4}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      placeholder="123"
                      className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-2.5 py-2 text-sm text-black dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    DNI del titular
                  </label>
                  <input
                    type="text"
                    required
                    value={dni}
                    onChange={(e) => setDni(e.target.value)}
                    placeholder="Sin puntos"
                    className="w-full rounded-lg border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2 transition-colors mt-2"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CreditCard className="w-5 h-5" />
                  )}
                  {loading ? 'Procesando pago...' : `Pagar $${grandTotal.toLocaleString('es-AR')} ARS`}
                </button>
              </form>
            )}
          </div>

          {/* Opción 2: Mercado Pago */}
          <button
            type="button"
            disabled={mpLoading}
            onClick={handleMercadoPago}
            className="w-full p-4 rounded-xl border-2 border-slate-200 dark:border-mz-darkBorder hover:border-primary-400 disabled:opacity-60 flex items-center justify-between transition-all"
          >
            <div className="flex items-center gap-3">
              {mpLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
              ) : (
                <img
                  src="/assets/mercadopago-logo.jpg"
                  alt="Mercado Pago"
                  className="h-8 w-auto rounded object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              )}
              <span className="font-semibold text-slate-900 dark:text-white">
                {mpLoading ? 'Conectando con Mercado Pago...' : 'Mercado Pago'}
              </span>
            </div>
          </button>
          </div>
        </div>
      </div>
    </div>
  )
}
