import { useEffect, useState } from 'react'
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis } from 'recharts'
import { Sprout, Trees, Coins, Building2, CheckCircle } from 'lucide-react'
import api from '../../utils/api'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const fmt = n => Number(n || 0).toLocaleString()
const COLORS = ['#16a34a', '#d97c22', '#2563eb']

export default function TransparencyPage() {
  const [data, setData] = useState(null)
  const [convRate, setConvRate] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/public/transparency'),
      api.get('/conversion-rate'),
    ]).then(([t, c]) => {
      setData(t.data)
      setConvRate(c.data)
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex items-center justify-center py-32"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>

  const pieData = [
    { name: 'Advertisements', value: data?.adRevenue || 0 },
    { name: 'Coin Purchases', value: data?.coinRevenue || 0 },
    { name: 'Sponsorships', value: data?.sponsorshipRevenue || 0 },
  ].filter(d => d.value > 0)

  const impactStats = [
    { label: 'Saplings Sponsored', value: fmt(data?.treesSponsored), icon: <Sprout size={22} />, color: 'text-forest-600 bg-forest-50' },
    { label: 'Trees Planted & Verified', value: fmt(data?.treesPlanted), icon: <Trees size={22} />, color: 'text-forest-700 bg-forest-100' },
    { label: 'Participating NGOs', value: fmt(data?.partnerNGOs), icon: <Building2 size={22} />, color: 'text-purple-600 bg-purple-50' },
    { label: 'Completed Projects', value: fmt(data?.approvedReports), icon: <CheckCircle size={22} />, color: 'text-blue-600 bg-blue-50' },
  ]

  const revenueStats = [
    { label: 'Advertisement Revenue', value: fmtPHP(data?.adRevenue) },
    { label: 'Coin Purchase Revenue', value: fmtPHP(data?.coinRevenue) },
    { label: 'Total Revenue Raised', value: fmtPHP(data?.totalRevenue), bold: true },
    { label: 'Funds Allocated to NGOs', value: fmtPHP(data?.fundsAllocated) },
    // Total revenue and funds allocated are two different pots, and showing
    // them side by side left the reader to work out the difference. This is
    // what is actually left after the operating slice is held back and the
    // NGOs have been paid.
    { label: 'Funds Still Available', value: fmtPHP(data?.fundsRemaining), bold: true },
  ]

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="mb-10">
        <p className="text-forest-600 font-semibold text-sm uppercase tracking-wider mb-2">Full Transparency</p>
        <h1 className="font-display text-4xl font-bold text-gray-900 mb-3">Where Every Peso Goes</h1>
        <p className="text-gray-500 max-w-2xl">Every peso raised through SILONG is publicly tracked here. No hidden fees, no undisclosed allocations.</p>
      </div>

      {/* Conversion Rate Banner */}
      {convRate && (
        <div className="mb-8 bg-gradient-to-r from-forest-800 to-forest-600 rounded-2xl p-6 text-white">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-white/20 rounded-xl"><Sprout size={28} /></div>
              <div>
                <p className="text-forest-200 text-sm">Current Conversion Rate</p>
                <p className="text-3xl font-black">{convRate.coins_per_sapling?.toLocaleString()} Coins</p>
                <p className="text-forest-300">= 1 Real Sapling Planted</p>
              </div>
            </div>
            <div className="sm:ml-auto text-sm text-forest-200 space-y-1">
              <p>Players earn coins by playing the SILONG mobile game.</p>
              <p>Coins can also be purchased using GCash.</p>
              <p>Coins are converted to sponsor real saplings.</p>
            </div>
          </div>
        </div>
      )}

      {/* Environmental Impact */}
      <div className="mb-10">
        <h2 className="font-display text-2xl font-bold text-gray-900 mb-4">Environmental Impact</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {impactStats.map(s => (
            <div key={s.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <div className={`inline-flex p-3 rounded-xl mb-3 ${s.color}`}>{s.icon}</div>
              <p className="text-3xl font-bold text-gray-900">{s.value}</p>
              <p className="text-sm text-gray-500 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Revenue Stats */}
      <div className="mb-10">
        <h2 className="font-display text-2xl font-bold text-gray-900 mb-4">Revenue & Allocation</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {revenueStats.map(s => (
            <div key={s.label} className={`rounded-2xl border p-5 ${s.bold ? 'bg-forest-50 border-forest-200' : 'bg-white border-gray-100'}`}>
              <p className="text-sm font-medium text-gray-500 mb-1">{s.label}</p>
              <p className={`text-2xl font-bold ${s.bold ? 'text-forest-800' : 'text-gray-900'}`}>{s.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Charts */}
      {pieData.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="font-display text-xl font-bold text-gray-900 mb-6">Revenue Breakdown</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100}
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}>
                  {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={v => fmtPHP(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
