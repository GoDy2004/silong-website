import { useEffect, useState } from 'react'
import { Plus, Edit, Power } from 'lucide-react'
import api from '../../utils/api'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'

export default function AdminNGOs() {
  const [ngos, setNgos] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editNGO, setEditNGO] = useState(null)
  const [form, setForm] = useState({ username: '', email: '', password: '', ngo_name: '', description: '', contact_email: '', contact_phone: '', address: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const fetchNGOs = () => {
    setLoading(true)
    api.get('/admin/ngos').then(r => setNgos(r.data)).finally(() => setLoading(false))
  }

  useEffect(() => { fetchNGOs() }, [])

  const handleCreate = async (e) => {
    e.preventDefault(); setError('')
    setSaving(true)
    try {
      await api.post('/admin/ngos', form)
      setShowCreate(false)
      setForm({ username: '', email: '', password: '', ngo_name: '', description: '', contact_email: '', contact_phone: '', address: '' })
      fetchNGOs()
    } catch (err) { setError(err.response?.data?.error || 'Failed to create NGO') }
    finally { setSaving(false) }
  }

  const handleEdit = async (e) => {
    e.preventDefault(); setError('')
    setSaving(true)
    try {
      await api.put(`/admin/ngos/${editNGO.ngo_id}`, editNGO)
      setEditNGO(null); fetchNGOs()
    } catch (err) { setError(err.response?.data?.error || 'Failed to update') }
    finally { setSaving(false) }
  }

  const toggleStatus = async (ngo) => {
    if (!confirm(`${ngo.status === 'active' ? 'Deactivate' : 'Activate'} ${ngo.ngo_name}?`)) return
    await api.patch(`/admin/ngos/${ngo.ngo_id}/toggle-status`)
    fetchNGOs()
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">NGO Management</h1>
          <p className="text-gray-500 mt-1">Create and manage NGO partner accounts</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add NGO
        </button>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['NGO Name', 'Login Email', 'Projects', 'Trees Planted', 'Status', 'Actions'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan={6} className="text-center py-12 text-gray-400">Loading...</td></tr>
              ) : ngos.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-12 text-gray-400">No NGOs yet. Add one to get started.</td></tr>
              ) : ngos.map(n => (
                <tr key={n.ngo_id} className="hover:bg-gray-50">
                  <td className="table-cell">
                    <p className="font-semibold text-gray-900">{n.ngo_name}</p>
                    {n.description && <p className="text-xs text-gray-400 line-clamp-1 max-w-xs">{n.description}</p>}
                  </td>
                  <td className="table-cell text-sm">{n.email}</td>
                  <td className="table-cell">{n.projects_completed}</td>
                  <td className="table-cell">{Number(n.trees_planted).toLocaleString()}</td>
                  <td className="table-cell"><Badge status={n.status} /></td>
                  <td className="table-cell">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setEditNGO({ ...n })}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Edit">
                        <Edit size={15} />
                      </button>
                      <button onClick={() => toggleStatus(n)}
                        className={`p-1.5 rounded-lg transition-colors ${n.status === 'active' ? 'hover:bg-red-50 text-red-500' : 'hover:bg-green-50 text-green-500'}`}
                        title={n.status === 'active' ? 'Deactivate' : 'Activate'}>
                        <Power size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <Modal title="Create NGO Account" onClose={() => { setShowCreate(false); setError('') }} size="lg">
          {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Login Username</label>
                <input className="input" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
              </div>
              <div>
                <label className="label">Login Email</label>
                <input type="email" className="input" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Password</label>
                <input type="password" className="input" required minLength={8} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
              </div>
              <div>
                <label className="label">NGO Name</label>
                <input className="input" required value={form.ngo_name} onChange={e => setForm({ ...form, ngo_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact Email</label>
                <input type="email" className="input" value={form.contact_email} onChange={e => setForm({ ...form, contact_email: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact Phone</label>
                <input className="input" value={form.contact_phone} onChange={e => setForm({ ...form, contact_phone: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <label className="label">Address</label>
              <input className="input" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">
                {saving ? 'Creating...' : 'Create NGO Account'}
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Modal */}
      {editNGO && (
        <Modal title="Edit NGO" onClose={() => { setEditNGO(null); setError('') }} size="lg">
          {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">NGO Name</label>
                <input className="input" required value={editNGO.ngo_name} onChange={e => setEditNGO({ ...editNGO, ngo_name: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact Email</label>
                <input type="email" className="input" value={editNGO.contact_email || ''} onChange={e => setEditNGO({ ...editNGO, contact_email: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact Phone</label>
                <input className="input" value={editNGO.contact_phone || ''} onChange={e => setEditNGO({ ...editNGO, contact_phone: e.target.value })} />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={editNGO.status} onChange={e => setEditNGO({ ...editNGO, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={3} value={editNGO.description || ''} onChange={e => setEditNGO({ ...editNGO, description: e.target.value })} />
            </div>
            <div>
              <label className="label">Address</label>
              <input className="input" value={editNGO.address || ''} onChange={e => setEditNGO({ ...editNGO, address: e.target.value })} />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving...' : 'Save Changes'}</button>
              <button type="button" onClick={() => setEditNGO(null)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
