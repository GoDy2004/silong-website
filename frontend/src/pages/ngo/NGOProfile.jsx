import { useEffect, useState } from 'react'
import { Building2, Mail, Phone, MapPin, Lock, CheckCircle } from 'lucide-react'
import api from '../../utils/api'

export default function NGOProfile() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [pwLoading, setPwLoading] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState(false)

  useEffect(() => {
    api.get('/ngo/profile').then(r => setProfile(r.data)).finally(() => setLoading(false))
  }, [])

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPwError(''); setPwSuccess(false)
    if (pwForm.newPassword !== pwForm.confirm) {
      return setPwError('New passwords do not match')
    }
    if (pwForm.newPassword.length < 8) {
      return setPwError('Password must be at least 8 characters')
    }
    setPwLoading(true)
    try {
      await api.put('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword
      })
      setPwSuccess(true)
      setPwForm({ currentPassword: '', newPassword: '', confirm: '' })
    } catch (err) {
      setPwError(err.response?.data?.error || 'Failed to change password')
    } finally {
      setPwLoading(false)
    }
  }

  if (loading) return <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>

  return (
    <div className="max-w-2xl">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-gray-900">Profile</h1>
        <p className="text-gray-500 mt-1">Your NGO account details</p>
      </div>

      {/* NGO Info */}
      <div className="card mb-6">
        <div className="flex items-start gap-4 mb-6">
          <div className="w-16 h-16 rounded-2xl bg-forest-100 flex items-center justify-center flex-shrink-0">
            <span className="text-2xl font-bold text-forest-700">{profile?.ngo_name?.[0]}</span>
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-gray-900">{profile?.ngo_name}</h2>
            <div className="flex items-center gap-1.5 mt-1">
              <CheckCircle size={14} className="text-forest-500" />
              <span className="text-sm text-forest-600 font-medium">Verified NGO Partner</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {[
            { icon: <Mail size={15} />, label: 'Login Email', value: profile?.email },
            { icon: <Building2 size={15} />, label: 'Username', value: profile?.username },
            profile?.contact_email && { icon: <Mail size={15} />, label: 'Contact Email', value: profile?.contact_email },
            profile?.contact_phone && { icon: <Phone size={15} />, label: 'Phone', value: profile?.contact_phone },
            profile?.address && { icon: <MapPin size={15} />, label: 'Address', value: profile?.address },
          ].filter(Boolean).map(item => (
            <div key={item.label} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
              <span className="text-gray-400 flex-shrink-0">{item.icon}</span>
              <span className="text-xs text-gray-400 w-28 flex-shrink-0">{item.label}</span>
              <span className="text-sm font-medium text-gray-800">{item.value}</span>
            </div>
          ))}
        </div>

        {profile?.description && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-1">Description</p>
            <p className="text-sm text-gray-700 leading-relaxed">{profile.description}</p>
          </div>
        )}
      </div>

      {/* Change Password */}
      <div className="card">
        <div className="flex items-center gap-2 mb-5">
          <Lock size={18} className="text-gray-500" />
          <h2 className="font-display text-lg font-bold text-gray-900">Change Password</h2>
        </div>

        {pwError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{pwError}</div>
        )}
        {pwSuccess && (
          <div className="mb-4 p-3 bg-forest-50 border border-forest-200 rounded-lg text-sm text-forest-700 flex items-center gap-2">
            <CheckCircle size={16} /> Password changed successfully!
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="label">Current Password</label>
            <input type="password" className="input" required
              value={pwForm.currentPassword} onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
          </div>
          <div>
            <label className="label">New Password</label>
            <input type="password" className="input" required minLength={8}
              value={pwForm.newPassword} onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })} />
          </div>
          <div>
            <label className="label">Confirm New Password</label>
            <input type="password" className="input" required
              value={pwForm.confirm} onChange={e => setPwForm({ ...pwForm, confirm: e.target.value })} />
          </div>
          <button type="submit" disabled={pwLoading} className="btn-primary w-full">
            {pwLoading ? 'Changing...' : 'Change Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
