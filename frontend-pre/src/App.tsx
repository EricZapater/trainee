import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Navbar } from './components/Navbar'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { CalendarPage } from './pages/CalendarPage'
import { AthleteCompetitionsPage } from './pages/AthleteCompetitionsPage'
import { WellnessPage } from './pages/WellnessPage'
import { TeamRacesPage } from './pages/TeamRacesPage'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { CoachSubmissionsMatrixPage } from './pages/CoachSubmissionsMatrixPage'
import { WeeksManagerPage } from './pages/WeeksManagerPage'
import { TeamPlanningPage } from './pages/TeamPlanningPage'
import { CoachCompetitionsPage } from './pages/CoachCompetitionsPage'
import { AthletesManagerPage } from './pages/AthletesManagerPage'
import { TestsManagerPage } from './pages/TestsManagerPage'
import { AnuncisPage } from './pages/AnuncisPage'
import { FeedbackTicketsPage } from './pages/FeedbackTicketsPage'
import { ActivitatsManagerPage } from './pages/ActivitatsManagerPage'
import { SettingsPage } from './pages/SettingsPage'
import { MaterialManagerPage } from './pages/MaterialManagerPage'
import { NutricioManagerPage } from './pages/NutricioManagerPage'
import { FinanceAdminPage } from './pages/FinanceAdminPage'
import { ProfilePage } from './pages/ProfilePage'
import { FormsManagerPage } from './pages/FormsManagerPage'
import { FormBuilderPage } from './pages/FormBuilderPage'
import { FormResponsesPage } from './pages/FormResponsesPage'
import { PublicFormPage } from './pages/PublicFormPage'
import { SystemLogsPage } from './pages/SystemLogsPage'
import { AdminBillingSyncPage } from './pages/AdminBillingSyncPage'
import { AdminR2StoragePage } from './pages/AdminR2StoragePage'
import { AcademiaCatalogPage } from './pages/AcademiaCatalogPage'
import { AcademiaLessonPage } from './pages/AcademiaLessonPage'
import { AcademiaManagerPage } from './pages/AcademiaManagerPage'
import { ClubSortidesListPage } from './pages/ClubSortidesListPage'
import { ClubSortidaDetailPage } from './pages/ClubSortidaDetailPage'
import { ClubSortidesManagerPage } from './pages/ClubSortidesManagerPage'
import { ClubTrainingCampsListPage } from './pages/ClubTrainingCampsListPage'
import { ClubTrainingCampDetailPage } from './pages/ClubTrainingCampDetailPage'
import { ClubTrainingCampsManagerPage } from './pages/ClubTrainingCampsManagerPage'
import { ClubExternsCrmPage } from './pages/ClubExternsCrmPage'
import { ClubCarpoolHubPage } from './pages/ClubCarpoolHubPage'
import { MissatgesPage } from './pages/MissatgesPage'
import { StatisticsPage } from './pages/StatisticsPage'
import { ForceChangePasswordModal } from './components/ForceChangePasswordModal'
import { AlertTriangle, Undo2 } from 'lucide-react'

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-base text-text-muted text-sm">
        Carregant sessió...
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return (
    <>
      <ForceChangePasswordModal />
      {children}
    </>
  )
}

const StatisticsRoute: React.FC = () => {
  const { hasStatisticsAccess } = useAuth()
  if (!hasStatisticsAccess) {
    return <Navigate to="/" replace />
  }
  return <StatisticsPage />
}

const ImpersonationBanner: React.FC = () => {
  const { user, isAdminImpersonating, restoreAdminSession } = useAuth()
  const navigate = useNavigate()

  if (!isAdminImpersonating) return null

  const handleRestore = () => {
    restoreAdminSession()
    navigate('/admin')
  }

  return (
    <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between sticky top-0 z-[60] shadow-md border-b border-white/20 animate-fade-in">
      <div className="flex items-center gap-2 max-w-xl truncate">
        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
        <span className="truncate">
          Estàs visualitzant el sistema com a <strong className="text-white underline">{user?.nom} {user?.cognoms}</strong> ({user?.rol}).
        </span>
      </div>
      <button 
        onClick={handleRestore}
        className="bg-white text-purple-900 hover:bg-purple-50 px-3 py-1 rounded-lg text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition-colors shrink-0 ml-2"
      >
        <Undo2 className="w-3.5 h-3.5" /> Tornar a l'Admin
      </button>
    </div>
  )
}

const AppContent: React.FC = () => {
  const { isEntrenador } = useAuth()
  const location = useLocation()

  // Detect standalone public form route e.g. /forms/:id (excluding builder and responses)
  const isPublicFormView = /^\/forms\/[^/]+$/.test(location.pathname) && 
    !location.pathname.endsWith('/edit') && 
    !location.pathname.endsWith('/responses')

  // Detect standalone public Magic Link Academy route: /academia/p/:token
  const isPublicAcademiaView = /^\/academia\/p\/[^/]+$/.test(location.pathname)

  // Detect standalone public Club Sortida route: /club/s/:token
  const isPublicClubSortidaView = /^\/club\/s\/[^/]+$/.test(location.pathname)

  // Detect standalone public Club Training Camp route: /club/c/:token
  const isPublicClubCampView = /^\/club\/c\/[^/]+$/.test(location.pathname)

  if (isPublicFormView) {
    return (
      <Routes>
        <Route path="/forms/:id" element={<PublicFormPage />} />
      </Routes>
    )
  }

  if (isPublicAcademiaView) {
    return (
      <Routes>
        <Route path="/academia/p/:token" element={<AcademiaLessonPage isPublicMagic />} />
      </Routes>
    )
  }

  if (isPublicClubSortidaView) {
    return (
      <Routes>
        <Route path="/club/s/:token" element={<ClubSortidaDetailPage isPublicMode />} />
      </Routes>
    )
  }

  if (isPublicClubCampView) {
    return (
      <Routes>
        <Route path="/club/c/:token" element={<ClubTrainingCampDetailPage />} />
      </Routes>
    )
  }

  return (
    <div className="min-h-screen bg-bg-base text-text-primary flex flex-col">
      <ImpersonationBanner />
      <Navbar />
      <main className="flex-1 max-w-7xl mx-auto px-4 py-4 sm:py-6 w-full">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                {isEntrenador ? <CoachSubmissionsMatrixPage /> : <CalendarPage />}
              </ProtectedRoute>
            }
          />
          <Route
            path="/hub"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                {isEntrenador ? <CoachSubmissionsMatrixPage /> : <CalendarPage />}
              </ProtectedRoute>
            }
          />
          <Route
            path="/calendar"
            element={
              <ProtectedRoute>
                <CalendarPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/weeks"
            element={
              <ProtectedRoute>
                <WeeksManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/planning"
            element={
              <ProtectedRoute>
                <TeamPlanningPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competicions/entrenador"
            element={
              <ProtectedRoute>
                <CoachCompetitionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/wellness"
            element={
              <ProtectedRoute>
                <WellnessPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/competicions/atleta"
            element={
              <ProtectedRoute>
                <AthleteCompetitionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/team-races"
            element={
              <ProtectedRoute>
                <TeamRacesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/sync-facturacio"
            element={
              <ProtectedRoute>
                <AdminBillingSyncPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/r2-storage"
            element={
              <ProtectedRoute>
                <AdminR2StoragePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/atletes"
            element={
              <ProtectedRoute>
                <AthletesManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tests"
            element={
              <ProtectedRoute>
                <TestsManagerPage />
              </ProtectedRoute>
            }
          />
          <Route path="/informe" element={<Navigate to="/" replace />} />
          <Route path="/informes" element={<Navigate to="/" replace />} />
          <Route
            path="/anuncis"
            element={
              <ProtectedRoute>
                <AnuncisPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/feedback"
            element={
              <ProtectedRoute>
                <FeedbackTicketsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/activitats"
            element={
              <ProtectedRoute>
                <ActivitatsManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/material"
            element={
              <ProtectedRoute>
                <MaterialManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/nutricio"
            element={
              <ProtectedRoute>
                <NutricioManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/factures"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/perfil"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finances"
            element={
              <ProtectedRoute>
                <FinanceAdminPage />
              </ProtectedRoute>
            }
          />
          {/* Dynamic Forms Routes */}
          <Route
            path="/forms"
            element={
              <ProtectedRoute>
                <FormsManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/entrenador/forms"
            element={
              <ProtectedRoute>
                <FormsManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/forms/:id/edit"
            element={
              <ProtectedRoute>
                <FormBuilderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/entrenador/forms/:id/edit"
            element={
              <ProtectedRoute>
                <FormBuilderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/forms/:id/responses"
            element={
              <ProtectedRoute>
                <FormResponsesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/entrenador/forms/:id/responses"
            element={
              <ProtectedRoute>
                <FormResponsesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/logs"
            element={
              <ProtectedRoute>
                <SystemLogsPage />
              </ProtectedRoute>
            }
          />
          {/* Acadèmia TrainEE Routes */}
          <Route
            path="/academia"
            element={
              <ProtectedRoute>
                <AcademiaCatalogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/academia/gestio"
            element={
              <ProtectedRoute>
                <AcademiaManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/academia/:id"
            element={
              <ProtectedRoute>
                <AcademiaLessonPage />
              </ProtectedRoute>
            }
          />
          {/* Club · Sortides Mensuals & CRM Externs */}
          <Route
            path="/club/sortides"
            element={
              <ProtectedRoute>
                <ClubSortidesListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/sortides/gestio"
            element={
              <ProtectedRoute>
                <ClubSortidesManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/sortides/:id"
            element={
              <ProtectedRoute>
                <ClubSortidaDetailPage />
              </ProtectedRoute>
            }
          />
          {/* Club · Training Camps & Stages */}
          <Route
            path="/club/camps"
            element={
              <ProtectedRoute>
                <ClubTrainingCampsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/camps/gestio"
            element={
              <ProtectedRoute>
                <ClubTrainingCampsManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/camps/:id"
            element={
              <ProtectedRoute>
                <ClubTrainingCampDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/externs"
            element={
              <ProtectedRoute>
                <ClubExternsCrmPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/club/cotxes"
            element={
              <ProtectedRoute>
                <ClubCarpoolHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/missatges"
            element={
              <ProtectedRoute>
                <MissatgesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estadistiques"
            element={
              <ProtectedRoute>
                <StatisticsRoute />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
