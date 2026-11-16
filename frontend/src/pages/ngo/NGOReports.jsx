import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trees, MapPin, Calendar, Eye, FilePlus } from 'lucide-react'
import api from '../../utils/api'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'

export default function NGOReports() {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [imgIdx, setImgIdx] = useState(0)

  useEffect(() => {
    setLoading(true)
    api.get(`/ngo/reports${statusFilter ? `?status=${statusFilter}` : ''}`)
      .then(r => setReports(r.data))
      .finally(() => setLoading(false))
  }, [statusFilter])

  const getImages = (r) => {
    try { return typeof r.images === 'string' ? JSON.parse(r.images || '[]') : (r.images || []) }
    catch { return [] }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">My Reports</h1>
          <p className="text-gray-500 mt-1">All your submitted tree planting reports</p>
        </div>
        <Link to="/ngo/submit-report" className="btn-primary flex items-center gap-2">
          <FilePlus size={16} /> New Report
        </Link>
      </div>

      {/* Filter */}
      <div className="card mb-6 flex gap-3">
        {['', 'pending', 'approved', 'rejected'].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${statusFilter === s ? 'bg-forest-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-gray-400 gap-4">
          <Trees size={40} className="opacity-30" />
          <p>No reports {statusFilter ? `with status "${statusFilter}"` : 'yet'}.</p>
          <Link to="/ngo/submit-report" className="btn-primary">Submit Your First Report</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map(r => {
            const imgs = getImages(r)
            return (
              <div key={r.report_id}
                className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start gap-4">
                  {/* Thumbnail */}
                  {imgs[0] ? (
                    <div className="w-20 h-20 rounded-xl overflow-hidden flex-shrink-0">
                      <img src={imgs[0]} alt={r.project_name} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-xl bg-forest-50 flex items-center justify-center flex-shrink-0">
                      <Trees size={24} className="text-forest-300" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <h3 className="font-display font-bold text-gray-900">{r.project_name}</h3>
                      <Badge status={r.status} />
                    </div>

                    <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-500">
                      <span className="flex items-center gap-1.5">
                        <Trees size={14} className="text-forest-500" />
                        {r.tree_count?.toLocaleString()} {r.tree_species}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin size={14} className="text-gray-400" />
                        {r.barangay}, {r.municipality}, {r.province}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Calendar size={14} className="text-gray-400" />
                        {fmtDate(r.planting_date)}
                      </span>
                    </div>

                    {r.admin_remarks && (
                      <div className={`mt-3 text-sm px-3 py-2 rounded-lg ${r.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>
                        <span className="font-medium">Admin remarks: </span>{r.admin_remarks}
                      </div>
                    )}
                  </div>

                  <button onClick={() => { setSelected(r); setImgIdx(0) }}
                    className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 flex-shrink-0">
                    <Eye size={18} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (() => {
        const imgs = getImages(selected)
        return (
          <Modal title={selected.project_name} onClose={() => setSelected(null)} size="xl">
            <div className="grid lg:grid-cols-2 gap-6">
              <div>
                {imgs.length > 0 ? (
                  <>
                    <div className="aspect-video rounded-xl overflow-hidden mb-2">
                      <img src={imgs[imgIdx]} alt="Evidence" className="w-full h-full object-cover" />
                    </div>
                    {imgs.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {imgs.map((img, i) => (
                          <button key={i} onClick={() => setImgIdx(i)}
                            className={`flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 transition-colors ${i === imgIdx ? 'border-forest-500' : 'border-transparent'}`}>
                            <img src={img} alt={`Thumb ${i}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="aspect-video bg-gray-100 rounded-xl flex items-center justify-center text-gray-300">
                    No images uploaded
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Badge status={selected.status} />
                  {selected.approved_at && (
                    <span className="text-xs text-gray-400">Approved {fmtDate(selected.approved_at)}</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  {[
                    ['Tree Species', selected.tree_species],
                    ['Trees Planted', selected.tree_count?.toLocaleString()],
                    ['Province', selected.province],
                    ['Municipality', selected.municipality],
                    ['Barangay', selected.barangay],
                    ['Planting Date', fmtDate(selected.planting_date)],
                    ['Submitted', fmtDate(selected.created_at)],
                    ['Images', `${imgs.length} photo(s)`],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-gray-50 rounded-xl p-3">
                      <p className="text-gray-400 text-xs">{label}</p>
                      <p className="font-semibold text-gray-900 mt-0.5">{val}</p>
                    </div>
                  ))}
                </div>

                {selected.notes && (
                  <div className="bg-blue-50 rounded-xl p-3 text-sm">
                    <p className="text-blue-500 font-medium text-xs mb-1">Your Notes</p>
                    <p className="text-blue-800">{selected.notes}</p>
                  </div>
                )}

                {selected.admin_remarks && (
                  <div className={`rounded-xl p-3 text-sm ${selected.status === 'rejected' ? 'bg-red-50' : 'bg-gray-50'}`}>
                    <p className={`font-medium text-xs mb-1 ${selected.status === 'rejected' ? 'text-red-500' : 'text-gray-500'}`}>Admin Remarks</p>
                    <p className={selected.status === 'rejected' ? 'text-red-800' : 'text-gray-700'}>{selected.admin_remarks}</p>
                  </div>
                )}
              </div>
            </div>
          </Modal>
        )
      })()}
    </div>
  )
}
