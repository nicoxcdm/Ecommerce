import { SlidersHorizontal, RotateCcw } from 'lucide-react'

export const APARATOLOGIA_FILTERS = [
  'Estimulación Magnética',
  'Tratamientos Reductores',
  'Ozonoterapia',
  'Estimulación de Colágeno',
  'Tratamiento Inflamatorio',
  'Tratamiento de Estrías',
  'Drenaje Linfático',
  'Tratamientos Anticelulíticos',
  'Tonificación Muscular',
  'Fotodepilación',
]

export default function FilterSidebar({
  sectionMode = 'productos',
  categories = [],
  selectedCategory,
  onSelectCategory,
  laboratories = [],
  selectedLab = 'all',
  onSelectLab,
  selectedTreatments = [],
  onToggleTreatment,
  minPrice,
  maxPrice,
  onMinPriceChange,
  onMaxPriceChange,
  onSaleOnly,
  onSaleOnlyChange,
  sortBy,
  onSortChange,
  onReset,
}) {
  return (
    <aside className="w-full lg:w-64 shrink-0 space-y-6">
      <div className="rounded-2xl border border-[#967e55] dark:border-mz-darkBorder bg-[#ad9468] dark:bg-mz-darkCard p-5 shadow-sm text-white">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white dark:text-mz-peachLight flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-white dark:text-mz-peach" />
            Filtros
          </h2>
          <button
            type="button"
            onClick={onReset}
            className="text-xs text-white/85 hover:text-white dark:text-mz-peach/70 dark:hover:text-mz-peach flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpiar
          </button>
        </div>

        {/* Ordenar por */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-white/90 dark:text-mz-peach/80 mb-2">
            Ordenar por
          </label>
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="w-full rounded-lg border border-[#967e55] dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-3 py-2 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
          >
            <option value="newest" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">Más recientes</option>
            <option value="price_asc" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">Menor precio</option>
            <option value="price_desc" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">Mayor precio</option>
            <option value="rating_desc" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">Mejor valorados</option>
            <option value="name_asc" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">Nombre (A-Z)</option>
          </select>
        </div>

        {sectionMode === 'aparatologia' ? (
          /* Filtros específicos de Aparatología */
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-wider text-white dark:text-mz-peachLight mb-2.5">
              Tratamientos
            </p>
            <div className="space-y-2">
              {APARATOLOGIA_FILTERS.map((treatment) => {
                const checked = selectedTreatments.includes(treatment)
                return (
                  <label
                    key={treatment}
                    className="flex items-start gap-2.5 cursor-pointer select-none text-sm text-white/95 hover:text-white dark:text-mz-peachLight"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleTreatment && onToggleTreatment(treatment)}
                      className="mt-0.5 w-4 h-4 rounded border-white/60 text-[#2B1E1A] focus:ring-white shrink-0"
                    />
                    <span className="leading-snug">{treatment}</span>
                  </label>
                )
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Categorías */}
            <div className="mb-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-white dark:text-mz-peachLight mb-2">
                Categorías
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => onSelectCategory(e.target.value)}
                className="w-full rounded-lg border border-[#967e55] dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-3 py-2 text-sm font-bold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <option value="all" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">
                  Todas
                </option>
                {categories
                  .filter(
                    (cat) =>
                      cat.slug !== 'laboratorios' &&
                      String(cat.name || '').toLowerCase() !== 'laboratorios' &&
                      cat.slug !== 'aparatologia' &&
                      !String(cat.name || '').toLowerCase().includes('aparatolog')
                  )
                  .map((cat) => (
                    <option
                      key={cat.id}
                      value={String(cat.id)}
                      className="text-black bg-white dark:text-white dark:bg-mz-darkSurface"
                    >
                      {cat.name}
                      {typeof cat.productCount === 'number' ? ` (${cat.productCount})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            {/* Laboratorios */}
            <div className="mb-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-white dark:text-mz-peachLight mb-2">
                Laboratorios
              </label>
              <select
                value={selectedLab}
                onChange={(e) => onSelectLab && onSelectLab(e.target.value)}
                className="w-full rounded-lg border border-[#967e55] dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-3 py-2 text-sm font-bold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <option value="all" className="text-black bg-white dark:text-white dark:bg-mz-darkSurface">
                  Todos
                </option>
                {laboratories.map((lab) => (
                  <option
                    key={lab.id}
                    value={String(lab.id)}
                    className="text-black bg-white dark:text-white dark:bg-mz-darkSurface"
                  >
                    {lab.name}
                    {typeof lab.productCount === 'number' ? ` (${lab.productCount})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Rango de precio */}
        <div className="mb-5">
          <p className="text-xs font-semibold text-white/90 dark:text-mz-peach/80 mb-2">
            Precio (ARS)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              placeholder="Mínimo"
              value={minPrice}
              onChange={(e) => onMinPriceChange(e.target.value)}
              className="w-full rounded-lg border border-[#967e55] dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-2.5 py-1.5 text-sm text-black dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-600"
            />
            <input
              type="number"
              min="0"
              placeholder="Máximo"
              value={maxPrice}
              onChange={(e) => onMaxPriceChange(e.target.value)}
              className="w-full rounded-lg border border-[#967e55] dark:border-mz-darkBorder bg-white dark:bg-mz-darkSurface px-2.5 py-1.5 text-sm text-black dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-600"
            />
          </div>
        </div>

        {/* Solo en oferta */}
        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onSaleOnly}
            onChange={(e) => onSaleOnlyChange(e.target.checked)}
            className="w-4 h-4 rounded border-white/60 text-[#2B1E1A] focus:ring-white"
          />
          <span className="text-sm text-white dark:text-mz-peachLight">
            Solo productos en oferta
          </span>
        </label>
      </div>
    </aside>
  )
}
