import { useEffect, useState } from 'react'
import { Trophy, Trees, Coins, Medal } from 'lucide-react'
import api from '../../utils/api'

const RANK_COLORS = { 1: 'text-yellow-500', 2: 'text-gray-400', 3: 'text-amber-600' }
const RANK_BG = { 1: 'bg-yellow-50 border-yellow-200', 2: 'bg-gray-50 border-gray-200', 3: 'bg-amber-50 border-amber-200' }

export default function LeaderboardPage() {
  const [type, setType] = useState('global')
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.get(`/leaderboard?type=${type}&limit=50`)
      .then(r => setData(r.data.leaderboard))
      .finally(() => setLoading(false))
  }, [type])

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8 text-center">
        <div className="inline-flex p-3 bg-yellow-50 rounded-2xl mb-4">
          <Trophy size={32} className="text-yellow-500" />
        </div>
        <h1 className="font-display text-4xl font-bold text-gray-900 mb-2">Leaderboard</h1>
        <p className="text-gray-500">Ranked by saplings sponsored, then by coins contributed by players</p>
      </div>

      {/* Type tabs */}
      <div className="flex gap-2 justify-center mb-8">
        {[['global', 'All Time'], ['monthly', 'This Month'], ['weekly', 'This Week']].map(([val, label]) => (
          <button key={val} onClick={() => setType(val)}
            className={`px-5 py-2 rounded-full text-sm font-semibold transition-colors ${type === val ? 'bg-forest-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><div className="animate-spin h-10 w-10 border-b-2 border-forest-600 rounded-full" /></div>
      ) : data.length === 0 ? (
        <div className="text-center py-24 text-gray-400">
          <Trees size={40} className="mx-auto mb-3 opacity-30" />
          <p>No rankings yet. Be the first to sponsor a sapling!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((player, idx) => {
            const pos = player.rank_position
            const isTop3 = pos <= 3
            return (
              <div key={player.player_id}
                className={`flex items-center gap-4 p-4 rounded-2xl border transition-shadow hover:shadow-md ${isTop3 ? RANK_BG[pos] : 'bg-white border-gray-100'}`}>
                {/* Rank */}
                <div className={`w-10 h-10 flex items-center justify-center rounded-full flex-shrink-0 font-bold text-lg ${isTop3 ? RANK_COLORS[pos] : 'text-gray-400'}`}>
                  {pos <= 3 ? <Medal size={24} className={RANK_COLORS[pos]} /> : pos}
                </div>

                {/* Avatar */}
                <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: player.rank_color || '#86efac' }}>
                  <span className="text-white font-bold text-sm">{player.username?.[0]?.toUpperCase()}</span>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-gray-900">{player.username}</p>
                    {player.rank_name && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                        style={{ backgroundColor: `${player.rank_color}20`, color: player.rank_color }}>
                        {player.rank_name}
                      </span>
                    )}
                  </div>
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6 flex-shrink-0 text-sm">
                  <div className="text-center">
                    <p className="font-bold text-forest-700">{player.saplings_sponsored.toLocaleString()}</p>
                    <p className="text-xs text-gray-400">Saplings</p>
                  </div>
                  <div className="text-center hidden sm:block">
                    <p className="font-bold text-earth-600">{player.coins_contributed.toLocaleString()}</p>
                    <p className="text-xs text-gray-400">Coins</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}