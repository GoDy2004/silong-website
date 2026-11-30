import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'

// Public pages
import PublicLayout from './components/public/PublicLayout'
import HomePage from './pages/public/HomePage'
import TransparencyPage from './pages/public/TransparencyPage'
import ReportsPage from './pages/public/ReportsPage'
import NGODirectoryPage from './pages/public/NGODirectoryPage'
import GalleryPage from './pages/public/GalleryPage'
import LeaderboardPage from './pages/public/LeaderboardPage'

// Auth
import LoginPage from './pages/LoginPage'

// Admin pages
import AdminLayout from './components/admin/AdminLayout'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminPayments from './pages/admin/AdminPayments'
import AdminProjects from './pages/admin/AdminProjects'
import AdminNGOs from './pages/admin/AdminNGOs'
import AdminReports from './pages/admin/AdminReports'
import AdminRevenue from './pages/admin/AdminRevenue'
import AdminAuditLogs from './pages/admin/AdminAuditLogs'
import AdminConversion from './pages/admin/AdminConversion'
import AdminAdMonitor from './pages/admin/AdminAdMonitor'
import AdminAnnouncements from './pages/admin/systems/AdminAnnouncements'
import AdminWeeklyTasks from './pages/admin/systems/AdminWeeklyTasks'
// Badges were folded into achievements, so this page replaces the old
// AdminAchievementsBadges — that file can be deleted.
import AdminAchievements from './pages/admin/systems/AdminAchievements'

// NGO pages
import NGOLayout from './components/ngo/NGOLayout'
import NGODashboard from './pages/ngo/NGODashboard'
import NGOSubmitReport from './pages/ngo/NGOSubmitReport'
import NGOReports from './pages/ngo/NGOReports'
import NGOProfile from './pages/ngo/NGOProfile'

function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-forest-600" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/" element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="transparency" element={<TransparencyPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="ngos" element={<NGODirectoryPage />} />
            <Route path="gallery" element={<GalleryPage />} />
            <Route path="leaderboard" element={<LeaderboardPage />} />
          </Route>

          {/* Auth */}
          <Route path="/login" element={<LoginPage />} />

          {/* Admin */}
          <Route path="/admin" element={
            <ProtectedRoute role="ADMIN"><AdminLayout /></ProtectedRoute>
          }>
            <Route index element={<AdminDashboard />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="ngos" element={<AdminNGOs />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="revenue" element={<AdminRevenue />} />
            <Route path="audit-logs" element={<AdminAuditLogs />} />
            <Route path="announcements" element={<AdminAnnouncements />} />
            <Route path="conversion" element={<AdminConversion />} />
            <Route path="ad-monitor" element={<AdminAdMonitor />} />
            <Route path="weekly-tasks" element={<AdminWeeklyTasks />} />
            <Route path="achievements" element={<AdminAchievements />} />
          </Route>

          {/* NGO */}
          <Route path="/ngo" element={
            <ProtectedRoute role="NGO"><NGOLayout /></ProtectedRoute>
          }>
            <Route index element={<NGODashboard />} />
            <Route path="submit-report" element={<NGOSubmitReport />} />
            <Route path="reports" element={<NGOReports />} />
            <Route path="profile" element={<NGOProfile />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}