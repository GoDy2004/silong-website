import { useEffect, useState } from 'react'
import { ScrollText } from 'lucide-react'
import api from '../../utils/api'
import Pagination from '../../components/shared/Pagination'

const actionColors = {
  LOGIN: 'bg-blue-50 text-blue-700',
  PAYMENT_APPROVED: 'bg-green-50 text-green-700',
  PAYMENT_REJECTED: 'bg-red-50 text-red-700',
  REPORT_APPROVED: 'bg-forest-50 text-forest-700',
  REPORT_REJECTED: 'bg-red-50 text-red-700',
  NGO_CREATED: 'bg-purple-50 text-purple-700',
  NGO_UPDATED: 'bg-blue-50 text-blue-700',
  NGO_STATUS_CHANGE: 'bg-yellow-50 text-yellow-700',
  PASSWORD_CHANGE: 'bg-gray-100 text-gray-700',
}

export default function AdminAuditLogs() {
  const [logs, setLogs] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const LIMIT = 50

  useEffect(() => {
    setLoading(true)
    api.get(`/admin/audit-logs?page=${page}&limit=${LIMIT}`)
      .then(r => { setLogs(r.data.logs); setTotal(r.data.total) })
      .finally(() => setLoading(false))
  }, [page])

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-gray-900">Audit Logs</h1>
        <p className="text-gray-500 mt-1">Track all actions performed on the platform</p>
      </div>

      <div className="card overflow-hidden p-0">
        {loading ? (
          <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-gray-400 gap-3">
            <ScrollText size={40} className="opacity-30" />
            <p>No audit logs yet</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Action', 'User', 'Details', 'IP Address', 'Timestamp'].map(h => (
                      <th key={h} className="table-header">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {logs.map(log => (
                    <tr key={log.log_id} className="hover:bg-gray-50">
                      <td className="table-cell">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${actionColors[log.action] || 'bg-gray-100 text-gray-600'}`}>
                          {log.action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="table-cell">
                        <p className="font-medium text-gray-900">{log.username || 'System'}</p>
                        {log.role && <p className="text-xs text-gray-400">{log.role}</p>}
                      </td>
                      <td className="table-cell text-xs text-gray-500 max-w-xs">
                        {log.details ? (
                          <pre className="whitespace-pre-wrap font-mono">{JSON.stringify(log.details, null, 1)}</pre>
                        ) : '—'}
                      </td>
                      <td className="table-cell text-xs text-gray-400 font-mono">{log.ip_address || '—'}</td>
                      <td className="table-cell text-xs text-gray-500">
                        {new Date(log.created_at).toLocaleString('en-PH')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="p-4 border-t border-gray-100">
              <Pagination page={page} total={total} limit={LIMIT} onPageChange={setPage} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
