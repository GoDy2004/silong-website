export default function StatCard({ icon, label, value, subtext, color = 'forest' }) {
  const colorMap = {
    forest: 'bg-forest-50 text-forest-600',
    earth: 'bg-earth-50 text-earth-600',
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    red: 'bg-red-50 text-red-600',
  }
  return (
    <div className="stat-card">
      <div className={`rounded-xl p-3 flex-shrink-0 ${colorMap[color] || colorMap.forest}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
        {subtext && <p className="text-xs text-gray-400 mt-0.5">{subtext}</p>}
      </div>
    </div>
  )
}
