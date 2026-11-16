import { Outlet, Link, NavLink } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import Logo from '../shared/Logo'
import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { user } = useAuth()

  const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/transparency', label: 'Transparency' },
    { to: '/reports', label: 'Reports' },
    { to: '/ngos', label: 'NGO Partners' },
    { to: '/gallery', label: 'Gallery' },
    { to: '/leaderboard', label: 'Leaderboard' },
  ]

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navbar */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2">
              <Logo size={32} />
              <span className="font-display font-bold text-xl text-forest-800">SILONG</span>
            </Link>

            {/* Desktop Nav */}
            <div className="hidden md:flex items-center gap-1">
              {navLinks.map(l => (
                <NavLink key={l.to} to={l.to} end={l.to === '/'}
                  className={({ isActive }) =>
                    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${isActive ? 'text-forest-700 bg-forest-50' : 'text-gray-600 hover:text-forest-700 hover:bg-forest-50'}`
                  }>
                  {l.label}
                </NavLink>
              ))}
            </div>

            <div className="hidden md:flex items-center gap-3">
              {user ? (
                <Link to={user.role === 'ADMIN' ? '/admin' : '/ngo'}
                  className="text-sm font-medium text-gray-500 hover:text-forest-700">
                  Portal
                </Link>
              ) : (
                <Link to="/login" className="text-sm font-medium text-gray-500 hover:text-forest-700">
                  Staff Login
                </Link>
              )}
            </div>

            {/* Mobile menu button */}
            <button onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100">
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-gray-100 py-2 px-4 space-y-1">
            {navLinks.map(l => (
              <NavLink key={l.to} to={l.to} end={l.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-lg text-sm font-medium ${isActive ? 'text-forest-700 bg-forest-50' : 'text-gray-600'}`
                }>
                {l.label}
              </NavLink>
            ))}
            <Link to="/login" className="block text-center text-sm font-medium text-gray-500 py-2 mt-2"
              onClick={() => setMobileOpen(false)}>
              Staff Login
            </Link>
          </div>
        )}
      </nav>

      {/* Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-forest-950 text-white mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Logo size={28} />
                <span className="font-display font-bold text-lg">SILONG</span>
              </div>
              <p className="text-forest-300 text-sm leading-relaxed">
                A gamified environmental platform connecting players to real-world reforestation through NGO partnerships.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-forest-100">Platform</h4>
              <ul className="space-y-2 text-sm text-forest-300">
                {navLinks.map(l => (
                  <li key={l.to}><Link to={l.to} className="hover:text-white transition-colors">{l.label}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-forest-100">Mission</h4>
              <p className="text-forest-300 text-sm leading-relaxed">
                Play. Plant. Protect. Every coin earned in-game helps fund real saplings planted by our partner NGOs across the Philippines.
              </p>
            </div>
          </div>
          <div className="border-t border-forest-800 mt-8 pt-8 text-center text-forest-400 text-sm">
            © {new Date().getFullYear()} SILONG. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  )
}