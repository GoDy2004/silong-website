import { useEffect, useState } from 'react'
import { Eye, Check, X, MapPin, Calendar, Trees } from 'lucide-react'
import api from '../../utils/api'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'
import Pagination from '../../components/shared/Pagination'

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

export default function AdminReports() {
  const [reports, setReports] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [processing, setProcessing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [imgIdx, setImgIdx] = useState(0)
  const LIMIT = 20

  const fetchReports = () => {
    setLoading(true)
    api.get(`/admin/reports?status=${statusFilter}&page=${page}&limit=${LIMIT}`)
      .then(r => { setReports(r.data.reports); setTotal(r.data.total) })
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchReports() }, [page, statusFilter])

  const handleVerify = async (action) => {
    setProcessing(true)
    try {
      await api.patch(`/admin/reports/${selected.report_id}/verify`, { action, admin_remarks: remarks })
      setSelected(null); setRemarks('')
      fetchReports()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to process')
    } finally { setProcessing(false) }
  }

  const getImages = (r) => {
    try { return typeof r.images === 'string' ? JSON.parse(r.images || '[]') : (r.images || []) }
    catch { return [] }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-gray-900">Planting Reports</h1>
        <p className="text-gray-500 mt-1">Review and verify NGO tree planting reports</p>
      </div>

      <div className="card mb-6 flex gap-3">
        <select className="input w-48" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }}>
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['Project', 'NGO', 'Species / Count', 'Location', 'Date', 'Status', 'Actions'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400">Loading...</td></tr>
              ) : reports.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400">No reports found</td></tr>
              ) : reports.map(r => (
                <tr key={r.report_id} className="hover:bg-gray-50">
                  <td className="table-cell font-medium text-gray-900">{r.project_name}</td>
                  <td className="table-cell text-sm">{r.ngo_name}</td>
                  <td className="table-cell">
                    <p className="text-forest-700 font-medium">{r.tree_count?.toLocaleString()} trees</p>
                    <p className="text-xs text-gray-400">{r.tree_species}</p>
                  </td>
                  <td className="table-cell text-xs">
                    {r.barangay}, {r.municipality}, {r.province}
                  </td>
                  <td className="table-cell text-xs">{fmtDate(r.planting_date)}</td>
                  <td className="table-cell"><Badge status={r.status} /></td>
                  <td className="table-cell">
                    <div className="flex items-center gap-2">
                      <button onClick={() => { setSelected(r); setImgIdx(0); setRemarks('') }}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                        <Eye size={15} />
                      </button>
                      {r.status === 'pending' && (
                        <>
                          <button onClick={() => { setSelected(r); setImgIdx(0); setRemarks('') }}
                            className="p-1.5 rounded-lg hover:bg-green-50 text-green-600">
                            <Check size={15} />
                          </button>
                          <button onClick={() => { setSelected(r); setImgIdx(0); setRemarks('') }}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600">
                            <X size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && <div className="p-4 border-t border-gray-100">
          <Pagination page={page} total={total} limit={LIMIT} onPageChange={setPage} />
        </div>}
      </div>

      {selected && (() => {
        const imgs = getImages(selected)
        return (
          <Modal title="Report Details" onClose={() => { setSelected(null); setRemarks('') }} size="xl">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Images */}
              <div>
                {imgs.length > 0 ? (
                  <>
                    <div className="rounded-xl overflow-hidden aspect-video mb-2">
                      <img src={imgs[imgIdx]} alt="Evidence" className="w-full h-full object-cover" />
                    </div>
                    {imgs.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto">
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
                  <div className="aspect-video bg-gray-100 rounded-xl flex items-center justify-center text-gray-400">
                    No images submitted
                  </div>
                )}
              </div>

              {/* Details */}
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-gray-400">{selected.ngo_name}</p>
                  <h3 className="font-display text-xl font-bold text-gray-900">{selected.project_name}</h3>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {[
                    ['Tree Species', selected.tree_species],
                    ['Trees Planted', selected.tree_count?.toLocaleString()],
                    ['Province', selected.province],
                    ['Municipality', selected.municipality],
                    ['Barangay', selected.barangay],
                    ['Planting Date', fmtDate(selected.planting_date)],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-gray-50 rounded-lg p-3">
                      <p className="text-gray-500 text-xs">{label}</p>
                      <p className="font-semibold text-gray-900 mt-0.5">{val}</p>
                    </div>
                  ))}
                </div>
                {selected.notes && (
                  <div className="bg-blue-50 rounded-lg p-3 text-sm">
                    <p className="text-blue-600 font-medium text-xs mb-1">NGO Notes</p>
                    <p className="text-blue-800">{selected.notes}</p>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">Status:</span>
                  <Badge status={selected.status} />
                </div>
                {selected.admin_remarks && (
                  <div className="bg-gray-50 rounded-lg p-3 text-sm">
                    <p className="text-gray-500 font-medium text-xs mb-1">Admin Remarks</p>
                    <p className="text-gray-700">{selected.admin_remarks}</p>
                  </div>
                )}

                {selected.status === 'pending' && (
                  <div className="border-t border-gray-100 pt-4">
                    <label className="label">Remarks (optional)</label>
                    <textarea className="input mb-3" rows={2} placeholder="Add remarks..."
                      value={remarks} onChange={e => setRemarks(e.target.value)} />
                    <div className="flex gap-3">
                      <button onClick={() => handleVerify('approved')} disabled={processing}
                        className="flex-1 btn-primary flex items-center justify-center gap-1">
                        <Check size={15} /> Approve
                      </button>
                      <button onClick={() => handleVerify('rejected')} disabled={processing}
                        className="flex-1 btn-danger flex items-center justify-center gap-1">
                        <X size={15} /> Reject
                      </button>
                    </div>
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
