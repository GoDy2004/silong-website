import { useEffect, useState } from 'react'
import { Search, Check, X, Eye } from 'lucide-react'
import api from '../../utils/api'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'
import Pagination from '../../components/shared/Pagination'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const fmtDate = d => d ? new Date(d).toLocaleString('en-PH') : '—'

export default function AdminPayments() {
  const [payments, setPayments] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [action, setAction] = useState('')
  const [notes, setNotes] = useState('')
  const [processing, setProcessing] = useState(false)
  const [loading, setLoading] = useState(true)
  const LIMIT = 20

  const fetchPayments = () => {
    setLoading(true)
    api.get(`/admin/payments?status=${statusFilter}&page=${page}&limit=${LIMIT}`)
      .then(r => { setPayments(r.data.payments); setTotal(r.data.total) })
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchPayments() }, [page, statusFilter])

  const handleVerify = async () => {
    setProcessing(true)
    try {
      await api.patch(`/admin/payments/${selected.purchase_id}/verify`, { action, admin_notes: notes })
      setSelected(null); setNotes(''); setAction('')
      fetchPayments()
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to process payment')
    } finally {
      setProcessing(false)
    }
  }

  const filtered = payments.filter(p =>
    !search || [p.player_name, p.game_user_id, p.gcash_reference_number].some(f => f?.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-gray-900">Payment Verification</h1>
        <p className="text-gray-500 mt-1">Review and verify GCash coin purchase requests</p>
      </div>

      {/* Filters */}
      <div className="card mb-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input pl-9" placeholder="Search player, reference number..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="input sm:w-48" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }}>
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['Player', 'Package', 'Amount', 'GCash Ref', 'Submitted', 'Status', 'Actions'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400">No payments found</td></tr>
              ) : filtered.map(p => (
                <tr key={p.purchase_id} className="hover:bg-gray-50">
                  <td className="table-cell">
                    <p className="font-medium text-gray-900">{p.player_name}</p>
                    <p className="text-xs text-gray-400">{p.game_user_id}</p>
                  </td>
                  <td className="table-cell">
                    <p>{p.package_name}</p>
                    <p className="text-xs text-forest-600">{p.coin_amount?.toLocaleString()} coins</p>
                  </td>
                  <td className="table-cell font-semibold">{fmtPHP(p.amount_paid)}</td>
                  <td className="table-cell font-mono text-xs">{p.gcash_reference_number}</td>
                  <td className="table-cell text-xs">{fmtDate(p.submitted_at)}</td>
                  <td className="table-cell"><Badge status={p.status} /></td>
                  <td className="table-cell">
                    <div className="flex items-center gap-2">
                      <button onClick={() => { setSelected(p); setAction('') }}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="View">
                        <Eye size={16} />
                      </button>
                      {p.status === 'pending' && (
                        <>
                          <button onClick={() => { setSelected(p); setAction('approved') }}
                            className="p-1.5 rounded-lg hover:bg-green-50 text-green-600" title="Approve">
                            <Check size={16} />
                          </button>
                          <button onClick={() => { setSelected(p); setAction('rejected') }}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600" title="Reject">
                            <X size={16} />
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

      {/* Detail / Verify Modal */}
      {selected && (
        <Modal title="Payment Details" onClose={() => { setSelected(null); setAction(''); setNotes('') }} size="md">
          <div className="space-y-3 text-sm mb-5">
            {[
              ['Player', selected.player_name],
              ['Game User ID', selected.game_user_id],
              ['Coin Package', `${selected.package_name} (${selected.coin_amount?.toLocaleString()} coins)`],
              ['Amount Paid', fmtPHP(selected.amount_paid)],
              ['GCash Reference', selected.gcash_reference_number],
              ['Submitted At', fmtDate(selected.submitted_at)],
              ['Status', null],
            ].map(([label, val]) => (
              <div key={label} className="flex gap-3">
                <span className="text-gray-500 w-36 flex-shrink-0">{label}</span>
                {val === null ? <Badge status={selected.status} /> : <span className="font-medium text-gray-900">{val}</span>}
              </div>
            ))}
            {selected.admin_notes && (
              <div className="flex gap-3">
                <span className="text-gray-500 w-36 flex-shrink-0">Admin Notes</span>
                <span className="text-gray-700">{selected.admin_notes}</span>
              </div>
            )}
          </div>

          {selected.status === 'pending' && (
            <div className="border-t border-gray-100 pt-4">
              <label className="label">Admin Notes (optional)</label>
              <textarea className="input mb-4" rows={3} placeholder="Add notes for your records..."
                value={notes} onChange={e => setNotes(e.target.value)} />

              <div className="flex gap-3">
                <button onClick={() => { setAction('approved'); handleVerify() }} disabled={processing}
                  className="flex-1 flex items-center justify-center gap-2 bg-forest-600 hover:bg-forest-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors disabled:opacity-50">
                  <Check size={16} /> {processing && action === 'approved' ? 'Processing...' : 'Approve'}
                </button>
                <button onClick={() => { setAction('rejected'); handleVerify() }} disabled={processing}
                  className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors disabled:opacity-50">
                  <X size={16} /> {processing && action === 'rejected' ? 'Processing...' : 'Reject'}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
