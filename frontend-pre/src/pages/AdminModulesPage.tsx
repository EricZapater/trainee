import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  Info,
  Loader2,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  X
} from 'lucide-react'
import {
  MODULE_ROLES,
  REGISTERED_MODULES,
  listAdminModules,
  updateAdminModule,
  type ModuleConfig,
  type ModuleKey,
  type ModuleRole,
  type ModulesMap
} from '../api/modules'
import { queryKeys } from '../lib/queryKeys'

interface StatusNotice {
  type: 'success' | 'error'
  message: string
}

const MODULE_META: Record<ModuleKey, { icon: React.ComponentType<{ className?: string }>; accentClass: string }> = {
  academia: {
    icon: GraduationCap,
    accentClass: 'bg-brand-50 text-brand-600 border-brand-200'
  }
}

function areConfigsEqual(a: ModuleConfig, b: ModuleConfig): boolean {
  if (a.enabled !== b.enabled) return false
  if (a.allowed_roles.length !== b.allowed_roles.length) return false
  return MODULE_ROLES.every(role => a.allowed_roles.includes(role) === b.allowed_roles.includes(role))
}

function sortCanonicalRoles(roles: ModuleRole[]): ModuleRole[] {
  return MODULE_ROLES.filter(role => roles.includes(role))
}

interface ModuleConfigCardProps {
  moduleKey: ModuleKey
  serverCfg: ModuleConfig
}

const ModuleConfigCard: React.FC<ModuleConfigCardProps> = ({ moduleKey, serverCfg }) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<ModuleConfig | null>(null)
  const [notice, setNotice] = useState<StatusNotice | null>(null)

  const saveMutation = useMutation({
    mutationFn: (config: ModuleConfig) => updateAdminModule(moduleKey, config),
    onSuccess: updated => {
      queryClient.setQueryData<ModulesMap>(queryKeys.modules.admin(), prev =>
        prev ? { ...prev, [moduleKey]: updated } : prev
      )
      queryClient.invalidateQueries({ queryKey: queryKeys.modules.all })
      setDraft(null)
      setNotice({
        type: 'success',
        message: t('adminModules.saveSuccess', {
          module: t(`adminModules.modules.${moduleKey}.title`)
        })
      })
    },
    onError: () => {
      setNotice({
        type: 'error',
        message: t('adminModules.saveError')
      })
    }
  })

  const current = draft ?? serverCfg
  const isDirty = !areConfigsEqual(current, serverCfg)
  const isSaving = saveMutation.isPending
  const meta = MODULE_META[moduleKey]
  const ModuleIcon = meta.icon
  const hasNoRolesWhileEnabled = current.enabled && current.allowed_roles.length === 0
  const roleSummary =
    !current.enabled
      ? t('adminModules.summaryDisabled')
      : current.allowed_roles.length === 0
        ? t('adminModules.summaryEnabledNoRoles')
        : t('adminModules.summaryEnabledFor', {
            roles: current.allowed_roles
              .map(role => t(`adminModules.roles.${role}.label`))
              .join(', ')
          })

  const updateDraft = (updater: (base: ModuleConfig) => ModuleConfig) => {
    setNotice(null)
    setDraft(prev => {
      const nextCfg = updater(prev ?? serverCfg)
      return {
        enabled: nextCfg.enabled,
        allowed_roles: sortCanonicalRoles(nextCfg.allowed_roles)
      }
    })
  }

  const toggleEnabled = () => {
    updateDraft(base => ({ ...base, enabled: !base.enabled }))
  }

  const toggleRole = (role: ModuleRole) => {
    updateDraft(base => {
      const exists = base.allowed_roles.includes(role)
      const allowed_roles = exists
        ? base.allowed_roles.filter(r => r !== role)
        : [...base.allowed_roles, role]
      return { ...base, allowed_roles }
    })
  }

  const resetDraft = () => {
    setDraft(null)
    setNotice(null)
  }

  const handleSave = () => {
    setNotice(null)
    saveMutation.mutate(current)
  }

  return (
    <section className="glass-card p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className={`p-2.5 rounded-xl border shrink-0 ${meta.accentClass}`}>
            <ModuleIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-text-primary">
                {t(`adminModules.modules.${moduleKey}.title`)}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  current.enabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {current.enabled
                  ? t('adminModules.statusEnabled')
                  : t('adminModules.statusDisabled')}
              </span>
              {isDirty && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  {t('adminModules.unsavedChanges')}
                </span>
              )}
            </div>
            <p className="text-sm text-text-muted mt-1">
              {t(`adminModules.modules.${moduleKey}.description`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
          <span className="text-xs font-semibold text-text-secondary">
            {t('adminModules.globalToggleLabel')}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={current.enabled}
            aria-label={t('adminModules.toggleAriaLabel', {
              module: t(`adminModules.modules.${moduleKey}.title`)
            })}
            onClick={toggleEnabled}
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 ${
              current.enabled ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                current.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 text-sm font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
            )}
            <span>{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <fieldset className="border-t border-border-subtle pt-5 space-y-3">
        <legend className="text-sm font-bold text-text-primary pr-2">
          {t('adminModules.allowedRolesTitle')}
        </legend>
        <p className="text-xs text-text-muted">
          {t('adminModules.allowedRolesDesc')}
        </p>
        {!current.enabled && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-border-subtle rounded-lg px-3 py-2 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-500 shrink-0" />
            <span>{t('adminModules.rolesAppliedWhenEnabled')}</span>
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {MODULE_ROLES.map(role => {
            const checked = current.allowed_roles.includes(role)
            return (
              <label
                key={role}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  checked
                    ? 'bg-purple-50/70 border-purple-300'
                    : 'bg-white border-border-subtle hover:border-purple-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleRole(role)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-text-primary">
                    {t(`adminModules.roles.${role}.label`)}
                  </span>
                  <span className="text-xs text-text-muted mt-0.5">
                    {t(`adminModules.roles.${role}.desc`)}
                  </span>
                </span>
              </label>
            )
          })}
        </div>

        {hasNoRolesWhileEnabled && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{t('adminModules.noRolesWarning')}</span>
          </div>
        )}
      </fieldset>

      <div className="border-t border-border-subtle pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-text-secondary">
          <span className="font-semibold">{t('adminModules.summaryLabel')}</span>{' '}
          {roleSummary}
        </p>
        <div className="flex items-center gap-2 self-end sm:self-auto">
          {isDirty && (
            <button
              type="button"
              onClick={resetDraft}
              disabled={isSaving}
              className="px-3.5 py-2 rounded-xl border border-border-subtle text-sm font-semibold text-text-secondary hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {isSaving ? t('common.saving') : t('common.saveChanges')}
          </button>
        </div>
      </div>
    </section>
  )
}

export const AdminModulesPage: React.FC = () => {
  const { t } = useTranslation()

  const {
    data: serverModules,
    isLoading,
    isError,
    refetch
  } = useQuery<ModulesMap>({
    queryKey: queryKeys.modules.admin(),
    queryFn: listAdminModules
  })

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <header className="glass-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700 border border-purple-200 shrink-0">
            <SlidersHorizontal className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">
              {t('adminModules.title')}
            </h1>
            <p className="text-sm text-text-muted mt-1">{t('adminModules.subtitle')}</p>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-semibold self-start sm:self-center">
          <ShieldCheck className="w-4 h-4" />
          {t('adminModules.adminOnlyBadge')}
        </div>
      </header>

      <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 flex items-start gap-3 text-sm text-blue-900">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <p>{t('adminModules.behaviorNote')}</p>
      </div>

      {isLoading ? (
        <div className="glass-card p-10 flex items-center justify-center gap-3 text-text-muted text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
          <span>{t('adminModules.loading')}</span>
        </div>
      ) : isError || !serverModules ? (
        <div className="glass-card p-8 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm text-text-secondary">{t('adminModules.loadError')}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 transition-colors"
          >
            {t('adminModules.retry')}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {REGISTERED_MODULES.map(moduleKey => {
            const serverCfg = serverModules[moduleKey]
            if (!serverCfg) return null
            return (
              <ModuleConfigCard
                key={moduleKey}
                moduleKey={moduleKey}
                serverCfg={serverCfg}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
