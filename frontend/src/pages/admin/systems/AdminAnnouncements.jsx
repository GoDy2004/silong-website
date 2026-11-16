import { useEffect, useState } from 'react'
import { Plus, Edit, Trash2, Send, Calendar } from 'lucide-react'
import api from '../../../utils/api'
import Badge from '../../../components/shared/Badge'
import Modal from '../../../components/shared/Modal'

const TYPE_COLORS = {
  event: 'bg-blue-100 text-blue-700',
  update: 'bg-forest-100 text-forest-700',
  maintenance: 'bg-yellow-100 text-yellow-700',
  campaign: 'bg-purple-100 text-purple-700',
  general: 'bg-gray-100 text-gray-700',
}

export default function AdminAnnouncements() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({ title: '', content: '', type: 'general', status: 'published', scheduled_at: '', send_to_players: true })
  const [saving, setSaving] = useState(false)

  const fetch = () => {
    setLoading(true)
    api.get('/admin/announcements').then(r => setItems(r.data)).finally(() => setLoading(false))
  }
  useEffect(() => { fetch() }, [])

  const openCreate = () => { setEditing(null); setForm({ title: '', content: '', type: 'general', status: 'published', scheduled_at: '', send_to_players: true }); setShowForm(true) }
  const openEdit = (item) => { setEditing(item); setForm({ ...item, send_to_players: false }); setShowForm(true) }

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (editing) {
        await api.put(`/admin/announcements/${editing.announcement_id}`, form)
      } else {
        await api.post('/admin/announcements', form)
      }
      setShowForm(false); fetch()
    } catch (err) { alert(err.response?.data?.error || 'Failed') }
    finally { setSaving(false) }
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this announcement?')) return
    await api.delete(`/admin/announcements/${id}`)
    fetch()
  }

  const handlePublish = async (id) => {
    if (!confirm('Publish and send to all players?')) return
    await api.post(`/admin/announcements/${id}/publish`)
    fetch()
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-gray-900">Announcements</h1>
          <p className="text-gray-500 mt-1">Create and manage announcements sent to players</p>
        </div>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Announcement
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : items.length === 0 ? (
        <div className="text-center py-24 text-gray-400">No announcements yet.</div>
      ) : (
        <div className="space-y-4">
          {items.map(item => (
            <div key={item.announcement_id} className="card">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${TYPE_COLORS[item.type]}`}>
                      {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                    </span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${item.status === 'published' ? 'bg-green-100 text-green-700' : item.status === 'scheduled' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-600'}`}>
                      {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                    </span>
                    {item.scheduled_at && (
                      <span className="text-xs text-gray-400 flex items-center gap-1">
                        <Calendar size={11} /> {new Date(item.scheduled_at).toLocaleString('en-PH')}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-gray-900">{item.title}</h3>
                  <p className="text-sm text-gray-500 mt-1 line-clamp-2">{item.content}</p>
                  <p className="text-xs text-gray-400 mt-2">By {item.created_by_name} · {new Date(item.created_at).toLocaleString('en-PH')}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {item.status !== 'published' && (
                    <button onClick={() => handlePublish(item.announcement_id)}
                      className="p-1.5 rounded-lg hover:bg-forest-50 text-forest-600" title="Publish & Send">
                      <Send size={15} />
                    </button>
                  )}
                  <button onClick={() => openEdit(item)}
                    className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
                    <Edit size={15} />
                  </button>
                  <button onClick={() => handleDelete(item.announcement_id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-500">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <Modal title={editing ? 'Edit Announcement' : 'New Announcement'} onClose={() => setShowForm(false)} size="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Title *</label>
              <input className="input" required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Type</label>
                <select className="input" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                  {['general', 'event', 'update', 'maintenance', 'campaign'].map(t => (
                    <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                </select>
              </div>
            </div>
            {form.status === 'scheduled' && (
              <div>
                <label className="label">Schedule Date & Time</label>
                <input type="datetime-local" className="input" value={form.scheduled_at}
                  onChange={e => setForm({ ...form, scheduled_at: e.target.value })} />
              </div>
            )}
            <div>
              <label className="label">Content *</label>
              <textarea className="input" rows={5} required value={form.content}
                onChange={e => setForm({ ...form, content: e.target.value })} />
            </div>
            {!editing && form.status === 'published' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.send_to_players}
                  onChange={e => setForm({ ...form, send_to_players: e.target.checked })}
                  className="w-4 h-4 rounded text-forest-600" />
                <span className="text-sm text-gray-700">Send notification to all players</span>
              </label>
            )}
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1">
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Announcement'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary flex-1">Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
