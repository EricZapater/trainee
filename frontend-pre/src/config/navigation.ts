import {
  Trophy,
  Activity,
  HeartPulse,
  Calendar,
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
  Mountain,
  type LucideIcon
} from 'lucide-react'

export interface NavVisibilityContext {
  isAtleta: boolean
  isEntrenador: boolean
  isAdmin: boolean
  hasFinanceAccess: boolean
  hasAcademiaEditAccess: boolean
  hasStatisticsAccess: boolean
}

export interface NavItemConfig {
  to: string
  labelKey: string
  mobileLabelKey?: string
  descKey?: string
  icon: LucideIcon
  iconClass: string
  activeClass: string
  mobileActiveClass?: string
  matchPaths?: string[]
  matchQuery?: boolean
  badge?: 'unread'
  dividerAfter?: boolean
  mobileOnly?: boolean
  visible?: (ctx: NavVisibilityContext) => boolean
}

export interface NavStandaloneLinkConfig {
  to: string
  labelKey: string
  icon: LucideIcon
  iconClass: string
  activePaths: string[]
  visible: (ctx: NavVisibilityContext) => boolean
}

export interface NavGroupConfig {
  id: 'training' | 'club' | 'academia' | 'planning' | 'coach' | 'finances' | 'admin'
  labelKey: string
  mobileHeadingKey: string
  mobileHeadingClass: string
  icon: LucideIcon
  iconClass: string
  desktopButtonActiveClass: string
  dropdownAlign: 'left' | 'right'
  dropdownWidthClass: string
  financeStyle?: boolean
  activePaths: string[]
  activePrefixes?: string[]
  visible?: (ctx: NavVisibilityContext) => boolean
  directLinkWhen?: (ctx: NavVisibilityContext) => string | null
  desktopStandaloneAfter?: NavStandaloneLinkConfig
  compactDescSpacing?: boolean
  items: NavItemConfig[]
}

const isCoachOrAdmin = (ctx: NavVisibilityContext) => ctx.isEntrenador || ctx.isAdmin

const BRAND_ACTIVE = 'bg-brand-50 text-brand-600 font-bold'
const BRAND_MOBILE_ACTIVE = 'bg-brand-50 text-brand-600'
const INDIGO_ACTIVE = 'bg-indigo-50 text-indigo-700 font-bold'
const INDIGO_MOBILE_ACTIVE = 'bg-indigo-50 text-indigo-700'
const BLUE_ACTIVE = 'bg-blue-50 text-blue-700 font-bold'
const BLUE_MOBILE_ACTIVE = 'bg-blue-50 text-blue-700'
const EMERALD_ACTIVE = 'bg-emerald-50 text-emerald-800 font-bold'
const EMERALD_MOBILE_ACTIVE = 'bg-emerald-100 text-emerald-800'
const PURPLE_ACTIVE = 'bg-purple-50 text-purple-700 font-bold'
const PURPLE_MOBILE_ACTIVE = 'bg-purple-50 text-purple-700'
const PURPLE_MOBILE_STRONG_ACTIVE = 'bg-purple-100 text-purple-800'

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'training',
    labelKey: 'nav.training',
    mobileHeadingKey: 'nav.myTraining',
    mobileHeadingClass: 'text-text-muted',
    icon: Calendar,
    iconClass: 'text-brand-500',
    desktopButtonActiveClass: 'bg-brand-50 text-brand-600 font-bold shadow-sm',
    dropdownAlign: 'left',
    dropdownWidthClass: 'w-64',
    activePaths: ['/calendar', '/wellness', '/nutricio', '/perfil', '/factures', '/competicions/atleta'],
    visible: ctx => ctx.isAtleta,
    desktopStandaloneAfter: {
      to: '/competicions/atleta',
      labelKey: 'nav.myRaces',
      icon: Trophy,
      iconClass: 'text-rose-500',
      activePaths: ['/competicions/atleta'],
      visible: ctx => ctx.isAtleta
    },
    items: [
      {
        to: '/calendar',
        labelKey: 'nav.myCalendar',
        descKey: 'nav.myCalendarDesc',
        icon: Calendar,
        iconClass: 'text-brand-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/wellness',
        labelKey: 'nav.wellness',
        descKey: 'nav.wellnessDesc',
        icon: HeartPulse,
        iconClass: 'text-emerald-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/nutricio',
        labelKey: 'nav.nutritionPlan',
        mobileLabelKey: 'nav.nutritionStrategy',
        descKey: 'nav.nutritionPlanDesc',
        icon: Apple,
        iconClass: 'text-amber-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/competicions/atleta',
        labelKey: 'nav.myRaces',
        mobileLabelKey: 'nav.myRacesFull',
        icon: Trophy,
        iconClass: 'text-rose-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE,
        mobileOnly: true
      },
      {
        to: '/perfil',
        labelKey: 'nav.profileBilling',
        mobileLabelKey: 'nav.profileBillingFull',
        descKey: 'nav.profileBillingDesc',
        icon: User,
        iconClass: 'text-emerald-600',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      }
    ]
  },
  {
    id: 'club',
    labelKey: 'nav.club',
    mobileHeadingKey: 'nav.club',
    mobileHeadingClass: 'text-text-muted',
    icon: Users,
    iconClass: 'text-teal-600',
    desktopButtonActiveClass: 'bg-brand-50 text-brand-600 font-bold shadow-sm',
    dropdownAlign: 'left',
    dropdownWidthClass: 'w-72 max-h-[82vh] overflow-y-auto',
    activePaths: [
      '/club/sortides',
      '/club/sortides/gestio',
      '/club/camps',
      '/club/camps/gestio',
      '/club/externs',
      '/club/cotxes',
      '/team-races',
      '/anuncis',
      '/material',
      '/feedback'
    ],
    activePrefixes: ['/club'],
    items: [
      {
        to: '/club/sortides',
        labelKey: 'nav.clubOutings',
        descKey: 'nav.clubOutingsDesc',
        icon: Compass,
        iconClass: 'text-brand-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/team-races',
        labelKey: 'nav.teamRaces',
        mobileLabelKey: 'nav.teamRacesFull',
        descKey: 'nav.teamRacesDesc',
        icon: Trophy,
        iconClass: 'text-amber-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/club/camps',
        labelKey: 'nav.trainingCamps',
        descKey: 'nav.trainingCampsDesc',
        icon: Mountain,
        iconClass: 'text-indigo-600',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/club/cotxes',
        labelKey: 'nav.carpool',
        descKey: 'nav.carpoolDesc',
        icon: Car,
        iconClass: 'text-indigo-600',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/club/sortides/gestio',
        labelKey: 'nav.manageOutings',
        descKey: 'nav.manageOutingsDesc',
        icon: Car,
        iconClass: 'text-indigo-600',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE,
        visible: isCoachOrAdmin
      },
      {
        to: '/club/camps/gestio',
        labelKey: 'nav.manageCamps',
        descKey: 'nav.manageCampsDesc',
        icon: Mountain,
        iconClass: 'text-indigo-600',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE,
        visible: isCoachOrAdmin
      },
      {
        to: '/club/externs',
        labelKey: 'nav.crmExterns',
        descKey: 'nav.crmExternsDesc',
        icon: Flame,
        iconClass: 'text-rose-500',
        activeClass: 'bg-rose-50 text-rose-700 font-bold',
        mobileActiveClass: 'bg-rose-50 text-rose-700',
        visible: isCoachOrAdmin,
        dividerAfter: true
      },
      {
        to: '/anuncis',
        labelKey: 'nav.announcements',
        descKey: 'nav.announcementsDesc',
        icon: Megaphone,
        iconClass: 'text-amber-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/material',
        labelKey: 'nav.equipment',
        descKey: 'nav.equipmentDesc',
        icon: ShoppingBag,
        iconClass: 'text-emerald-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/feedback',
        labelKey: 'nav.feedback',
        mobileLabelKey: 'nav.feedbackFull',
        descKey: 'nav.feedbackDesc',
        icon: Bug,
        iconClass: 'text-purple-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/missatges',
        labelKey: 'nav.messages',
        descKey: 'nav.messagesDesc',
        icon: MessageSquare,
        iconClass: 'text-brand-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE,
        badge: 'unread'
      }
    ]
  },
  {
    id: 'academia',
    labelKey: 'nav.academy',
    mobileHeadingKey: 'nav.academyFull',
    mobileHeadingClass: 'text-brand-700',
    icon: GraduationCap,
    iconClass: 'text-brand-500',
    desktopButtonActiveClass: 'bg-brand-50 text-brand-600 font-bold shadow-sm',
    dropdownAlign: 'left',
    dropdownWidthClass: 'w-64',
    activePaths: ['/academia'],
    activePrefixes: ['/academia'],
    directLinkWhen: ctx => (ctx.hasAcademiaEditAccess ? null : '/academia'),
    items: [
      {
        to: '/academia',
        labelKey: 'nav.academyCatalog',
        mobileLabelKey: 'nav.academyCatalogFull',
        descKey: 'nav.academyCatalogDesc',
        icon: GraduationCap,
        iconClass: 'text-brand-500',
        activeClass: BRAND_ACTIVE,
        mobileActiveClass: BRAND_MOBILE_ACTIVE
      },
      {
        to: '/academia/gestio',
        labelKey: 'nav.academyManage',
        mobileLabelKey: 'nav.academyManageFull',
        descKey: 'nav.academyManageDesc',
        icon: BarChart3,
        iconClass: 'text-indigo-600',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE,
        visible: ctx => ctx.hasAcademiaEditAccess
      }
    ]
  },
  {
    id: 'planning',
    labelKey: 'nav.planning',
    mobileHeadingKey: 'nav.planningFull',
    mobileHeadingClass: 'text-indigo-700',
    icon: Layers,
    iconClass: 'text-indigo-500',
    desktopButtonActiveClass: 'bg-indigo-50 text-indigo-700 font-bold shadow-sm',
    dropdownAlign: 'left',
    dropdownWidthClass: 'w-64',
    compactDescSpacing: true,
    activePaths: ['/planning', '/competicions/entrenador', '/tests', '/weeks'],
    visible: isCoachOrAdmin,
    items: [
      {
        to: '/planning',
        labelKey: 'nav.planningWeeks',
        descKey: 'nav.planningWeeksDesc',
        icon: Layers,
        iconClass: 'text-indigo-500',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE
      },
      {
        to: '/competicions/entrenador',
        labelKey: 'nav.athleteRaces',
        descKey: 'nav.athleteRacesDesc',
        icon: Trophy,
        iconClass: 'text-rose-500',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE
      },
      {
        to: '/tests',
        labelKey: 'nav.tests',
        descKey: 'nav.testsDesc',
        icon: ClipboardList,
        iconClass: 'text-purple-600',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE
      },
      {
        to: '/weeks',
        labelKey: 'nav.weeksManager',
        descKey: 'nav.weeksManagerDesc',
        icon: Clock,
        iconClass: 'text-slate-500',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: INDIGO_MOBILE_ACTIVE
      }
    ]
  },
  {
    id: 'coach',
    labelKey: 'nav.coach',
    mobileHeadingKey: 'nav.coachFull',
    mobileHeadingClass: 'text-blue-700',
    icon: Activity,
    iconClass: 'text-blue-500',
    desktopButtonActiveClass: 'bg-blue-50 text-blue-700 font-bold shadow-sm',
    dropdownAlign: 'left',
    dropdownWidthClass: 'w-64',
    compactDescSpacing: true,
    activePaths: ['/dashboard', '/atletes', '/nutricio', '/entrenador/forms', '/forms'],
    visible: isCoachOrAdmin,
    items: [
      {
        to: '/dashboard',
        labelKey: 'nav.availabilityMatrix',
        descKey: 'nav.availabilityMatrixDesc',
        icon: Activity,
        iconClass: 'text-blue-500',
        activeClass: BLUE_ACTIVE,
        mobileActiveClass: BLUE_MOBILE_ACTIVE
      },
      {
        to: '/atletes',
        labelKey: 'nav.athletesManager',
        descKey: 'nav.athletesManagerDesc',
        icon: UserCheck,
        iconClass: 'text-teal-600',
        activeClass: BLUE_ACTIVE,
        mobileActiveClass: BLUE_MOBILE_ACTIVE
      },
      {
        to: '/nutricio',
        labelKey: 'nav.nutritionStrategy',
        descKey: 'nav.nutritionStrategyDesc',
        icon: Apple,
        iconClass: 'text-amber-500',
        activeClass: BLUE_ACTIVE,
        mobileActiveClass: BLUE_MOBILE_ACTIVE
      },
      {
        to: '/entrenador/forms',
        labelKey: 'nav.dynamicForms',
        descKey: 'nav.dynamicFormsCoachDesc',
        icon: FileSpreadsheet,
        iconClass: 'text-indigo-500',
        activeClass: BLUE_ACTIVE,
        mobileActiveClass: BLUE_MOBILE_ACTIVE,
        matchPaths: ['/entrenador/forms', '/forms']
      }
    ]
  },
  {
    id: 'finances',
    labelKey: 'nav.administration',
    mobileHeadingKey: 'nav.administrationModule',
    mobileHeadingClass: 'text-emerald-700',
    icon: Building2,
    iconClass: 'text-emerald-600',
    desktopButtonActiveClass: 'bg-emerald-100 text-emerald-800 font-bold shadow-sm',
    dropdownAlign: 'right',
    dropdownWidthClass: 'w-80 sm:w-96 max-h-[82vh] overflow-y-auto',
    financeStyle: true,
    activePaths: ['/finances'],
    visible: ctx => ctx.hasFinanceAccess,
    items: [
      {
        to: '/finances?tab=graella',
        labelKey: 'nav.finance.graella',
        descKey: 'nav.finance.graellaDesc',
        icon: Zap,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=conciliacio',
        labelKey: 'nav.finance.conciliacio',
        descKey: 'nav.finance.conciliacioDesc',
        icon: ArrowRightLeft,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=vendes',
        labelKey: 'nav.finance.vendes',
        descKey: 'nav.finance.vendesDesc',
        icon: FileText,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=compres',
        labelKey: 'nav.finance.compres',
        descKey: 'nav.finance.compresDesc',
        icon: ArrowDownLeft,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=despeses',
        labelKey: 'nav.finance.despeses',
        descKey: 'nav.finance.despesesDesc',
        icon: CreditCard,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=liquidacio',
        labelKey: 'nav.finance.liquidacio',
        descKey: 'nav.finance.liquidacioDesc',
        icon: Users,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=resum',
        labelKey: 'nav.finance.resum',
        descKey: 'nav.finance.resumDesc',
        icon: TrendingUp,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=tresoreria',
        labelKey: 'nav.finance.tresoreria',
        descKey: 'nav.finance.tresoreriaDesc',
        icon: DollarSign,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/club/camps/gestio',
        labelKey: 'nav.finance.camps',
        descKey: 'nav.finance.campsDesc',
        icon: Mountain,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      },
      {
        to: '/finances?tab=config',
        labelKey: 'nav.finance.config',
        descKey: 'nav.finance.configDesc',
        icon: Building2,
        iconClass: 'text-emerald-600',
        activeClass: EMERALD_ACTIVE,
        mobileActiveClass: EMERALD_MOBILE_ACTIVE,
        matchQuery: true
      }
    ]
  },
  {
    id: 'admin',
    labelKey: 'nav.admin',
    mobileHeadingKey: 'nav.adminSystem',
    mobileHeadingClass: 'text-purple-700',
    icon: ShieldCheck,
    iconClass: 'text-purple-600',
    desktopButtonActiveClass: 'bg-purple-100 text-purple-800 font-bold shadow-sm',
    dropdownAlign: 'right',
    dropdownWidthClass: 'w-64',
    compactDescSpacing: true,
    activePaths: [
      '/admin',
      '/admin/sync-facturacio',
      '/admin/r2-storage',
      '/estadistiques',
      '/activitats',
      '/forms',
      '/settings',
      '/logs'
    ],
    visible: ctx => ctx.isAdmin,
    items: [
      {
        to: '/admin',
        labelKey: 'nav.adminUsers',
        mobileLabelKey: 'nav.adminUsersFull',
        descKey: 'nav.adminUsersDesc',
        icon: ShieldCheck,
        iconClass: 'text-purple-600',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_STRONG_ACTIVE
      },
      {
        to: '/activitats',
        labelKey: 'nav.sportsActivities',
        descKey: 'nav.sportsActivitiesDesc',
        icon: Palette,
        iconClass: 'text-rose-500',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_ACTIVE
      },
      {
        to: '/forms',
        labelKey: 'nav.dynamicForms',
        descKey: 'nav.dynamicFormsAdminDesc',
        icon: FileSpreadsheet,
        iconClass: 'text-teal-600',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_ACTIVE
      },
      {
        to: '/admin/sync-facturacio',
        labelKey: 'nav.billingSync',
        descKey: 'nav.billingSyncDesc',
        icon: ArrowRightLeft,
        iconClass: 'text-purple-600',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_STRONG_ACTIVE
      },
      {
        to: '/admin/r2-storage',
        labelKey: 'nav.r2Storage',
        descKey: 'nav.r2StorageDesc',
        icon: HardDrive,
        iconClass: 'text-orange-500',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_STRONG_ACTIVE
      },
      {
        to: '/estadistiques',
        labelKey: 'nav.statistics',
        descKey: 'nav.statisticsDesc',
        icon: BarChart3,
        iconClass: 'text-indigo-600',
        activeClass: INDIGO_ACTIVE,
        mobileActiveClass: 'bg-indigo-100 text-indigo-800'
      },
      {
        to: '/settings',
        labelKey: 'nav.cronSettings',
        descKey: 'nav.cronSettingsDesc',
        icon: SettingsIcon,
        iconClass: 'text-slate-500',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_ACTIVE
      },
      {
        to: '/logs',
        labelKey: 'nav.systemLogs',
        descKey: 'nav.systemLogsDesc',
        icon: Terminal,
        iconClass: 'text-slate-700',
        activeClass: PURPLE_ACTIVE,
        mobileActiveClass: PURPLE_MOBILE_ACTIVE
      }
    ]
  }
]

export function isNavItemActive(item: NavItemConfig, pathname: string, search: string): boolean {
  if (item.matchQuery) {
    const qIdx = item.to.indexOf('?')
    if (qIdx !== -1) {
      const targetPath = item.to.slice(0, qIdx)
      const targetSearch = item.to.slice(qIdx)
      return pathname === targetPath && search === targetSearch
    }
    return pathname === item.to
  }
  if (item.matchPaths && item.matchPaths.length > 0) {
    return item.matchPaths.includes(pathname)
  }
  return pathname === item.to
}

export function isNavGroupActive(group: NavGroupConfig, pathname: string): boolean {
  if (group.activePaths.includes(pathname)) {
    return true
  }
  if (group.activePrefixes?.some(prefix => pathname.startsWith(prefix))) {
    return true
  }
  return false
}

export function getVisibleNavGroups(
  ctx: NavVisibilityContext
): Array<NavGroupConfig & { visibleItems: NavItemConfig[] }> {
  return NAV_GROUPS
    .filter(group => (group.visible ? group.visible(ctx) : true))
    .map(group => ({
      ...group,
      visibleItems: group.items.filter(item => (item.visible ? item.visible(ctx) : true))
    }))
}
