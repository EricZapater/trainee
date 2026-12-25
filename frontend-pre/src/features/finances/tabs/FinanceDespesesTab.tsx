import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Eye, Filter, Pencil, Plus, RotateCcw, Search, Trash2, Zap } from 'lucide-react'
import { RowActionsMenu, type RowActionItem } from '../../../components/RowActionsMenu'
import type { FinDespesa } from '../../../api/finances'
import { getQuickDatePresetRange, type QuickDatePreset } from '../financeUtils'

export interface FinanceDespesesTabProps {
  despeses: FinDespesa[]
  graellaMes: string
  onGenerarRecurrentsMes: () => void
  onOpenCreateDespesa: () => void
  onOpenEditDespesa: (d: FinDespesa) => void
  onTogglePagamentDespesa: (d: FinDespesa) => void
  onDeleteDespesa: (id: string) => void
}

export const FinanceDespesesTab: React.FC<FinanceDespesesTabProps> = ({
  despeses,
  graellaMes,
  onGenerarRecurrentsMes,
  onOpenCreateDespesa,
  onOpenEditDespesa,
  onTogglePagamentDespesa,
  onDeleteDespesa
}) => {
  const { t } = useTranslation()
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendent' | 'pagada' | 'recurrent'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [beneficiari, setBeneficiari] = useState('')
  const [categoria, setCategoria] = useState('')
  const [search, setSearch] = useState('')

  const applyPreset = (preset: QuickDatePreset) => {
    const range = getQuickDatePresetRange(preset)
    setDateFrom(range.from)
    setDateTo(range.to)
  }

  const distinctBeneficiaris = Array.from(new Set(despeses.map(d => d.beneficiari_nom).filter(Boolean))).sort()
  const filteredDespeses = despeses.filter(d => {
    if (statusFilter === 'pendent' && d.estat_pagament === 'pagada') return false
    if (statusFilter === 'pagada' && d.estat_pagament !== 'pagada') return false
    if (statusFilter === 'recurrent' && !d.es_recurrent) return false
    if (dateFrom && d.data_devengo < dateFrom) return false
    if (dateTo && d.data_devengo > dateTo) return false
    if (beneficiari && d.beneficiari_nom !== beneficiari) return false
    if (categoria && d.categoria !== categoria) return false
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      const hay = `${d.beneficiari_nom || ''} ${d.categoria || ''} ${d.concepte || ''} ${d.notes || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const sumDespesesTotal = filteredDespeses.reduce((acc, d) => acc + (d.import_total || 0), 0)
  const sumDespesesPendent = filteredDespeses.filter(d => d.estat_pagament !== 'pagada').reduce((acc, d) => acc + (d.import_total || 0), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">{t('financeAdmin.despeses.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('financeAdmin.despeses.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onGenerarRecurrentsMes}
            title={t('financeAdmin.despeses.generateRecurringTooltip', { month: graellaMes })}
            className="btn-secondary text-xs py-2 px-3 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 flex items-center gap-1.5 font-bold"
          >
            <Zap className="w-3.5 h-3.5 text-indigo-600" /> {t('financeAdmin.despeses.generateRecurringBtn')}
          </button>
          <button
            onClick={onOpenCreateDespesa}
            className="btn-primary text-xs py-2 px-3.5 bg-amber-600 hover:bg-amber-700 flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> {t('financeAdmin.despeses.newBtn')}
          </button>
        </div>
      </div>

      {/* Barra de Filtres Despeses */}
      <div className="glass-card p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-700 font-bold">
            <Filter className="w-3.5 h-3.5 text-amber-600" />
            <span>{t('financeAdmin.despeses.filtersTitle')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => applyPreset('this_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.despeses.presetThisMonth')}</button>
            <button type="button" onClick={() => applyPreset('last_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.despeses.presetLastMonth')}</button>
            <button type="button" onClick={() => applyPreset('this_year')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.despeses.presetThisYear')}</button>
            {(dateFrom || dateTo || beneficiari || categoria || search || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                  setBeneficiari('')
                  setCategoria('')
                  setSearch('')
                  setStatusFilter('all')
                }}
                className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
              >
                {t('financeAdmin.despeses.clearFilters')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label htmlFor="finance-despeses-tab-despeses-date-from" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.despeses.dateFrom')}</label>
            <input id="finance-despeses-tab-despeses-date-from" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-despeses-tab-despeses-date-to" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.despeses.dateTo')}</label>
            <input id="finance-despeses-tab-despeses-date-to" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-despeses-tab-despeses-beneficiary-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.despeses.beneficiaryLabel')}</label>
            <select id="finance-despeses-tab-despeses-beneficiary-label" value={beneficiari} onChange={e => setBeneficiari(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.despeses.allBeneficiaries')}</option>
              {distinctBeneficiaris.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="finance-despeses-tab-despeses-category-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.despeses.categoryLabel')}</label>
            <select id="finance-despeses-tab-despeses-category-label" value={categoria} onChange={e => setCategoria(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.despeses.allCategories')}</option>
              <option value="nomina">{t('financeAdmin.despeses.catNomina')}</option>
              <option value="seguretat_social">{t('financeAdmin.despeses.catSS')}</option>
              <option value="banc">{t('financeAdmin.despeses.catBanc')}</option>
              <option value="impostos">{t('financeAdmin.despeses.catImpostos')}</option>
              <option value="dietes">{t('financeAdmin.despeses.catDietes')}</option>
              <option value="altres">{t('financeAdmin.despeses.catAltres')}</option>
            </select>
          </div>
          <div>
            <label htmlFor="finance-despeses-tab-despeses-search-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.despeses.searchLabel')}</label>
            <div className="relative mt-0.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input id="finance-despeses-tab-despeses-search-label"
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('financeAdmin.despeses.searchPlaceholder')}
                className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            {([
              { id: 'all', label: t('financeAdmin.despeses.statusAll', { count: despeses.length }) },
              { id: 'recurrent', label: t('financeAdmin.despeses.statusRecurring', { count: despeses.filter(d => d.es_recurrent).length }) },
              { id: 'pendent', label: t('financeAdmin.despeses.statusPending', { count: despeses.filter(d => d.estat_pagament !== 'pagada').length }) },
              { id: 'pagada', label: t('financeAdmin.despeses.statusPaid', { count: despeses.filter(d => d.estat_pagament === 'pagada').length }) }
            ] as const).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  statusFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.despeses.sumFiltered')}</span>
              <span className="font-black text-slate-900">{sumDespesesTotal.toFixed(2)} €</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.despeses.sumPending')}</span>
              <span className="font-black text-amber-700">{sumDespesesPendent.toFixed(2)} €</span>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colCategory')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colBeneficiary')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colConcept')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colUnit')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.despeses.colTotal')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colAccrualDate')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.despeses.colStatus')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.despeses.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-medium">
              {filteredDespeses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    {t('financeAdmin.despeses.emptyFiltered')}
                  </td>
                </tr>
              ) : filteredDespeses.map(d => {
                const isPagada = d.estat_pagament === 'pagada'
                const catLabel =
                  d.categoria === 'nomina' ? t('financeAdmin.despeses.catNomina')
                  : d.categoria === 'seguretat_social' ? t('financeAdmin.despeses.catSS')
                  : d.categoria === 'banc' ? t('financeAdmin.despeses.catBanc')
                  : d.categoria === 'impostos' ? t('financeAdmin.despeses.catImpostos')
                  : d.categoria === 'dietes' ? t('financeAdmin.despeses.catDietes')
                  : d.categoria === 'altres' ? t('financeAdmin.despeses.catAltres')
                  : d.categoria.replace('_', ' ')
                const menuItems: RowActionItem[] = [
                  ...(isPagada
                    ? [
                        {
                          key: 'pendent',
                          label: t('financeAdmin.despeses.actionMarkPending'),
                          icon: <RotateCcw className="w-3.5 h-3.5" />,
                          tone: 'amber' as const,
                          onClick: () => onTogglePagamentDespesa(d)
                        }
                      ]
                    : [
                        {
                          key: 'edit',
                          label: t('financeAdmin.despeses.actionEdit'),
                          icon: <Pencil className="w-3.5 h-3.5" />,
                          onClick: () => onOpenEditDespesa(d)
                        }
                      ]),
                  {
                    key: 'delete',
                    label: t('financeAdmin.despeses.actionDelete'),
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    dividerBefore: true,
                    onClick: () => onDeleteDespesa(d.id)
                  }
                ]

                return (
                  <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-2.5">
                      <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        {catLabel}
                      </span>
                      <div className="mt-1">
                        {d.es_recurrent ? (
                          <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold px-1.5 py-0.5 rounded-full inline-block whitespace-nowrap">
                            {t('financeAdmin.despeses.badgeDay', { day: d.dia_mes_generacio || 1 })}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold">{t('financeAdmin.despeses.badgeOneOff')}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 font-bold text-slate-900 max-w-[150px] truncate" title={d.beneficiari_nom}>{d.beneficiari_nom}</td>
                    <td className="py-2.5 px-2.5 text-slate-700 max-w-[200px]">
                      <div className="truncate" title={d.concepte}>{d.concepte}</div>
                      {d.training_camp_titol && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-full truncate">
                          {t('financeAdmin.despeses.projectBadge', { title: d.training_camp_titol })}
                        </span>
                      )}
                      {d.entrenador_nom && <div className="text-[10px] text-indigo-600 font-semibold truncate">{t('financeAdmin.despeses.coachPrefix', { name: d.entrenador_nom })}</div>}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">
                        {d.unitat_negoci_nom || t('financeAdmin.despeses.generalUnit')}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-black text-rose-700 whitespace-nowrap">{d.import_total.toFixed(2)} €</td>
                    <td className="py-2.5 px-2.5 text-slate-500 whitespace-nowrap">{d.data_devengo}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      {isPagada ? (
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {t('financeAdmin.despeses.badgePaid')}
                        </span>
                      ) : (
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {t('financeAdmin.despeses.badgePending')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {d.fitxer_adjunt_path && (
                          <a
                            href={d.fitxer_adjunt_path}
                            target="_blank"
                            rel="noreferrer"
                            title={t('financeAdmin.despeses.viewAttachmentTooltip')}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {!isPagada ? (
                          <button
                            type="button"
                            onClick={() => onTogglePagamentDespesa(d)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                            title={t('financeAdmin.despeses.markPaidTooltip')}
                          >
                            {t('financeAdmin.despeses.markPaidBtn')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenEditDespesa(d)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                            title={t('financeAdmin.despeses.editTooltip')}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t('financeAdmin.despeses.editBtn')}</span>
                          </button>
                        )}
                        <RowActionsMenu items={menuItems} ariaLabel={t('financeAdmin.despeses.actionsAriaLabel', { concept: d.concepte })} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
