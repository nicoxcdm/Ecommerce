import { useEffect, useRef, useState } from 'react'
import {
  MessageCircleQuestion,
  X,
  Send,
  ChevronLeft,
  RotateCcw,
} from 'lucide-react'
import api from '../services/api'

const FAQ_CATEGORIES = [
  {
    id: 'pagos',
    label: 'Compras y Pagos',
    questions: [
      {
        q: '¿Cómo hago una compra?',
        a: 'Elegí los productos que quieras, tocalos para ver el detalle o agregalos directo al carrito. Luego abrí el carrito arriba a la derecha, tocá "Ir a pagar" y elegí tu medio de pago.',
        keywords: ['comprar', 'compra', 'carrito', 'como compro', 'pasarela'],
      },
      {
        q: '¿Qué medios de pago aceptan?',
        a: 'Podés pagar con Tarjeta de Crédito o Débito (Visa, Mastercard, American Express) o con Mercado Pago (dinero en cuenta, Mercado Crédito y tarjetas prepagas).',
        keywords: ['medios', 'tarjeta', 'mercado pago', 'credito', 'debito', 'payway', 'cuotas'],
      },
      {
        q: '¿Se puede pagar en cuotas?',
        a: '¡Sí! En la Pasarela de Pago, al elegir Tarjeta de Crédito / Débito podés seleccionar 1 pago, 3 cuotas o 6 cuotas antes de confirmar.',
        keywords: ['cuotas', 'financiacion', 'sin interes', 'pagos'],
      },
      {
        q: 'Tuve un problema con mi pago',
        a: 'Verificá que los datos de la tarjeta, el tipo (crédito/débito) y el saldo estén correctos. Si el banco rechazó la operación o necesitás ayuda, comunicate con administración de Marcela Zelaya Estética.',
        keywords: ['rechazo', 'denegada', 'error pago', 'no paso', 'problema pago'],
      },
    ],
  },
  {
    id: 'productos',
    label: 'Productos y Catálogo',
    questions: [
      {
        q: '¿Cómo filtro o busco un producto?',
        a: 'Usá la barra de búsqueda en la parte superior o el panel izquierdo de Filtros para elegir categoría (Laboratorios, Aparatología, Cosméticos, etc.), rango de precio o solo ofertas.',
        keywords: ['buscar', 'filtrar', 'categoria', 'laboratorio', 'oferta', 'precio'],
      },
      {
        q: '¿Cómo dejo una reseña en un producto?',
        a: 'Iniciá sesión con tu cuenta, hacé clic en el producto para abrir su detalle y al final de la página vas a encontrar la sección de Reseñas para calificar con estrellas y comentar.',
        keywords: ['reseña', 'comentario', 'calificar', 'estrellas', 'opinion'],
      },
      {
        q: '¿Puedo ver el catálogo en lista o cuadrícula?',
        a: '¡Sí! Arriba a la derecha del catálogo tenés los dos botones para alternar entre vista en cuadrícula y vista en listado.',
        keywords: ['lista', 'listado', 'cuadricula', 'vista'],
      },
    ],
  },
  {
    id: 'cuenta',
    label: 'Cuenta y Acceso',
    questions: [
      {
        q: '¿Puedo entrar con mi cuenta de Plataforma MZ?',
        a: '¡Sí! La Tienda Marcela Zelaya comparte la misma base de usuarios que Plataforma MZ. Podés iniciar sesión directamente con el mismo correo y contraseña.',
        keywords: ['plataforma', 'misma cuenta', 'usuario', 'iniciar sesion', 'login'],
      },
      {
        q: 'Olvidé mi contraseña, ¿cómo la recupero?',
        a: 'En la pantalla de inicio de sesión tocá "¿Olvidaste tu contraseña?", ingresá tu correo y te enviaremos un código de 6 dígitos para crear una nueva.',
        keywords: ['contraseña', 'clave', 'password', 'olvide', 'recuperar'],
      },
      {
        q: '¿Cómo cambio entre modo claro y oscuro?',
        a: 'En la barra superior derecha tocá el botón de luna/sol para alternar entre tema claro y oscuro al instante.',
        keywords: ['oscuro', 'claro', 'tema', 'modo'],
      },
    ],
  },
  {
    id: 'soporte',
    label: 'Soporte y Envíos',
    questions: [
      {
        q: 'Quiero hablar con administración',
        a: 'Si necesitás asistencia personalizada (pedidos mayoristas, facturación, envíos o comprobantes), comunicate directamente con administración por los canales oficiales de Marcela Zelaya Estética.',
        keywords: ['administracion', 'soporte', 'humano', 'whatsapp', 'contacto', 'hablar', 'envio'],
      },
      {
        q: 'Tengo un error técnico en la página',
        a: 'Probá recargar la página (F5) o cerrar y volver a iniciar sesión. Si el problema continúa, sacá una captura de pantalla y envíasela a administración para resolverlo rápido.',
        keywords: ['error', 'bug', 'no carga', 'no anda', 'problema', 'falla'],
      },
    ],
  },
]

const ALL_QUESTIONS = FAQ_CATEGORIES.flatMap((cat) =>
  cat.questions.map((item) => ({ ...item, category: cat.label }))
)

function findLocalFaqMatch(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  let best = null
  let bestScore = 0

  for (const item of ALL_QUESTIONS) {
    let score = 0
    for (const kw of item.keywords) {
      const nkw = kw
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
      if (normalized.includes(nkw)) {
        score += nkw.length >= 6 ? 2 : 1
      }
    }
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }

  return bestScore >= 2 ? best : null
}

const WELCOME_MSG = {
  id: 'welcome',
  role: 'assistant',
  text: '¡Hola! Soy el asistente de Tienda Marcela Zelaya. Elegí un tema de abajo o escribime tu consulta.',
}

export default function HelpAssistantWidget() {
  const [open, setOpen] = useState(false)
  const [selectedCategoryId, setSelectedCategoryId] = useState(null)
  const [messages, setMessages] = useState([WELCOME_MSG])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, open, selectedCategoryId, loading])

  const selectedCategory = FAQ_CATEGORIES.find((c) => c.id === selectedCategoryId)

  function handleSelectQuestion(item) {
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: item.q },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: item.a },
    ])
  }

  function handleReset() {
    setMessages([WELCOME_MSG])
    setSelectedCategoryId(null)
    setInput('')
  }

  async function handleSend(e) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || loading) return

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: trimmed }
    const nextHistory = [...messages, userMsg].slice(-8)
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      // 1. Intentar con IA (Gemini) si está configurada en el backend
      const { data: res } = await api.post('/assistant/ask', {
        message: trimmed,
        history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
      })

      if (res?.answer) {
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', text: res.answer, isAi: true },
        ])
        return
      }

      // 2. Fallback automático al bot local si no hay API key o se alcanzó el límite gratuito
      const localMatch = findLocalFaqMatch(trimmed)
      if (localMatch) {
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', text: localMatch.a },
        ])
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: 'No encontré una respuesta exacta para eso. Elegí una de las categorías de abajo o comunicate con administración para que te ayudemos.',
          },
        ])
        setSelectedCategoryId(null)
      }
    } catch {
      const localMatch = findLocalFaqMatch(trimmed)
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            localMatch?.a ||
            'En este momento no pude conectarme al asistente inteligente. Podés usar los botones de ayuda de abajo o escribir a administración.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      {open && (
        <div className="mb-3 flex h-[520px] w-[350px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-mz-border bg-white shadow-2xl dark:border-mz-darkBorder dark:bg-mz-darkCard">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#ad9468] dark:bg-mz-darkSurface text-white">
            <div className="flex items-center gap-2">
              <MessageCircleQuestion className="h-5 w-5 shrink-0" />
              <div>
                <p className="text-sm font-bold leading-tight">Ayuda Tienda Marcela Zelaya</p>
                <p className="text-[11px] opacity-85">Preguntas frecuentes y asistente</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Reiniciar conversación"
                className="rounded-lg p-1.5 opacity-85 hover:bg-black/10 hover:opacity-100 transition"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Cerrar ayuda"
                className="rounded-lg p-1.5 opacity-85 hover:bg-black/10 hover:opacity-100 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#FBF7F4]/70 dark:bg-mz-darkBg/60">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={[
                    'max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-line',
                    m.role === 'user'
                      ? 'bg-primary-600 text-white rounded-br-sm'
                      : 'bg-white text-slate-800 border border-mz-border dark:bg-mz-darkCard dark:text-slate-100 dark:border-mz-darkBorder rounded-bl-sm shadow-sm',
                  ].join(' ')}
                >
                  <p>{m.text}</p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-mz-border bg-white px-3.5 py-2 text-xs text-slate-500 dark:border-mz-darkBorder dark:bg-mz-darkCard">
                  Escribiendo respuesta...
                </div>
              </div>
            )}

            {/* Quick Guided Bot Buttons */}
            <div className="pt-2 space-y-1.5">
              {!selectedCategory ? (
                <>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                    Temas frecuentes:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {FAQ_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className="rounded-full border border-primary-300 bg-white px-3 py-1.5 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:border-mz-darkBorder dark:bg-mz-darkSurface dark:text-mz-peachLight dark:hover:bg-mz-darkBorder transition"
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(null)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline px-1"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Volver a todos los temas ({selectedCategory.label})
                  </button>
                  <div className="flex flex-col gap-1.5">
                    {selectedCategory.questions.map((item) => (
                      <button
                        key={item.q}
                        type="button"
                        onClick={() => handleSelectQuestion(item)}
                        className="w-full rounded-xl border border-mz-border bg-white px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-primary-400 hover:bg-primary-50/50 dark:border-mz-darkBorder dark:bg-mz-darkSurface dark:text-slate-200 dark:hover:bg-mz-darkBorder transition"
                      >
                        {item.q}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div ref={bottomRef} />
          </div>

          {/* Free-text Input */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-mz-border bg-white p-2.5 dark:border-mz-darkBorder dark:bg-mz-darkCard"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribí tu pregunta..."
              className="flex-1 rounded-xl border border-mz-border bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none dark:border-mz-darkBorder dark:bg-mz-darkSurface dark:text-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar pregunta"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 transition shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Abrir ayuda"
        className="inline-flex items-center gap-2 rounded-full bg-primary-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-primary-700 active:scale-95 transition"
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <>
            <MessageCircleQuestion className="h-5 w-5" />
            <span>Ayuda</span>
          </>
        )}
      </button>
    </div>
  )
}
