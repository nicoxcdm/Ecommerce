import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CreditCard,
  Loader2,
  CheckCircle2,
  ShoppingBag,
  ShieldCheck,
  Truck,
  MapPin,
  FileText,
  Wallet,
  ListChecks,
} from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'

const STEPS = [
  { id: 1, label: 'Envío', icon: Truck },
  { id: 2, label: 'Facturación', icon: FileText },
  { id: 3, label: 'Pago', icon: Wallet },
  { id: 4, label: 'Revisión', icon: ListChecks },
]

const IVA_CONDITIONS = [
  { value: 'CONSUMIDOR_FINAL', label: 'Consumidor Final', suggestedType: 'FACTURA_B' },
  { value: 'MONOTRIBUTO', label: 'Responsable Monotributo', suggestedType: 'FACTURA_A' },
  { value: 'RESPONSABLE_INSCRIPTO', label: 'Responsable Inscripto (Empresa / RI)', suggestedType: 'FACTURA_A' },
  { value: 'EXENTO', label: 'IVA Sujeto Exento', suggestedType: 'FACTURA_B' },
]

const CARD_LABELS = {
  '1': 'Visa Crédito',
  '31': 'Visa Débito',
  '104': 'Mastercard Crédito',
  '105': 'Mastercard Débito',
  '65': 'American Express',
}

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

  const [step, setStep] = useState(1) // 1: Envío, 2: Facturación, 3: Pago, 4: Revisión
  const [selectedMethod, setSelectedMethod] = useState('card') // 'card' | 'mp'
  const [paywayConfig, setPaywayConfig] = useState({ configured: false, env: 'sandbox', publicKey: null })
  const [loading, setLoading] = useState(false)
  const [mpLoading, setMpLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(true)

  // Envío y estimación por Código Postal
  const [postalCode, setPostalCode] = useState('')
  const [quotingShipping, setQuotingShipping] = useState(false)
  const [shippingError, setShippingError] = useState('')
  const [shippingOptions, setShippingOptions] = useState([DEFAULT_PICKUP])
  const [selectedShipping, setSelectedShipping] = useState(DEFAULT_PICKUP)
  const [shippingAddress, setShippingAddress] = useState('')
  const [shippingCity, setShippingCity] = useState('')
  const [shippingProvince, setShippingProvince] = useState('')

  // Datos de Facturación
  const [billingIva, setBillingIva] = useState('CONSUMIDOR_FINAL')
  const [billingName, setBillingName] = useState(user?.name || '')
  const [billingCuit, setBillingCuit] = useState('')
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '')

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

  useEffect(() => {
    if (user?.email && !buyerEmail) setBuyerEmail(user.email)
    if (user?.name && !billingName) setBillingName(user.name)
  }, [user])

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

  function validateStep1() {
    if (selectedShipping?.requiresAddress) {
      if (!postalCode.trim()) return 'Ingresá tu código postal para el envío.'
      if (!shippingAddress.trim() || !shippingCity.trim()) {
        return 'Completá tu dirección y ciudad para el envío antes de continuar.'
      }
    }
    return null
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

  function validateStep3() {
    if (!selectedMethod) return 'Seleccioná un medio de pago para continuar.'
    if (selectedMethod === 'card') {
      const cleanNumber = cardNumber.replace(/\s+/g, '')
      if (cleanNumber.length < 13) return 'Ingresá un número de tarjeta válido.'
      if (!cardHolder.trim()) return 'Ingresá el nombre del titular de la tarjeta.'
      if (!expMonth.trim() || !expYear.trim()) return 'Ingresá el mes y año de vencimiento.'
      if (cvv.trim().length < 3) return 'Ingresá el código de seguridad (CVV).'
      if (dni.trim().length < 6) return 'Ingresá el DNI del titular.'
    }
    return null
  }

  function handleNextStep() {
    setError('')
    if (step === 1) {
      const err = validateStep1()
      if (err) return setError(err)
      setStep(2)
    } else if (step === 2) {
      const err = validateBilling()
      if (err) return setError(err)
      setStep(3)
    } else if (step === 3) {
      const err = validateStep3()
      if (err) return setError(err)
      setStep(4)
    }
  }

  function handlePrevStep() {
    setError('')
    setStep((s) => Math.max(1, s - 1))
  }

  async function handleCardSubmit() {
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

      const res = await api.post('/payments/payway/checkout', {
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        buyerEmail: buyerEmail.trim() || user?.email || undefined,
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
    setMpLoading(true)
    setError('')
    try {
      const res = await api.post('/payments/checkout', {
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        buyerEmail: buyerEmail.trim() || user?.email || undefined,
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

  async function handleConfirmOrder() {
    setError('')
    if (!acceptedTerms) {
      return setError('Debés aceptar los términos y condiciones para confirmar la compra.')
    }
    if (selectedMethod === 'card') {
      await handleCardSubmit()
    } else {
      await handleMercadoPago()
    }
  }

  if (successMsg) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-8 shadow-sm space-y-4">
          <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">¡Compra realizada!</h1>
          <p className="text-slate-600 dark:text-slate-300">{successMsg}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to="/mis-pedidos"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold transition-colors"
            >
              Ver mis pedidos
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-mz-border dark:border-mz-darkBorder text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-mz-darkSurface transition-colors"
            >
              Volver a la tienda
            </Link>
          </div>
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

  const deliveryOptions = shippingOptions.filter((o) => o.requiresAddress)
  const pickupOptions = shippingOptions.filter((o) => !o.requiresAddress)
  const isSubmitting = loading || mpLoading

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-primary-600 mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al catálogo
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna izquierda: Stepper + Paso actual */}
        <div className="lg:col-span-8 space-y-6">
          {/* Barra de etapas tipo CompraGamer */}
          <div className="flex items-center justify-between px-2 py-3">
            {STEPS.map((s, idx) => {
              const Icon = s.icon
              const isActive = step === s.id
              const isCompleted = step > s.id
              return (
                <div key={s.id} className="flex items-center flex-1 last:flex-none">
                  <button
                    type="button"
                    disabled={!isCompleted}
                    onClick={() => isCompleted && (setError(''), setStep(s.id))}
                    className={`flex flex-col items-center gap-1.5 group ${
                      isCompleted ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                        isActive
                          ? 'bg-[#ad9468] text-white shadow-sm'
                          : isCompleted
                          ? 'bg-slate-800 dark:bg-mz-peach text-white dark:text-slate-900'
                          : 'bg-white dark:bg-mz-darkCard border border-slate-300 dark:border-mz-darkBorder text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        isActive
                          ? 'text-[#ad9468] dark:text-mz-peachLight'
                          : isCompleted
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {s.label}
                    </span>
                  </button>

                  {idx < STEPS.length - 1 && (
                    <div
                      className={`flex-1 mx-2 sm:mx-4 mb-5 border-t-2 ${
                        step > s.id
                          ? 'border-slate-700 dark:border-mz-peach'
                          : 'border-dashed border-slate-300 dark:border-mz-darkBorder'
                      }`}
                    />
                  )}
                </div>
              )
            })}
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* ==================== ETAPA 1: ENVÍO ==================== */}
          {step === 1 && (
            <div className="space-y-5">
              <h1 className="text-xl sm:text-2xl text-slate-800 dark:text-white">
                Elegí la <strong className="font-bold">forma de entrega</strong>
              </h1>

              {/* Buscador de Código Postal */}
              <form
                onSubmit={handleQuoteShipping}
                className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-mz-darkCard rounded-2xl border border-mz-border dark:border-mz-darkBorder p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  <MapPin className="w-4 h-4 text-[#ad9468]" />
                  <span>Código Postal:</span>
                </div>
                <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                  <input
                    type="text"
                    maxLength={4}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ej: 4400"
                    className="w-28 rounded-xl border border-slate-300 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-1.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                  />
                  <button
                    type="submit"
                    disabled={quotingShipping || postalCode.length < 4}
                    className="px-4 py-1.5 rounded-xl border border-[#ad9468] text-[#ad9468] hover:bg-[#ad9468] hover:text-white disabled:opacity-50 text-xs font-bold transition-colors"
                  >
                    {quotingShipping ? 'Calculando...' : 'Calcular envío'}
                  </button>
                </div>
              </form>

              {shippingError && (
                <p className="text-xs text-red-600 dark:text-red-400">{shippingError}</p>
              )}

              {/* Grupo: Retiro en local */}
              {pickupOptions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Retiro en punto de entrega
                  </p>
                  <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard divide-y divide-slate-100 dark:divide-mz-darkBorder overflow-hidden shadow-sm">
                    {pickupOptions.map((opt) => {
                      const active = selectedShipping?.id === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedShipping(opt)}
                          className={`w-full p-4 text-left flex items-center justify-between gap-4 transition-colors ${
                            active ? 'bg-[#ad9468]/10 dark:bg-mz-darkSurface' : 'hover:bg-slate-50 dark:hover:bg-mz-darkSurface/60'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active ? 'border-[#ad9468]' : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {active && <span className="w-2.5 h-2.5 rounded-full bg-[#ad9468]" />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white">{opt.title}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {opt.carrier} · {opt.eta}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                            Gratis
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Grupo: Envío a domicilio / sucursal correo */}
              {deliveryOptions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Envío a domicilio / sucursal
                  </p>
                  <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard divide-y divide-slate-100 dark:divide-mz-darkBorder overflow-hidden shadow-sm">
                    {deliveryOptions.map((opt) => {
                      const active = selectedShipping?.id === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedShipping(opt)}
                          className={`w-full p-4 text-left flex items-center justify-between gap-4 transition-colors ${
                            active ? 'bg-[#ad9468]/10 dark:bg-mz-darkSurface' : 'hover:bg-slate-50 dark:hover:bg-mz-darkSurface/60'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active ? 'border-[#ad9468]' : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {active && <span className="w-2.5 h-2.5 rounded-full bg-[#ad9468]" />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white">{opt.title}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {opt.carrier} · {opt.eta}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-bold text-slate-900 dark:text-white shrink-0">
                            ${Number(opt.cost).toLocaleString('es-AR')}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Datos de dirección si eligió envío */}
              {selectedShipping?.requiresAddress && (
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-5 shadow-sm space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Dirección de entrega
                  </p>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Calle, altura, piso / depto"
                    className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      placeholder="Ciudad / Localidad"
                      className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                    />
                    <input
                      type="text"
                      value={shippingProvince}
                      onChange={(e) => setShippingProvince(e.target.value)}
                      placeholder="Provincia"
                      className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <Link
                  to="/"
                  className="px-5 py-2.5 rounded-xl border border-[#ad9468] text-[#ad9468] text-sm font-semibold hover:bg-[#ad9468]/10 transition-colors"
                >
                  Anterior
                </Link>
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-7 py-2.5 rounded-xl bg-[#ad9468] hover:bg-[#967e55] text-white text-sm font-bold shadow-sm transition-colors"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}

          {/* ==================== ETAPA 2: FACTURACIÓN ==================== */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-xl sm:text-2xl text-slate-800 dark:text-white">
                  Tus datos de <strong className="font-bold">facturación</strong>
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#ad9468]/15 text-[#8a7046] dark:text-mz-peachLight">
                  {invoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'}
                </span>
              </div>

              <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Condición frente al IVA
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {IVA_CONDITIONS.map((opt) => {
                      const active = billingIva === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setBillingIva(opt.value)}
                          className={`p-3.5 rounded-xl border-2 text-left flex items-center gap-3 transition-all ${
                            active
                              ? 'border-[#ad9468] bg-[#ad9468]/10 dark:bg-mz-darkSurface'
                              : 'border-slate-200 dark:border-mz-darkBorder hover:border-[#ad9468]/50'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              active ? 'border-[#ad9468]' : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {active && <span className="w-2 h-2 rounded-full bg-[#ad9468]" />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {opt.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Emite {opt.suggestedType === 'FACTURA_A' ? 'Factura A' : 'Factura B'}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Nombre y Apellido / Razón Social {billingIva === 'RESPONSABLE_INSCRIPTO' ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      value={billingName}
                      onChange={(e) => setBillingName(e.target.value)}
                      placeholder="Ej: Marcela Zelaya o Estética SRL"
                      className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Correo para recibir tu factura
                    </label>
                    <input
                      type="email"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                    />
                  </div>
                </div>

                {requiresCuit && (
                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      CUIT {billingIva === 'RESPONSABLE_INSCRIPTO' ? '*' : '(opcional)'}
                    </label>
                    <input
                      type="text"
                      maxLength={13}
                      value={billingCuit}
                      onChange={(e) => setBillingCuit(formatCuitInput(e.target.value))}
                      placeholder="20-12345678-9"
                      className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ad9468]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-5 py-2.5 rounded-xl border border-[#ad9468] text-[#ad9468] text-sm font-semibold hover:bg-[#ad9468]/10 transition-colors"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-7 py-2.5 rounded-xl bg-[#ad9468] hover:bg-[#967e55] text-white text-sm font-bold shadow-sm transition-colors"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}

          {/* ==================== ETAPA 3: PAGO ==================== */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h1 className="text-xl sm:text-2xl text-slate-800 dark:text-white">
                  Seleccioná la <strong className="font-bold">forma de pago</strong>
                </h1>
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Pago seguro
                </span>
              </div>

              {/* Grupo: Tarjetas (Payway) */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Tarjetas de crédito y débito
                </p>
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard overflow-hidden shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      setSelectedMethod('card')
                    }}
                    className={`w-full p-4 text-left flex items-center justify-between gap-4 transition-colors ${
                      selectedMethod === 'card' ? 'bg-[#ad9468]/10 dark:bg-mz-darkSurface' : 'hover:bg-slate-50 dark:hover:bg-mz-darkSurface/60'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selectedMethod === 'card' ? 'border-[#ad9468]' : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selectedMethod === 'card' && <span className="w-2.5 h-2.5 rounded-full bg-[#ad9468]" />}
                      </span>
                      <img
                        src="/assets/tarjeta-logo.png"
                        alt="Tarjeta"
                        className="h-7 w-auto object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Tarjeta de Crédito / Débito
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Visa, Mastercard y American Express en cuotas (Payway)
                        </p>
                      </div>
                    </div>
                  </button>

                  {selectedMethod === 'card' && (
                    <div className="p-5 border-t border-slate-100 dark:border-mz-darkBorder bg-slate-50/70 dark:bg-mz-darkSurface space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Tarjeta
                          </label>
                          <select
                            value={paymentMethodId}
                            onChange={(e) => setPaymentMethodId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-xs text-black dark:text-white"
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
                            className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-xs text-black dark:text-white"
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
                          maxLength={19}
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value.replace(/[^\d\s]/g, ''))}
                          placeholder="4507 9900 0000 4905"
                          className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3.5 py-2 text-sm text-black dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Nombre del titular (como figura en la tarjeta)
                        </label>
                        <input
                          type="text"
                          value={cardHolder}
                          onChange={(e) => setCardHolder(e.target.value)}
                          placeholder="JUAN PEREZ"
                          className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3.5 py-2 text-sm text-black dark:text-white uppercase"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Mes (MM)
                          </label>
                          <input
                            type="text"
                            maxLength={2}
                            value={expMonth}
                            onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, ''))}
                            placeholder="08"
                            className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Año (AA)
                          </label>
                          <input
                            type="text"
                            maxLength={4}
                            value={expYear}
                            onChange={(e) => setExpYear(e.target.value.replace(/\D/g, ''))}
                            placeholder="28"
                            className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            CVV
                          </label>
                          <input
                            type="password"
                            maxLength={4}
                            value={cvv}
                            onChange={(e) => setCvv(e.target.value.replace(/\D/g, ''))}
                            placeholder="123"
                            className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3 py-2 text-sm text-black dark:text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          DNI del titular
                        </label>
                        <input
                          type="text"
                          maxLength={10}
                          value={dni}
                          onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                          placeholder="30123456"
                          className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard px-3.5 py-2 text-sm text-black dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Grupo: Billetera Virtual (Mercado Pago) */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Billetera virtual
                </p>
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard overflow-hidden shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      setSelectedMethod('mp')
                    }}
                    className={`w-full p-4 text-left flex items-center justify-between gap-4 transition-colors ${
                      selectedMethod === 'mp' ? 'bg-[#ad9468]/10 dark:bg-mz-darkSurface' : 'hover:bg-slate-50 dark:hover:bg-mz-darkSurface/60'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selectedMethod === 'mp' ? 'border-[#ad9468]' : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selectedMethod === 'mp' && <span className="w-2.5 h-2.5 rounded-full bg-[#ad9468]" />}
                      </span>
                      <img
                        src="/assets/mercadopago-logo.jpg"
                        alt="Mercado Pago"
                        className="h-7 w-auto object-contain rounded"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Mercado Pago</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Dinero en cuenta, Mercado Crédito o tarjeta prepaga
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-5 py-2.5 rounded-xl border border-[#ad9468] text-[#ad9468] text-sm font-semibold hover:bg-[#ad9468]/10 transition-colors"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-7 py-2.5 rounded-xl bg-[#ad9468] hover:bg-[#967e55] text-white text-sm font-bold shadow-sm transition-colors"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}

          {/* ==================== ETAPA 4: REVISIÓN ==================== */}
          {step === 4 && (
            <div className="space-y-5">
              <h1 className="text-xl sm:text-2xl text-slate-800 dark:text-white">
                Revisá que esté <strong className="font-bold">todo bien</strong>
              </h1>

              {/* Tarjeta Revisión: PAGO */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#ad9468]" />
                    Pago
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="text-xs font-bold text-[#ad9468] hover:underline"
                  >
                    Modificar pago
                  </button>
                </div>
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-4 shadow-sm text-sm space-y-1">
                  <p className="text-slate-700 dark:text-slate-200">
                    Método elegido:{' '}
                    <strong>
                      {selectedMethod === 'card'
                        ? `${CARD_LABELS[paymentMethodId] || 'Tarjeta'} terminada en •••• ${cardNumber.replace(/\s+/g, '').slice(-4)} (${installments} ${Number(installments) === 1 ? 'pago' : 'cuotas'})`
                        : 'Mercado Pago (Billetera virtual)'}
                    </strong>
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">
                    Valor a abonar: <strong>${grandTotal.toLocaleString('es-AR')} ARS</strong>
                  </p>
                </div>
              </div>

              {/* Tarjeta Revisión: ENVÍO */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#ad9468]" />
                    Envío
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-bold text-[#ad9468] hover:underline"
                  >
                    Modificar envío
                  </button>
                </div>
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-4 shadow-sm text-sm space-y-1">
                  <p className="text-slate-700 dark:text-slate-200">
                    Método elegido: <strong>{selectedShipping?.title}</strong> ({selectedShipping?.carrier})
                  </p>
                  {selectedShipping?.requiresAddress ? (
                    <p className="text-slate-600 dark:text-slate-300">
                      Dirección: <strong>{shippingAddress}</strong> — {shippingCity}
                      {shippingProvince ? `, ${shippingProvince}` : ''} (CP: {postalCode})
                    </p>
                  ) : (
                    <p className="text-slate-600 dark:text-slate-300">
                      Retiro sin costo en Zuviría 381, Salta · {selectedShipping?.eta}
                    </p>
                  )}
                </div>
              </div>

              {/* Tarjeta Revisión: FACTURACIÓN */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#ad9468]" />
                    Facturación
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-bold text-[#ad9468] hover:underline"
                  >
                    Modificar facturación
                  </button>
                </div>
                <div className="rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-4 shadow-sm text-sm space-y-1">
                  <p className="text-slate-700 dark:text-slate-200">
                    Comprobante: <strong>{invoiceType === 'FACTURA_A' ? 'Factura A' : 'Factura B'}</strong> ({activeIvaRule.label})
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">
                    Nombre / Razón social: <strong>{billingName.trim() || user?.name || 'Consumidor Final'}</strong>
                  </p>
                  {requiresCuit && billingCuit && (
                    <p className="text-slate-600 dark:text-slate-300">
                      CUIT: <strong>{billingCuit}</strong>
                    </p>
                  )}
                  {(buyerEmail || user?.email) && (
                    <p className="text-slate-600 dark:text-slate-300">
                      Correo: <strong>{buyerEmail || user?.email}</strong>
                    </p>
                  )}
                </div>
              </div>

              {/* Términos y condiciones */}
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#ad9468]"
                />
                <span>Al comprar, aceptás los términos y condiciones de Tienda Marcela Zelaya.</span>
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handlePrevStep}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl border border-[#ad9468] text-[#ad9468] text-sm font-semibold hover:bg-[#ad9468]/10 transition-colors"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={handleConfirmOrder}
                  disabled={isSubmitting}
                  className="px-7 py-3 rounded-xl bg-[#ad9468] hover:bg-[#967e55] disabled:opacity-60 text-white text-sm font-bold shadow-sm flex items-center gap-2 transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {selectedMethod === 'card' ? 'Procesando pago...' : 'Redirigiendo a Mercado Pago...'}
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      {selectedMethod === 'card'
                        ? `Confirmar y pagar $${grandTotal.toLocaleString('es-AR')}`
                        : 'Confirmar e ir a Mercado Pago'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Columna derecha: RESUMEN sticky tipo CompraGamer */}
        <aside className="lg:col-span-4 rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard p-6 shadow-sm lg:sticky lg:top-24 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-mz-darkBorder pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Resumen
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {items.reduce((acc, i) => acc + i.quantity, 0)}{' '}
              {items.reduce((acc, i) => acc + i.quantity, 0) === 1 ? 'producto' : 'productos'}
            </span>
          </div>

          <div className="space-y-3 divide-y divide-slate-100 dark:divide-mz-darkBorder max-h-72 overflow-y-auto pr-1">
            {items.map(({ product, quantity }) => (
              <div key={product.id} className="flex items-center gap-3 pt-3 first:pt-0">
                <img
                  src={product.imageUrl || '/assets/products/placeholder.svg'}
                  alt={product.name}
                  className="w-12 h-12 rounded-lg object-cover bg-slate-100 dark:bg-mz-darkSurface shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {product.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {quantity} {quantity === 1 ? 'unidad' : 'unidades'}
                  </p>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white shrink-0">
                  ${(product.price * quantity).toLocaleString('es-AR')}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-mz-darkBorder space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Subtotal</span>
              <span className="font-semibold">${subtotal.toLocaleString('es-AR')}</span>
            </div>
            <div className="flex items-start justify-between text-slate-600 dark:text-slate-300 gap-2">
              <div className="min-w-0">
                <p className="text-sm">Envío</p>
                <p className="text-[11px] text-slate-400 truncate">{selectedShipping?.title}</p>
              </div>
              <span className={`font-semibold shrink-0 ${shippingCost === 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                {shippingCost === 0 ? 'Gratis' : `$${shippingCost.toLocaleString('es-AR')}`}
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-mz-darkBorder flex items-center justify-between">
            <span className="text-base font-bold text-slate-900 dark:text-white">Total</span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">
              ${grandTotal.toLocaleString('es-AR')} ARS
            </span>
          </div>
        </aside>
      </div>
    </div>
  )
}
