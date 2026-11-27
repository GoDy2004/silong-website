import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderOpen, Trees, Clock, CheckCircle, FilePlus, ArrowRight, Sprout, Check } from 'lucide-react'
import api from '../../utils/api'
import StatCard from '../../components/shared/StatCard'

const fmtPHP = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export default function NGODashboard() {
  const [stats, setStats] = useState(null)
  const [recentReports, setRecentReports] = useState([])
  const [projects, setProjects] = useState([])
  const [newCount, setNewCount] = useState(0)
  const [acking, setAcking] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProjects = () =>
    api.get('/ngo/projects').then(p => {
      setProjects(p.data.projects)
      setNewCount(p.data.new_count)
    })

  useEffect(() => {
    Promise.all([
      api.get('/ngo/dashboard'),
      api.get('/ngo/reports?limit=5'),
      loadProjects()
    ]).then(([s, r]) => {
      setStats(s.data)
      setRecentReports(r.data.slice(0, 5))
    }).finally(() => setLoading(false))
  }, [])

  // Acknowledging is what makes a project stop being new. The list is
  // reloaded rather than patched in place, so what the panel shows is always
  // what the server holds.
  const acknowledge = async (id) => {
    setAcking(id)
    try { await api.patch(`/ngo/projects/${id}/acknowledge`); await loadProjects() }
    catch (err) { alert(err.response?.data?.error || 'Could not acknowledge this project') }
    finally { setAcking(null) }
  }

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

      {/* Funded projects. An allocation from the administrator is the project:
          the money, the date and what the planting is for. Unacknowledged ones
          come first from the server and are highlighted here. */}
      <div className="card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-gray-900">Funded Projects</h2>
            {newCount > 0 && (
              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-forest-600 text-white">
                {newCount} new
              </span>
            )}
          </div>
          {projects.length > 0 && (
            <span className="text-sm text-gray-400">{projects.length} total</span>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <Sprout size={32} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm">No funds have been allocated to your organisation yet</p>
            <p className="text-xs mt-1">A project will appear here once an administrator allocates funds</p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects.map(p => (
              <div key={p.allocation_id}
                className={`flex flex-wrap items-start gap-3 p-4 rounded-xl border ${
                  p.is_new
                    ? 'bg-forest-50 border-forest-200'
                    : 'bg-gray-50 border-gray-100'
                }`}>
                <div className={`p-2.5 rounded-xl text-white flex-shrink-0 ${p.is_new ? 'bg-forest-600' : 'bg-gray-400'}`}>
                  <Sprout size={20} />
                </div>

                <div className="flex-1 min-w-[12rem]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`font-semibold ${p.is_new ? 'text-forest-900' : 'text-gray-900'}`}>
                      {fmtPHP(p.amount)} allocated
                    </p>
                    {p.is_new && (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-forest-600 text-white">
                        Ready to plant
                      </span>
                    )}
                  </div>

                  {p.trees_funded !== null && (
                    <p className={`text-sm mt-0.5 ${p.is_new ? 'text-forest-700' : 'text-gray-500'}`}>
                      Funds {p.trees_funded.toLocaleString()} {p.trees_funded === 1 ? 'sapling' : 'saplings'}
                      {p.sapling_cost_php ? ` at ${fmtPHP(p.sapling_cost_php)} each` : ''}
                    </p>
                  )}

                  {p.description && (
                    <p className="text-sm text-gray-600 mt-1.5">{p.description}</p>
                  )}

                  <p className="text-xs text-gray-400 mt-1.5">
                    Allocated {fmtDate(p.allocation_date)}
                    {p.allocated_by ? ` by ${p.allocated_by}` : ''}
                    {!p.is_new && p.acknowledged_at ? ` · acknowledged ${fmtDate(p.acknowledged_at)}` : ''}
                  </p>
                </div>

                {p.is_new ? (
                  <div className="flex flex-col items-stretch gap-2">
                    <button onClick={() => acknowledge(p.allocation_id)} disabled={acking === p.allocation_id}
                      className="btn-primary text-sm whitespace-nowrap disabled:opacity-60">
                      {acking === p.allocation_id ? 'Saving…' : 'Acknowledge'}
                    </button>
                    <Link to="/ngo/submit-report"
                      className="btn-secondary text-sm whitespace-nowrap text-center">
                      Submit report
                    </Link>
                  </div>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-gray-400 whitespace-nowrap">
                    <Check size={14} /> Acknowledged
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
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
