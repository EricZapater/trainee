import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Zap } from 'lucide-react'
import { calcReverseVat } from '../financeUtils'
import type { GraellaMesResponse, EmetreGraellaResponse } from '../../../api/finances'

export interface FinanceGraellaTabProps {
  graellaMes: string
  onChangeMes: (mes: string) => void
  onRefresh: () => void
  onGenerarDespesesRecurrents: () => void
  graellaData: GraellaMesResponse | null
  graellaLoading: boolean
  graellaEmitting: boolean
  graellaSuccess: EmetreGraellaResponse | null
  graellaSelected: Record<string, boolean>
  setGraellaSelected: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  graellaCustomAmounts: Record<string, number>
  setGraellaCustomAmounts: React.Dispatch<React.SetStateAction<Record<string, number>>>
  graellaCustomConcepts: Record<string, string>
  setGraellaCustomConcepts: React.Dispatch<React.SetStateAction<Record<string, string>>>
  onEmetreGraella: () => void
  onGoToVendes: () => void
}

export const FinanceGraellaTab: React.FC<FinanceGraellaTabProps> = ({
  graellaMes,
  onChangeMes,
  onRefresh,
  onGenerarDespesesRecurrents,
  graellaData,
  graellaLoading,
  graellaEmitting,
  graellaSuccess,
  graellaSelected,
  setGraellaSelected,
  graellaCustomAmounts,
  setGraellaCustomAmounts,
  graellaCustomConcepts,
  setGraellaCustomConcepts,
  onEmetreGraella,
  onGoToVendes
}) => {
  const { t } = useTranslation()
  const [graellaFilter, setGraellaFilter] = useState<'all' | 'pendent' | 'emesa' | 'pausat'>('all')

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header de la Graella */}
      <div className="glass-card p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">{t('financeAdmin.graella.badge')}</span>
          </div>
          <h2 className="text-xl font-black text-text-primary mt-1">{t('financeAdmin.graella.title')}</h2>
          <p className="text-xs text-text-muted mt-0.5">
            {t('financeAdmin.graella.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
            <span className="font-bold text-slate-500">{t('financeAdmin.graella.monthLabel')}</span>
            <input
              type="month"
              value={graellaMes}
              onChange={e => onChangeMes(e.target.value)}
              className="bg-transparent font-bold text-slate-900 outline-none"
            />
          </div>

          <button
            onClick={onRefresh}
            disabled={graellaLoading}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            title={t('financeAdmin.graella.refreshTooltip')}
          >
            <RefreshCw className={`w-4 h-4 ${graellaLoading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          <button
            onClick={onGenerarDespesesRecurrents}
            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
            title={t('financeAdmin.graella.generateDay1Tooltip')}
          >
            <span>{t('financeAdmin.graella.generateDay1Btn')}</span>
          </button>
        </div>
      </div>

      {/* Banner d'èxit després d'emetre */}
      {graellaSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-lg">
              ✓
            </div>
            <div>
              <h4 className="font-bold text-sm text-emerald-950">
                {t('financeAdmin.graella.successTitle', { count: graellaSuccess.factures_creades })}
              </h4>
              <p className="text-xs text-emerald-700">
                {t('financeAdmin.graella.successDescPrefix')}<strong>{graellaSuccess.total_facturat.toFixed(2)} €</strong>{t('financeAdmin.graella.successDescSuffix')}
              </p>
            </div>
          </div>
          <button
            onClick={onGoToVendes}
            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors self-start sm:self-auto"
          >
            {t('financeAdmin.graella.viewSalesBtn')}
          </button>
        </div>
      )}

      {/* Taula de Preselecció de la Graella */}
      <div className="glass-card overflow-hidden">
        <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (!graellaData) return
                const next: Record<string, boolean> = {}
                graellaData.items.filter(it => !it.ja_emesa && !it.pausat).forEach(it => { next[it.id] = true })
                setGraellaSelected(next)
              }}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors"
            >
              {t('financeAdmin.graella.selectPending')}
            </button>
            <button
              onClick={() => setGraellaSelected({})}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors"
            >
              {t('financeAdmin.graella.deselectAll')}
            </button>
            <span className="text-slate-300">|</span>
            {/* Filtres d'estat de graella */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
              {([
                { id: 'all', label: t('financeAdmin.graella.filterAll', { count: graellaData?.count || 0 }) },
                { id: 'pendent', label: t('financeAdmin.graella.filterPending', { count: graellaData?.items.filter(i => !i.ja_emesa && !i.pausat).length || 0 }) },
                { id: 'emesa', label: t('financeAdmin.graella.filterIssued', { count: graellaData?.items.filter(i => i.ja_emesa).length || 0 }) },
                { id: 'pausat', label: t('financeAdmin.graella.filterPaused', { count: graellaData?.items.filter(i => i.pausat).length || 0 }) }
              ] as const).map(f => (
                <button
                  key={f.id}
                  onClick={() => setGraellaFilter(f.id)}
                  className={`px-2 py-0.5 rounded-md transition-all ${
                    graellaFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            {t('financeAdmin.graella.defaultSeriesBadge')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-border text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      graellaData && graellaData.items.filter(it => !it.ja_emesa && !it.pausat).length > 0
                        ? graellaData.items.filter(it => !it.ja_emesa && !it.pausat).every(it => graellaSelected[it.id])
                        : false
                    }
                    onChange={e => {
                      if (!graellaData) return
                      const next: Record<string, boolean> = { ...graellaSelected }
                      graellaData.items.filter(it => !it.ja_emesa && !it.pausat).forEach(it => {
                        next[it.id] = e.target.checked
                      })
                      setGraellaSelected(next)
                    }}
                    className="rounded text-emerald-600"
                  />
                </th>
                <th className="p-3">{t('financeAdmin.graella.colOriginType')}</th>
                <th className="p-3">{t('financeAdmin.graella.colClient')}</th>
                <th className="p-3">{t('financeAdmin.graella.colConcept')}</th>
                <th className="p-3">{t('financeAdmin.graella.colPaymentMethod')}</th>
                <th className="p-3">{t('financeAdmin.graella.colCostCenter')}</th>
                <th className="p-3 text-right">{t('financeAdmin.graella.colBaseVat')}</th>
                <th className="p-3 text-right">{t('financeAdmin.graella.colFinalPrice')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-slate-700">
              {graellaLoading ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
                    {t('financeAdmin.graella.loading', { month: graellaMes })}
                  </td>
                </tr>
              ) : graellaData && graellaData.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    {t('financeAdmin.graella.empty', { month: graellaMes })}
                  </td>
                </tr>
              ) : graellaData && (() => {
                const filtered = graellaData.items.filter(it => {
                  if (graellaFilter === 'pendent') return !it.ja_emesa && !it.pausat
                  if (graellaFilter === 'emesa') return it.ja_emesa
                  if (graellaFilter === 'pausat') return it.pausat
                  return true
                })

                if (filtered.length === 0) {
                  return (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        {t('financeAdmin.graella.emptyFiltered')}
                      </td>
                    </tr>
                  )
                }

                return filtered.map(it => {
                  const isSelected = !!graellaSelected[it.id]
                  const customPvp = graellaCustomAmounts[it.id] ?? it.total_pvp
                  const customConcept = graellaCustomConcepts[it.id] ?? it.concepte
                  const { base: calcBase, iva: calcIva } = calcReverseVat(customPvp, it.iva_percentatge)

                  return (
                    <tr
                      key={it.id}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        it.ja_emesa
                          ? 'bg-emerald-50/20'
                          : !isSelected
                          ? 'opacity-40 bg-slate-50/40'
                          : ''
                      }`}
                    >
                      <td className="p-3 text-center">
                        {it.ja_emesa ? (
                          <span title={t('financeAdmin.graella.alreadyIssuedTooltip')} className="text-emerald-700 font-black text-xs">
                            🔒
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => setGraellaSelected({ ...graellaSelected, [it.id]: e.target.checked })}
                            className="rounded text-emerald-600"
                          />
                        )}
                      </td>
                      <td className="p-3">
                        {it.ja_emesa ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            {t('financeAdmin.graella.badgeIssued', { num: it.factura_numero || t('financeAdmin.graella.issuedFallback') })}
                          </span>
                        ) : it.tipus_origen === 'quota_recurrent' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t('financeAdmin.graella.badgeQuota')}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {t('financeAdmin.graella.badgeMilestone')}
                          </span>
                        )}
                        {it.pausat && (
                          <span className="ml-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            {t('financeAdmin.graella.badgePaused')}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{it.client_nom}</div>
                        <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                          <span>{it.client_nif || t('financeAdmin.graella.noNif')}</span>
                          {it.entrenador_nom && (
                            <span className="text-indigo-600 font-semibold font-sans">{t('financeAdmin.graella.coachPrefix', { name: it.entrenador_nom })}</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          value={customConcept}
                          disabled={it.ja_emesa}
                          onChange={e => setGraellaCustomConcepts({ ...graellaCustomConcepts, [it.id]: e.target.value })}
                          className={`w-full p-1 rounded text-xs outline-none ${
                            it.ja_emesa
                              ? 'bg-transparent text-slate-600 cursor-not-allowed'
                              : 'bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 focus:bg-white'
                          }`}
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-slate-800">{it.forma_pagament}</div>
                        {it.iban && <div className="text-[10px] text-slate-400 font-mono">{it.iban.slice(0, 10)}...</div>}
                      </td>
                      <td className="p-3">
                        <span className="text-slate-600 font-medium">{it.centre_cost_nom || t('financeAdmin.graella.costCenterGeneral')}</span>
                      </td>
                      <td className="p-3 text-right text-[11px] text-slate-500 font-mono">
                        <div>{t('financeAdmin.graella.baseLabel', { amount: calcBase.toFixed(2) })}</div>
                        <div className="text-[10px] text-slate-400">{t('financeAdmin.graella.vatLabel', { pct: it.iva_percentatge, amount: calcIva.toFixed(2) })}</div>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            disabled={it.ja_emesa}
                            value={customPvp}
                            onChange={e => setGraellaCustomAmounts({ ...graellaCustomAmounts, [it.id]: parseFloat(e.target.value) || 0 })}
                            className={`w-24 p-1 text-right rounded text-xs font-mono font-black ${
                              it.ja_emesa
                                ? 'bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed'
                                : 'border border-emerald-300 bg-emerald-50/40 text-slate-900'
                            }`}
                          />
                          <span className="font-bold">€</span>
                        </div>
                      </td>
                    </tr>
                  )
                })
              })()}
            </tbody>
          </table>
        </div>

        {/* Barra d'accions totals (Sticky Footer) */}
        {graellaData && graellaData.items.length > 0 && (() => {
          const selectedCount = graellaData.items.filter(it => graellaSelected[it.id]).length
          let sumBase = 0
          let sumPvp = 0
          let sumIva = 0
          graellaData.items.filter(it => graellaSelected[it.id]).forEach(it => {
            const p = graellaCustomAmounts[it.id] ?? it.total_pvp
            const { base, iva } = calcReverseVat(p, it.iva_percentatge)
            sumBase += base
            sumIva += iva
            sumPvp += p
          })

          return (
            <div className="bg-slate-900 text-white p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-6 text-xs text-slate-300">
                <div>
                  <div className="text-slate-400 text-[10px] uppercase font-bold">{t('financeAdmin.graella.selectedLabel')}</div>
                  <div className="text-lg font-black text-white">{t('financeAdmin.graella.selectedCount', { count: selectedCount })}</div>
                </div>
                <div className="h-8 w-px bg-slate-700 hidden sm:block"></div>
                <div className="hidden sm:block">
                  <div className="text-slate-400 text-[10px] uppercase font-bold">{t('financeAdmin.graella.taxBaseLabel')}</div>
                  <div className="text-sm font-bold text-slate-200">{sumBase.toFixed(2)} €</div>
                </div>
                <div className="hidden sm:block">
                  <div className="text-slate-400 text-[10px] uppercase font-bold">{t('financeAdmin.graella.vatTitle')}</div>
                  <div className="text-sm font-bold text-slate-200">{sumIva.toFixed(2)} €</div>
                </div>
                <div className="h-8 w-px bg-slate-700"></div>
                <div>
                  <div className="text-emerald-400 text-[10px] uppercase font-bold">{t('financeAdmin.graella.totalToBillLabel')}</div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-400">{sumPvp.toFixed(2)} €</div>
                </div>
              </div>

              <button
                onClick={onEmetreGraella}
                disabled={graellaEmitting || selectedCount === 0}
                className="w-full md:w-auto px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {graellaEmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                    <span>{t('financeAdmin.graella.emitting')}</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-slate-950" />
                    <span>{t('financeAdmin.graella.emitMonthBtn', { count: selectedCount })}</span>
                  </>
                )}
              </button>
            </div>
          )
        })()}
      </div>
    </div>
  )
}
