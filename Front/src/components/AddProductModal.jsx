import { useState, useRef, useEffect } from 'react'
import { X, Plus, Upload, Trash2, Loader2 } from 'lucide-react'
import api from '../services/api'

export default function AddProductModal({ isOpen, onClose, categories = [], onCreated }) {
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [laboratorioId, setLaboratorioId] = useState('')
  const [laboratories, setLaboratories] = useState([])
  const [price, setPrice] = useState('')
  const [listPrice, setListPrice] = useState('')
  const [ivaRate, setIvaRate] = useState('21')
  const [description, setDescription] = useState('')
  const [selectedFiles, setSelectedFiles] = useState([]) // [{ file, previewUrl }]
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    api
      .get('/laboratories')
      .then((res) => setLaboratories(Array.isArray(res.data) ? res.data : []))
      .catch(() => setLaboratories([]))
  }, [isOpen])

  if (!isOpen) return null

  const selectedCategory = categories.find((c) => String(c.id) === String(categoryId))
  const isCosmeticos =
    selectedCategory &&
    (selectedCategory.slug === 'cosmeticos' ||
      String(selectedCategory.name || '').toLowerCase().includes('cosm'))

  const numericPrice = Number(price)
  const numericIva = Number(ivaRate) || 0
  const priceWithoutTax =
    numericPrice > 0 ? Math.round(numericPrice / (1 + numericIva / 100)) : 0

  function handleFileChange(e) {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    const next = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }))
    setSelectedFiles((prev) => [...prev, ...next].slice(0, 6))
    e.target.value = ''
  }

  function removeFile(index) {
    setSelectedFiles((prev) => {
      const removed = prev[index]
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl)
      return prev.filter((_, i) => i !== index)
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      let imageUrl = '/assets/products/placeholder.svg'
      let extraImages = []

      if (selectedFiles.length > 0) {
        const formData = new FormData()
        for (const item of selectedFiles) {
          formData.append('images', item.file)
        }
        const uploadRes = await api.post('/uploads/product-images', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        const urls = uploadRes.data?.urls || []
        if (urls.length > 0) {
          imageUrl = urls[0]
          extraImages = urls.slice(1)
        }
      }

      const res = await api.post('/products', {
        name,
        categoryId: categoryId || null,
        laboratorioId: isCosmeticos && laboratorioId ? Number(laboratorioId) : null,
        price: Number(price),
        listPrice: listPrice ? Number(listPrice) : null,
        ivaRate: Number(ivaRate),
        description,
        imageUrl,
        images: extraImages,
      })

      selectedFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl))
      setName('')
      setCategoryId('')
      setLaboratorioId('')
      setPrice('')
      setListPrice('')
      setIvaRate('21')
      setDescription('')
      setSelectedFiles([])
      if (onCreated) onCreated(res.data)
      onClose()
    } catch (err) {
      setError(err.response?.data?.error || 'Error al crear el producto')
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
            <Plus className="w-5 h-5 text-primary-600" />
            Agregar Producto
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

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nombre del producto *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Radiofrecuencia Tripolar Profesional"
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
                placeholder="45000"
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
                placeholder="55000"
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Alícuota de IVA
              </label>
              <select
                value={ivaRate}
                onChange={(e) => setIvaRate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <option value="21">IVA 21% (General)</option>
                <option value="10.5">IVA 10,5% (Reducido)</option>
                <option value="0">0% (Exento)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Precio sin impuestos nacionales
              </label>
              <div className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-100/80 dark:bg-mz-darkSurface/60 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                {priceWithoutTax > 0
                  ? `$${priceWithoutTax.toLocaleString('es-AR')} ARS`
                  : 'Se calcula automáticamente'}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Categoría
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                setLaboratorioId('')
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
            >
              <option value="">Sin categoría</option>
              {categories
                .filter(
                  (cat) =>
                    cat.slug !== 'laboratorios' &&
                    String(cat.name || '').toLowerCase() !== 'laboratorios'
                )
                .map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
            </select>
          </div>

          {isCosmeticos && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Laboratorio
              </label>
              <select
                value={laboratorioId}
                onChange={(e) => setLaboratorioId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <option value="">Seleccioná un laboratorio</option>
                {laboratories.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Descripción *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Características, modo de uso, certificaciones..."
              className="w-full rounded-xl border border-slate-200 dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
            />
          </div>

          {/* Selector de fotos desde el explorador de archivos */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Fotos del producto (hasta 6)
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-mz-peach dark:border-mz-darkBorder bg-slate-50 dark:bg-mz-darkSurface hover:border-primary-600 px-4 py-5 text-center transition-colors flex flex-col items-center justify-center gap-1.5"
            >
              <Upload className="w-6 h-6 text-primary-600" />
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Elegir fotos desde tu computadora
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                JPG, PNG o WEBP (máx. 10 MB por imagen). La primera será la foto principal.
              </span>
            </button>

            {selectedFiles.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5 mt-3">
                {selectedFiles.map((item, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-mz-darkBorder bg-slate-100 dark:bg-mz-darkSurface"
                  >
                    <img
                      src={item.previewUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-primary-600 text-white text-[10px] font-bold">
                        Principal
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      title="Quitar foto"
                      className="absolute top-1 right-1 p-1 rounded-lg bg-black/60 text-white hover:bg-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-mz-darkBorder text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-mz-darkSurface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Subiendo...' : 'Guardar Producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
