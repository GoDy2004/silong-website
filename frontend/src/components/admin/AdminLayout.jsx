import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CreditCard, Building2,
  FileText, BarChart3, ScrollText, LogOut, Menu, X,
  Megaphone, ListChecks, Trophy, Award, Sprout, MonitorPlay, TreePine
} from 'lucide-react'
import Logo from '../shared/Logo'
import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'

const navItems = [
  { to: '/admin', icon: <LayoutDashboard size={18} />, label: 'Dashboard', end: true },
  { to: '/admin/payments', icon: <CreditCard size={18} />, label: 'Payments' },
  { to: '/admin/projects', icon: <TreePine size={18} />, label: 'Projects' },
  { to: '/admin/ngos', icon: <Building2 size={18} />, label: 'NGO Partners' },
  { to: '/admin/reports', icon: <FileText size={18} />, label: 'Reports' },
  { to: '/admin/revenue', icon: <BarChart3 size={18} />, label: 'Revenue' },
  { to: '/admin/announcements', icon: <Megaphone size={18} />, label: 'Announcements' },
  { to: '/admin/weekly-tasks', icon: <ListChecks size={18} />, label: 'Weekly Tasks' },
  { to: '/admin/achievements', icon: <Trophy size={18} />, label: 'Achievements' },
  { to: '/admin/conversion', icon: <Sprout size={18} />, label: 'Conversion' },
  { to: '/admin/ad-monitor', icon: <MonitorPlay size={18} />, label: 'Ad Monitor' },
  { to: '/admin/audit-logs', icon: <ScrollText size={18} />, label: 'Audit Logs' },
]

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleLogout = () => { logout(); navigate('/') }

  const Sidebar = () => (
    <div className="flex flex-col h-full bg-white border-r border-gray-100">
      {/* Logo */}
      <div className="p-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Logo size={32} />
          <div>
            <p className="font-display font-bold text-forest-800 leading-tight">SILONG</p>
            <p className="text-xs text-gray-500">Admin Portal</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'sidebar-link-active' : 'sidebar-link-inactive'}`
            }>
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      <div className="p-4 border-t border-gray-100">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-forest-100 flex items-center justify-center">
            <span className="text-sm font-semibold text-forest-700">
              {user?.username?.[0]?.toUpperCase()}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.username}</p>
            <p className="text-xs text-gray-500">Administrator</p>
          </div>
        </div>
        <button onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors">
          <LogOut size={16} />
          Sign Out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex w-60 flex-shrink-0 flex-col">
        <Sidebar />
      </div>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-60 flex flex-col">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile topbar */}
        <div className="lg:hidden bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-gray-100">
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <Logo size={24} />
            <span className="font-display font-bold text-forest-800">SILONG Admin</span>
          </div>
        </div>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}