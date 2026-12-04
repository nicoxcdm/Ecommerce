import { useState, useEffect } from 'react'
import { X, Pencil, Loader2, Check } from 'lucide-react'
import api from '../services/api'

export default function EditProductModal({ isOpen, onClose, products = [], onUpdated }) {
  const [selectedId, setSelectedId] = useState('')
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [listPrice, setListPrice] = useState('')
  const [ivaRate, setIvaRate] = useState('21')
  const [stock, setStock] = useState('10')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setError('')
    setSavedMsg('')
    if (products.length > 0 && !selectedId) {
      loadProduct(products[0])
    }
  }, [isOpen, products])

  function loadProduct(prod) {
    if (!prod) return
    setSelectedId(String(prod.id))
    setName(prod.name || '')
    setPrice(String(prod.price ?? ''))
    setListPrice(prod.listPrice != null ? String(prod.listPrice) : '')
    setIvaRate(String(prod.ivaRate ?? 21))
    setStock(String(prod.stock ?? 10))
    setDescription(prod.description || '')
    setError('')
    setSavedMsg('')
  }

  if (!isOpen) return null

  const numericPrice = Number(price)
  const numericIva = Number(ivaRate) || 0
  const priceWithoutTax =
    numericPrice > 0 ? Math.round(numericPrice / (1 + numericIva / 100)) : 0

  async function handleSubmit(e) {
    e.preventDefault()
    if (!selectedId) return
    setLoading(true)
    setError('')
    setSavedMsg('')
    try {
      const res = await api.put(`/products/${selectedId}`, {
        name,
        price: Number(price),
        listPrice: listPrice !== '' ? Number(listPrice) : null,
        ivaRate: Number(ivaRate),
        stock: Number(stock),
        description,
      })
      if (onUpdated) onUpdated(res.data)
      setSavedMsg('¡Cambios guardados!')
      setTimeout(() => {
        setSavedMsg('')
        onClose()
      }, 600)
    } catch (err) {
      setError(err.response?.data?.error || 'Error al actualizar el producto')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-mz-border dark:border-mz-darkBorder bg-white dark:bg-mz-darkCard shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-mz-border dark:border-mz-darkBorder flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Pencil className="w-5 h-5 text-primary-600" />
            Editar Producto
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-mz-darkSurface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4" />
              {savedMsg}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Seleccionar producto a editar
            </label>
            <select
              value={selectedId}
              onChange={(e) => {
                const found = products.find((p) => String(p.id) === e.target.value)
                loadProduct(found)
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
            >
              {products.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name} — ${Number(p.price).toLocaleString('es-AR')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nombre del producto *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Precio (ARS) *
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Precio de lista (opcional)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={listPrice}
                onChange={(e) => setListPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Alícuota IVA
              </label>
              <select
                value={ivaRate}
                onChange={(e) => setIvaRate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <option value="21">21%</option>
                <option value="10.5">10,5%</option>
                <option value="0">0%</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Sin imp. nac.
              </label>
              <div className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-100/80 dark:bg-mz-darkSurface/60 px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                ${priceWithoutTax.toLocaleString('es-AR')}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Stock
              </label>
              <input
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Descripción *
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-mz-darkBorder text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-mz-darkSurface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !selectedId}
              className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Guardar Cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
