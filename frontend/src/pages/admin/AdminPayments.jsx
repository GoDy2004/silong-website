import { useEffect, useState } from 'react'
import { Search, Check, X, Eye, AlertTriangle, ShieldCheck, Receipt } from 'lucide-react'
import api from '../../utils/api'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'
import Pagination from '../../components/shared/Pagination'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const fmtDate = d => d ? new Date(d).toLocaleString('en-PH') : '—'
const digits = s => String(s || '').replace(/\D/g, '')

// Things an admin should look at before approving.
const checks = (p) => {
  const flags = []
  if (!p.receipt_id) return { flags }
  if (!p.ocr_reference) flags.push('OCR could not read a reference from the receipt — compare it by eye')
  else if (digits(p.ocr_reference) !== digits(p.gcash_reference_number)) flags.push('Player changed the reference that OCR read')
  if (p.ocr_amount != null && Number(p.ocr_amount) !== Number(p.amount_paid)) flags.push(`Receipt shows ${fmtPHP(p.ocr_amount)}, player entered ${fmtPHP(p.amount_paid)}`)
  if (p.package_price != null && Number(p.amount_paid) < Number(p.package_price)) flags.push(`Amount paid is below the ${fmtPHP(p.package_price)} package price`)
  return { flags }
}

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

  // The receipt image is behind admin auth, so it is fetched with the token
  // and shown from a blob URL rather than linked directly.
  const [receiptUrl, setReceiptUrl] = useState(null)
  const [receiptError, setReceiptError] = useState('')
  useEffect(() => {
    setReceiptUrl(null); setReceiptError('')
    if (!selected?.receipt_id) return
    let url
    api.get(`/admin/receipts/${selected.receipt_id}/image`, { responseType: 'blob' })
      .then(r => { url = URL.createObjectURL(r.data); setReceiptUrl(url) })
      .catch(err => setReceiptError(err.response?.status === 410 ? 'Image no longer on the server' : 'Could not load receipt'))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [selected?.receipt_id])

  // Takes the action as an argument: reading it from state straight after
  // setAction() sent the previous (often empty) value, so Approve/Reject in
  // the details modal was refused with "Action must be approved or rejected".
  const handleVerify = async (chosen = action) => {
    setAction(chosen)
    setProcessing(true)
    try {
      await api.patch(`/admin/payments/${selected.purchase_id}/verify`, { action: chosen, admin_notes: notes })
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
                  <td className="table-cell font-mono text-xs">
                    {p.gcash_reference_number}
                    {checks(p).flags.length > 0
                      ? <span title={checks(p).flags.join('\n')} className="ml-1 inline-flex align-middle text-amber-500"><AlertTriangle size={13} /></span>
                      : p.receipt_id && <span title="Matches the receipt" className="ml-1 inline-flex align-middle text-forest-500"><ShieldCheck size={13} /></span>}
                  </td>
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
        <Modal title="Payment Details" onClose={() => { setSelected(null); setAction(''); setNotes('') }} size="lg">
          <div className="grid sm:grid-cols-2 gap-5 mb-5">
          <div className="space-y-3 text-sm">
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

            {/* What OCR read from the receipt, against what was submitted */}
            {selected.receipt_id && (
              <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Read from receipt (OCR)</p>
                <p><span className="text-gray-500">Reference:</span> <span className="font-mono">{selected.ocr_reference || '— not readable —'}</span></p>
                <p><span className="text-gray-500">Amount:</span> {selected.ocr_amount != null ? fmtPHP(selected.ocr_amount) : '— not readable —'}</p>
                {checks(selected).flags.length > 0 ? (
                  <ul className="pt-1 space-y-1">
                    {checks(selected).flags.map(f => (
                      <li key={f} className="flex gap-1.5 text-amber-700 text-xs"><AlertTriangle size={14} className="flex-shrink-0" />{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex gap-1.5 text-forest-700 text-xs pt-1"><ShieldCheck size={14} />Reference and amount match the receipt</p>
                )}
              </div>
            )}
          </div>

          <div>
            {!selected.receipt_id ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 text-gray-400 text-sm">
                <Receipt size={28} className="mb-2" />No receipt uploaded<span className="text-xs">(submitted before receipts were required)</span>
              </div>
            ) : receiptUrl ? (
              <a href={receiptUrl} target="_blank" rel="noreferrer" title="Open full size">
                <img src={receiptUrl} alt="GCash receipt" className="w-full max-h-[460px] object-contain rounded-lg border border-gray-200 bg-gray-50" />
              </a>
            ) : (
              <div className="h-full min-h-[200px] flex items-center justify-center rounded-lg bg-gray-50 text-gray-400 text-sm">
                {receiptError || 'Loading receipt...'}
              </div>
            )}
          </div>
          </div>

          {selected.status === 'pending' && (
            <div className="border-t border-gray-100 pt-4">
              <label className="label">Admin Notes (optional)</label>
              <textarea className="input mb-4" rows={3} placeholder="Add notes for your records..."
                value={notes} onChange={e => setNotes(e.target.value)} />

              <div className="flex gap-3">
                <button onClick={() => handleVerify('approved')} disabled={processing}
                  className="flex-1 flex items-center justify-center gap-2 bg-forest-600 hover:bg-forest-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors disabled:opacity-50">
                  <Check size={16} /> {processing && action === 'approved' ? 'Processing...' : 'Approve'}
                </button>
                <button onClick={() => handleVerify('rejected')} disabled={processing}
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
