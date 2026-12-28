import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { LanguageSwitcher } from './LanguageSwitcher'
import {
  LogOut,
  Menu,
  X,
  ChevronDown,
  BarChart3,
  MessageSquare
} from 'lucide-react'
import { getUnreadMessagesCount } from '../api/missatges'
import { useModules } from '../hooks/useModules'
import {
  USER_MENU_ACTIVE_PATHS,
  USER_MENU_ITEMS,
  getVisibleNavGroups,
  isNavGroupActive,
  isNavItemActive,
  type NavVisibilityContext
} from '../config/navigation'

export const Navbar: React.FC = () => {
  const { t } = useTranslation()
  const {
    user,
    isAuthenticated,
    isEntrenador,
    isAtleta,
    isAdmin,
    hasFinanceAccess,
    hasAcademiaEditAccess,
    hasStatisticsAccess,
    logout
  } = useAuth()
  const { canAccessModule } = useModules()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mobileUserMenuOpen, setMobileUserMenuOpen] = useState(false)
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

  const [prevPathname, setPrevPathname] = useState(location.pathname)
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname)
    setOpenDropdown(null)
    setMobileOpen(false)
    setMobileUserMenuOpen(false)
  }

  // Refresh unread messages count on route change
  useEffect(() => {
    if (!isAuthenticated) return
    getUnreadMessagesCount()
      .then(setUnreadMessages)
      .catch(() => {})
  }, [location.pathname, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) return
    const pollUnread = () => {
      if (document.visibilityState === 'hidden' || location.pathname === '/missatges') return
      getUnreadMessagesCount()
        .then(setUnreadMessages)
        .catch(() => {})
    }
    const timer = window.setInterval(pollUnread, 30000)
    document.addEventListener('visibilitychange', pollUnread)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', pollUnread)
    }
  }, [isAuthenticated, location.pathname])

  const displayedUnread = isAuthenticated ? unreadMessages : 0

  if (!isAuthenticated) return null

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const isActive = (path: string) => location.pathname === path
  const isAnyActive = (paths: string[]) => paths.some(p => location.pathname === p)

  const toggleDropdown = (key: string) => {
    setOpenDropdown(prev => (prev === key ? null : key))
  }

  const hasAcademiaAccess = canAccessModule('academia')

  const visibilityCtx: NavVisibilityContext = {
    isAtleta,
    isEntrenador,
    isAdmin,
    hasFinanceAccess,
    hasAcademiaAccess,
    hasAcademiaEditAccess: hasAcademiaAccess && hasAcademiaEditAccess,
    hasStatisticsAccess
  }

  const visibleGroups = getVisibleNavGroups(visibilityCtx)

  return (
    <header className="sticky top-0 z-50 px-4 py-3 max-w-7xl mx-auto w-full">
      <div className="glass-card px-4 py-2.5 flex items-center justify-between" ref={navRef}>
        {/* Brand */}
        <Link to="/" className="flex items-center gap-3 group">
          <img src="/logo.png" alt="Logo" className="h-9 w-auto transition-transform group-hover:scale-105" />
          <div className="flex items-center gap-2">
            <span className="font-bold text-lg text-text-primary tracking-tight">TrainEE</span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1.5 text-xs xl:text-sm font-semibold">
          {visibleGroups.map(group => {
            const GroupIcon = group.icon
            const groupActive = isNavGroupActive(group, location.pathname)
            const directLinkTo = group.directLinkWhen ? group.directLinkWhen(visibilityCtx) : null
            const standaloneAfter =
              group.desktopStandaloneAfter && group.desktopStandaloneAfter.visible(visibilityCtx)
                ? group.desktopStandaloneAfter
                : null
            const StandaloneIcon = standaloneAfter?.icon
            const desktopItems = group.visibleItems.filter(item => !item.mobileOnly)

            return (
              <React.Fragment key={group.id}>
                {directLinkTo ? (
                  <Link
                    to={directLinkTo}
                    className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                      groupActive
                        ? group.desktopButtonActiveClass
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                    }`}
                  >
                    <GroupIcon className={`w-4 h-4 ${group.iconClass}`} />
                    <span>{t(group.labelKey)}</span>
                  </Link>
                ) : (
                  <div className="relative">
                    <button
                      onClick={() => toggleDropdown(group.id)}
                      className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                        openDropdown === group.id || groupActive
                          ? group.desktopButtonActiveClass
                          : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                      }`}
                    >
                      <GroupIcon className={`w-4 h-4 ${group.iconClass}`} />
                      <span>{t(group.labelKey)}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${openDropdown === group.id ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {openDropdown === group.id && (
                      <div
                        className={`absolute ${
                          group.dropdownAlign === 'right' ? 'right-0' : 'left-0'
                        } mt-2 ${
                          group.dropdownWidthClass
                        } glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium`}
                      >
                        {desktopItems.map(item => {
                          const ItemIcon = item.icon
                          const active = isNavItemActive(item, location.pathname, location.search)

                          if (group.financeStyle) {
                            return (
                              <Link
                                key={item.to}
                                to={item.to}
                                onClick={() => setOpenDropdown(null)}
                                className={`px-3 py-2 rounded-xl flex items-center gap-3 transition-colors ${
                                  active
                                    ? item.activeClass
                                    : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                                }`}
                              >
                                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 flex-shrink-0">
                                  <ItemIcon className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-bold text-text-primary leading-tight text-xs">{t(item.labelKey)}</p>
                                  {item.descKey && (
                                    <p className="text-[11px] text-text-muted leading-tight mt-0.5">{t(item.descKey)}</p>
                                  )}
                                </div>
                              </Link>
                            )
                          }

                          return (
                            <React.Fragment key={item.to}>
                              <Link
                                to={item.to}
                                onClick={() => setOpenDropdown(null)}
                                className={`px-3 py-2.5 rounded-xl flex items-center ${
                                  item.badge === 'unread' ? 'justify-between ' : ''
                                }gap-2.5 transition-colors ${
                                  active
                                    ? item.activeClass
                                    : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <ItemIcon className={`w-4 h-4 ${item.iconClass}`} />
                                  <div>
                                    <p className="font-bold text-text-primary leading-tight">{t(item.labelKey)}</p>
                                    {item.descKey && (
                                      <p
                                        className={`text-[11px] text-text-muted${
                                          group.compactDescSpacing ? '' : ' mt-0.5'
                                        }`}
                                      >
                                        {t(item.descKey)}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                {item.badge === 'unread' && displayedUnread > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-brand-500 text-white text-[10px] font-black">
                                    {displayedUnread}
                                  </span>
                                )}
                              </Link>
                              {item.dividerAfter && <div className="my-1 border-t border-border" />}
                            </React.Fragment>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {standaloneAfter && StandaloneIcon && (
                  <Link
                    to={standaloneAfter.to}
                    className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                      isAnyActive(standaloneAfter.activePaths)
                        ? 'bg-brand-50 text-brand-600 font-bold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
                    }`}
                  >
                    <StandaloneIcon className={`w-4 h-4 ${standaloneAfter.iconClass}`} />
                    <span>{t(standaloneAfter.labelKey)}</span>
                  </Link>
                )}
              </React.Fragment>
            )
          })}
        </nav>

        {/* User Profile & Actions */}
        <div className="hidden lg:flex items-center gap-2">
          {hasStatisticsAccess && !isAdmin && (
            <Link
              to="/estadistiques"
              title={t('nav.statistics')}
              className={`px-2.5 py-2 rounded-xl transition-colors inline-flex items-center gap-1.5 text-xs font-bold ${
                isActive('/estadistiques')
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-text-secondary hover:text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span className="hidden xl:inline">{t('nav.statistics')}</span>
            </Link>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('user')}
              aria-expanded={openDropdown === 'user'}
              className={`flex items-center gap-2 pl-2.5 py-1 pr-2.5 rounded-xl border transition-all ${
                openDropdown === 'user' || isAnyActive(USER_MENU_ACTIVE_PATHS)
                  ? 'bg-brand-50 border-brand-200 shadow-xs'
                  : 'border-transparent hover:border-brand-200 hover:bg-brand-50/50'
              }`}
              title={t('nav.profileTitle')}
            >
              <div className="relative w-8 h-8 rounded-full bg-brand-50 text-brand-600 font-bold text-xs flex items-center justify-center border border-brand-200 shadow-xs">
                {user?.nom?.charAt(0) || 'U'}
                {displayedUnread > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                    {displayedUnread > 99 ? '99+' : displayedUnread}
                  </span>
                )}
              </div>
              <div className="text-left text-xs">
                <p className="font-semibold text-text-primary leading-tight">{user?.nom}</p>
                <p className="text-text-muted capitalize">{user?.rol}</p>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-text-muted transition-transform ${openDropdown === 'user' ? 'rotate-180' : ''}`}
              />
            </button>

            {openDropdown === 'user' && (
              <div className="absolute right-0 mt-2 w-64 glass-card bg-bg-surface p-2 rounded-2xl shadow-xl border border-border flex flex-col gap-1 z-50 animate-fade-in text-xs font-medium">
                {USER_MENU_ITEMS.map(item => {
                  const ItemIcon = item.icon
                  const active = isNavItemActive(item, location.pathname, location.search)
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setOpenDropdown(null)}
                      className={`px-3 py-2.5 rounded-xl flex items-center ${
                        item.badge === 'unread' ? 'justify-between ' : ''
                      }gap-2.5 transition-colors ${
                        active
                          ? item.activeClass
                          : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <ItemIcon className={`w-4 h-4 ${item.iconClass}`} />
                        <div>
                          <p className="font-bold text-text-primary leading-tight">{t(item.labelKey)}</p>
                          {item.descKey && (
                            <p className="text-[11px] text-text-muted mt-0.5">{t(item.descKey)}</p>
                          )}
                        </div>
                      </div>
                      {item.badge === 'unread' && displayedUnread > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                          {displayedUnread > 99 ? '99+' : displayedUnread}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
          <LanguageSwitcher compact />
          <button
            onClick={handleLogout}
            title={t('common.logout')}
            aria-label={t('common.logout')}
            className="p-2 text-text-muted hover:text-brand-500 hover:bg-brand-50 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile messaging shortcut + menu button */}
        <div className="lg:hidden flex items-center gap-1.5">
          <Link
            to="/missatges"
            title={t('nav.messagesShort')}
            className={`relative p-2 rounded-xl ${
              isActive('/missatges') ? 'bg-brand-50 text-brand-600' : 'text-text-secondary hover:bg-bg-hover'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            {displayedUnread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                {displayedUnread > 99 ? '99+' : displayedUnread}
              </span>
            )}
          </Link>
          <button
            onClick={() => {
              const next = !mobileOpen
              setMobileOpen(next)
              if (!next) setMobileUserMenuOpen(false)
            }}
            aria-label={mobileOpen ? t('common.close') : 'Menu'}
            className="p-2 text-text-secondary hover:bg-bg-hover rounded-xl"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden glass-card mt-2 p-4 flex flex-col gap-4 animate-fade-in max-h-[85vh] overflow-y-auto">
          {/* User Profile Header & Collapsible Menu */}
          <div className="pb-3 border-b border-border space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileUserMenuOpen(prev => !prev)}
                aria-expanded={mobileUserMenuOpen}
                className="flex-1 flex items-center justify-between gap-2 text-left hover:opacity-80 transition-opacity"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-9 h-9 rounded-full bg-brand-50 text-brand-600 font-bold text-sm flex items-center justify-center border border-brand-200 flex-shrink-0">
                    {user?.nom?.charAt(0)}
                    {displayedUnread > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                        {displayedUnread > 99 ? '99+' : displayedUnread}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-text-primary truncate">{user?.nom} {user?.cognoms}</p>
                    <p className="text-xs text-text-muted truncate">
                      {user?.email} • <span className="capitalize">{user?.rol}</span>
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-text-muted flex-shrink-0 transition-transform ${mobileUserMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <button
                onClick={handleLogout}
                className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors flex-shrink-0"
                title={t('common.logout')}
                aria-label={t('common.logout')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {mobileUserMenuOpen && (
              <div className="space-y-1 pl-2 pt-1">
                {USER_MENU_ITEMS.map(item => {
                  const ItemIcon = item.icon
                  const active = isNavItemActive(item, location.pathname, location.search)
                  const activeCls = item.mobileActiveClass || item.activeClass
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => {
                        setMobileOpen(false)
                        setMobileUserMenuOpen(false)
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center ${
                        item.badge === 'unread' ? 'justify-between ' : ''
                      }gap-2.5 transition-colors ${
                        active ? activeCls : 'text-text-secondary hover:bg-bg-hover'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <ItemIcon className={`w-4 h-4 ${item.iconClass}`} />
                        <span>{t(item.mobileLabelKey || item.labelKey)}</span>
                      </span>
                      {item.badge === 'unread' && displayedUnread > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                          {displayedUnread > 99 ? '99+' : displayedUnread}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Categorized Navigation Sections */}
          {visibleGroups.map((group, index) => {
            const GroupIcon = group.icon
            const showStatsBeforeFinances = group.id === 'finances' && hasStatisticsAccess && !isAdmin

            return (
              <React.Fragment key={group.id}>
                {showStatsBeforeFinances && (
                  <div className="space-y-1 pt-2 border-t border-border">
                    <Link
                      to="/estadistiques"
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors ${
                        isActive('/estadistiques') ? 'bg-indigo-100 text-indigo-800' : 'text-text-secondary hover:bg-bg-hover'
                      }`}
                    >
                      <BarChart3 className="w-4 h-4 text-indigo-600" /> {t('nav.statistics')}
                    </Link>
                  </div>
                )}

                <div className={`space-y-1${index === 0 ? '' : ' pt-2 border-t border-border'}`}>
                  <p
                    className={`text-[11px] font-bold ${group.mobileHeadingClass} uppercase tracking-wider px-2 mb-1.5 flex items-center gap-1.5`}
                  >
                    <GroupIcon className={`w-3.5 h-3.5 ${group.iconClass}`} />
                    {t(group.mobileHeadingKey)}
                  </p>
                  {group.visibleItems.map(item => {
                    const ItemIcon = item.icon
                    const active = isNavItemActive(item, location.pathname, location.search)
                    const activeCls = item.mobileActiveClass || item.activeClass

                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center ${
                          item.badge === 'unread' ? 'justify-between ' : ''
                        }gap-2.5 transition-colors ${
                          active ? activeCls : 'text-text-secondary hover:bg-bg-hover'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <ItemIcon
                            className={`w-4 h-4 ${item.iconClass}${group.financeStyle ? ' flex-shrink-0' : ''}`}
                          />
                          <span>{t(item.mobileLabelKey || item.labelKey)}</span>
                        </span>
                        {item.badge === 'unread' && displayedUnread > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                            {displayedUnread}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              </React.Fragment>
            )
          })}

          {/* Statistics shortcut for non-admin users when Finances group is hidden */}
          {hasStatisticsAccess && !isAdmin && !hasFinanceAccess && (
            <div className="space-y-1 pt-2 border-t border-border">
              <Link
                to="/estadistiques"
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors ${
                  isActive('/estadistiques') ? 'bg-indigo-100 text-indigo-800' : 'text-text-secondary hover:bg-bg-hover'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-indigo-600" /> {t('nav.statistics')}
              </Link>
            </div>
          )}

          <div className="pt-2 border-t border-border flex justify-end">
            <LanguageSwitcher />
          </div>
        </div>
      )}
    </header>
  )
}
