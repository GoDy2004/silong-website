import { useEffect, useState } from 'react'
import { Sprout, Settings, History, RefreshCw } from 'lucide-react'
import api from '../../utils/api'
import Pagination from '../../components/shared/Pagination'

const fmtDate = d => d ? new Date(d).toLocaleString('en-PH') : '—'

export default function AdminConversion() {
  const [settings, setSettings] = useState([])
  const [history, setHistory] = useState({ logs: [], total: 0, summary: {} })
  const [adLimits, setAdLimits] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [newRate, setNewRate] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState('rate')
  const LIMIT = 20

  const fetchAll = (p = 1) => {
    setLoading(true)
    Promise.all([
      api.get('/admin/conversion-settings'),
      api.get(`/admin/conversion-history?page=${p}&limit=${LIMIT}`),
      api.get('/admin/ad-limits'),
    ]).then(([s, h, al]) => {
      setSettings(s.data)
      setHistory(h.data)
      setAdLimits(al.data)
      if (s.data[0]) setNewRate(s.data[0].coins_per_sapling)
    }).finally(() => setLoading(false))
  }

  useEffect(() => { fetchAll(page) }, [page])

  const handleUpdateRate = async (e) => {
    e.preventDefault()
    if (!newRate || newRate < 1) return
    setSaving(true)
    try {
      await api.post('/admin/conversion-rate', { coins_per_sapling: parseInt(newRate), description: newDesc })
      fetchAll()
      setNewDesc('')
      alert('Conversion rate updated successfully!')
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update')
    } finally { setSaving(false) }
  }

  const handleAdLimitUpdate = async (limit) => {
    try {
      await api.put(`/admin/ad-limits/${limit.limit_id}`, { limit_value: limit.limit_value, is_active: limit.is_active })
      fetchAll()
    } catch (err) {
      alert('Failed to update limit')
    }
  }

  const current = settings[0]

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-gray-900">Conversion & Ad Settings</h1>
        <p className="text-gray-500 mt-1">Manage coin-to-sapling conversion rate and advertisement limits</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {[['rate', 'Conversion Rate', <Sprout size={15} />], ['history', 'History', <History size={15} />], ['ads', 'Ad Limits', <Settings size={15} />]].map(([val, label, icon]) => (
          <button key={val} onClick={() => setTab(val)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === val ? 'bg-forest-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {icon} {label}
          </button>
        ))}
      </div>

      {tab === 'rate' && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Current Rate */}
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Current Conversion Rate</h2>
            {current ? (
              <div className="space-y-4">
                <div className="bg-forest-50 border border-forest-200 rounded-2xl p-6 text-center">
                  <Sprout size={36} className="text-forest-600 mx-auto mb-2" />
                  <p className="text-4xl font-black text-forest-800">{current.coins_per_sapling?.toLocaleString()}</p>
                  <p className="text-forest-600 font-semibold mt-1">Coins = 1 Real Sapling</p>
                  {current.description && <p className="text-forest-500 text-sm mt-2">{current.description}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-gray-50 rounded-xl p-3 text-center">
                    <p className="text-gray-400 text-xs">Total Converted</p>
                    <p className="font-bold text-gray-900 text-xl">{parseInt(history.summary?.total_saplings || 0).toLocaleString()}</p>
                    <p className="text-xs text-gray-400">saplings</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-3 text-center">
                    <p className="text-gray-400 text-xs">Total Coins Used</p>
                    <p className="font-bold text-gray-900 text-xl">{parseInt(history.summary?.total_coins || 0).toLocaleString()}</p>
                    <p className="text-xs text-gray-400">coins</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-gray-400 text-sm">No conversion rate set yet.</p>
            )}
          </div>

          {/* Update Rate */}
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Update Conversion Rate</h2>
            <form onSubmit={handleUpdateRate} className="space-y-4">
              <div>
                <label className="label">Coins Required Per Sapling *</label>
                <input type="number" className="input" required min="1" value={newRate}
                  onChange={e => setNewRate(e.target.value)}
                  placeholder="e.g. 10000" />
                <p className="text-xs text-gray-400 mt-1">Current: {current?.coins_per_sapling?.toLocaleString() || '—'} coins/sapling</p>
              </div>
              <div>
                <label className="label">Reason / Notes</label>
                <input className="input" placeholder="e.g. Rate adjustment for Q2 campaign"
                  value={newDesc} onChange={e => setNewDesc(e.target.value)} />
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
                ⚠️ Changing the rate affects all future conversions. Existing sponsorships are not affected.
              </div>
              <button type="submit" disabled={saving} className="btn-primary w-full flex items-center justify-center gap-2">
                <RefreshCw size={16} /> {saving ? 'Updating...' : 'Update Conversion Rate'}
              </button>
            </form>
          </div>

          {/* Rate History */}
          <div className="card lg:col-span-2">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Rate Change History</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {['Rate (Coins/Sapling)', 'Description', 'Changed By', 'Date', 'Status'].map(h => (
                      <th key={h} className="table-header">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {settings.map(s => (
                    <tr key={s.setting_id} className="hover:bg-gray-50">
                      <td className="table-cell font-bold text-forest-700">{s.coins_per_sapling?.toLocaleString()}</td>
                      <td className="table-cell text-sm text-gray-500">{s.description || '—'}</td>
                      <td className="table-cell text-sm">{s.updated_by_name || 'System'}</td>
                      <td className="table-cell text-xs">{fmtDate(s.created_at)}</td>
                      <td className="table-cell">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {s.is_active ? 'Active' : 'Superseded'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="card overflow-hidden p-0">
          <div className="p-5 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-gray-900">Conversion Log</h2>
            <div className="text-sm text-gray-500">
              Total: <span className="font-bold text-forest-700">{parseInt(history.summary?.total_saplings || 0).toLocaleString()}</span> saplings from <span className="font-bold">{parseInt(history.summary?.total_coins || 0).toLocaleString()}</span> coins
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['Player', 'Coins Used', 'Saplings', 'Rate at Time', 'Date'].map(h => <th key={h} className="table-header">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr><td colSpan={5} className="text-center py-12 text-gray-400">Loading...</td></tr>
                ) : history.logs.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-12 text-gray-400">No conversions yet.</td></tr>
                ) : history.logs.map(log => (
                  <tr key={log.log_id} className="hover:bg-gray-50">
                    <td className="table-cell">
                      <p className="font-medium">{log.username}</p>
                      <p className="text-xs text-gray-400">{log.game_user_id}</p>
                    </td>
                    <td className="table-cell font-semibold text-earth-600">{log.coins_used?.toLocaleString()}</td>
                    <td className="table-cell font-bold text-forest-700">{log.saplings_converted}</td>
                    <td className="table-cell text-sm">{log.conversion_rate?.toLocaleString()}/sapling</td>
                    <td className="table-cell text-xs">{fmtDate(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-4 border-t border-gray-100">
            <Pagination page={page} total={history.total} limit={LIMIT} onPageChange={setPage} />
          </div>
        </div>
      )}

      {tab === 'ads' && (
        <div className="card max-w-2xl">
          <h2 className="font-display text-lg font-bold text-gray-900 mb-2">Advertisement Limits</h2>
          <p className="text-sm text-gray-500 mb-5">Configure anti-cheat limits for rewarded advertisements.</p>
          <div className="space-y-4">
            {adLimits.map(limit => (
              <div key={limit.limit_id} className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">{limit.limit_name}</p>
                  <p className="text-xs text-gray-400">{limit.limit_type.replace(/_/g, ' ')}</p>
                </div>
                <input type="number" min="1" className="input w-28 text-center font-bold"
                  defaultValue={limit.limit_value}
                  onBlur={e => handleAdLimitUpdate({ ...limit, limit_value: parseInt(e.target.value) })} />
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={limit.is_active}
                    onChange={e => handleAdLimitUpdate({ ...limit, is_active: e.target.checked })}
                    className="w-4 h-4 text-forest-600" />
                  Active
                </label>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-4">Changes are saved immediately when you click outside the input field.</p>
        </div>
      )}
    </div>
  )
}
