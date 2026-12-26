import { describe, expect, it } from 'vitest'
import {
  canAccessActiveModule,
  isActiveModuleEnabled,
  type ActiveModulesMap
} from './modules'

const enabledAccessible: ActiveModulesMap = {
  academia: { enabled: true, accessible: true }
}

const enabledInaccessible: ActiveModulesMap = {
  academia: { enabled: true, accessible: false }
}

const disabledState: ActiveModulesMap = {
  academia: { enabled: false, accessible: false }
}

const disabledFlagInconsistent: ActiveModulesMap = {
  academia: { enabled: false, accessible: true }
}

describe('modules api helpers', () => {
  it('checks whether an active module is enabled fail-closed', () => {
    expect(isActiveModuleEnabled(undefined, 'academia')).toBe(false)
    expect(isActiveModuleEnabled(disabledState, 'academia')).toBe(false)
    expect(isActiveModuleEnabled(enabledInaccessible, 'academia')).toBe(true)
    expect(isActiveModuleEnabled(enabledAccessible, 'academia')).toBe(true)
  })

  it('requires both enabled and accessible flags to grant access', () => {
    expect(canAccessActiveModule(undefined, 'academia')).toBe(false)
    expect(canAccessActiveModule(disabledState, 'academia')).toBe(false)
    expect(canAccessActiveModule(disabledFlagInconsistent, 'academia')).toBe(false)
    expect(canAccessActiveModule(enabledInaccessible, 'academia')).toBe(false)
    expect(canAccessActiveModule(enabledAccessible, 'academia')).toBe(true)
  })
})
