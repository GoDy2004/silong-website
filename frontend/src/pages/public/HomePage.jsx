import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trees, Heart, Shield, ArrowRight, Coins, Sprout } from 'lucide-react'
import api from '../../utils/api'

const fmt = (n) => n?.toLocaleString() ?? '...'
const fmtPHP = (n) => n != null ? `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : '...'

export default function HomePage() {
  const [stats, setStats] = useState(null)

  useEffect(() => {
    api.get('/public/hero-stats').then(r => setStats(r.data)).catch(() => {})
  }, [])

  const heroStats = [
    { label: 'Trees Planted', value: fmt(stats?.treesPlanted), icon: <Trees size={24} />, color: 'from-forest-600 to-forest-500' },
    { label: 'Trees Sponsored', value: fmt(stats?.treesSponsored), icon: <Heart size={24} />, color: 'from-earth-600 to-earth-500' },
    { label: 'Funds Raised', value: fmtPHP(stats?.fundsRaised), icon: <Shield size={24} />, color: 'from-blue-600 to-blue-500' },
    { label: 'Partner NGOs', value: fmt(stats?.partnerNGOs), icon: <Sprout size={24} />, color: 'from-purple-600 to-purple-500' },
  ]

  const howItWorks = [
    { icon: <Coins size={28} className="text-forest-600" />, title: 'Play & Earn', desc: 'Plant virtual trees, water them, collect leaves, and sell them for in-game coins.' },
    { icon: <Heart size={28} className="text-earth-600" />, title: 'Sponsor a Sapling', desc: 'Use your coins to sponsor real saplings. Each sponsorship funds a tree planted by our NGO partners.' },
    { icon: <Trees size={28} className="text-forest-700" />, title: 'Real Trees Grow', desc: 'Partner NGOs receive funds, plant trees, and submit verified photo evidence for the public to see.' },
  ]

  return (
    <div>
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-forest-950 via-forest-900 to-forest-800 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '40px 40px' }} />
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-gray-50 to-transparent" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-32 text-center">
          <div className="inline-flex items-center gap-2 bg-forest-800/60 border border-forest-600/40 rounded-full px-4 py-1.5 text-forest-300 text-sm mb-6">
            <Sprout size={14} />
            Gamified Environmental Platform
          </div>
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-black mb-6 leading-tight">
            Play. Plant.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-forest-400 to-forest-300">
              Protect.
            </span>
          </h1>
          <p className="text-forest-200 text-lg sm:text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
            SILONG connects your in-game actions to real-world reforestation. Every coin you earn helps plant real trees in the Philippines.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/transparency"
              className="inline-flex items-center gap-2 bg-forest-500 hover:bg-forest-400 text-white font-semibold px-6 py-3 rounded-xl transition-colors">
              View Transparency <ArrowRight size={16} />
            </Link>
            <Link to="/reports"
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3 rounded-xl border border-white/20 transition-colors">
              See Planting Reports
            </Link>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {heroStats.map((s) => (
            <div key={s.label} className="bg-white rounded-2xl shadow-lg border border-gray-100 p-5 text-center">
              <div className={`inline-flex p-3 rounded-xl bg-gradient-to-br ${s.color} text-white mb-3`}>
                {s.icon}
              </div>
              <p className="text-2xl font-bold text-gray-900">{s.value}</p>
              <p className="text-sm text-gray-500 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
        <div className="text-center mb-14">
          <p className="text-forest-600 font-semibold text-sm uppercase tracking-wider mb-2">The Loop</p>
          <h2 className="font-display text-4xl font-bold text-gray-900">How SILONG Works</h2>
          <p className="text-gray-500 mt-3 max-w-xl mx-auto">A seamless cycle that turns gameplay into real-world impact.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8 relative">
          <div className="hidden md:block absolute top-1/2 left-1/3 right-1/3 h-0.5 bg-gradient-to-r from-forest-200 to-forest-300 -translate-y-1/2 z-0" />
          {howItWorks.map((step, i) => (
            <div key={i} className="relative bg-white rounded-2xl p-8 shadow-sm border border-gray-100 text-center z-10">
              <div className="inline-flex p-4 rounded-2xl bg-gray-50 mb-4">{step.icon}</div>
              <h3 className="font-display text-xl font-bold text-gray-900 mb-2">{step.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* NGO CTA */}
      <section className="bg-forest-950 text-white py-20">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <Trees size={48} className="text-forest-400 mx-auto mb-5" />
          <h2 className="font-display text-4xl font-bold mb-4">Every Game Action Counts</h2>
          <p className="text-forest-300 text-lg max-w-2xl mx-auto mb-8">
            Revenue from advertisements and coin purchases funds sapling planting by vetted NGOs. All transactions are publicly transparent.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/ngos" className="inline-flex items-center gap-2 bg-forest-600 hover:bg-forest-500 text-white font-semibold px-6 py-3 rounded-xl transition-colors">
              Meet Our NGO Partners <ArrowRight size={16} />
            </Link>
            <Link to="/gallery" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3 rounded-xl border border-white/20 transition-colors">
              View Evidence Gallery
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
