import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, X, CheckCircle, ImagePlus } from 'lucide-react'
import api from '../../utils/api'

const PROVINCES = [
  'Abra','Agusan del Norte','Agusan del Sur','Aklan','Albay','Antique','Apayao','Aurora',
  'Basilan','Bataan','Batanes','Batangas','Benguet','Biliran','Bohol','Bukidnon',
  'Bulacan','Cagayan','Camarines Norte','Camarines Sur','Camiguin','Capiz','Catanduanes',
  'Cavite','Cebu','Cotabato','Davao de Oro','Davao del Norte','Davao del Sur','Davao Occidental',
  'Davao Oriental','Dinagat Islands','Eastern Samar','Guimaras','Ifugao','Ilocos Norte',
  'Ilocos Sur','Iloilo','Isabela','Kalinga','La Union','Laguna','Lanao del Norte',
  'Lanao del Sur','Leyte','Maguindanao','Marinduque','Masbate','Metro Manila','Misamis Occidental',
  'Misamis Oriental','Mountain Province','Negros Occidental','Negros Oriental','Northern Samar',
  'Nueva Ecija','Nueva Vizcaya','Occidental Mindoro','Oriental Mindoro','Palawan','Pampanga',
  'Pangasinan','Quezon','Quirino','Rizal','Romblon','Samar','Sarangani','Siquijor',
  'Sorsogon','South Cotabato','Southern Leyte','Sultan Kudarat','Sulu','Surigao del Norte',
  'Surigao del Sur','Tarlac','Tawi-Tawi','Zambales','Zamboanga del Norte','Zamboanga del Sur',
  'Zamboanga Sibugay'
]

export default function NGOSubmitReport() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    project_name: '',
    tree_species: '',
    tree_count: '',
    planting_date: '',
    province: '',
    municipality: '',
    barangay: '',
    notes: ''
  })
  const [images, setImages] = useState([])
  const [previews, setPreviews] = useState([])
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files)
    const validFiles = files.filter(f => f.size <= 5 * 1024 * 1024)

    if (validFiles.length !== files.length) {
      setError('Some files were skipped (max 5MB each)')
    }

    const newImages = [...images, ...validFiles].slice(0, 10)
    setImages(newImages)

    const newPreviews = newImages.map(f => URL.createObjectURL(f))
    setPreviews(newPreviews)
  }

  const removeImage = (idx) => {
    const newImages = images.filter((_, i) => i !== idx)
    const newPreviews = previews.filter((_, i) => i !== idx)
    setImages(newImages)
    setPreviews(newPreviews)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const formData = new FormData()
      Object.entries(form).forEach(([k, v]) => { if (v) formData.append(k, v) })
      images.forEach(img => formData.append('images', img))

      await api.post('/ngo/reports', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setSuccess(true)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit report. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="bg-forest-50 rounded-2xl p-10 text-center max-w-md">
          <CheckCircle size={56} className="text-forest-600 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold text-gray-900 mb-2">Report Submitted!</h2>
          <p className="text-gray-500 mb-6">Your planting report has been submitted and is pending admin review.</p>
          <div className="flex gap-3">
            <button onClick={() => { setSuccess(false); setForm({ project_name:'',tree_species:'',tree_count:'',planting_date:'',province:'',municipality:'',barangay:'',notes:'' }); setImages([]); setPreviews([]) }}
              className="btn-secondary flex-1">Submit Another</button>
            <button onClick={() => navigate('/ngo/reports')} className="btn-primary flex-1">View Reports</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold text-gray-900">Submit Planting Report</h1>
        <p className="text-gray-500 mt-1">Document your tree planting activity for admin verification</p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Project Info */}
        <div className="card space-y-4">
          <h2 className="font-display text-lg font-bold text-gray-900">Project Information</h2>

          <div>
            <label className="label">Project Name *</label>
            <input className="input" required placeholder="e.g. Barangay Forestry Initiative 2025"
              value={form.project_name} onChange={e => setForm({ ...form, project_name: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Tree Species *</label>
              <input className="input" required placeholder="e.g. Narra, Mahogany, Ipil"
                value={form.tree_species} onChange={e => setForm({ ...form, tree_species: e.target.value })} />
            </div>
            <div>
              <label className="label">Number of Trees Planted *</label>
              <input type="number" className="input" required min="1" placeholder="0"
                value={form.tree_count} onChange={e => setForm({ ...form, tree_count: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="label">Planting Date *</label>
            <input type="date" className="input" required max={new Date().toISOString().split('T')[0]}
              value={form.planting_date} onChange={e => setForm({ ...form, planting_date: e.target.value })} />
          </div>
        </div>

        {/* Location */}
        <div className="card space-y-4">
          <h2 className="font-display text-lg font-bold text-gray-900">Location</h2>

          <div>
            <label className="label">Province *</label>
            <select className="input" required value={form.province}
              onChange={e => setForm({ ...form, province: e.target.value })}>
              <option value="">Select province...</option>
              {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Municipality / City *</label>
              <input className="input" required placeholder="e.g. San Jose"
                value={form.municipality} onChange={e => setForm({ ...form, municipality: e.target.value })} />
            </div>
            <div>
              <label className="label">Barangay *</label>
              <input className="input" required placeholder="e.g. Poblacion"
                value={form.barangay} onChange={e => setForm({ ...form, barangay: e.target.value })} />
            </div>
          </div>
        </div>

        {/* Evidence Upload */}
        <div className="card space-y-4">
          <h2 className="font-display text-lg font-bold text-gray-900">Photo Evidence</h2>
          <p className="text-sm text-gray-500">Upload photos of the planting activity. Images only (JPG, PNG, WebP), max 5MB each, up to 10 photos.</p>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {previews.map((src, i) => (
                <div key={i} className="relative group aspect-square">
                  <img src={src} alt={`Preview ${i + 1}`}
                    className="w-full h-full object-cover rounded-xl border border-gray-200" />
                  <button type="button" onClick={() => removeImage(i)}
                    className="absolute top-1.5 right-1.5 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {images.length < 10 && (
            <label className="flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-forest-400 hover:bg-forest-50 transition-colors">
              <ImagePlus size={28} className="text-gray-300" />
              <div className="text-center">
                <p className="text-sm font-medium text-gray-700">Click to upload photos</p>
                <p className="text-xs text-gray-400 mt-0.5">{images.length}/10 photos selected</p>
              </div>
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageChange} />
            </label>
          )}
        </div>

        {/* Notes */}
        <div className="card">
          <label className="label">Additional Notes</label>
          <textarea className="input" rows={4} placeholder="Any additional information about this planting activity..."
            value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
        </div>

        {/* Submit */}
        <div className="flex gap-4">
          <button type="submit" disabled={loading}
            className="btn-primary flex-1 flex items-center justify-center gap-2 py-3 text-base">
            {loading ? (
              <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Submitting...</>
            ) : (
              <><Upload size={18} /> Submit Report</>
            )}
          </button>
          <button type="button" onClick={() => navigate('/ngo')} className="btn-secondary px-6">Cancel</button>
        </div>
      </form>
    </div>
  )
}
