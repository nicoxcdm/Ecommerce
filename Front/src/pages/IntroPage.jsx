import { useNavigate } from 'react-router-dom'

const PRODUCT_BRANDS = [
  { name: 'Dermassy', logo: '/assets/marcas/marca-dermassy.png', labMatch: 'dermassy' },
  { name: 'Mira Dror', logo: '/assets/marcas/marca-mira-dror.png', labMatch: 'mira' },
  { name: 'Cristina Moro', logo: '/assets/marcas/marca-cristina-moro.png', labMatch: 'moro' },
  { name: 'Norma Bustos', logo: '/assets/marcas/marca-norma-bustos.png', labMatch: 'bustos' },
  { name: 'Sentius', logo: '/assets/marcas/marca-sentius.png', labMatch: 'sentius' },
]

export default function IntroPage() {
  const navigate = useNavigate()

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 flex flex-col items-center justify-center min-h-[calc(100vh-5rem)]">
      <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
        {/* Tarjeta 1: Aparatología */}
        <button
          type="button"
          onClick={() => navigate('/aparatologia')}
          className="group relative overflow-hidden rounded-3xl border border-[#ad9468]/40 dark:border-mz-darkBorder bg-white/95 dark:bg-mz-darkCard p-8 sm:p-10 text-center shadow-sm hover:shadow-xl hover:border-[#ad9468] transition-all flex flex-col items-center justify-between gap-7"
        >
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#ad9468]">
              Equipamiento Profesional
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Aparatología
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Equipos oficiales de estética profesional
            </p>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white border-2 border-[#ad9468]/40 group-hover:border-[#ad9468] shadow-md flex items-center justify-center p-4 transition-transform duration-300 group-hover:scale-105">
              <img
                src="/assets/marcas/marca-texel.png"
                alt="Texel"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#ad9468] group-hover:bg-[#967e55] text-white text-xs font-bold uppercase tracking-wider transition-colors">
            Ingresar a Aparatología
          </span>
        </button>

        {/* Tarjeta 2: Productos */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/productos')}
          onKeyDown={(e) => e.key === 'Enter' && navigate('/productos')}
          className="group relative overflow-hidden rounded-3xl border border-[#ad9468]/40 dark:border-mz-darkBorder bg-white/95 dark:bg-mz-darkCard p-8 sm:p-10 text-center shadow-sm hover:shadow-xl hover:border-[#ad9468] transition-all flex flex-col items-center justify-between gap-7 cursor-pointer"
        >
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#ad9468]">
              Cosmética y Laboratorios
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Productos
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Líneas profesionales de gabinete y apoyo domiciliario
            </p>
          </div>

          {/* 5 logos en círculos: 3 arriba y 2 abajo centrados */}
          <div className="flex flex-col items-center gap-3.5 py-2">
            <div className="flex items-center justify-center gap-3.5 sm:gap-4">
              {PRODUCT_BRANDS.slice(0, 3).map((brand) => (
                <button
                  key={brand.name}
                  type="button"
                  title={brand.name}
                  onClick={(e) => {
                    e.stopPropagation()
                    navigate(`/productos?lab=${encodeURIComponent(brand.labMatch)}`)
                  }}
                  className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-white border-2 border-[#ad9468]/35 hover:border-[#ad9468] shadow-sm hover:shadow-md flex items-center justify-center p-2.5 transition-all duration-200 hover:scale-110"
                >
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
            <div className="flex items-center justify-center gap-3.5 sm:gap-4">
              {PRODUCT_BRANDS.slice(3).map((brand) => (
                <button
                  key={brand.name}
                  type="button"
                  title={brand.name}
                  onClick={(e) => {
                    e.stopPropagation()
                    navigate(`/productos?lab=${encodeURIComponent(brand.labMatch)}`)
                  }}
                  className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-white border-2 border-[#ad9468]/35 hover:border-[#ad9468] shadow-sm hover:shadow-md flex items-center justify-center p-2.5 transition-all duration-200 hover:scale-110"
                >
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#ad9468] group-hover:bg-[#967e55] text-white text-xs font-bold uppercase tracking-wider transition-colors">
            Ingresar a Productos
          </span>
        </div>
      </div>
    </div>
  )
}
