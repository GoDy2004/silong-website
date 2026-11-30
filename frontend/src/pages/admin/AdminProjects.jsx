import { useEffect, useState } from 'react'
import { Plus, Edit, Trash2, MapPin, Sprout, Users, Lock, Unlock, ImagePlus, X } from 'lucide-react'
import api from '../../utils/api'
import Modal from '../../components/shared/Modal'

// Reforestation projects shown to players under Sponsor Sapling in the game.
// Each sponsorship (12,000 coins = 1 sapling) is recorded against the project
// the player chose, and a project closes itself when its target is reached.

const emptyForm = {
  title: '', description: '', ngo_id: '', tree_species: '',
  province: '', municipality: '', barangay: '',
  target_saplings: 100, start_date: '', end_date: ''
}

const STATUS_STYLE = {
  active: 'bg-forest-100 text-forest-800',
  completed: 'bg-blue-100 text-blue-800',
  closed: 'bg-gray-100 text-gray-600'
}
const STATUS_LABEL = { active: 'Accepting sponsors', completed: 'Goal reached', closed: 'Closed' }

const toDateInput = d => (d ? String(d).slice(0, 10) : '')

export default function AdminProjects() {
  const [projects, setProjects] = useState([])
  const [ngos, setNgos] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [sponsorsOf, setSponsorsOf] = useState(null)
  const [sponsors, setSponsors] = useState([])

  const load = () => {
    setLoading(true)
    api.get(`/admin/projects${filter ? `?status=${filter}` : ''}`)
      .then(r => setProjects(r.data))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [filter])
  useEffect(() => { api.get('/admin/ngos').then(r => setNgos(r.data)).catch(() => {}) }, [])

  const openCreate = () => {
    setEditing(null); setForm(emptyForm); setImage(null); setPreview(null)
    setRemoveImage(false); setError(''); setShowForm(true)
  }
  const openEdit = (p) => {
    setEditing(p)
    setForm({
      title: p.title || '', description: p.description || '', ngo_id: p.ngo_id || '',
      tree_species: p.tree_species || '', province: p.province || '',
      municipality: p.municipality || '', barangay: p.barangay || '',
      target_saplings: p.target_saplings, start_date: toDateInput(p.start_date), end_date: toDateInput(p.end_date)
    })
    setImage(null); setPreview(p.image_url || null); setRemoveImage(false); setError(''); setShowForm(true)
  }

  const pickImage = (file) => {
    if (!file) return
    setImage(file); setRemoveImage(false)
    setPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setError('')
    try {
      const data = new FormData()
      Object.entries(form).forEach(([k, v]) => data.append(k, v ?? ''))
      if (image) data.append('image', image)
      if (removeImage) data.append('remove_image', 'true')
      if (editing) await api.put(`/admin/projects/${editing.project_id}`, data)
      else await api.post('/admin/projects', data)
      setShowForm(false); load()
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save project')
    } finally { setSaving(false) }
  }

  const setStatus = async (p, status) => {
    try { await api.put(`/admin/projects/${p.project_id}`, { status }); load() }
    catch (err) { alert(err.response?.data?.error || 'Failed to update status') }
  }

  const handleDelete = async (p) => {
    if (!confirm(`Delete "${p.title}"? This cannot be undone.`)) return
    try { await api.delete(`/admin/projects/${p.project_id}`); load() }
    catch (err) { alert(err.response?.data?.error || 'Failed to delete') }
  }

  const openSponsors = async (p) => {
    setSponsorsOf(p); setSponsors([])
    const r = await api.get(`/admin/projects/${p.project_id}/sponsors`)
    setSponsors(r.data)
  }

  const totals = projects.reduce((t, p) => ({
    active: t.active + (p.status === 'active' ? 1 : 0),
    sponsored: t.sponsored + p.sponsored_saplings,
    target: t.target + p.target_saplings
  }), { active: 0, sponsored: 0, target: 0 })

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">Reforestation Projects</h1>
          <p className="text-gray-500 mt-1">Players choose one of the active projects when they press Sponsor Sapling in the game.</p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2 self-start">
          <Plus size={16} /> New Project
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="stat-card"><Sprout className="text-forest-600" /><div><p className="text-2xl font-bold">{totals.active}</p><p className="text-sm text-gray-500">Open to players</p></div></div>
        <div className="stat-card"><Users className="text-forest-600" /><div><p className="text-2xl font-bold">{totals.sponsored.toLocaleString()}</p><p className="text-sm text-gray-500">Saplings sponsored</p></div></div>
        <div className="stat-card"><MapPin className="text-forest-600" /><div><p className="text-2xl font-bold">{totals.target.toLocaleString()}</p><p className="text-sm text-gray-500">Total target</p></div></div>
      </div>

      <div className="flex gap-2 mb-4">
        {[['', 'All'], ['active', 'Active'], ['completed', 'Goal reached'], ['closed', 'Closed']].map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${filter === v ? 'bg-forest-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            {l}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card text-center text-gray-400 py-12">Loading...</div>
      ) : projects.length === 0 ? (
        <div className="card text-center py-12">
          <Sprout className="mx-auto text-forest-300 mb-3" size={40} />
          <p className="font-medium text-gray-700">No projects yet</p>
          <p className="text-sm text-gray-500 mb-4">Players cannot sponsor a sapling until at least one project is active.</p>
          <button onClick={openCreate} className="btn-primary">Create the first project</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map(p => (
            <div key={p.project_id} className={`card p-0 overflow-hidden flex flex-col ${p.status === 'closed' ? 'opacity-70' : ''}`}>
              <div className="h-36 bg-forest-50 relative">
                {p.image_url
                  ? <img src={p.image_url} alt="" className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center"><Sprout size={40} className="text-forest-300" /></div>}
                <span className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[p.status]}`}>
                  {STATUS_LABEL[p.status]}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-gray-900 leading-tight">{p.title}</h3>
                {p.location && <p className="text-xs text-gray-500 mt-1 flex items-center gap-1"><MapPin size={12} />{p.location}</p>}
                <p className="text-xs text-gray-500 mt-1">
                  {p.tree_species && <>{p.tree_species} · </>}{p.ngo_name || 'No NGO assigned'}
                </p>
                {p.description && <p className="text-sm text-gray-600 mt-2 line-clamp-2">{p.description}</p>}

                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-forest-700">{p.sponsored_saplings.toLocaleString()} / {p.target_saplings.toLocaleString()} saplings</span>
                    <span className="text-gray-500">{p.progress_percent}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-forest-500 rounded-full" style={{ width: `${p.progress_percent}%` }} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{p.sponsor_count} player{p.sponsor_count === 1 ? '' : 's'} · {p.remaining_saplings.toLocaleString()} to go</p>
                </div>

                <div className="flex items-center gap-1 mt-4 pt-4 border-t border-gray-100">
                  <button onClick={() => openEdit(p)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500" title="Edit"><Edit size={16} /></button>
                  <button onClick={() => openSponsors(p)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500" title="Sponsors"><Users size={16} /></button>
                  {p.status === 'closed' ? (
                    <button onClick={() => setStatus(p, 'active')} className="p-2 rounded-lg hover:bg-forest-50 text-forest-600" title="Reopen"><Unlock size={16} /></button>
                  ) : (
                    <button onClick={() => setStatus(p, 'closed')} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500" title="Close (hide from game)"><Lock size={16} /></button>
                  )}
                  {p.sponsored_saplings === 0 && (
                    <button onClick={() => handleDelete(p)} className="p-2 rounded-lg hover:bg-red-50 text-red-500 ml-auto" title="Delete"><Trash2 size={16} /></button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title={editing ? 'Edit Project' : 'New Reforestation Project'} onClose={() => setShowForm(false)} size="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
            <div>
              <label className="label">Project Title *</label>
              <input className="input" required maxLength={150} placeholder="e.g. Mangrove Restoration – Bataan"
                value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={3} placeholder="What players are helping to plant, and why it matters"
                value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Partner NGO</label>
                <select className="input" value={form.ngo_id} onChange={e => setForm({ ...form, ngo_id: e.target.value })}>
                  <option value="">— Not assigned yet —</option>
                  {ngos.filter(n => n.status !== 'inactive').map(n => <option key={n.ngo_id} value={n.ngo_id}>{n.ngo_name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Tree Species</label>
                <input className="input" placeholder="e.g. Narra, Bakawan" value={form.tree_species}
                  onChange={e => setForm({ ...form, tree_species: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[['province', 'Province'], ['municipality', 'Municipality / City'], ['barangay', 'Barangay']].map(([k, l]) => (
                <div key={k}>
                  <label className="label">{l}</label>
                  <input className="input" value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="label">Target Saplings *</label>
                <input type="number" className="input" required min={Math.max(1, editing?.sponsored_saplings || 1)}
                  value={form.target_saplings} onChange={e => setForm({ ...form, target_saplings: e.target.value })} />
                {editing?.sponsored_saplings > 0 && <p className="text-xs text-gray-400 mt-1">At least {editing.sponsored_saplings} (already sponsored)</p>}
              </div>
              <div>
                <label className="label">Start Date</label>
                <input type="date" className="input" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} />
              </div>
              <div>
                <label className="label">End Date</label>
                <input type="date" className="input" value={form.end_date} min={form.start_date || undefined}
                  onChange={e => setForm({ ...form, end_date: e.target.value })} />
                <p className="text-xs text-gray-400 mt-1">Hidden from the game after this date</p>
              </div>
            </div>
            <div>
              <label className="label">Photo</label>
              {preview ? (
                <div className="relative w-full h-40 rounded-lg overflow-hidden border border-gray-200">
                  <img src={preview} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => { setImage(null); setPreview(null); setRemoveImage(!!editing?.image_url) }}
                    className="absolute top-2 right-2 bg-white/90 rounded-full p-1 hover:bg-white"><X size={16} /></button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-forest-400 text-gray-500 text-sm">
                  <ImagePlus size={22} className="mb-1" /> Choose an image (JPG, PNG, WebP · max 5 MB)
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => pickImage(e.target.files[0])} />
                </label>
              )}
            </div>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Project'}</button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {sponsorsOf && (
        <Modal title={`Sponsors — ${sponsorsOf.title}`} onClose={() => setSponsorsOf(null)} size="md">
          {sponsors.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">No sponsorships yet.</p>
          ) : (
            <table className="w-full">
              <thead><tr>{['Player', 'Saplings', 'Coins', 'Date'].map(h => <th key={h} className="table-header">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                {sponsors.map(s => (
                  <tr key={s.sponsorship_id}>
                    <td className="table-cell font-medium">{s.username}</td>
                    <td className="table-cell">{s.tree_quantity}</td>
                    <td className="table-cell">{s.coins_spent.toLocaleString()}</td>
                    <td className="table-cell text-xs">{new Date(s.created_at).toLocaleDateString('en-PH')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Modal>
      )}
    </div>
  )
}
