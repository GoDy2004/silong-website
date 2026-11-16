import { useEffect, useState } from 'react'
import { Trees, CheckCircle2 } from 'lucide-react'
import api from '../../utils/api'

export default function NGODirectoryPage() {
  const [ngos, setNgos] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/public/ngos').then(r => setNgos(r.data)).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex justify-center py-32"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-10">
        <p className="text-forest-600 font-semibold text-sm uppercase tracking-wider mb-2">Trusted Partners</p>
        <h1 className="font-display text-4xl font-bold text-gray-900 mb-3">Our NGO Partners</h1>
        <p className="text-gray-500 max-w-2xl">These organizations receive funds from SILONG and carry out verified tree planting activities across the Philippines.</p>
      </div>

      {ngos.length === 0 ? (
        <div className="text-center py-24 text-gray-400">No NGO partners listed yet.</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {ngos.map(ngo => (
            <div key={ngo.ngo_id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start gap-4 mb-4">
                <div className="w-12 h-12 rounded-xl bg-forest-100 flex items-center justify-center flex-shrink-0">
                  <span className="text-xl font-bold text-forest-700">{ngo.ngo_name[0]}</span>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display font-bold text-gray-900">{ngo.ngo_name}</h3>
                    <CheckCircle2 size={16} className="text-forest-500 flex-shrink-0" />
                  </div>
                  {ngo.contact_email && (
                    <p className="text-xs text-gray-400 mt-0.5">{ngo.contact_email}</p>
                  )}
                </div>
              </div>

              {ngo.description && (
                <p className="text-sm text-gray-600 mb-4 line-clamp-3 leading-relaxed">{ngo.description}</p>
              )}

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <div className="text-center">
                  <p className="text-2xl font-bold text-forest-700">{ngo.projects_completed}</p>
                  <p className="text-xs text-gray-500">Projects Done</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Trees size={16} className="text-forest-600" />
                    <p className="text-2xl font-bold text-forest-700">{Number(ngo.trees_planted).toLocaleString()}</p>
                  </div>
                  <p className="text-xs text-gray-500">Trees Planted</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
