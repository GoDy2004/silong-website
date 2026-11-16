import { useEffect, useState } from 'react'
import { AlertTriangle, Eye, TrendingUp, Shield } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts'
import api from '../../utils/api'
import Pagination from '../../components/shared/Pagination'

const fmtDate = d => d ? new Date(d).toLocaleString('en-PH') : '—'

export default function AdminAdMonitor() {
  const [stats, setStats] = useState(null)
  const [violations, setViolations] = useState({ violations: [], total: 0 })
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const LIMIT = 50

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get('/admin/ad-statistics'),
      api.get(`/admin/ad-violations?page=${page}&limit=${LIMIT}`)
    ]).then(([s, v]) => {
      setStats(s.data)
      setViolations(v.data)
    }).finally(() => setLoading(false))
  }, [page])

  const hourlyData = Array.from({ length: 24 }, (_, i) => {
    const found = stats?.hourly?.find(h => h.hour === i)
    return { hour: `${i}:00`, count: found ? parseInt(found.count) : 0 }
  })

  const dailyData = (stats?.daily || []).map(d => ({
    date: d.date?.slice(5),
    ads: parseInt(d.count),
    violations: parseInt(d.violations)
  })).reverse()

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-bold text-gray-900">Ad Monitor</h1>
        <p className="text-gray-500 mt-1">Track advertisement activity and detect anti-cheat violations</p>
      </div>

      {/* Summary Cards */}
      {stats && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total Ads Watched', value: stats.summary.total_ads?.toLocaleString(), icon: <Eye size={20} />, color: 'bg-blue-50 text-blue-600' },
            { label: 'Ads Today', value: stats.summary.ads_today?.toLocaleString(), icon: <TrendingUp size={20} />, color: 'bg-forest-50 text-forest-600' },
            { label: 'Total Violations', value: stats.summary.total_violations?.toLocaleString(), icon: <AlertTriangle size={20} />, color: 'bg-red-50 text-red-600' },
            { label: 'Violations Today', value: stats.summary.violations_today?.toLocaleString(), icon: <Shield size={20} />, color: 'bg-yellow-50 text-yellow-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-center gap-4">
              <div className={`p-3 rounded-xl ${s.color}`}>{s.icon}</div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wide">{s.label}</p>
                <p className="text-2xl font-bold text-gray-900">{s.value ?? 0}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {['overview', 'per-player', 'violations'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${tab === t ? 'bg-forest-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {t.replace('-', ' ')}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Hourly Chart */}
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Hourly Ad Watches (Today)</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyData}>
                  <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={3} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#16a34a" radius={[4, 4, 0, 0]} name="Ads" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Daily Chart */}
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Daily Activity (Last 7 Days)</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyData}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="ads" stroke="#16a34a" strokeWidth={2} name="Ads Watched" />
                  <Line type="monotone" dataKey="violations" stroke="#ef4444" strokeWidth={2} name="Violations" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'per-player' && (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['Player', 'Total Ads', 'Today', 'Cooldown Violations', 'Rate Violations', 'Last Ad'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr><td colSpan={6} className="text-center py-12 text-gray-400">Loading...</td></tr>
                ) : (stats?.per_player || []).map(p => (
                  <tr key={p.player_id} className={`hover:bg-gray-50 ${(p.cooldown_violations > 0 || p.rate_violations > 0) ? 'bg-red-50/30' : ''}`}>
                    <td className="table-cell">
                      <p className="font-medium text-gray-900">{p.username}</p>
                      <p className="text-xs text-gray-400">{p.game_user_id}</p>
                    </td>
                    <td className="table-cell font-semibold">{p.total_ads}</td>
                    <td className="table-cell">{p.ads_today}</td>
                    <td className="table-cell">
                      {p.cooldown_violations > 0
                        ? <span className="text-red-600 font-semibold">{p.cooldown_violations}</span>
                        : <span className="text-gray-400">0</span>}
                    </td>
                    <td className="table-cell">
                      {p.rate_violations > 0
                        ? <span className="text-red-600 font-semibold">{p.rate_violations}</span>
                        : <span className="text-gray-400">0</span>}
                    </td>
                    <td className="table-cell text-xs">{fmtDate(p.last_ad_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'violations' && (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['Player', 'Violation Type', 'Timestamp', 'IP'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {violations.violations.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-12 text-gray-400">No violations recorded.</td></tr>
                ) : violations.violations.map(v => (
                  <tr key={v.ad_log_id} className="hover:bg-red-50/20">
                    <td className="table-cell">
                      <p className="font-medium">{v.username}</p>
                      <p className="text-xs text-gray-400">{v.game_user_id}</p>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-1 flex-wrap">
                        {v.cooldown_violation ? <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full font-medium">Cooldown</span> : null}
                        {v.rate_limit_violation ? <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-medium">Rate Limit</span> : null}
                      </div>
                    </td>
                    <td className="table-cell text-xs">{fmtDate(v.watched_at)}</td>
                    <td className="table-cell text-xs font-mono">{v.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-4 border-t border-gray-100">
            <Pagination page={page} total={violations.total} limit={LIMIT} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  )
}
