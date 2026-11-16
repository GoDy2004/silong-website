import { useEffect, useState } from 'react'
import { Plus, Edit, Trophy, ToggleLeft, ToggleRight, Info } from 'lucide-react'
import api from '../../../utils/api'
import Modal from '../../../components/shared/Modal'

// There is one kind of thing here: an achievement. A "badge" is its
// artwork — the `icon` column — not a separate record. The badges table
// was folded into achievements (week3_badges_into_achievements.sql)
// because in the whole life of the project it had never awarded a single
// row to a single player.
//
// The last three condition types below used to exist only for badges.
// achievements.condition_type was widened to accept them.
const CONDITIONS = [
  { value: 'sponsor_saplings', label: 'Saplings Sponsored' },
  { value: 'collect_leaves', label: 'Leaves Collected' },
  { value: 'sell_leaves', label: 'Leaves Sold' },
  { value: 'water_trees', label: 'Trees Watered' },
  { value: 'earn_coins', label: 'Coins Earned' },
  { value: 'watch_ads', label: 'Ads Watched' },
  { value: 'login_days', label: 'Login Streak (days)' },
  { value: 'complete_tasks', label: 'Tasks Completed' },
  { value: 'sponsor_coins', label: 'Coins Spent on Sponsorships' },
  { value: 'achievement_count', label: 'Achievements Unlocked' },
  { value: 'rank_reached', label: 'Rank Level Reached' },
  { value: 'manual', label: 'Awarded by an administrator' },
]

const CATEGORIES = ['planting', 'collection', 'sponsorship', 'social', 'milestone']

// A reward only means something measured against the coins that fund one
// real sapling. The live figure is conversion_settings.coins_per_sapling,
// which an admin can change on the Conversion page, so it is fetched
// rather than written in here. This is only the fallback for when that
// request fails.
const SAPLING_COINS_FALLBACK = 12000

// reward_points is intentionally absent: points were retired because they
// decided nothing. The column still exists and defaults to 0.
const EMPTY = {
  title: '', description: '', category: 'milestone', icon: 'trophy',
  condition_type: 'sponsor_saplings', condition_value: 1,
  reward_coins: 50, is_active: 1,
}

/** Falls back to the stored value so an unknown type reads as itself
 *  rather than "undefined". */
const labelFor = (value) => CONDITIONS.find(c => c.value === value)?.label || value || '—'

export default function AdminAchievements() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [saplingCoins, setSaplingCoins] = useState(SAPLING_COINS_FALLBACK)

  const fetchAll = () => {
    setLoading(true)
    api.get('/admin/achievements')
      .then(r => setItems(r.data))
      .finally(() => setLoading(false))
  }
  useEffect(() => { fetchAll() }, [])

  // The sapling rate, read once from the same place the game and the public
  // portal read it, so this page cannot fall out of step with it.
  useEffect(() => {
    api.get('/conversion-rate')
      .then(r => { if (r.data?.coins_per_sapling) setSaplingCoins(Number(r.data.coins_per_sapling)) })
      .catch(() => {})
  }, [])

  const shareOfSapling = (coins) => {
    const pct = (Number(coins || 0) / saplingCoins) * 100
    if (pct <= 0) return null
    return pct < 1 ? '<1% of a sapling' : `${pct.toFixed(1)}% of a sapling`
  }

  // Previously "Add" reused whatever was last edited, so it posted the old
  // row's id and fields as a brand-new item.
  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (a) => { setEditing(a); setForm({ ...a }); setShowForm(true) }

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (editing) await api.put(`/admin/achievements/${editing.achievement_id}`, form)
      else await api.post('/admin/achievements', form)
      setShowForm(false); fetchAll()
    } catch (err) { alert(err.response?.data?.error || 'Failed') }
    finally { setSaving(false) }
  }

  /** Hiding an achievement takes it out of the game's collection screen. */
  const toggle = async (a) => {
    await api.put(`/admin/achievements/${a.achievement_id}`, { ...a, is_active: a.is_active ? 0 : 1 })
    fetchAll()
  }

  const visible = items.filter(i => i.is_active).length
  const isManual = form.condition_type === 'manual'

  return (
    <div>
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">Achievements</h1>
          <p className="text-gray-500 mt-1">
            One collection, exactly as players see it in the game.
            {!loading && ` ${visible} showing of ${items.length}.`}
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2 shrink-0">
          <Plus size={16} /> New Achievement
        </button>
      </div>

      <div className="flex items-start gap-2 mb-5 px-4 py-3 rounded-lg bg-gray-50 text-gray-600 text-sm">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p>
          Each achievement&apos;s <strong>badge</strong> is the medallion image shown on its tile.
          The game matches tiles to achievements <strong>by name</strong>, so a title here must
          match a button named <code className="text-xs">&lt;title-in-lowercase-with-dashes&gt;_button</code> in
          Achievement-Badges.tscn, or the tile stays dark.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map(a => (
            <div key={a.achievement_id} className={`card relative ${!a.is_active ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2.5 bg-forest-50 rounded-xl"><Trophy size={20} className="text-forest-600" /></div>
                  <span className="text-[10px] uppercase tracking-wide bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                    {a.category}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => toggle(a)}
                    title={a.is_active ? 'Showing in the game — click to hide' : 'Hidden — click to show'}
                    className="p-1 rounded hover:bg-gray-100 text-gray-400">
                    {a.is_active ? <ToggleRight size={20} className="text-forest-500" /> : <ToggleLeft size={20} />}
                  </button>
                  <button onClick={() => openEdit(a)} className="p-1 rounded hover:bg-gray-100 text-gray-400">
                    <Edit size={14} />
                  </button>
                </div>
              </div>

              <h3 className="font-bold text-gray-900 mb-1">{a.title}</h3>
              <p className="text-sm text-gray-500 mb-3">{a.description}</p>

              <div className="flex items-center justify-between text-xs gap-2">
                <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                  {a.condition_type === 'manual'
                    ? 'Awarded by hand'
                    : `${labelFor(a.condition_type)}: ${Number(a.condition_value || 0).toLocaleString()}`}
                </span>
                {a.reward_coins > 0 ? (
                  <span className="text-forest-600 font-semibold shrink-0">{a.reward_coins} coins</span>
                ) : (
                  <span className="text-amber-600 font-semibold shrink-0"
                    title="With no coin reward there is nothing for the player to claim.">
                    no reward
                  </span>
                )}
              </div>

              {!a.is_active && (
                <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wide bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded">
                  Hidden
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title={editing ? 'Edit Achievement' : 'New Achievement'} onClose={() => setShowForm(false)} size="md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Title *</label>
              <input className="input" required value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })} />
              {form.title && (
                <p className="text-xs text-gray-400 mt-1">
                  Scene button must be named{' '}
                  <code className="text-xs">
                    {form.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}_button
                  </code>
                </p>
              )}
            </div>

            <div>
              <label className="label">Description *</label>
              <textarea className="input" rows={2} required value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="label">Condition Type</label>
                <select className="input" value={form.condition_type}
                  onChange={e => setForm({ ...form, condition_type: e.target.value })}>
                  {CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>

              <div>
                <label className="label">Target Value</label>
                <input type="number" className="input" min="0"
                  disabled={isManual}
                  value={isManual ? 0 : form.condition_value}
                  onChange={e => setForm({ ...form, condition_value: parseInt(e.target.value) || 0 })} />
                {isManual && (
                  <p className="text-xs text-gray-400 mt-1">Not used — this one is granted by hand.</p>
                )}
              </div>

              <div>
                <label className="label">Coin Reward</label>
                <input type="number" className="input" min="0" value={form.reward_coins}
                  onChange={e => setForm({ ...form, reward_coins: parseInt(e.target.value) || 0 })} />
                <p className="text-xs text-gray-400 mt-1">
                  {shareOfSapling(form.reward_coins) || 'Nothing to claim'} &middot; players tap CLAIM to collect
                </p>
              </div>

              <div className="flex items-end pb-1 col-span-2">
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  <input type="checkbox" checked={!!form.is_active}
                    onChange={e => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })} />
                  Show in the collection
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">
                {saving ? 'Saving...' : editing ? 'Save' : 'Create'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}