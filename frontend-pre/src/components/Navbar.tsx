import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { 
  Trophy, 
  Activity, 
  HeartPulse, 
  Calendar, 
  LogOut, 
  Menu, 
  X, 
  Sparkles, 
  Users, 
  ShieldCheck, 
  Layers, 
  Clock, 
  ClipboardList, 
  FileText, 
  UserCheck, 
  Megaphone, 
  Bug, 
  ShoppingBag, 
  Apple, 
  Palette, 
  Settings as SettingsIcon, 
  Terminal, 
  FileSpreadsheet, 
  ChevronDown,
  Building2,
  DollarSign,
  TrendingUp,
  ArrowDownLeft,
  ArrowRightLeft,
  CreditCard,
  User,
  Zap,
  GraduationCap,
  BarChart3,
  Compass,
  Flame,
  Car,
  HardDrive,
  MessageSquare,
  Mountain
} from 'lucide-react'
import { getUnreadMessagesCount } from '../api/missatges'

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, isEntrenador, isAtleta, isAdmin, hasFinanceAccess, hasAcademiaEditAccess, hasStatisticsAccess, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState<string | null>(null)
  const [unreadMessages, setUnreadMessages] = useState<number>(0)
  
  const navRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const location = useLocation()

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Close menus on route change + refresh unread messages count
  useEffect(() => {
    setOpenDropdown(null)
    setMobileOpen(false)
    if (!isAuthenticated) return
    getUnreadMessagesCount()
      .then(setUnreadMessages)
      .catch(() => {})
  }, [location.pathname, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadMessages(0)
      return
    }
    const timer = window.setInterval(() => {
      getUnreadMessagesCount()
        .then(setUnreadMessages)
        .catch(() => {})
    }, 30000)
    return () => window.clearInterval(timer)
  }, [isAuthenticated])

  if (!isAuthenticated) return null

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const isActive = (path: string) => location.pathname === path
  const isAnyActive = (paths: string[]) => paths.some(p => location.pathname === p)

  const toggleDropdown = (key: string) => {
    setOpenDropdown(prev => prev === key ? null : key)
  }

  const trainingPaths = ['/calendar', '/wellness', '/nutricio', '/perfil', '/factures', '/competicions/atleta']
  const racesPaths = ['/competicions/atleta']
  const clubPaths = ['/club/sortides', '/club/sortides/gestio', '/club/camps', '/club/camps/gestio', '/club/externs', '/club/cotxes', '/team-races', '/anuncis', '/material', '/feedback']
  const planningPaths = ['/planning', '/competicions/entrenador', '/tests', '/weeks']
  const coachPaths = ['/dashboard', '/atletes', '/nutricio', '/entrenador/forms', '/forms']
  const adminPaths = ['/admin', '/admin/sync-facturacio', '/admin/r2-storage', '/estadistiques', '/activitats', '/forms', '/settings', '/logs']
  const financePaths = ['/finances']

  const financeSubmenu = [
    { to: '/finances?tab=graella', label: '⚡ Facturació del Mes', desc: 'Llançament periòdic de quotes i venciments', icon: Zap },
    { to: '/finances?tab=conciliacio', label: '🏦 Conciliació BBVA', desc: 'Importació CSV, semàfor 1-clic i memòria d’àlies', icon: ArrowRightLeft },
    { to: '/finances?tab=vendes', label: 'Vendes & Factures', desc: 'Factures puntuals i vendes a terminis', icon: FileText },
    { to: '/finances?tab=compres', label: 'Compres & Proveïdors', desc: 'Factures de compra i centres de cost', icon: ArrowDownLeft },
    { to: '/finances?tab=despeses', label: 'Despeses Operatives', desc: 'Nòmines, autònoms, IRPF i fixes dia 1', icon: CreditCard },
    { to: '/finances?tab=liquidacio', label: '🤝 Liquidació Entrenadors', desc: 'Venut, cobrat i impagat menys comprat', icon: Users },
    { to: '/finances?tab=resum', label: 'Visor de Marge (P&L)', desc: 'Vendes vs Compres i Despeses', icon: TrendingUp },
    { to: '/finances?tab=tresoreria', label: 'Previsió de Caixa (Cashflow)', desc: 'Flux de caixa dinàmic mòbil', icon: DollarSign },
    { to: '/club/camps/gestio', label: '🏔️ Projectes · Training Camps', desc: 'Estudis econòmics, factures, compres i % entrenadors', icon: Mountain },
    { to: '/finances?tab=config', label: 'Mestres & Configuració', desc: 'Articles, formes pagament, sèries i IVA', icon: Building2 },
  ]

  return (
    <header className="sticky top-0 z-50 px-4 py-3 max-w-7xl mx-auto w-full">
      <div className="glass-card px-4 py-2.5 flex items-center justify-between" ref={navRef}>
        {/* Brand & Badge */}
        <Link to="/" className="flex items-center gap-3 group">
          <img src="/logo.png" alt="Logo" className="h-9 w-auto transition-transform group-hover:scale-105" />
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg text-text-primary tracking-tight">TrainEE</span>
            <span className="bg-brand-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 shadow-sm">
              <Sparkles className="w-3 h-3" /> PRE
            </span>
          </div>
        </Link>

        {/* Desktop Navigation: 4 or 5 clean categorized dropdowns */}
        <nav className="hidden lg:flex items-center gap-1.5 text-xs xl:text-sm font-semibold">
          {/* 1. El meu Entrenament */}
          {isAtleta && (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('training')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'training' || isAnyActive(trainingPaths)
                    ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <Calendar className="w-4 h-4 text-brand-500" />
                <span>Entrenament</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'training' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'training' && (
                <div className="absolute left-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  <Link
                    to="/calendar"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/calendar') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-brand-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">El meu Calendari</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Disponibilitat setmanal</p>
                    </div>
                  </Link>

                  <Link
                    to="/wellness"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/wellness') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <HeartPulse className="w-4 h-4 text-emerald-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Wellness & Fatiga</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Escala Hooper i fatiga</p>
                    </div>
                  </Link>

                  <Link
                    to="/nutricio"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/nutricio') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Apple className="w-4 h-4 text-amber-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Pla Nutricional</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Carbohidrats i avituallament</p>
                    </div>
                  </Link>

                  <Link
                    to="/perfil"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/perfil') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <User className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Perfil & Facturació</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Dades fiscals i rebuts PDF</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* 2. Les meves Curses (Només Atletes - Curses d'Equip ara és a Club) */}
          {isAtleta && (
            <Link
              to="/competicions/atleta"
              className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                isAnyActive(racesPaths)
                  ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
              }`}
            >
              <Trophy className="w-4 h-4 text-rose-500" />
              <span>Les meves Curses</span>
            </Link>
          )}

          {/* 3. Club i Comunitat */}
          <div className="relative">
            <button
              onClick={() => toggleDropdown('club')}
              className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                openDropdown === 'club' || isAnyActive(clubPaths) || location.pathname.startsWith('/club')
                  ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
              }`}
            >
              <Users className="w-4 h-4 text-teal-600" />
              <span>Club</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'club' ? 'rotate-180' : ''}`} />
            </button>

            {openDropdown === 'club' && (
              <div className="absolute left-0 mt-2 w-72 max-h-[82vh] overflow-y-auto glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                <Link
                  to="/club/sortides"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/club/sortides') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Compass className="w-4 h-4 text-brand-500" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Sortides del Club</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Tracks GPX, cotxes i àlbum de fotos</p>
                  </div>
                </Link>

                <Link
                  to="/team-races"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/team-races') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Curses del Club</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Curses d'equip, modalitats i tracks</p>
                  </div>
                </Link>

                <Link
                  to="/club/camps"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/club/camps') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Mountain className="w-4 h-4 text-indigo-600" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Training Camps</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Stages, nivells, GPX i inscripcions</p>
                  </div>
                </Link>

                <Link
                  to="/club/cotxes"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/club/cotxes') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Car className="w-4 h-4 text-indigo-600" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Compartir Cotxe</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Sortides, curses i training camps</p>
                  </div>
                </Link>

                {(isEntrenador || isAdmin) && (
                  <>
                    <Link
                      to="/club/sortides/gestio"
                      className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                        isActive('/club/sortides/gestio') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      }`}
                    >
                      <Car className="w-4 h-4 text-indigo-600" />
                      <div>
                        <p className="font-bold text-text-primary leading-tight">Gestió Sortides &amp; Cotxes</p>
                        <p className="text-[11px] text-text-muted mt-0.5">Publicar sortides i coordinar places</p>
                      </div>
                    </Link>

                    <Link
                      to="/club/camps/gestio"
                      className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                        isActive('/club/camps/gestio') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      }`}
                    >
                      <Mountain className="w-4 h-4 text-indigo-600" />
                      <div>
                        <p className="font-bold text-text-primary leading-tight">Gestió Training Camps (Projectes)</p>
                        <p className="text-[11px] text-text-muted mt-0.5">Projectes: P&amp;L, factures, compres i %</p>
                      </div>
                    </Link>

                    <Link
                      to="/club/externs"
                      className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                        isActive('/club/externs') ? 'bg-rose-50 text-rose-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      }`}
                    >
                      <Flame className="w-4 h-4 text-rose-500" />
                      <div>
                        <p className="font-bold text-text-primary leading-tight">CRM Externs</p>
                        <p className="text-[11px] text-text-muted mt-0.5">Contactes, CSV i inscrits al club</p>
                      </div>
                    </Link>
                    <div className="my-1 border-t border-border" />
                  </>
                )}

                <Link
                  to="/anuncis"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/anuncis') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Megaphone className="w-4 h-4 text-amber-500" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Tauler d'Anuncis</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Material de segona mà i avisos</p>
                  </div>
                </Link>

                <Link
                  to="/material"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/material') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 text-emerald-500" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Equipament & Roba</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Catàleg oficial i comandes</p>
                  </div>
                </Link>

                <Link
                  to="/feedback"
                  className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                    isActive('/feedback') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <Bug className="w-4 h-4 text-purple-500" />
                  <div>
                    <p className="font-bold text-text-primary leading-tight">Bústia de Feedback</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Bugs i peticions de millora</p>
                  </div>
                </Link>

                <Link
                  to="/missatges"
                  className={`px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 transition-colors ${
                    isActive('/missatges') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4 text-brand-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Missatges Interns</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Xat directe i sol·licituds de cotxe</p>
                    </div>
                  </div>
                  {unreadMessages > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-brand-500 text-white text-[10px] font-black">
                      {unreadMessages}
                    </span>
                  )}
                </Link>
              </div>
            )}
          </div>

          {/* 3b. Acadèmia TrainEE */}
          {hasAcademiaEditAccess ? (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('academia')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'academia' || location.pathname.startsWith('/academia')
                    ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-brand-500" />
                <span>Acadèmia</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'academia' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'academia' && (
                <div className="absolute left-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  <Link
                    to="/academia"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/academia') ? 'bg-brand-50 text-brand-600 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 text-brand-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Catàleg de Lliçons</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Vídeos, píndoles i recursos</p>
                    </div>
                  </Link>

                  <Link
                    to="/academia/gestio"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/academia/gestio') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Gestió & Analítica</p>
                      <p className="text-[11px] text-text-muted mt-0.5">Publicar vídeos, Magic Links i % vist</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/academia"
              className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                location.pathname.startsWith('/academia')
                  ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-brand-500" />
              <span>Acadèmia</span>
            </Link>
          )}

          {/* 4. Planificació (Only if coach or admin) */}
          {(isEntrenador || isAdmin) && (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('planning')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'planning' || isAnyActive(planningPaths)
                    ? 'bg-indigo-50 text-indigo-700 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <Layers className="w-4 h-4 text-indigo-500" />
                <span>Planificació</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'planning' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'planning' && (
                <div className="absolute left-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  <Link
                    to="/planning"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/planning') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Layers className="w-4 h-4 text-indigo-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Planning per Setmanes</p>
                      <p className="text-[11px] text-text-muted">Macrocicles, curses, tests i nutrició</p>
                    </div>
                  </Link>

                  <Link
                    to="/competicions/entrenador"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/competicions/entrenador') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Trophy className="w-4 h-4 text-rose-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Curses dels Atletes</p>
                      <p className="text-[11px] text-text-muted">Aprovació i programació</p>
                    </div>
                  </Link>

                  <Link
                    to="/tests"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/tests') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <ClipboardList className="w-4 h-4 text-purple-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Proves Físiques & Tests</p>
                      <p className="text-[11px] text-text-muted">Traspàs i recordatoris</p>
                    </div>
                  </Link>

                  <Link
                    to="/weeks"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/weeks') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-slate-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Gestor de Setmanes</p>
                      <p className="text-[11px] text-text-muted">Obertura i tancament</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* 5. Gestió Entrenador (Only if coach or admin) */}
          {(isEntrenador || isAdmin) && (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('coach')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'coach' || isAnyActive(coachPaths)
                    ? 'bg-blue-50 text-blue-700 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <Activity className="w-4 h-4 text-blue-500" />
                <span>Entrenador</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'coach' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'coach' && (
                <div className="absolute left-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  <Link
                    to="/dashboard"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/dashboard') ? 'bg-blue-50 text-blue-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Activity className="w-4 h-4 text-blue-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Matriu de Disponibilitats</p>
                      <p className="text-[11px] text-text-muted">Semàfor wellness i estat</p>
                    </div>
                  </Link>

                  <Link
                    to="/atletes"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/atletes') ? 'bg-blue-50 text-blue-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-teal-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Gestió d'Atletes</p>
                      <p className="text-[11px] text-text-muted">Actius, inactius i dades</p>
                    </div>
                  </Link>

                  <Link
                    to="/nutricio"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/nutricio') ? 'bg-blue-50 text-blue-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Apple className="w-4 h-4 text-amber-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Estratègia Nutricional</p>
                      <p className="text-[11px] text-text-muted">Plans, revisions i avituallament</p>
                    </div>
                  </Link>

                  <Link
                    to="/entrenador/forms"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/entrenador/forms') || isActive('/forms') ? 'bg-blue-50 text-blue-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Formularis Dinàmics</p>
                      <p className="text-[11px] text-text-muted">Qüestionaris d'alta & respostes</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* 5. Administració i Finances (Si té permís: Admin o Coach autoritzat) */}
          {hasFinanceAccess && (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('finances')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'finances' || isAnyActive(financePaths)
                    ? 'bg-emerald-100 text-emerald-800 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>Administració</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'finances' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'finances' && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[82vh] overflow-y-auto glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  {financeSubmenu.map(item => {
                    const Icon = item.icon
                    const isItemActive = item.to.startsWith('/finances')
                      ? location.pathname === '/finances' && location.search === item.to.replace('/finances', '')
                      : location.pathname === item.to
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpenDropdown(null)}
                        className={`px-3 py-2 rounded-xl flex items-center gap-3 transition-colors ${
                          isItemActive ? 'bg-emerald-50 text-emerald-800 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                        }`}
                      >
                        <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 flex-shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-text-primary leading-tight text-xs">{item.label}</p>
                          <p className="text-[11px] text-text-muted leading-tight mt-0.5">{item.desc}</p>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. Sistema & Admin */}
          {isAdmin && (
            <div className="relative">
              <button
                onClick={() => toggleDropdown('admin')}
                className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                  openDropdown === 'admin' || isAnyActive(adminPaths)
                    ? 'bg-purple-100 text-purple-800 font-bold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-purple-600" />
                <span>Admin</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'admin' ? 'rotate-180' : ''}`} />
              </button>

              {openDropdown === 'admin' && (
                <div className="absolute right-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                  <Link
                    to="/admin"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/admin') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-purple-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Panell d'Usuaris</p>
                      <p className="text-[11px] text-text-muted">Impersonació d'atletes/tècnics</p>
                    </div>
                  </Link>

                  <Link
                    to="/activitats"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/activitats') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Palette className="w-4 h-4 text-rose-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Esports & Activitats</p>
                      <p className="text-[11px] text-text-muted">Colors, icones i ordre</p>
                    </div>
                  </Link>

                  <Link
                    to="/forms"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/forms') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-teal-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Formularis Dinàmics</p>
                      <p className="text-[11px] text-text-muted">Enquestes i qüestionaris</p>
                    </div>
                  </Link>

                  <Link
                    to="/admin/sync-facturacio"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/admin/sync-facturacio') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Quadratura Datos Facturación</p>
                      <p className="text-[11px] text-text-muted">Volcat ad-hoc cap a fitxes i UNEs</p>
                    </div>
                  </Link>

                  <Link
                    to="/admin/r2-storage"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/admin/r2-storage') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <HardDrive className="w-4 h-4 text-orange-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Monitor d'Emmagatzematge</p>
                      <p className="text-[11px] text-text-muted">Consum vs 10 GB, carpetes i top fitxers</p>
                    </div>
                  </Link>

                  <Link
                    to="/estadistiques"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/estadistiques') ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Estadístiques</p>
                      <p className="text-[11px] text-text-muted">Onboarding, retenció, baixes i MRR</p>
                    </div>
                  </Link>

                  <Link
                    to="/settings"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/settings') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <SettingsIcon className="w-4 h-4 text-slate-500" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Configuració Cron</p>
                      <p className="text-[11px] text-text-muted">Tasques automàtiques</p>
                    </div>
                  </Link>

                  <Link
                    to="/logs"
                    className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${
                      isActive('/logs') ? 'bg-purple-50 text-purple-700 font-bold' : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <Terminal className="w-4 h-4 text-slate-700" />
                    <div>
                      <p className="font-bold text-text-primary leading-tight">Logs del Sistema</p>
                      <p className="text-[11px] text-text-muted">Registre d'auditoria tècnica</p>
                    </div>
                  </Link>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* User Profile & Actions */}
        <div className="hidden lg:flex items-center gap-2">
          {hasStatisticsAccess && !isAdmin && (
            <Link
              to="/estadistiques"
              title="Estadístiques"
              className={`px-2.5 py-2 rounded-xl transition-colors inline-flex items-center gap-1.5 text-xs font-bold ${
                isActive('/estadistiques')
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-text-secondary hover:text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span className="hidden xl:inline">Estadístiques</span>
            </Link>
          )}
          <Link
            to="/missatges"
            title="Missatgeria Interna"
            className={`relative p-2 rounded-xl transition-colors ${
              isActive('/missatges')
                ? 'bg-brand-50 text-brand-600'
                : 'text-text-secondary hover:text-brand-500 hover:bg-brand-50'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            {unreadMessages > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </Link>
          <Link
            to="/perfil"
            className={`flex items-center gap-2 pl-3 py-1 pr-2.5 rounded-xl border border-transparent hover:border-brand-200 hover:bg-brand-50/50 transition-all ${
              isActive('/perfil') ? 'bg-brand-50 border-brand-200 shadow-xs' : ''
            }`}
            title="El meu perfil i dades de facturació"
          >
            <div className="w-8 h-8 rounded-full bg-brand-50 text-brand-600 font-bold text-xs flex items-center justify-center border border-brand-200 shadow-xs">
              {user?.nom?.charAt(0) || 'U'}
            </div>
            <div className="text-left text-xs">
              <p className="font-semibold text-text-primary leading-tight">{user?.nom}</p>
              <p className="text-text-muted capitalize">{user?.rol}</p>
            </div>
          </Link>
          <button
            onClick={handleLogout}
            title="Tancar sessió"
            className="p-2 text-text-muted hover:text-brand-500 hover:bg-brand-50 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile messaging shortcut + menu button */}
        <div className="lg:hidden flex items-center gap-1.5">
          <Link
            to="/missatges"
            title="Missatges"
            className={`relative p-2 rounded-xl ${
              isActive('/missatges') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            {unreadMessages > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </Link>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 text-text-secondary hover:bg-bg-hover rounded-xl"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer (Clean categorized layout) */}
      {mobileOpen && (
        <div className="lg:hidden glass-card mt-2 p-4 flex flex-col gap-4 animate-fade-in max-h-[85vh] overflow-y-auto">
          {/* User Profile Header */}
          <div className="pb-3 border-b border-border flex items-center justify-between">
            <Link 
              to="/perfil" 
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              <div className="w-9 h-9 rounded-full bg-brand-50 text-brand-600 font-bold text-sm flex items-center justify-center border border-brand-200">
                {user?.nom?.charAt(0)}
              </div>
              <div>
                <p className="font-bold text-sm text-text-primary">{user?.nom} {user?.cognoms}</p>
                <p className="text-xs text-text-muted">{user?.email} • <span className="capitalize">{user?.rol}</span></p>
              </div>
            </Link>
            <button
              onClick={handleLogout}
              className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
              title="Tancar sessió"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Section 1: El meu Entrenament */}
          {isAtleta && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-brand-500" />
                El meu Entrenament
              </p>
              <Link
                to="/calendar"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/calendar') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Calendar className="w-4 h-4 text-brand-500" /> El meu Calendari
              </Link>
              <Link
                to="/wellness"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/wellness') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <HeartPulse className="w-4 h-4 text-emerald-500" /> Wellness & Fatiga
              </Link>
              <Link
                to="/nutricio"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/nutricio') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Apple className="w-4 h-4 text-amber-500" /> Estratègia Nutricional
              </Link>
              <Link
                to="/competicions/atleta"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/competicions/atleta') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Trophy className="w-4 h-4 text-rose-500" /> Les meves Curses (Obj. A/B/C)
              </Link>
              <Link
                to="/perfil"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/perfil') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <User className="w-4 h-4 text-emerald-600" /> El meu Perfil & Facturació
              </Link>
            </div>
          )}

          {/* Section 3: Club */}
          <div className="space-y-1 pt-2 border-t border-border">
            <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-600" />
              Club
            </p>
            <Link
              to="/club/sortides"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/club/sortides') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Compass className="w-4 h-4 text-brand-500" /> Sortides del Club
            </Link>
            <Link
              to="/team-races"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/team-races') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-500" /> Curses del Club (Team Hub)
            </Link>
            <Link
              to="/club/camps"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/club/camps') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Mountain className="w-4 h-4 text-indigo-600" /> Training Camps
            </Link>
            <Link
              to="/club/cotxes"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/club/cotxes') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Car className="w-4 h-4 text-indigo-600" /> Compartir Cotxe
            </Link>
            {(isEntrenador || isAdmin) && (
              <>
                <Link
                  to="/club/sortides/gestio"
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                    isActive('/club/sortides/gestio') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                  }`}
                >
                  <Car className="w-4 h-4 text-indigo-600" /> Gestió Sortides &amp; Cotxes
                </Link>
                <Link
                  to="/club/camps/gestio"
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                    isActive('/club/camps/gestio') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                  }`}
                >
                  <Mountain className="w-4 h-4 text-indigo-600" /> Gestió Training Camps (Projectes)
                </Link>
                <Link
                  to="/club/externs"
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                    isActive('/club/externs') ? 'bg-rose-50 text-rose-700' : 'text-text-secondary hover:bg-bg-hover'
                  }`}
                >
                  <Flame className="w-4 h-4 text-rose-500" /> CRM Externs
                </Link>
              </>
            )}
            <Link
              to="/anuncis"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/anuncis') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Megaphone className="w-4 h-4 text-amber-500" /> Tauler d'Anuncis
            </Link>
            <Link
              to="/material"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/material') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <ShoppingBag className="w-4 h-4 text-emerald-500" /> Equipament & Roba
            </Link>
            <Link
              to="/feedback"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/feedback') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <Bug className="w-4 h-4 text-purple-500" /> Bústia de Feedback & Bugs
            </Link>
            <Link
              to="/missatges"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2.5 transition-colors ${
                isActive('/missatges') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-brand-500" /> Missatges Interns
              </span>
              {unreadMessages > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                  {unreadMessages}
                </span>
              )}
            </Link>
          </div>

          {/* Section 3b: Acadèmia TrainEE */}
          <div className="space-y-1 pt-2 border-t border-border">
            <p className="text-[11px] font-bold text-brand-700 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-brand-500" />
              Acadèmia TrainEE
            </p>
            <Link
              to="/academia"
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                isActive('/academia') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <GraduationCap className="w-4 h-4 text-brand-500" /> Biblioteca de Lliçons i Vídeos
            </Link>
            {hasAcademiaEditAccess && (
              <Link
                to="/academia/gestio"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/academia/gestio') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-indigo-600" /> Backoffice Acadèmia & Analítica
              </Link>
            )}
          </div>

          {/* Section 4: Planificació & Temporada (Coach/Admin) */}
          {(isEntrenador || isAdmin) && (
            <div className="space-y-1 pt-2 border-t border-border">
              <p className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                Planificació & Temporada
              </p>
              <Link
                to="/planning"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/planning') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Layers className="w-4 h-4 text-indigo-500" /> Planning per Setmanes
              </Link>
              <Link
                to="/competicions/entrenador"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/competicions/entrenador') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Trophy className="w-4 h-4 text-rose-500" /> Curses dels Atletes
              </Link>
              <Link
                to="/tests"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/tests') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <ClipboardList className="w-4 h-4 text-purple-600" /> Proves Físiques & Tests
              </Link>
              <Link
                to="/weeks"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/weeks') ? 'bg-indigo-50 text-indigo-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Clock className="w-4 h-4 text-slate-500" /> Gestor de Setmanes
              </Link>
            </div>
          )}

          {/* Section 5: Gestió Entrenador (Coach/Admin) */}
          {(isEntrenador || isAdmin) && (
            <div className="space-y-1 pt-2 border-t border-border">
              <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-blue-500" />
                Gestió Entrenador
              </p>
              <Link
                to="/dashboard"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/dashboard') ? 'bg-blue-50 text-blue-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Activity className="w-4 h-4 text-blue-500" /> Matriu de Disponibilitats
              </Link>
              <Link
                to="/atletes"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/atletes') ? 'bg-blue-50 text-blue-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <UserCheck className="w-4 h-4 text-teal-600" /> Gestió d'Atletes
              </Link>
              <Link
                to="/nutricio"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/nutricio') ? 'bg-blue-50 text-blue-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Apple className="w-4 h-4 text-amber-500" /> Estratègia Nutricional
              </Link>
              <Link
                to="/entrenador/forms"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/entrenador/forms') || isActive('/forms') ? 'bg-blue-50 text-blue-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 text-indigo-500" /> Formularis Dinàmics
              </Link>
            </div>
          )}

          {/* Estadístiques (mòbil per no-admin amb permís) */}
          {hasStatisticsAccess && !isAdmin && (
            <div className="space-y-1 pt-2 border-t border-border">
              <Link
                to="/estadistiques"
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors ${
                  isActive('/estadistiques') ? 'bg-indigo-100 text-indigo-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-indigo-600" /> Estadístiques
              </Link>
            </div>
          )}

          {/* Section: Administració i Finances (Si té permís) */}
          {hasFinanceAccess && (
            <div className="space-y-1 pt-2 border-t border-border">
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                Mòdul d'Administració
              </p>
              {financeSubmenu.map(item => {
                const Icon = item.icon
                const isItemActive = item.to.startsWith('/finances')
                  ? location.pathname === '/finances' && location.search === item.to.replace('/finances', '')
                  : location.pathname === item.to
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                      isItemActive ? 'bg-emerald-100 text-emerald-800' : 'text-text-secondary hover:bg-bg-hover'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          )}

          {/* Section 5: Admin */}
          {isAdmin && (
            <div className="space-y-1 pt-2 border-t border-border">
              <p className="text-[11px] font-bold text-purple-700 uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                Administració & Sistema
              </p>
              <Link
                to="/admin"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/admin') ? 'bg-purple-100 text-purple-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-purple-600" /> Panell d'Usuaris (Impersonar)
              </Link>
              <Link
                to="/activitats"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/activitats') ? 'bg-purple-50 text-purple-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Palette className="w-4 h-4 text-rose-500" /> Esports & Activitats
              </Link>
              <Link
                to="/forms"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/forms') ? 'bg-purple-50 text-purple-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 text-teal-600" /> Formularis Dinàmics
              </Link>
              <Link
                to="/admin/sync-facturacio"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/admin/sync-facturacio') ? 'bg-purple-100 text-purple-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <ArrowRightLeft className="w-4 h-4 text-purple-600" /> Quadratura Datos Facturación
              </Link>
              <Link
                to="/admin/r2-storage"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/admin/r2-storage') ? 'bg-purple-100 text-purple-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <HardDrive className="w-4 h-4 text-orange-500" /> Monitor d'Emmagatzematge
              </Link>
              <Link
                to="/estadistiques"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/estadistiques') ? 'bg-indigo-100 text-indigo-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-indigo-600" /> Estadístiques
              </Link>
              <Link
                to="/settings"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/settings') ? 'bg-purple-50 text-purple-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <SettingsIcon className="w-4 h-4 text-slate-500" /> Configuració Cron
              </Link>
              <Link
                to="/logs"
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors ${
                  isActive('/logs') ? 'bg-purple-50 text-purple-700' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <Terminal className="w-4 h-4 text-slate-700" /> Logs del Sistema
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
