import { useEffect, useState } from 'react'
import { MapPin, Calendar, Trees, Search } from 'lucide-react'
import api from '../../utils/api'
import Pagination from '../../components/shared/Pagination'

export default function ReportsPage() {
  const [reports, setReports] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [selectedReport, setSelectedReport] = useState(null)
  const [imgIdx, setImgIdx] = useState(0)
  const LIMIT = 9

  const fetch = (p = 1) => {
    setLoading(true)
    api.get(`/public/reports?page=${p}&limit=${LIMIT}`)
      .then(r => { setReports(r.data.reports); setTotal(r.data.total) })
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetch(page) }, [page])

  const filtered = reports.filter(r =>
    !search || [r.project_name, r.ngo_name, r.province, r.tree_species].some(f => f?.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <p className="text-forest-600 font-semibold text-sm uppercase tracking-wider mb-2">Verified by Admin</p>
        <h1 className="font-display text-4xl font-bold text-gray-900 mb-3">Tree Planting Reports</h1>
        <p className="text-gray-500">All reports have been verified by our admin team before being published.</p>
      </div>

      {/* Search */}
      <div className="relative mb-8 max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input className="input pl-9" placeholder="Search by project, NGO, province, species..."
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-24 text-gray-400">No reports found.</div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map(r => {
              const imgs = typeof r.images === 'string' ? JSON.parse(r.images || '[]') : (r.images || [])
              return (
                <button key={r.report_id} onClick={() => { setSelectedReport(r); setImgIdx(0) }}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden text-left hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
                  {imgs[0] ? (
                    <div className="aspect-video overflow-hidden">
                      <img src={imgs[0]} alt={r.project_name}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                    </div>
                  ) : (
                    <div className="aspect-video bg-forest-50 flex items-center justify-center">
                      <Trees size={32} className="text-forest-300" />
                    </div>
                  )}
                  <div className="p-5">
                    <p className="text-xs font-semibold text-forest-600 uppercase tracking-wide mb-1">{r.ngo_name}</p>
                    <h3 className="font-display font-bold text-gray-900 mb-3 line-clamp-2">{r.project_name}</h3>
                    <div className="space-y-1.5 text-sm text-gray-500">
                      <div className="flex items-center gap-1.5">
                        <Trees size={14} className="text-forest-500 flex-shrink-0" />
                        {r.tree_count.toLocaleString()} {r.tree_species}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin size={14} className="text-gray-400 flex-shrink-0" />
                        {r.barangay}, {r.municipality}, {r.province}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar size={14} className="text-gray-400 flex-shrink-0" />
                        {new Date(r.planting_date).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
          <Pagination page={page} total={total} limit={LIMIT} onPageChange={setPage} />
        </>
      )}

      {/* Report Detail Modal */}
      {selectedReport && (() => {
        const r = selectedReport
        const imgs = typeof r.images === 'string' ? JSON.parse(r.images || '[]') : (r.images || [])
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedReport(null)}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}>
              {imgs.length > 0 && (
                <div className="relative aspect-video overflow-hidden rounded-t-2xl">
                  <img src={imgs[imgIdx]} alt={`Evidence ${imgIdx + 1}`} className="w-full h-full object-cover" />
                  {imgs.length > 1 && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                      {imgs.map((_, i) => (
                        <button key={i} onClick={() => setImgIdx(i)}
                          className={`w-2 h-2 rounded-full transition-colors ${i === imgIdx ? 'bg-white' : 'bg-white/50'}`} />
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="p-6">
                <p className="text-xs font-semibold text-forest-600 uppercase tracking-wide mb-1">{r.ngo_name}</p>
                <h2 className="font-display text-2xl font-bold text-gray-900 mb-4">{r.project_name}</h2>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    ['Tree Species', r.tree_species],
                    ['Trees Planted', r.tree_count?.toLocaleString()],
                    ['Province', r.province],
                    ['Municipality', r.municipality],
                    ['Barangay', r.barangay],
                    ['Planting Date', new Date(r.planting_date).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-gray-50 rounded-xl p-3">
                      <p className="text-gray-500 text-xs mb-0.5">{label}</p>
                      <p className="font-semibold text-gray-900">{val}</p>
                    </div>
                  ))}
                </div>
                {imgs.length > 1 && (
                  <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                    {imgs.map((img, i) => (
                      <button key={i} onClick={() => setImgIdx(i)}
                        className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${i === imgIdx ? 'border-forest-500' : 'border-transparent'}`}>
                        <img src={img} alt={`Thumb ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
