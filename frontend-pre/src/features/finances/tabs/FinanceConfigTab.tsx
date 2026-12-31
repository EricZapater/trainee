import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  Briefcase,
  Building2,
  CalendarPlus,
  Eye,
  Hash,
  Package,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  Users
} from 'lucide-react'
import {
  executarAvisosCobrament,
  listFinClients,
  syncAtletesToClients,
  updateFinConfiguracio,
  type FinArticle,
  type FinClient,
  type FinConfiguracioEmpresa,
  type FinEntrenadorComissio,
  type FinImpost,
  type FinProveidor,
  type FinSerie,
  type FinUnitatNegoci
} from '../../../api/finances'
import { getApiErrorMessage } from '../../../utils/errors'
import { calcReverseVat } from '../financeUtils'
import type { CoachOption, ConfigSubtabKey, ConfirmDialogState, FinanceNotifyFn } from '../types'

export interface FinanceConfigTabProps {
  activeConfigSubtab: ConfigSubtabKey
  setActiveConfigSubtab: React.Dispatch<React.SetStateAction<ConfigSubtabKey>>
  config: FinConfiguracioEmpresa | null
  setConfig: React.Dispatch<React.SetStateAction<FinConfiguracioEmpresa | null>>
  unitats: FinUnitatNegoci[]
  series: FinSerie[]
  impostos: FinImpost[]
  articles: FinArticle[]
  clients: FinClient[]
  setClients: React.Dispatch<React.SetStateAction<FinClient[]>>
  proveidors: FinProveidor[]
  comissionsEntrenadors: FinEntrenadorComissio[]
  entrenadorsList: CoachOption[]
  onNotify: FinanceNotifyFn
  onRequestConfirm: (dialog: ConfirmDialogState | null) => void
  onOpenEmailPreview: (mode: 'entrenadors' | 'atletes', idioma?: 'CAT' | 'ESP' | 'ENG') => void
  onOpenCreateUnitat: () => void
  onOpenEditUnitat: (u: FinUnitatNegoci) => void
  onOpenCreateSerie: () => void
  onOpenEditSerie: (s: FinSerie) => void
  onRolloverSeries: (targetYear: number) => void
  onOpenCreateImpost: () => void
  onOpenEditImpost: (imp: FinImpost) => void
  onDeleteImpost: (id: string, nom?: string) => void
  onOpenCreateArticle: () => void
  onOpenEditArticle: (art: FinArticle) => void
  onOpenCreateComissio: (origenId?: string) => void
  onOpenEditComissio: (r: FinEntrenadorComissio) => void
  onDeleteComissio: (r: FinEntrenadorComissio) => void
  onOpenCreateClient: () => void
  onOpenEditClient: (c: FinClient) => void
  onOpenCreateProveidor: () => void
  onOpenEditProveidor: (pr: FinProveidor) => void
}

export const FinanceConfigTab: React.FC<FinanceConfigTabProps> = ({
  activeConfigSubtab,
  setActiveConfigSubtab,
  config,
  setConfig,
  unitats,
  series,
  impostos,
  articles,
  clients,
  setClients,
  proveidors,
  comissionsEntrenadors,
  entrenadorsList,
  onNotify,
  onRequestConfirm,
  onOpenEmailPreview,
  onOpenCreateUnitat,
  onOpenEditUnitat,
  onOpenCreateSerie,
  onOpenEditSerie,
  onRolloverSeries,
  onOpenCreateImpost,
  onOpenEditImpost,
  onDeleteImpost,
  onOpenCreateArticle,
  onOpenEditArticle,
  onOpenCreateComissio,
  onOpenEditComissio,
  onDeleteComissio,
  onOpenCreateClient,
  onOpenEditClient,
  onOpenCreateProveidor,
  onOpenEditProveidor
}) => {
  const { t } = useTranslation()
  const [filterOnlySenseNif, setFilterOnlySenseNif] = useState(false)

  return (
    <div className="space-y-6">
      {/* Subpestanyes de Configuració */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold border-b border-border">
        {([
          { id: 'empresa', label: t('financeAdmin.config.subtabs.empresa'), icon: Building2 },
          { id: 'unitats', label: t('financeAdmin.config.subtabs.unitats'), icon: Briefcase },
          { id: 'articles', label: t('financeAdmin.config.subtabs.articles'), icon: Package },
          { id: 'comissions', label: t('financeAdmin.config.subtabs.comissions'), icon: ArrowRightLeft, badge: comissionsEntrenadors.filter(c => c.actiu).length },
          { id: 'series', label: t('financeAdmin.config.subtabs.series'), icon: Hash },
          { id: 'impostos', label: t('financeAdmin.config.subtabs.impostos'), icon: Percent },
          { id: 'clients', label: t('financeAdmin.config.subtabs.clients'), icon: Users, badge: clients.filter(c => !c.nif_cif || c.nif_cif.trim() === '').length },
          { id: 'proveidors', label: t('financeAdmin.config.subtabs.proveidors'), icon: Tag },
        ] as const).map(tab => {
          const Icon = tab.icon
          const isSelected = activeConfigSubtab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveConfigSubtab(tab.id)}
              className={`px-3 py-2 rounded-xl flex items-center gap-2 whitespace-nowrap transition-colors ${
                isSelected ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {'badge' in tab && tab.badge > 0 ? (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                  isSelected ? 'bg-amber-200 text-amber-900' : 'bg-amber-500 text-white'
                }`}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* SUBTAB 1: EMPRESA */}
      {activeConfigSubtab === 'empresa' && config && (
        <div className="glass-card p-6 space-y-5">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.empresa.title')}
              </h3>
              <p className="text-xs text-slate-500">{t('financeAdmin.config.empresa.subtitle')}</p>
            </div>
            <button
              onClick={async () => {
                await updateFinConfiguracio(config)
                onNotify('success', t('financeAdmin.config.empresa.toastSaved'))
              }}
              className="btn-primary text-xs py-2 px-4 bg-emerald-600 hover:bg-emerald-700 shadow-sm"
            >
              {t('financeAdmin.config.empresa.saveBtn')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label htmlFor="finance-config-tab-empresa-legal-name" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.legalName')}</label>
              <input id="finance-config-tab-empresa-legal-name"
                type="text"
                value={config.rao_social}
                onChange={e => setConfig({ ...config, rao_social: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-trade-name" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.tradeName')}</label>
              <input id="finance-config-tab-empresa-trade-name"
                type="text"
                value={config.nom_comercial}
                onChange={e => setConfig({ ...config, nom_comercial: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-tax-id" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.taxId')}</label>
              <input id="finance-config-tab-empresa-tax-id"
                type="text"
                value={config.nif_cif}
                onChange={e => setConfig({ ...config, nif_cif: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white uppercase font-mono"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-fiscal-address" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.fiscalAddress')}</label>
              <input id="finance-config-tab-empresa-fiscal-address"
                type="text"
                value={config.adreca}
                onChange={e => setConfig({ ...config, adreca: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-city-province" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.cityProvince')}</label>
              <input id="finance-config-tab-empresa-city-province"
                type="text"
                value={config.poblacio}
                onChange={e => setConfig({ ...config, poblacio: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-postal-code" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.postalCode')}</label>
              <input id="finance-config-tab-empresa-postal-code"
                type="text"
                value={config.cp}
                onChange={e => setConfig({ ...config, cp: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-admin-email" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.adminEmail')}</label>
              <input id="finance-config-tab-empresa-admin-email"
                type="email"
                value={config.email_administracio}
                onChange={e => setConfig({ ...config, email_administracio: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-phone" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.phone')}</label>
              <input id="finance-config-tab-empresa-phone"
                type="text"
                value={config.telefon}
                onChange={e => setConfig({ ...config, telefon: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="finance-config-tab-empresa-main-iban" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.mainIban')}</label>
              <input id="finance-config-tab-empresa-main-iban"
                type="text"
                value={config.iban_principal}
                onChange={e => setConfig({ ...config, iban_principal: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="finance-config-tab-empresa-legal-footer" className="font-bold text-slate-700">{t('financeAdmin.config.empresa.legalFooter')}</label>
              <textarea id="finance-config-tab-empresa-legal-footer"
                rows={2}
                value={config.peu_legal}
                onChange={e => setConfig({ ...config, peu_legal: e.target.value })}
                className="w-full mt-1 p-2 border border-slate-200 rounded-xl bg-white text-xs"
                placeholder={t('financeAdmin.config.empresa.legalFooterPlaceholder')}
              />
            </div>
          </div>

          {/* Cicle de Cobrament i Automatització d'Avisos */}
          <div className="mt-4 pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-600" /> {t('financeAdmin.config.empresa.remindersTitle')}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t('financeAdmin.config.empresa.remindersDescPrefix')}<strong>{t('financeAdmin.config.empresa.remindersDescTime')}</strong>{t('financeAdmin.config.empresa.remindersDescSuffix')}
                </p>
              </div>

              <label className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl cursor-pointer text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={!!config.avisos_impagament_actius}
                  onChange={e => setConfig({ ...config, avisos_impagament_actius: e.target.checked })}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <span>{t('financeAdmin.config.empresa.autoSendActive')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800 block">{t('financeAdmin.config.empresa.limitDayLabel')}</span>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-slate-500 font-semibold">{t('financeAdmin.config.empresa.dayPrefix')}</span>
                  <input
                    type="number"
                    min={1}
                    max={27}
                    value={config.dia_limit_pagament || 5}
                    onChange={e => {
                      const v = Math.max(1, Math.min(27, parseInt(e.target.value) || 5))
                      setConfig({ ...config, dia_limit_pagament: v })
                    }}
                    className="w-20 p-2 border border-slate-300 rounded-xl bg-white text-center font-black text-base text-emerald-700"
                  />
                  <span className="text-slate-500">{t('financeAdmin.config.empresa.ofEachMonth')}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  {t('financeAdmin.config.empresa.limitDayHelp')}
                </p>
              </div>

              <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200 flex flex-col justify-between">
                <div>
                  <div className="font-bold text-amber-900">{t('financeAdmin.config.empresa.coachesCardTitle', { day: config.dia_limit_pagament || 5 })}</div>
                  <p className="text-[11px] text-amber-800 mt-1">
                    {t('financeAdmin.config.empresa.coachesCardDesc')}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEmailPreview('entrenadors', 'CAT')}
                    className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> {t('financeAdmin.config.empresa.previewEmailBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRequestConfirm({
                        isOpen: true,
                        title: t('financeAdmin.config.empresa.confirmCoachesTitle'),
                        message: t('financeAdmin.config.empresa.confirmCoachesMsg'),
                        confirmText: t('financeAdmin.config.empresa.confirmCoachesBtn'),
                        variant: 'info',
                        onConfirm: async () => {
                          try {
                            const res = await executarAvisosCobrament('entrenadors')
                            onNotify('success', t('financeAdmin.config.empresa.toastCoachesSent', { count: res.enviats }))
                          } catch (err: unknown) {
                            onNotify('error', getApiErrorMessage(err, t('financeAdmin.config.empresa.errCoachesSend')))
                          } finally {
                            onRequestConfirm(null)
                          }
                        }
                      })
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                  >
                    <Send className="w-3 h-3" /> {t('financeAdmin.config.empresa.sendNowBtn')}
                  </button>
                </div>
              </div>

              <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200 flex flex-col justify-between">
                <div>
                  <div className="font-bold text-emerald-900">{t('financeAdmin.config.empresa.athletesCardTitle', { day: (config.dia_limit_pagament || 5) + 1 })}</div>
                  <p className="text-[11px] text-emerald-800 mt-1">
                    {t('financeAdmin.config.empresa.athletesCardDesc')}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEmailPreview('atletes', 'CAT')}
                    className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> {t('financeAdmin.config.empresa.previewEmailBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRequestConfirm({
                        isOpen: true,
                        title: t('financeAdmin.config.empresa.confirmAthletesTitle'),
                        message: t('financeAdmin.config.empresa.confirmAthletesMsg'),
                        confirmText: t('financeAdmin.config.empresa.confirmAthletesBtn'),
                        variant: 'warning',
                        onConfirm: async () => {
                          try {
                            const res = await executarAvisosCobrament('atletes')
                            onNotify('success', t('financeAdmin.config.empresa.toastAthletesSent', { count: res.enviats }))
                          } catch (err: unknown) {
                            onNotify('error', getApiErrorMessage(err, t('financeAdmin.config.empresa.errAthletesSend')))
                          } finally {
                            onRequestConfirm(null)
                          }
                        }
                      })
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold text-[11px] flex items-center gap-1.5"
                  >
                    <Send className="w-3 h-3" /> {t('financeAdmin.config.empresa.sendNowBtn')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: UNITATS DE NEGOCI */}
      {activeConfigSubtab === 'unitats' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.unitats.title')}
              </h3>
              <p className="text-xs text-slate-500">{t('financeAdmin.config.unitats.subtitle')}</p>
            </div>
            <button
              onClick={onOpenCreateUnitat}
              className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('financeAdmin.config.unitats.newBtn')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                <tr>
                  <th className="p-3">{t('financeAdmin.config.unitats.colCode')}</th>
                  <th className="p-3">{t('financeAdmin.config.unitats.colName')}</th>
                  <th className="p-3">{t('financeAdmin.config.unitats.colDesc')}</th>
                  <th className="p-3">{t('financeAdmin.config.unitats.colDefaultSeries')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.unitats.colCommissionable')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.unitats.colStatus')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.unitats.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {unitats.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/50">
                    <td className="p-3 font-mono font-bold text-emerald-700">{u.codi}</td>
                    <td className="p-3 font-bold text-slate-900">{u.nom}</td>
                    <td className="p-3 text-slate-600">{u.descripcio || '—'}</td>
                    <td className="p-3 font-mono text-slate-500">{u.serie_codi || t('financeAdmin.config.unitats.defaultSeriesFallback')}</td>
                    <td className="p-3 text-center">
                      {u.comissionable ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">{t('financeAdmin.config.unitats.yesZap')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{t('financeAdmin.config.unitats.no')}</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      {u.activa ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.unitats.active')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{t('financeAdmin.config.unitats.inactive')}</span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => onOpenEditUnitat(u)}
                        className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                        title={t('financeAdmin.config.unitats.editTooltip')}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t('financeAdmin.config.unitats.editBtn')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: SÈRIES & COMPTADORS */}
      {activeConfigSubtab === 'series' && (() => {
        const currentYear = new Date().getFullYear()
        const hasCurrentYearActive = series.some(s => s.activa && s.any_fiscal === currentYear)
        const maxYear = series.reduce((m, s) => (s.any_fiscal > m ? s.any_fiscal : m), currentYear - 1)
        const suggestedYear = hasCurrentYearActive ? maxYear + 1 : currentYear
        const previousOpenCount = series.filter(s => s.activa && s.any_fiscal < currentYear).length

        return (
          <div className="glass-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Hash className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.series.title')}
                </h3>
                <p className="text-xs text-slate-500">{t('financeAdmin.config.series.subtitle')}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onRolloverSeries(suggestedYear)}
                  className="text-xs py-2 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold flex items-center gap-1.5 transition-colors"
                >
                  <CalendarPlus className="w-4 h-4 text-amber-700" /> {t('financeAdmin.config.series.rolloverBtn', { year: suggestedYear })}
                </button>
                <button
                  type="button"
                  onClick={onOpenCreateSerie}
                  className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> {t('financeAdmin.config.series.newBtn')}
                </button>
              </div>
            </div>

            {previousOpenCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{t('financeAdmin.config.series.previousYearOpenBanner', { count: previousOpenCount })}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                  <tr>
                    <th className="p-3">{t('financeAdmin.config.series.colCode')}</th>
                    <th className="p-3">{t('financeAdmin.config.series.colDesc')}</th>
                    <th className="p-3">{t('financeAdmin.config.series.colType')}</th>
                    <th className="p-3">{t('financeAdmin.config.series.colFiscalYear')}</th>
                    <th className="p-3">{t('financeAdmin.config.series.colPrefix')}</th>
                    <th className="p-3 text-right">{t('financeAdmin.config.series.colLastNum')}</th>
                    <th className="p-3 text-center">{t('financeAdmin.config.series.colStatus')}</th>
                    <th className="p-3 text-right">{t('financeAdmin.config.series.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {series.map(s => (
                    <tr key={s.id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-emerald-700">{s.codi}</td>
                      <td className="p-3 font-semibold text-slate-900">{s.descripcio}</td>
                      <td className="p-3">
                        {s.tipus === 'rectificativa' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">{t('financeAdmin.config.series.typeRectificativa')}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">{t('financeAdmin.config.series.typeOrdinaria')}</span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-slate-600">{s.any_fiscal}</td>
                      <td className="p-3 font-mono text-slate-600">{s.prefix}</td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900">{s.ultim_numero}</td>
                      <td className="p-3 text-center">
                        {s.activa ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.series.active')}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{t('financeAdmin.config.series.inactive')}</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => onOpenEditSerie(s)}
                          className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                          title={t('financeAdmin.config.series.editTooltip')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{t('financeAdmin.config.series.editBtn')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })()}

      {/* SUBTAB 4: TIPUS D'IVA & IMPOSTOS */}
      {activeConfigSubtab === 'impostos' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Percent className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.impostos.title')}
              </h3>
              <p className="text-xs text-slate-500">{t('financeAdmin.config.impostos.subtitle')}</p>
            </div>
            <button
              onClick={onOpenCreateImpost}
              className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('financeAdmin.config.impostos.newBtn')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                <tr>
                  <th className="p-3">{t('financeAdmin.config.impostos.colName')}</th>
                  <th className="p-3">{t('financeAdmin.config.impostos.colTaxType')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.impostos.colPct')}</th>
                  <th className="p-3">{t('financeAdmin.config.impostos.colExemption')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.impostos.colDefault')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.impostos.colStatus')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.impostos.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {impostos.map(imp => (
                  <tr key={imp.id} className="hover:bg-slate-50/50">
                    <td className="p-3 font-bold text-slate-900">{imp.nom}</td>
                    <td className="p-3 capitalize">
                      {imp.tipus === 'iva' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 uppercase">{t('financeAdmin.config.impostos.typeIva')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 uppercase">{t('financeAdmin.config.impostos.typeIrpf')}</span>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">{imp.percentatge.toFixed(2)} %</td>
                    <td className="p-3 text-slate-500 font-mono text-[11px]">{imp.causa_exempcio || '—'}</td>
                    <td className="p-3 text-center">
                      {imp.per_defecte && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-100 text-brand-800">{t('financeAdmin.config.impostos.defaultBadge')}</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      {imp.actiu ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.impostos.active')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{t('financeAdmin.config.impostos.inactive')}</span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenEditImpost(imp)}
                          className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                          title={t('financeAdmin.config.impostos.editTooltip')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{t('financeAdmin.config.impostos.editBtn')}</span>
                        </button>
                        <button
                          onClick={() => onDeleteImpost(imp.id, imp.nom)}
                          className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          title={t('financeAdmin.config.impostos.deleteTooltip')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5: CATÀLEG D'ARTICLES */}
      {activeConfigSubtab === 'articles' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.articles.title')}
              </h3>
              <p className="text-xs text-slate-500">{t('financeAdmin.config.articles.subtitlePrefix')}<strong>{t('financeAdmin.config.articles.subtitleStrong')}</strong>{t('financeAdmin.config.articles.subtitleSuffix')}</p>
            </div>
            <button
              onClick={onOpenCreateArticle}
              className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('financeAdmin.config.articles.newBtn')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                <tr>
                  <th className="p-3">{t('financeAdmin.config.articles.colCode')}</th>
                  <th className="p-3">{t('financeAdmin.config.articles.colName')}</th>
                  <th className="p-3">{t('financeAdmin.config.articles.colType')}</th>
                  <th className="p-3">{t('financeAdmin.config.articles.colCategory')}</th>
                  <th className="p-3">{t('financeAdmin.config.articles.colUnit')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.articles.colCommissionable')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.articles.colFinalPrice')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.articles.colTaxBase')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.articles.colVatAmount')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.articles.colStatus')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.articles.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {articles.map(art => {
                  const pvp = art.preu_final || Number((art.preu_base * (1 + art.iva_percentatge / 100)).toFixed(2))
                  const { base, iva } = calcReverseVat(pvp, art.iva_percentatge)
                  const periodLabel =
                    art.periodicitat_mesos === 1 ? t('financeAdmin.config.articles.periodMonthly')
                    : art.periodicitat_mesos === 3 ? t('financeAdmin.config.articles.periodQuarterly')
                    : art.periodicitat_mesos === 6 ? t('financeAdmin.config.articles.periodSemiannual')
                    : t('financeAdmin.config.articles.periodAnnual')
                  const artCatLabel =
                    art.categoria === 'entrenament_recurrent' ? t('financeAdmin.config.articles.catEntrenamentRecurrent')
                    : art.categoria === 'training_camp' ? t('financeAdmin.config.articles.catTrainingCamp')
                    : art.categoria === 'puntual' ? t('financeAdmin.config.articles.catPuntual')
                    : art.categoria.replace('_', ' ')
                  return (
                    <tr key={art.id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-mono font-bold text-slate-600">{art.codi || '—'}</td>
                      <td className="p-3 font-bold text-slate-900">{art.nom}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          art.tipus === 'compra'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : art.tipus === 'ambdos'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {art.tipus === 'compra'
                            ? t('financeAdmin.config.articles.typeCompra')
                            : art.tipus === 'ambdos'
                            ? t('financeAdmin.config.articles.typeAmbos')
                            : t('financeAdmin.config.articles.typeVenda')}
                        </span>
                      </td>
                      <td className="p-3">
                        {art.es_recurrent ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            🔄 {t('financeAdmin.config.articles.quotaLabel', { period: periodLabel })}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {artCatLabel}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-600">{art.unitat_negoci_nom || '—'}</td>
                      <td className="p-3 text-center">
                        {art.comissionable ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">{t('financeAdmin.config.articles.yesZap')}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{t('financeAdmin.config.articles.no')}</span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono font-black text-emerald-700 text-sm">{pvp.toFixed(2)} €</td>
                      <td className="p-3 text-right font-mono text-slate-700">{base.toFixed(2)} €</td>
                      <td className="p-3 text-right font-mono text-slate-500">{iva.toFixed(2)} € ({art.iva_percentatge}%)</td>
                      <td className="p-3 text-center">
                        {art.actiu ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.articles.active')}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{t('financeAdmin.config.articles.inactive')}</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => onOpenEditArticle(art)}
                          className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                          title={t('financeAdmin.config.articles.editTooltip')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{t('financeAdmin.config.articles.editBtn')}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5B: COMISSIONS D'ENTRENADORS */}
      {activeConfigSubtab === 'comissions' && (() => {
        const byCoach = new Map<string, { origenId: string; origenNom: string; rules: FinEntrenadorComissio[] }>()
        entrenadorsList.forEach(en => {
          byCoach.set(en.id, { origenId: en.id, origenNom: en.nom, rules: [] })
        })
        comissionsEntrenadors.forEach(rule => {
          const existing = byCoach.get(rule.entrenador_origen_id)
          if (existing) {
            existing.rules.push(rule)
          } else {
            byCoach.set(rule.entrenador_origen_id, {
              origenId: rule.entrenador_origen_id,
              origenNom: rule.entrenador_origen_nom || t('financeAdmin.config.comissions.coachFallback'),
              rules: [rule]
            })
          }
        })
        const coachGroups = Array.from(byCoach.values())

        return (
          <div className="glass-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-purple-600" /> {t('financeAdmin.config.comissions.title')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t('financeAdmin.config.comissions.subtitlePrefix')}<strong>{t('financeAdmin.config.comissions.subtitleStrong1')}</strong>{t('financeAdmin.config.comissions.subtitleMid')}<strong>{t('financeAdmin.config.comissions.subtitleStrong2')}</strong>{t('financeAdmin.config.comissions.subtitleSuffix')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenCreateComissio()}
                className="btn-primary text-xs py-2 px-3.5 bg-purple-600 hover:bg-purple-700 flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> {t('financeAdmin.config.comissions.newBtn')}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 text-xs text-purple-950 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-bold">{t('financeAdmin.config.comissions.infoTitle')}</span>{' '}
                <span>
                  {t('financeAdmin.config.comissions.infoPrefix')}<strong>{t('financeAdmin.config.comissions.infoStrong1')}</strong>{t('financeAdmin.config.comissions.infoMid')}<strong>{t('financeAdmin.config.comissions.infoStrong2')}</strong>{t('financeAdmin.config.comissions.infoSuffix', { count: articles.filter(a => a.comissionable && a.actiu).length })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveConfigSubtab('articles')}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold text-[11px]"
              >
                {t('financeAdmin.config.comissions.reviewArticlesBtn')}
              </button>
            </div>

            {coachGroups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                {t('financeAdmin.config.comissions.emptyCoaches')}
              </div>
            ) : (
              <div className="space-y-4">
                {coachGroups.map(group => {
                  const activePctSum = group.rules
                    .filter(r => r.actiu && r.ambit === 'tot_comissionable')
                    .reduce((acc, r) => acc + (r.percentatge || 0), 0)

                  return (
                    <div key={group.origenId} className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-800 font-black text-xs flex items-center justify-center">
                            {group.origenNom.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-xs text-slate-900">{group.origenNom}</div>
                            <div className="text-[11px] text-slate-500">
                              {group.rules.length === 0
                                ? t('financeAdmin.config.comissions.noRulesYet')
                                : `${t('financeAdmin.config.comissions.activeRulesCount', { count: group.rules.filter(r => r.actiu).length })}${activePctSum > 0 ? t('financeAdmin.config.comissions.givesPctGeneral', { pct: activePctSum.toFixed(2) }) : ''}`}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenCreateComissio(group.origenId)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[11px] flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> {t('financeAdmin.config.comissions.addCommissionerBtn')}
                        </button>
                      </div>

                      {group.rules.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50/40 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-100">
                              <tr>
                                <th className="py-2 px-4">{t('financeAdmin.config.comissions.colBeneficiary')}</th>
                                <th className="py-2 px-3 text-right">{t('financeAdmin.config.comissions.colPct')}</th>
                                <th className="py-2 px-3">{t('financeAdmin.config.comissions.colTaxBase')}</th>
                                <th className="py-2 px-3">{t('financeAdmin.config.comissions.colScope')}</th>
                                <th className="py-2 px-3">{t('financeAdmin.config.comissions.colValidity')}</th>
                                <th className="py-2 px-3 text-center">{t('financeAdmin.config.comissions.colStatus')}</th>
                                <th className="py-2 px-4 text-right">{t('financeAdmin.config.comissions.colActions')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {group.rules.map(r => (
                                <tr key={r.id} className="hover:bg-slate-50/60">
                                  <td className="py-2.5 px-4">
                                    {r.tipus_beneficiari === 'estructura' ? (
                                      <span className="font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px]">
                                        {t('financeAdmin.config.comissions.structureBadge')}
                                      </span>
                                    ) : (
                                      <span className="font-bold text-slate-900">
                                        🎯 {r.entrenador_beneficiari_nom || t('financeAdmin.config.comissions.coachFallback')}
                                      </span>
                                    )}
                                    {r.notes && <div className="text-[10px] text-slate-400 mt-0.5">{r.notes}</div>}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-black text-purple-700 text-sm">
                                    {r.percentatge.toFixed(2)} %
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                      {r.base_calcul === 'total'
                                        ? t('financeAdmin.config.comissions.baseTotal')
                                        : r.base_calcul === 'base'
                                        ? t('financeAdmin.config.comissions.baseNet')
                                        : t('financeAdmin.config.comissions.baseBoth')}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 font-medium">
                                    {r.ambit === 'unitat_negoci'
                                      ? t('financeAdmin.config.comissions.scopeUnit', { name: r.unitat_negoci_nom || t('financeAdmin.config.comissions.unitFallback') })
                                      : r.ambit === 'article'
                                      ? t('financeAdmin.config.comissions.scopeArticle', { name: r.article_nom || t('financeAdmin.config.comissions.articleFallback') })
                                      : t('financeAdmin.config.comissions.scopeAll')}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                    {r.mes_inici} → {r.mes_fi || t('financeAdmin.config.comissions.present')}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    {r.actiu ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.comissions.active')}</span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{t('financeAdmin.config.comissions.inactive')}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => onOpenEditComissio(r)}
                                        className="p-1.5 rounded-lg text-purple-700 hover:bg-purple-50 font-bold text-[11px] inline-flex items-center gap-1"
                                      >
                                        <Pencil className="w-3.5 h-3.5" /> {t('financeAdmin.config.comissions.editBtn')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteComissio(r)}
                                        className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                        title={t('financeAdmin.config.comissions.deleteTooltip')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}

      {/* SUBTAB 6: XIVATO D'ATLETES & CONTROL DE NIF */}
      {activeConfigSubtab === 'clients' && (() => {
        const senseNifList = clients.filter(c => !c.nif_cif || c.nif_cif.trim() === '')
        const ambNifList = clients.filter(c => c.nif_cif && c.nif_cif.trim() !== '')
        const displayedClients = filterOnlySenseNif ? senseNifList : clients

        return (
          <div className="glass-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.clients.title')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('financeAdmin.config.clients.subtitle')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    const res = await syncAtletesToClients()
                    onNotify('success', t('financeAdmin.config.clients.toastSynced', { count: res.imported_count }))
                    const cl = await listFinClients()
                    setClients(cl)
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 flex items-center gap-1.5 transition-colors"
                  title={t('financeAdmin.config.clients.syncTooltip')}
                >
                  <RefreshCw className="w-3.5 h-3.5" /> {t('financeAdmin.config.clients.syncBtn')}
                </button>
                <button
                  onClick={onOpenCreateClient}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-200 flex items-center gap-1.5 transition-colors"
                  title={t('financeAdmin.config.clients.newExternalTooltip')}
                >
                  <Plus className="w-3.5 h-3.5" /> {t('financeAdmin.config.clients.newExternalBtn')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                onClick={() => setFilterOnlySenseNif(false)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  !filterOnlySenseNif
                    ? 'bg-slate-900 text-white shadow-md border-slate-900'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">{t('financeAdmin.config.clients.kpiTotalLabel')}</div>
                <div className="text-xl font-black mt-0.5">{clients.length}</div>
                <div className="text-[10px] mt-0.5 opacity-80">{t('financeAdmin.config.clients.kpiTotalSub')}</div>
              </div>

              <div
                onClick={() => setFilterOnlySenseNif(true)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  filterOnlySenseNif
                    ? 'bg-amber-600 text-white shadow-md border-amber-600'
                    : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider">{t('financeAdmin.config.clients.kpiMissingLabel')}</div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                    filterOnlySenseNif ? 'bg-white text-amber-900' : 'bg-amber-200 text-amber-900'
                  }`}>
                    {senseNifList.length}
                  </span>
                </div>
                <div className="text-xl font-black mt-0.5">{t('financeAdmin.config.clients.kpiAthletesCount', { count: senseNifList.length })}</div>
                <div className="text-[10px] mt-0.5 opacity-90">
                  {filterOnlySenseNif ? t('financeAdmin.config.clients.kpiFilteringMissing') : t('financeAdmin.config.clients.kpiClickToFilter')}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">{t('financeAdmin.config.clients.kpiCompleteLabel')}</div>
                <div className="text-xl font-black mt-0.5 text-emerald-900">{t('financeAdmin.config.clients.kpiAthletesCount', { count: ambNifList.length })}</div>
                <div className="text-[10px] mt-0.5 text-emerald-700">{t('financeAdmin.config.clients.kpiCompleteSub')}</div>
              </div>
            </div>

            {senseNifList.length > 0 && !filterOnlySenseNif && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <span className="text-base">⚠️</span>
                  <span>
                    {t('financeAdmin.config.clients.warnPrefix')}<strong>{t('financeAdmin.config.clients.warnStrong', { count: senseNifList.length })}</strong>{t('financeAdmin.config.clients.warnSuffix')}
                  </span>
                </div>
                <button
                  onClick={() => setFilterOnlySenseNif(true)}
                  className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 font-bold text-[11px] rounded-lg transition-colors whitespace-nowrap"
                >
                  {t('financeAdmin.config.clients.viewWhoBtn', { count: senseNifList.length })}
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                  <tr>
                    <th className="p-3">{t('financeAdmin.config.clients.colName')}</th>
                    <th className="p-3">{t('financeAdmin.config.clients.colTaxId')}</th>
                    <th className="p-3">{t('financeAdmin.config.clients.colContact')}</th>
                    <th className="p-3">{t('financeAdmin.config.clients.colAddress')}</th>
                    <th className="p-3 text-center">{t('financeAdmin.config.clients.colStatus')}</th>
                    <th className="p-3 text-right">{t('financeAdmin.config.clients.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {displayedClients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-text-muted">
                        {filterOnlySenseNif ? t('financeAdmin.config.clients.emptyMissing') : t('financeAdmin.config.clients.emptyAll')}
                      </td>
                    </tr>
                  ) : (
                    displayedClients.map(c => {
                      const hasNif = c.nif_cif && c.nif_cif.trim() !== ''

                      return (
                        <tr key={c.id} className={`hover:bg-slate-50/50 transition-colors ${!hasNif ? 'bg-amber-50/30' : ''}`}>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{c.nom_fiscal}</div>
                            {c.usuari_nom && c.usuari_nom !== c.nom_fiscal && (
                              <div className="text-[10px] text-slate-400">{t('financeAdmin.config.clients.userPrefix', { name: c.usuari_nom })}</div>
                            )}
                          </td>
                          <td className="p-3">
                            {hasNif ? (
                              <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {c.nif_cif}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                {t('financeAdmin.config.clients.pendingNifBadge')}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-slate-600">
                            <div>{c.email || '—'}</div>
                            {c.telefon && <div className="text-[10px] text-slate-400">{c.telefon}</div>}
                          </td>
                          <td className="p-3 text-slate-600">
                            {c.adreca ? (
                              <span>{c.adreca}{c.poblacio ? `, ${c.poblacio}` : ''}{c.cp ? ` (${c.cp})` : ''}</span>
                            ) : (
                              <span className="text-slate-400 italic">{t('financeAdmin.config.clients.noAddress')}</span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            {hasNif ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {t('financeAdmin.config.clients.statusComplete')}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                {t('financeAdmin.config.clients.statusIncomplete')}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => onOpenEditClient(c)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                              title={t('financeAdmin.config.clients.editTooltip')}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{t('financeAdmin.config.clients.editBtn')}</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      })()}

      {/* SUBTAB 7: PROVEÏDORS */}
      {activeConfigSubtab === 'proveidors' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b">
            <div>
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Tag className="w-5 h-5 text-emerald-600" /> {t('financeAdmin.config.proveidors.title')}
              </h3>
              <p className="text-xs text-slate-500">{t('financeAdmin.config.proveidors.subtitle')}</p>
            </div>
            <button
              onClick={onOpenCreateProveidor}
              className="btn-primary text-xs py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('financeAdmin.config.proveidors.newBtn')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b">
                <tr>
                  <th className="p-3">{t('financeAdmin.config.proveidors.colName')}</th>
                  <th className="p-3">{t('financeAdmin.config.proveidors.colTaxId')}</th>
                  <th className="p-3">{t('financeAdmin.config.proveidors.colIban')}</th>
                  <th className="p-3">{t('financeAdmin.config.proveidors.colEmail')}</th>
                  <th className="p-3">{t('financeAdmin.config.proveidors.colDefaultVat')}</th>
                  <th className="p-3 text-center">{t('financeAdmin.config.proveidors.colStatus')}</th>
                  <th className="p-3 text-right">{t('financeAdmin.config.proveidors.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {proveidors.map(pr => (
                  <tr key={pr.id} className="hover:bg-slate-50/50">
                    <td className="p-3 font-bold text-slate-900">{pr.nom_fiscal}</td>
                    <td className="p-3 font-mono text-slate-700">{pr.nif_cif || '—'}</td>
                    <td className="p-3 font-mono text-[11px] text-slate-500">{pr.iban || '—'}</td>
                    <td className="p-3 text-slate-500">{pr.email || '—'}</td>
                    <td className="p-3 font-mono font-bold text-slate-700">{pr.iva_defecte}%</td>
                    <td className="p-3 text-center">
                      {pr.actiu ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{t('financeAdmin.config.proveidors.active')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{t('financeAdmin.config.proveidors.inactive')}</span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => onOpenEditProveidor(pr)}
                        className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1 font-bold text-[11px]"
                        title={t('financeAdmin.config.proveidors.editTooltip')}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t('financeAdmin.config.proveidors.editBtn')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
