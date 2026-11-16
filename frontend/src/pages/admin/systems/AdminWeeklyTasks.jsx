import { useEffect, useState } from 'react'
import { Plus, Edit, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'
import api from '../../../utils/api'
import Modal from '../../../components/shared/Modal'

const TASK_TYPES = [
  { value: 'collect_leaves', label: 'Collect Leaves' },
  { value: 'sell_leaves', label: 'Sell Leaves' },
  { value: 'water_trees', label: 'Water Trees' },
  { value: 'watch_ads', label: 'Watch Ads' },
  { value: 'sponsor_sapling', label: 'Sponsor Sapling' },
  { value: 'plant_trees', label: 'Plant Trees' },
  { value: 'earn_coins', label: 'Earn Coins' },
]

// Reward scale: a reward is judged against the coins that fund one real
// sapling. The old defaults of 20 coins made a whole week of tasks worth
// about 3% of a sapling, which was not worth opening the panel for. A full
// week now comes to roughly 2,900 coins.
//
// The live figure is conversion_settings.coins_per_sapling, which an admin
// can change on the Conversion page, so it is fetched rather than written
// in here. This is only the fallback for when that request fails.
const SAPLING_COINS_FALLBACK = 12000

// reward_points is intentionally absent: points were retired because they
// decided nothing. Ranks are a straight sapling ladder and the leaderboard
// never read them. The column still exists in the database and defaults to 0.
const defaultForm = { title: '', description: '', task_type: 'collect_leaves', target_amount: 100, reward_coins: 150, is_active: true }

export default function AdminWeeklyTasks() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(defaultForm)
  const [saving, setSaving] = useState(false)
  const [saplingCoins, setSaplingCoins] = useState(SAPLING_COINS_FALLBACK)

  const fetch = () => {
    setLoading(true)
    api.get('/admin/weekly-tasks').then(r => setTasks(r.data)).finally(() => setLoading(false))
  }
  useEffect(() => { fetch() }, [])

  // The sapling rate, read once from the same place the game and the public
  // portal read it, so this page cannot fall out of step with it.
  useEffect(() => {
    api.get('/conversion-rate')
      .then(r => { if (r.data?.coins_per_sapling) setSaplingCoins(Number(r.data.coins_per_sapling)) })
      .catch(() => {})
  }, [])

  /** "150 coins" means little on its own; this says what it is worth. */
  const shareOfSapling = (coins) => {
    const pct = (Number(coins || 0) / saplingCoins) * 100
    if (pct <= 0) return null
    return pct < 1 ? '<1% of a sapling' : `${pct.toFixed(1)}% of a sapling`
  }

  const openCreate = () => { setEditing(null); setForm(defaultForm); setShowForm(true) }
  const openEdit = (t) => { setEditing(t); setForm({ ...t }); setShowForm(true) }

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (editing) await api.put(`/admin/weekly-tasks/${editing.task_id}`, form)
      else await api.post('/admin/weekly-tasks', form)
      setShowForm(false); fetch()
    } catch (err) { alert(err.response?.data?.error || 'Failed') }
    finally { setSaving(false) }
  }

  const handleToggle = async (t) => {
    await api.put(`/admin/weekly-tasks/${t.task_id}`, { ...t, is_active: !t.is_active })
    fetch()
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">Weekly Tasks</h1>
          <p className="text-gray-500 mt-1">Tasks reset every week. Rewards are shown against the {saplingCoins.toLocaleString()} coins that fund one real sapling.</p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Task
        </button>
      </div>

      <div className="card overflow-hidden p-0">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Task', 'Type', 'Target', 'Coin Reward', 'Active', 'Actions'].map(h => (
                <th key={h} className="table-header">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={6} className="text-center py-12 text-gray-400">Loading...</td></tr>
            ) : tasks.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-12 text-gray-400">No tasks yet.</td></tr>
            ) : tasks.map(t => (
              <tr key={t.task_id} className={`hover:bg-gray-50 ${!t.is_active ? 'opacity-50' : ''}`}>
                <td className="table-cell">
                  <p className="font-medium text-gray-900">{t.title}</p>
                  {t.description && <p className="text-xs text-gray-400 line-clamp-1">{t.description}</p>}
                </td>
                <td className="table-cell">
                  <span className="text-xs bg-forest-50 text-forest-700 px-2 py-0.5 rounded-full font-medium">
                    {TASK_TYPES.find(tt => tt.value === t.task_type)?.label || t.task_type}
                  </span>
                </td>
                <td className="table-cell font-semibold">{t.target_amount.toLocaleString()}</td>
                <td className="table-cell">
                  <span className="text-earth-600 font-semibold">{t.reward_coins} coins</span>
                  {shareOfSapling(t.reward_coins) && (
                    <p className="text-xs text-gray-400">{shareOfSapling(t.reward_coins)}</p>
                  )}
                </td>
                <td className="table-cell">
                  <button onClick={() => handleToggle(t)} className="text-gray-400 hover:text-forest-600 transition-colors">
                    {t.is_active ? <ToggleRight size={22} className="text-forest-500" /> : <ToggleLeft size={22} />}
                  </button>
                </td>
                <td className="table-cell">
                  <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                    <Edit size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Task' : 'New Weekly Task'} onClose={() => setShowForm(false)} size="md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Task Title *</label>
              <input className="input" required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <input className="input" value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Task Type *</label>
                <select className="input" value={form.task_type} onChange={e => setForm({ ...form, task_type: e.target.value })}>
                  {TASK_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Target Amount *</label>
                <input type="number" className="input" required min="1" value={form.target_amount}
                  onChange={e => setForm({ ...form, target_amount: parseInt(e.target.value) })} />
              </div>
              <div>
                <label className="label">Coin Reward</label>
                <input type="number" className="input" min="0" value={form.reward_coins}
                  onChange={e => setForm({ ...form, reward_coins: parseInt(e.target.value) || 0 })} />
                <p className="text-xs text-gray-400 mt-1">
                  {shareOfSapling(form.reward_coins) || 'No coin reward'} &middot; {saplingCoins.toLocaleString()} coins = 1 sapling
                </p>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving...' : editing ? 'Save' : 'Create Task'}</button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}