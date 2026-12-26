import React, { Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DialogProvider } from './context/DialogContext'
import { Navbar } from './components/Navbar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ForceChangePasswordModal } from './components/ForceChangePasswordModal'
import { useModules } from './hooks/useModules'
import type { ModuleKey } from './api/modules'
import { AlertTriangle, Undo2 } from 'lucide-react'

const LoginPage = React.lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })))
const LegalConsentPage = React.lazy(() => import('./pages/LegalConsentPage').then((m) => ({ default: m.LegalConsentPage })))
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const CalendarPage = React.lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const AthleteCompetitionsPage = React.lazy(() => import('./pages/AthleteCompetitionsPage').then((m) => ({ default: m.AthleteCompetitionsPage })))
const WellnessPage = React.lazy(() => import('./pages/WellnessPage').then((m) => ({ default: m.WellnessPage })))
const TeamRacesPage = React.lazy(() => import('./pages/TeamRacesPage').then((m) => ({ default: m.TeamRacesPage })))
const AdminDashboardPage = React.lazy(() => import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const CoachSubmissionsMatrixPage = React.lazy(() => import('./pages/CoachSubmissionsMatrixPage').then((m) => ({ default: m.CoachSubmissionsMatrixPage })))
const WeeksManagerPage = React.lazy(() => import('./pages/WeeksManagerPage').then((m) => ({ default: m.WeeksManagerPage })))
const TeamPlanningPage = React.lazy(() => import('./pages/TeamPlanningPage').then((m) => ({ default: m.TeamPlanningPage })))
const CoachCompetitionsPage = React.lazy(() => import('./pages/CoachCompetitionsPage').then((m) => ({ default: m.CoachCompetitionsPage })))
const AthletesManagerPage = React.lazy(() => import('./pages/AthletesManagerPage').then((m) => ({ default: m.AthletesManagerPage })))
const TestsManagerPage = React.lazy(() => import('./pages/TestsManagerPage').then((m) => ({ default: m.TestsManagerPage })))
const AnuncisPage = React.lazy(() => import('./pages/AnuncisPage').then((m) => ({ default: m.AnuncisPage })))
const FeedbackTicketsPage = React.lazy(() => import('./pages/FeedbackTicketsPage').then((m) => ({ default: m.FeedbackTicketsPage })))
const ActivitatsManagerPage = React.lazy(() => import('./pages/ActivitatsManagerPage').then((m) => ({ default: m.ActivitatsManagerPage })))
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const MaterialManagerPage = React.lazy(() => import('./pages/MaterialManagerPage').then((m) => ({ default: m.MaterialManagerPage })))
const NutricioManagerPage = React.lazy(() => import('./pages/NutricioManagerPage').then((m) => ({ default: m.NutricioManagerPage })))
const FinanceAdminPage = React.lazy(() => import('./pages/FinanceAdminPage').then((m) => ({ default: m.FinanceAdminPage })))
const ProfilePage = React.lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const FormsManagerPage = React.lazy(() => import('./pages/FormsManagerPage').then((m) => ({ default: m.FormsManagerPage })))
const FormBuilderPage = React.lazy(() => import('./pages/FormBuilderPage').then((m) => ({ default: m.FormBuilderPage })))
const FormResponsesPage = React.lazy(() => import('./pages/FormResponsesPage').then((m) => ({ default: m.FormResponsesPage })))
const PublicFormPage = React.lazy(() => import('./pages/PublicFormPage').then((m) => ({ default: m.PublicFormPage })))
const SystemLogsPage = React.lazy(() => import('./pages/SystemLogsPage').then((m) => ({ default: m.SystemLogsPage })))
const AdminBillingSyncPage = React.lazy(() => import('./pages/AdminBillingSyncPage').then((m) => ({ default: m.AdminBillingSyncPage })))
const AdminR2StoragePage = React.lazy(() => import('./pages/AdminR2StoragePage').then((m) => ({ default: m.AdminR2StoragePage })))
const AdminModulesPage = React.lazy(() => import('./pages/AdminModulesPage').then((m) => ({ default: m.AdminModulesPage })))
const AcademiaCatalogPage = React.lazy(() => import('./pages/AcademiaCatalogPage').then((m) => ({ default: m.AcademiaCatalogPage })))
const AcademiaLessonPage = React.lazy(() => import('./pages/AcademiaLessonPage').then((m) => ({ default: m.AcademiaLessonPage })))
const AcademiaManagerPage = React.lazy(() => import('./pages/AcademiaManagerPage').then((m) => ({ default: m.AcademiaManagerPage })))
const ClubSortidesListPage = React.lazy(() => import('./pages/ClubSortidesListPage').then((m) => ({ default: m.ClubSortidesListPage })))
const ClubSortidaDetailPage = React.lazy(() => import('./pages/ClubSortidaDetailPage').then((m) => ({ default: m.ClubSortidaDetailPage })))
const ClubSortidesManagerPage = React.lazy(() => import('./pages/ClubSortidesManagerPage').then((m) => ({ default: m.ClubSortidesManagerPage })))
const ClubTrainingCampsListPage = React.lazy(() => import('./pages/ClubTrainingCampsListPage').then((m) => ({ default: m.ClubTrainingCampsListPage })))
const ClubTrainingCampDetailPage = React.lazy(() => import('./pages/ClubTrainingCampDetailPage').then((m) => ({ default: m.ClubTrainingCampDetailPage })))
const ClubTrainingCampsManagerPage = React.lazy(() => import('./pages/ClubTrainingCampsManagerPage').then((m) => ({ default: m.ClubTrainingCampsManagerPage })))
const ClubExternsCrmPage = React.lazy(() => import('./pages/ClubExternsCrmPage').then((m) => ({ default: m.ClubExternsCrmPage })))
const ClubCarpoolHubPage = React.lazy(() => import('./pages/ClubCarpoolHubPage').then((m) => ({ default: m.ClubCarpoolHubPage })))
const MissatgesPage = React.lazy(() => import('./pages/MissatgesPage').then((m) => ({ default: m.MissatgesPage })))
const StatisticsPage = React.lazy(() => import('./pages/StatisticsPage').then((m) => ({ default: m.StatisticsPage })))

const PageFallback: React.FC = () => {
  const { t } = useTranslation()
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-text-muted text-sm">
      {t('auth.loadingSection')}
    </div>
  )
}

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth()
  const { t } = useTranslation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-base text-text-muted text-sm">
        {t('auth.loadingSession')}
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

interface RequireRoleProps {
  children: React.ReactNode
  requireAdmin?: boolean
  requireCoach?: boolean
  requireFinance?: boolean
  requireAcademiaEdit?: boolean
  requireStatistics?: boolean
  requireModule?: ModuleKey
}

const RequireRole: React.FC<RequireRoleProps> = ({
  children,
  requireAdmin,
  requireCoach,
  requireFinance,
  requireAcademiaEdit,
  requireStatistics,
  requireModule,
}) => {
  const {
    isAdmin,
    isEntrenador,
    hasFinanceAccess,
    hasAcademiaEditAccess,
    hasStatisticsAccess,
  } = useAuth()
  const { isLoading: modulesLoading, canAccessModule } = useModules()

  if (requireModule) {
    if (modulesLoading) return <PageFallback />
    if (!canAccessModule(requireModule)) return <Navigate to="/" replace />
  }
  if (requireAdmin && !isAdmin) return <Navigate to="/" replace />
  if (requireCoach && !isEntrenador) return <Navigate to="/" replace />
  if (requireFinance && !hasFinanceAccess) return <Navigate to="/" replace />
  if (requireAcademiaEdit && !hasAcademiaEditAccess) return <Navigate to="/" replace />
  if (requireStatistics && !hasStatisticsAccess) return <Navigate to="/" replace />

  return <>{children}</>
}

const GuestOnlyLoginRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth()
  if (isLoading) return <PageFallback />
  if (isAuthenticated) return <Navigate to="/" replace />
  return <LoginPage />
}

const ImpersonationBanner: React.FC = () => {
  const { user, isAdminImpersonating, restoreAdminSession } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()

  if (!isAdminImpersonating) return null

  const handleRestore = () => {
    void restoreAdminSession().then(() => navigate('/admin'))
  }

  return (
    <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between sticky top-0 z-[60] shadow-md border-b border-white/20 animate-fade-in">
      <div className="flex items-center gap-2 max-w-xl truncate">
        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
        <span className="truncate">
          {t('auth.impersonatingPrefix')} <strong className="text-white underline">{user?.nom} {user?.cognoms}</strong> ({user?.rol}).
        </span>
      </div>
      <button
        onClick={handleRestore}
        className="bg-white text-purple-900 hover:bg-purple-50 px-3 py-1 rounded-lg text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition-colors shrink-0 ml-2"
      >
        <Undo2 className="w-3.5 h-3.5" /> {t('auth.returnToAdmin')}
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

  // Detect standalone public reset password route: /reset-password
  const isPublicResetPasswordView = location.pathname === '/reset-password'

  if (isPublicResetPasswordView) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    )
  }

  if (isPublicFormView) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/forms/:id" element={<PublicFormPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    )
  }

  if (isPublicAcademiaView) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/academia/p/:token" element={<AcademiaLessonPage isPublicMagic />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    )
  }

  if (isPublicClubSortidaView) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/club/s/:token" element={<ClubSortidaDetailPage isPublicMode />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    )
  }

  if (isPublicClubCampView) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/club/c/:token" element={<ClubTrainingCampDetailPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    )
  }

  return (
    <div className="min-h-screen bg-bg-base text-text-primary flex flex-col">
      <ImpersonationBanner />
      <Navbar />
      <main className="flex-1 max-w-7xl mx-auto px-4 py-4 sm:py-6 w-full">
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/login" element={<GuestOnlyLoginRoute />} />
              <Route
                path="/legal-consent"
                element={
                  <ProtectedRoute>
                    <LegalConsentPage />
                  </ProtectedRoute>
                }
              />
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
                    <RequireRole requireCoach>
                      <WeeksManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/planning"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <TeamPlanningPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/competicions/entrenador"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <CoachCompetitionsPage />
                    </RequireRole>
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
                    <RequireRole requireAdmin>
                      <AdminDashboardPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/sync-facturacio"
                element={
                  <ProtectedRoute>
                    <RequireRole requireAdmin>
                      <AdminBillingSyncPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/r2-storage"
                element={
                  <ProtectedRoute>
                    <RequireRole requireAdmin>
                      <AdminR2StoragePage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/moduls"
                element={
                  <ProtectedRoute>
                    <RequireRole requireAdmin>
                      <AdminModulesPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/atletes"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <AthletesManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tests"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <TestsManagerPage />
                    </RequireRole>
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
                    <RequireRole requireCoach>
                      <ActivitatsManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <RequireRole requireAdmin>
                      <SettingsPage />
                    </RequireRole>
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
                    <RequireRole requireFinance>
                      <FinanceAdminPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              {/* Dynamic Forms Routes */}
              <Route
                path="/forms"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormsManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/entrenador/forms"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormsManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/forms/:id/edit"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormBuilderPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/entrenador/forms/:id/edit"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormBuilderPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/forms/:id/responses"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormResponsesPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/entrenador/forms/:id/responses"
                element={
                  <ProtectedRoute>
                    <RequireRole requireCoach>
                      <FormResponsesPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/logs"
                element={
                  <ProtectedRoute>
                    <RequireRole requireAdmin>
                      <SystemLogsPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              {/* Acadèmia TrainEE Routes */}
              <Route
                path="/academia"
                element={
                  <ProtectedRoute>
                    <RequireRole requireModule="academia">
                      <AcademiaCatalogPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/academia/gestio"
                element={
                  <ProtectedRoute>
                    <RequireRole requireModule="academia" requireAcademiaEdit>
                      <AcademiaManagerPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/academia/:id"
                element={
                  <ProtectedRoute>
                    <RequireRole requireModule="academia">
                      <AcademiaLessonPage />
                    </RequireRole>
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
                    <RequireRole requireCoach>
                      <ClubSortidesManagerPage />
                    </RequireRole>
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
                    <RequireRole requireCoach>
                      <ClubTrainingCampsManagerPage />
                    </RequireRole>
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
                    <RequireRole requireCoach>
                      <ClubExternsCrmPage />
                    </RequireRole>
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
                    <RequireRole requireStatistics>
                      <StatisticsPage />
                    </RequireRole>
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DialogProvider>
          <AppContent />
        </DialogProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
