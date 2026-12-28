import { describe, it, expect } from 'vitest'
import {
  NAV_GROUPS,
  USER_MENU_ACTIVE_PATHS,
  USER_MENU_ITEMS,
  getVisibleNavGroups,
  isNavGroupActive,
  isNavItemActive,
  type NavVisibilityContext
} from './navigation'

const baseCtx: NavVisibilityContext = {
  isAtleta: false,
  isEntrenador: false,
  isAdmin: false,
  hasFinanceAccess: false,
  hasAcademiaAccess: true,
  hasAcademiaEditAccess: false,
  hasStatisticsAccess: false
}

describe('navigation config', () => {
  it('shows only athlete-safe groups and items for a pure athlete', () => {
    const groups = getVisibleNavGroups({ ...baseCtx, isAtleta: true })
    const ids = groups.map(g => g.id)
    expect(ids).toEqual(['training', 'club', 'academia'])

    const training = groups.find(g => g.id === 'training')!
    expect(training.visibleItems.map(i => i.to)).not.toContain('/perfil')

    const club = groups.find(g => g.id === 'club')!
    const clubPaths = club.visibleItems.map(i => i.to)
    expect(clubPaths).toContain('/club/sortides')
    expect(clubPaths).not.toContain('/missatges')
    expect(clubPaths).not.toContain('/feedback')
    expect(clubPaths).not.toContain('/club/sortides/gestio')
    expect(clubPaths).not.toContain('/club/camps/gestio')
    expect(clubPaths).not.toContain('/club/externs')

    expect(USER_MENU_ITEMS.map(i => i.to)).toEqual(['/perfil', '/missatges', '/feedback'])
    expect(USER_MENU_ACTIVE_PATHS).toContain('/perfil')
    expect(USER_MENU_ACTIVE_PATHS).toContain('/missatges')
    expect(USER_MENU_ACTIVE_PATHS).toContain('/feedback')

    const academia = groups.find(g => g.id === 'academia')!
    expect(academia.directLinkWhen?.({ ...baseCtx, isAtleta: true })).toBe('/academia')
    expect(academia.visibleItems.map(i => i.to)).toEqual(['/academia'])
  })

  it('shows merged coach management and planning items for a coach', () => {
    const ctx: NavVisibilityContext = { ...baseCtx, isEntrenador: true }
    const groups = getVisibleNavGroups(ctx)
    const ids = groups.map(g => g.id)
    expect(ids).toEqual(['club', 'academia', 'coach'])

    const coach = groups.find(g => g.id === 'coach')!
    const coachPaths = coach.visibleItems.map(i => i.to)
    expect(coachPaths).toHaveLength(8)
    expect(coachPaths).toContain('/dashboard')
    expect(coachPaths).toContain('/atletes')
    expect(coachPaths).toContain('/planning')
    expect(coachPaths).toContain('/competicions/entrenador')
    expect(coachPaths).toContain('/tests')
    expect(coachPaths).toContain('/weeks')

    const club = groups.find(g => g.id === 'club')!
    const clubPaths = club.visibleItems.map(i => i.to)
    expect(clubPaths).toContain('/club/sortides/gestio')
    expect(clubPaths).toContain('/club/camps/gestio')
    expect(clubPaths).toContain('/club/externs')
  })

  it('shows admin, finance, and academy management items when authorized', () => {
    const ctx: NavVisibilityContext = {
      ...baseCtx,
      isAdmin: true,
      hasFinanceAccess: true,
      hasAcademiaEditAccess: true,
      hasStatisticsAccess: true
    }
    const groups = getVisibleNavGroups(ctx)
    const ids = groups.map(g => g.id)
    expect(ids).toEqual(['club', 'academia', 'coach', 'finances', 'admin'])

    const academia = groups.find(g => g.id === 'academia')!
    expect(academia.directLinkWhen?.(ctx)).toBeNull()
    expect(academia.visibleItems.map(i => i.to)).toEqual(['/academia', '/academia/gestio'])

    const finances = groups.find(g => g.id === 'finances')!
    expect(finances.visibleItems).toHaveLength(10)

    const admin = groups.find(g => g.id === 'admin')!
    expect(admin.visibleItems).toHaveLength(9)
    expect(admin.visibleItems.map(i => i.to)).toContain('/admin/moduls')
  })

  it('hides academia group when hasAcademiaAccess is false', () => {
    const groups = getVisibleNavGroups({
      ...baseCtx,
      isAtleta: true,
      hasAcademiaAccess: false
    })
    expect(groups.map(g => g.id)).toEqual(['training', 'club'])

    const adminGroups = getVisibleNavGroups({
      ...baseCtx,
      isAdmin: true,
      hasAcademiaAccess: false,
      hasAcademiaEditAccess: true
    })
    expect(adminGroups.map(g => g.id)).not.toContain('academia')
    expect(adminGroups.map(g => g.id)).toContain('admin')
  })

  it('matches active items by exact path, matchPaths, and query string', () => {
    const coachGroup = NAV_GROUPS.find(g => g.id === 'coach')!
    const formsItem = coachGroup.items.find(i => i.to === '/entrenador/forms')!
    expect(isNavItemActive(formsItem, '/entrenador/forms', '')).toBe(true)
    expect(isNavItemActive(formsItem, '/forms', '')).toBe(true)
    expect(isNavItemActive(formsItem, '/admin', '')).toBe(false)

    const financesGroup = NAV_GROUPS.find(g => g.id === 'finances')!
    const graellaItem = financesGroup.items.find(i => i.to === '/finances?tab=graella')!
    const campsItem = financesGroup.items.find(i => i.to === '/club/camps/gestio')!

    expect(isNavItemActive(graellaItem, '/finances', '?tab=graella')).toBe(true)
    expect(isNavItemActive(graellaItem, '/finances', '?tab=vendes')).toBe(false)
    expect(isNavItemActive(campsItem, '/club/camps/gestio', '')).toBe(true)
    expect(isNavItemActive(campsItem, '/club/camps', '')).toBe(false)
  })

  it('matches active groups by exact paths and prefixes', () => {
    const clubGroup = NAV_GROUPS.find(g => g.id === 'club')!
    const academiaGroup = NAV_GROUPS.find(g => g.id === 'academia')!
    const coachGroup = NAV_GROUPS.find(g => g.id === 'coach')!

    expect(isNavGroupActive(clubGroup, '/club/sortides/123')).toBe(true)
    expect(isNavGroupActive(clubGroup, '/team-races')).toBe(true)
    expect(isNavGroupActive(clubGroup, '/dashboard')).toBe(false)

    expect(isNavGroupActive(academiaGroup, '/academia/curs/42')).toBe(true)
    expect(isNavGroupActive(academiaGroup, '/calendar')).toBe(false)

    expect(isNavGroupActive(coachGroup, '/weeks')).toBe(true)
    expect(isNavGroupActive(coachGroup, '/weeks/extra')).toBe(false)
  })
})
