import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderOpen, Trees, Clock, CheckCircle, FilePlus, ArrowRight } from 'lucide-react'
import api from '../../utils/api'
import StatCard from '../../components/shared/StatCard'

export default function NGODashboard() {
  const [stats, setStats] = useState(null)
  const [recentReports, setRecentReports] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/ngo/dashboard'),
      api.get('/ngo/reports?limit=5')
    ]).then(([s, r]) => {
      setStats(s.data)
      setRecentReports(r.data.slice(0, 5))
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>

  const cards = [
    { icon: <FolderOpen size={20} />, label: 'Total Projects', value: stats?.assignedProjects?.toLocaleString(), color: 'blue' },
    { icon: <Trees size={20} />, label: 'Trees Planted', value: stats?.treesPlanted?.toLocaleString(), color: 'forest' },
    { icon: <Clock size={20} />, label: 'Pending Reports', value: stats?.pendingReports?.toLocaleString(), color: 'yellow' },
    { icon: <CheckCircle size={20} />, label: 'Approved Reports', value: stats?.approvedReports?.toLocaleString(), color: 'forest' },
  ]

  const statusStyle = {
    pending: 'bg-yellow-100 text-yellow-800',
    approved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-gray-900">NGO Dashboard</h1>
        <p className="text-gray-500 mt-1">Overview of your planting activities</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map(c => <StatCard key={c.label} {...c} />)}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Quick Actions */}
        <div className="card">
          <h2 className="font-display text-lg font-bold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <Link to="/ngo/submit-report"
              className="flex items-center gap-4 p-4 bg-forest-50 hover:bg-forest-100 border border-forest-100 rounded-xl transition-colors group">
              <div className="p-2.5 bg-forest-600 rounded-xl text-white">
                <FilePlus size={20} />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-forest-900">Submit New Report</p>
                <p className="text-sm text-forest-600">Document your tree planting activities</p>
              </div>
              <ArrowRight size={16} className="text-forest-500 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link to="/ngo/reports"
              className="flex items-center gap-4 p-4 bg-gray-50 hover:bg-gray-100 border border-gray-100 rounded-xl transition-colors group">
              <div className="p-2.5 bg-gray-600 rounded-xl text-white">
                <FolderOpen size={20} />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-900">View All Reports</p>
                <p className="text-sm text-gray-500">Track the status of all submissions</p>
              </div>
              <ArrowRight size={16} className="text-gray-400 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>

        {/* Recent Reports */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-gray-900">Recent Reports</h2>
            <Link to="/ngo/reports" className="text-sm text-forest-600 hover:text-forest-700 font-medium">View all →</Link>
          </div>
          {recentReports.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <Trees size={32} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No reports submitted yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentReports.map(r => (
                <div key={r.report_id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{r.project_name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {r.tree_count?.toLocaleString()} {r.tree_species} · {r.province}
                    </p>
                  </div>
                  <span className={`ml-3 flex-shrink-0 inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${statusStyle[r.status]}`}>
                    {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
