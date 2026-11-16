import { useEffect, useState } from 'react'
import { Users, Building2, CircleDollarSign, Trees, Leaf, Clock, CheckCircle, BarChart3, Coins, Sprout, Eye } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts'
import api from '../../utils/api'
import StatCard from '../../components/shared/StatCard'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [conversionRate, setConversionRate] = useState(null)
  const [convHistory, setConvHistory] = useState(null)
  const [adStats, setAdStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/admin/dashboard'),
      api.get('/admin/conversion-settings'),
      api.get('/admin/conversion-history?limit=5'),
      api.get('/admin/ad-statistics'),
    ]).then(([s, cs, ch, ads]) => {
      setStats(s.data)
      setConversionRate(cs.data[0])
      setConvHistory(ch.data)
      setAdStats(ads.data)
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>

  const cards = [
    { icon: <Users size={20} />, label: 'Total Players', value: stats?.totalPlayers?.toLocaleString(), color: 'blue' },
    { icon: <Building2 size={20} />, label: 'Active NGOs', value: stats?.totalNGOs?.toLocaleString(), color: 'purple' },
    { icon: <CircleDollarSign size={20} />, label: 'Total Revenue', value: fmtPHP(stats?.totalRevenue), color: 'forest' },
    { icon: <Eye size={20} />, label: 'Ads Today', value: adStats?.summary?.ads_today?.toLocaleString(), color: 'blue' },
    { icon: <Coins size={20} />, label: 'Coin Revenue', value: fmtPHP(stats?.coinRevenue), color: 'earth' },
    { icon: <Sprout size={20} />, label: 'Coins/Sapling', value: conversionRate ? conversionRate.coins_per_sapling?.toLocaleString() : '—', color: 'forest' },
    { icon: <Trees size={20} />, label: 'Saplings Sponsored', value: stats?.treesSponsored?.toLocaleString(), color: 'forest' },
    { icon: <CheckCircle size={20} />, label: 'Trees Planted', value: stats?.treesPlanted?.toLocaleString(), color: 'forest' },
    { icon: <Clock size={20} />, label: 'Pending Payments', value: stats?.pendingTransactions?.toLocaleString(), color: 'yellow' },
    { icon: <Clock size={20} />, label: 'Pending Reports', value: stats?.pendingReports?.toLocaleString(), color: 'yellow' },
    { icon: <BarChart3 size={20} />, label: 'Ad Violations', value: adStats?.summary?.violations_today?.toLocaleString(), color: 'red' },
    { icon: <CheckCircle size={20} />, label: 'Approved Reports', value: stats?.approvedReports?.toLocaleString(), color: 'forest' },
  ]

  const revenueChartData = [
    { name: 'Ads', value: stats?.adRevenue || 0 },
    { name: 'Coins', value: stats?.coinRevenue || 0 },
  ]

  const adDailyData = (adStats?.daily || []).map(d => ({
    date: d.date?.slice(5),
    ads: parseInt(d.count),
    violations: parseInt(d.violations)
  })).reverse()

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">SILONG platform overview</p>
      </div>

      {/* Conversion Rate Banner */}
      {conversionRate && (
        <div className="mb-6 bg-gradient-to-r from-forest-700 to-forest-600 rounded-2xl p-5 text-white flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 rounded-xl"><Sprout size={24} /></div>
            <div>
              <p className="text-forest-200 text-sm font-medium">Current Conversion Rate</p>
              <p className="text-2xl font-bold">{conversionRate.coins_per_sapling?.toLocaleString()} Coins = 1 Real Sapling</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-forest-200 text-sm">Total Converted</p>
            <p className="text-xl font-bold">{parseInt(convHistory?.summary?.total_saplings || 0).toLocaleString()} saplings</p>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-8">
        {cards.map(c => <StatCard key={c.label} {...c} />)}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Revenue Chart */}
        <div className="card">
          <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Revenue by Source</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `₱${v.toLocaleString()}`} />
                <Tooltip formatter={v => fmtPHP(v)} />
                <Bar dataKey="value" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ad Activity Chart */}
        {adDailyData.length > 0 && (
          <div className="card">
            <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Ad Activity (Last 7 Days)</h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={adDailyData}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="ads" stroke="#16a34a" strokeWidth={2} dot={false} name="Ads" />
                  <Line type="monotone" dataKey="violations" stroke="#ef4444" strokeWidth={2} dot={false} name="Violations" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Attention Items */}
        <div className="card">
          <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Items Needing Attention</h2>
          <div className="space-y-3">
            {[
              { label: 'Pending Payments', count: stats?.pendingTransactions, href: '/admin/payments' },
              { label: 'Pending Reports', count: stats?.pendingReports, href: '/admin/reports' },
              { label: 'Ad Violations Today', count: adStats?.summary?.violations_today, href: '/admin/ad-monitor', danger: true },
            ].map(item => (
              <a key={item.label} href={item.href}
                className={`flex items-center justify-between p-4 rounded-xl border transition-colors ${
                  item.count > 0
                    ? item.danger ? 'bg-red-50 border-red-200 hover:bg-red-100' : 'bg-yellow-50 border-yellow-200 hover:bg-yellow-100'
                    : 'bg-gray-50 border-gray-100'}`}>
                <span className="font-medium text-gray-900">{item.label}</span>
                <span className={`text-2xl font-bold ${item.count > 0 ? (item.danger ? 'text-red-700' : 'text-yellow-700') : 'text-gray-400'}`}>
                  {item.count ?? 0}
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Recent Conversions */}
        <div className="card">
          <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Recent Conversions</h2>
          {!convHistory?.logs?.length ? (
            <p className="text-gray-400 text-sm text-center py-6">No conversions yet</p>
          ) : (
            <div className="space-y-3">
              {convHistory.logs.map(log => (
                <div key={log.log_id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{log.username}</p>
                    <p className="text-xs text-gray-400">{new Date(log.created_at).toLocaleString('en-PH')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-forest-700 font-bold text-sm">{log.saplings_converted} sapling(s)</p>
                    <p className="text-xs text-gray-400">{log.coins_used?.toLocaleString()} coins</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
