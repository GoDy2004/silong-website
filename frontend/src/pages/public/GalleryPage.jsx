import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import api from '../../utils/api'
import Pagination from '../../components/shared/Pagination'

export default function GalleryPage() {
  const [images, setImages] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const LIMIT = 24

  useEffect(() => {
    setLoading(true)
    api.get(`/public/gallery?page=${page}&limit=${LIMIT}`)
      .then(r => { setImages(r.data.images); setTotal(r.data.total) })
      .finally(() => setLoading(false))
  }, [page])

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <p className="text-forest-600 font-semibold text-sm uppercase tracking-wider mb-2">Visual Evidence</p>
        <h1 className="font-display text-4xl font-bold text-gray-900 mb-3">Planting Gallery</h1>
        <p className="text-gray-500">Photos submitted by our NGO partners as evidence of approved tree planting activities.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : images.length === 0 ? (
        <div className="text-center py-24 text-gray-400 flex flex-col items-center gap-3">
          <ImageOff size={40} className="opacity-40" />
          <p>No gallery images yet. Check back after NGOs submit planting reports.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {images.map(img => (
              <button key={img.image_id} onClick={() => setSelected(img)}
                className="group relative aspect-square overflow-hidden rounded-xl bg-gray-100 hover:shadow-lg transition-shadow">
                <img src={img.image_url} alt={img.project_name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <p className="text-white text-xs font-medium line-clamp-2">{img.project_name}</p>
                </div>
              </button>
            ))}
          </div>
          <Pagination page={page} total={total} limit={LIMIT} onPageChange={setPage} />
        </>
      )}

      {/* Lightbox */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}>
          <div className="max-w-3xl w-full" onClick={e => e.stopPropagation()}>
            <img src={selected.image_url} alt={selected.project_name}
              className="w-full max-h-[70vh] object-contain rounded-xl" />
            <div className="mt-4 text-center">
              <p className="text-white font-semibold">{selected.project_name}</p>
              <p className="text-gray-400 text-sm">{selected.ngo_name} · {selected.province}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
