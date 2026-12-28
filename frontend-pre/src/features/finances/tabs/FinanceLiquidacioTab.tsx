import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw
} from 'lucide-react'
import {
  downloadAuthenticatedCsv,
  type FinEntrenadorComissio,
  type FinLiquidacioEntrenadorsResponse
} from '../../../api/finances'
import type { TancarLiquidacioModalState } from '../types'

export interface FinanceLiquidacioTabProps {
  liquidacioMes: string
  liquidacioModeCalcul: 'total' | 'base'
  liquidacioData: FinLiquidacioEntrenadorsResponse | null
  liquidacioLoading: boolean
  comissionsEntrenadors: FinEntrenadorComissio[]
  onChangeMode: (mode: 'total' | 'base') => void
  onChangeMes: (mes: string) => void
  onRefresh: () => void
  onOpenCreateComissio: (origenId?: string) => void
  onOpenEditComissio: (rule: FinEntrenadorComissio) => void
  onOpenTancarLiquidacio: (state: TancarLiquidacioModalState) => void
  onReobrirLiquidacio: (liqId: string, coachNom: string, mes: string) => void
  onGoToVendesDrafts: () => void
  onGoToConfigComissions: () => void
}

export const FinanceLiquidacioTab: React.FC<FinanceLiquidacioTabProps> = ({
  liquidacioMes,
  liquidacioModeCalcul,
  liquidacioData,
  liquidacioLoading,
  comissionsEntrenadors,
  onChangeMode,
  onChangeMes,
  onRefresh,
  onOpenCreateComissio,
  onOpenEditComissio,
  onOpenTancarLiquidacio,
  onReobrirLiquidacio,
  onGoToVendesDrafts,
  onGoToConfigComissions
}) => {
  const { t } = useTranslation()
  const [expandedLiquidacioCoach, setExpandedLiquidacioCoach] = useState<Record<string, boolean>>({})

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="glass-card p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
              liquidacioModeCalcul === 'base'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }`}>
              {liquidacioModeCalcul === 'base'
                ? t('financeAdmin.liquidacio.modeBaseBadge')
                : t('financeAdmin.liquidacio.modeTotalBadge')}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {t('financeAdmin.liquidacio.commissionsOnCollectedBadge')}
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 mt-1">{t('financeAdmin.liquidacio.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('financeAdmin.liquidacio.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Toggle Amb IVA vs Sense IVA */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => onChangeMode('total')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                liquidacioModeCalcul === 'total'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('financeAdmin.liquidacio.toggleTotal')}
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('base')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                liquidacioModeCalcul === 'base'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('financeAdmin.liquidacio.toggleBase')}
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
            <span className="font-bold text-slate-500">{t('financeAdmin.liquidacio.monthYearLabel')}</span>
            <input
              type="month"
              value={liquidacioMes}
              onChange={e => onChangeMes(e.target.value)}
              className="bg-transparent font-bold text-slate-900 outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={liquidacioLoading}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            title={t('financeAdmin.liquidacio.refreshTooltip')}
          >
            <RefreshCw className={`w-4 h-4 ${liquidacioLoading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onOpenCreateComissio()}
            className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-sm text-xs font-bold flex items-center gap-1.5"
            title={t('financeAdmin.liquidacio.newCommissionTooltip')}
          >
            <Plus className="w-3.5 h-3.5" /> {t('financeAdmin.liquidacio.newCommissionBtn')}
          </button>

          {liquidacioData && liquidacioData.files.some(r => r.entrenador_id !== '__none__' && r.entrenador_id !== '__estructura__' && !r.liquidada) && (
            <button
              type="button"
              onClick={() => {
                const pendingRows = liquidacioData.files.filter(r => r.entrenador_id !== '__none__' && r.entrenador_id !== '__estructura__' && !r.liquidada)
                const sumPending = pendingRows.reduce((acc, r) => acc + (r.liquidacio_final || 0), 0)
                onOpenTancarLiquidacio({
                  entrenadorId: 'all',
                  entrenadorNom: t('financeAdmin.liquidacio.closeMonthDefaultName', { count: pendingRows.length }),
                  importFinal: sumPending,
                  dataLiquidacio: new Date().toISOString().split('T')[0],
                  notes: t('financeAdmin.liquidacio.closeMonthDefaultNotes', { month: liquidacioMes })
                })
              }}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm text-xs font-bold flex items-center gap-1.5"
              title={t('financeAdmin.liquidacio.closeMonthTooltip')}
            >
              <Lock className="w-3.5 h-3.5" /> {t('financeAdmin.liquidacio.closeMonthBtn')}
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadAuthenticatedCsv(`/finances/liquidacio-entrenadors/csv?mes=${liquidacioMes}&mode_calcul=${liquidacioModeCalcul}`, `liquidacio_entrenadors_${liquidacioMes}_${liquidacioModeCalcul}.csv`)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-indigo-700 shadow-sm text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> {t('financeAdmin.liquidacio.exportCsvBtn')}
          </button>
        </div>
      </div>

      {liquidacioData && (liquidacioData.num_esborranys_mes || 0) > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {t('financeAdmin.liquidacio.draftsWarnPrefix')}<strong>{t('financeAdmin.liquidacio.draftsWarnStrong', { count: liquidacioData.num_esborranys_mes })}</strong>{t('financeAdmin.liquidacio.draftsWarnSuffix', { month: liquidacioMes })}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToVendesDrafts}
            className="px-2.5 py-1 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold text-[11px]"
          >
            {t('financeAdmin.liquidacio.viewDraftsBtn')}
          </button>
        </div>
      )}

      {/* Panell de Jerarquia de Comissions Directament a Liquidació */}
      <div className="glass-card p-4 border border-purple-200/80 bg-purple-50/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-black text-purple-950 uppercase tracking-wide">
                {t('financeAdmin.liquidacio.hierarchyTitle', { count: comissionsEntrenadors.filter(r => r.actiu).length })}
              </h3>
              <p className="text-[11px] text-slate-600">
                {t('financeAdmin.liquidacio.hierarchyDescPrefix')}<strong>{t('financeAdmin.liquidacio.hierarchyDescStrong')}</strong>{t('financeAdmin.liquidacio.hierarchyDescSuffix')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenCreateComissio()}
              className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> {t('financeAdmin.liquidacio.addRuleBtn')}
            </button>
            <button
              type="button"
              onClick={onGoToConfigComissions}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold"
            >
              {t('financeAdmin.liquidacio.manageFullTableBtn')}
            </button>
          </div>
        </div>

        {comissionsEntrenadors.filter(r => r.actiu).length === 0 ? (
          <div className="mt-3 p-3 rounded-xl bg-white border border-dashed border-purple-300 text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              ⚠️ {t('financeAdmin.liquidacio.noRulesWarn')}
            </span>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {comissionsEntrenadors.filter(r => r.actiu).map(r => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenEditComissio(r)}
                title={t('financeAdmin.liquidacio.editRuleTooltip')}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-purple-50 border border-purple-200 shadow-sm text-[11px] flex items-center gap-1.5 transition-colors"
              >
                <span className="font-bold text-slate-900">{r.entrenador_origen_nom || t('financeAdmin.liquidacio.coachFallback')}</span>
                <span className="text-purple-600 font-black">→ {r.percentatge}%</span>
                <span className="font-semibold text-purple-900">
                  {r.tipus_beneficiari === 'estructura' ? t('financeAdmin.liquidacio.structureBadge') : (r.entrenador_beneficiari_nom || t('financeAdmin.liquidacio.coachFallback'))}
                </span>
                {r.ambit !== 'tot_comissionable' && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                    {r.ambit === 'unitat_negoci' ? r.unitat_negoci_nom : r.article_nom}
                  </span>
                )}
                <Pencil className="w-3 h-3 text-slate-400 ml-0.5" />
              </button>
            ))}
          </div>
        )}
      </div>

      {liquidacioData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="glass-card p-4 border-l-4 border-l-slate-700">
            <div className="text-[11px] font-bold uppercase text-slate-400">{t('financeAdmin.liquidacio.kpiTotalSold', { month: liquidacioMes })}</div>
            <div className="text-xl font-black text-slate-900 mt-1">{liquidacioData.total_venut.toFixed(2)} €</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {liquidacioModeCalcul === 'base' ? t('financeAdmin.liquidacio.kpiSoldBaseSub') : t('financeAdmin.liquidacio.kpiSoldTotalSub')}
            </div>
          </div>

          <div className="glass-card p-4 border-l-4 border-l-emerald-500">
            <div className="text-[11px] font-bold uppercase text-slate-400">{t('financeAdmin.liquidacio.kpiTotalCollected')}</div>
            <div className="text-xl font-black text-emerald-700 mt-1">{liquidacioData.total_cobrat.toFixed(2)} €</div>
            <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
              {t('financeAdmin.liquidacio.kpiNotCollected', { amount: liquidacioData.total_no_cobrat.toFixed(2), unpaid: liquidacioData.total_impagat.toFixed(2) })}
            </div>
          </div>

          <div className="glass-card p-4 border-l-4 border-l-rose-500">
            <div className="text-[11px] font-bold uppercase text-slate-400">{t('financeAdmin.liquidacio.kpiPurchased')}</div>
            <div className="text-xl font-black text-rose-700 mt-1">{liquidacioData.total_comprat.toFixed(2)} €</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {liquidacioModeCalcul === 'base' ? t('financeAdmin.liquidacio.kpiPurchasedBaseSub') : t('financeAdmin.liquidacio.kpiPurchasedTotalSub')}
            </div>
          </div>

          <div className="glass-card p-4 border-l-4 border-l-purple-500">
            <div className="text-[11px] font-bold uppercase text-slate-400">{t('financeAdmin.liquidacio.kpiCommissions')}</div>
            <div className="text-xl font-black text-purple-800 mt-1">{(liquidacioData.total_comissions || 0).toFixed(2)} €</div>
            <div className="text-[11px] text-purple-600 font-semibold mt-0.5">
              {t('financeAdmin.liquidacio.kpiCommissionsProjected', { amount: (liquidacioData.total_comissions_previstes || 0).toFixed(2) })}
            </div>
          </div>

          <div className={`glass-card p-4 border-l-4 ${(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat) >= 0 ? 'border-l-indigo-600' : 'border-l-rose-600'}`}>
            <div className="text-[11px] font-bold uppercase text-slate-400">{t('financeAdmin.liquidacio.kpiFinalGlobal')}</div>
            <div className={`text-xl font-black mt-1 ${(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat) >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
              {(liquidacioData.liquidacio_final_global ?? liquidacioData.liquidacio_sobre_cobrat).toFixed(2)} €
            </div>
            <div className="text-[11px] font-bold text-slate-500 mt-0.5">
              {t('financeAdmin.liquidacio.kpiPreCommission', { amount: liquidacioData.liquidacio_sobre_cobrat.toFixed(2) })}
            </div>
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1160px]">
            <thead>
              <tr className="bg-slate-50 border-b border-border text-slate-500 uppercase text-[10px] font-bold">
                <th className="py-3 px-4">{t('financeAdmin.liquidacio.colCoachDest')}</th>
                <th className="py-3 px-3 text-right">{t('financeAdmin.liquidacio.colSold')}</th>
                <th className="py-3 px-3 text-right">{t('financeAdmin.liquidacio.colCollected')}</th>
                <th className="py-3 px-3 text-right">{t('financeAdmin.liquidacio.colPendingUnpaid')}</th>
                <th className="py-3 px-3 text-right">{t('financeAdmin.liquidacio.colPurchasedExp')}</th>
                <th className="py-3 px-3 text-right">{t('financeAdmin.liquidacio.colNetCollected')}</th>
                <th className="py-3 px-3 text-right text-rose-700">{t('financeAdmin.liquidacio.colCommGiven')}</th>
                <th className="py-3 px-3 text-right text-emerald-700">{t('financeAdmin.liquidacio.colCommReceived')}</th>
                <th className="py-3 px-3 text-right bg-indigo-50/70 text-indigo-950">{t('financeAdmin.liquidacio.colFinalSettlement')}</th>
                <th className="py-3 px-4 text-right">{t('financeAdmin.liquidacio.colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {liquidacioLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600 mb-2" />
                    {t('financeAdmin.liquidacio.loading', { month: liquidacioMes })}
                  </td>
                </tr>
              ) : !liquidacioData || liquidacioData.files.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    {t('financeAdmin.liquidacio.empty')}
                  </td>
                </tr>
              ) : liquidacioData.files.map(row => {
                const isExpanded = !!expandedLiquidacioCoach[row.entrenador_id]
                const comCedida = row.comissio_cedida || 0
                const comRebuda = row.comissio_rebuda || 0
                const comCedidaPrev = row.comissio_cedida_prevista || 0
                const comRebudaPrev = row.comissio_rebuda_prevista || 0
                const hasCedidaRule = (row.detall_comissions || []).some(d => d.direccio === 'cedida')
                const hasRebudaRule = (row.detall_comissions || []).some(d => d.direccio === 'rebuda')
                const liqFinal = row.liquidacio_final !== undefined ? row.liquidacio_final : row.net_sobre_cobrat
                const numComissions = row.detall_comissions?.length || 0
                const isRealCoach = row.entrenador_id !== '__none__' && row.entrenador_id !== '__estructura__'
                return (
                  <React.Fragment key={row.entrenador_id}>
                    <tr
                      onClick={() => setExpandedLiquidacioCoach(prev => ({ ...prev, [row.entrenador_id]: !prev[row.entrenador_id] }))}
                      className={`cursor-pointer hover:bg-slate-50/80 transition-colors ${
                        row.liquidada
                          ? 'bg-emerald-50/20'
                          : row.entrenador_id === '__estructura__'
                          ? 'bg-purple-50/30'
                          : row.entrenador_id === '__none__'
                          ? 'bg-slate-50/40'
                          : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                              <span>{row.entrenador_nom}</span>
                              {numComissions > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-purple-100 text-purple-800">
                                  {t('financeAdmin.liquidacio.badgeCommRules', { count: numComissions })}
                                </span>
                              )}
                              {(row.num_esborranys || 0) > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  {t('financeAdmin.liquidacio.badgeDrafts', { count: row.num_esborranys, amount: (row.import_esborranys || 0).toFixed(2) })}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {t('financeAdmin.liquidacio.rowMeta', { sales: row.num_factures_venda, settled: row.num_factures_liquidades || 0, expenses: row.num_compres_despeses })}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-slate-900">{row.venut.toFixed(2)} €</td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-emerald-700">{row.cobrat.toFixed(2)} €</td>
                      <td className="py-3.5 px-3 text-right font-mono">
                        <div className="text-amber-700 font-semibold">{row.pendent.toFixed(2)} €</div>
                        {row.impagat > 0 && (
                          <div className="text-[10px] text-rose-700 font-bold">{t('financeAdmin.liquidacio.unpaidShort', { amount: row.impagat.toFixed(2) })}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-rose-700 font-bold">
                        {row.comprat > 0 ? `-${row.comprat.toFixed(2)} €` : '0.00 €'}
                      </td>
                      <td className={`py-3.5 px-3 text-right font-mono font-bold ${row.net_sobre_cobrat >= 0 ? 'text-slate-800' : 'text-rose-600'}`}>
                        {row.net_sobre_cobrat.toFixed(2)} €
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono">
                        {comCedida > 0 ? (
                          <div className="font-bold text-rose-700">-{comCedida.toFixed(2)} €</div>
                        ) : hasCedidaRule ? (
                          <div className="font-semibold text-slate-500">0.00 €</div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                        {!row.liquidada && comCedidaPrev > comCedida + 0.009 && (
                          <div className="text-[10px] text-amber-700 font-semibold" title={t('financeAdmin.liquidacio.projectedTooltip')}>
                            {t('financeAdmin.liquidacio.projectedShort', { sign: '-', amount: comCedidaPrev.toFixed(2) })}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono">
                        {comRebuda > 0 ? (
                          <div className="font-bold text-emerald-700">+{comRebuda.toFixed(2)} €</div>
                        ) : hasRebudaRule ? (
                          <div className="font-semibold text-slate-500">0.00 €</div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                        {!row.liquidada && comRebudaPrev > comRebuda + 0.009 && (
                          <div className="text-[10px] text-amber-700 font-semibold" title={t('financeAdmin.liquidacio.projectedTooltip')}>
                            {t('financeAdmin.liquidacio.projectedShort', { sign: '+', amount: comRebudaPrev.toFixed(2) })}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right bg-indigo-50/40">
                        <span className={`font-mono font-black text-sm px-2.5 py-1 rounded-lg ${
                          liqFinal >= 0 ? 'bg-indigo-100 text-indigo-950' : 'bg-rose-100 text-rose-900'
                        }`}>
                          {liqFinal.toFixed(2)} €
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                        {!isRealCoach ? (
                          <span className="text-[10px] text-slate-400">{t('financeAdmin.liquidacio.structureLabel')}</span>
                        ) : row.liquidada ? (
                          <div className="inline-flex flex-col items-end gap-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" /> {t('financeAdmin.liquidacio.doneBadge', { date: row.data_liquidacio })}
                            </span>
                            {row.liquidacio_id && (
                              <button
                                type="button"
                                onClick={() => onReobrirLiquidacio(row.liquidacio_id!, row.entrenador_nom, liquidacioMes)}
                                className="text-[10px] font-bold text-slate-500 hover:text-rose-700 inline-flex items-center gap-0.5"
                                title={t('financeAdmin.liquidacio.reopenTooltip')}
                              >
                                <RotateCcw className="w-2.5 h-2.5" /> {t('financeAdmin.liquidacio.reopenBtn')}
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenTancarLiquidacio({
                              entrenadorId: row.entrenador_id,
                              entrenadorNom: row.entrenador_nom,
                              importFinal: liqFinal,
                              dataLiquidacio: new Date().toISOString().split('T')[0],
                              notes: ''
                            })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {t('financeAdmin.liquidacio.markDoneBtn')}
                          </button>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={10} className="p-4 space-y-3">
                          {/* 1. Taula agrupada per Article */}
                          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                              <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5 text-indigo-600" />
                                {t('financeAdmin.liquidacio.groupByArticleTitle', { name: row.entrenador_nom })}
                              </h4>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {t('financeAdmin.liquidacio.groupByArticleCount', { count: row.per_article?.length || 0 })}
                              </span>
                            </div>

                            {!row.per_article || row.per_article.length === 0 ? (
                              <p className="text-xs text-slate-400 italic p-4 text-center">{t('financeAdmin.liquidacio.groupByArticleEmpty')}</p>
                            ) : (
                              <table className="w-full text-left text-[11px]">
                                <thead>
                                  <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                                    <th className="py-2 px-4">{t('financeAdmin.liquidacio.colArticleGrouped')}</th>
                                    <th className="py-2 px-3 text-center">{t('financeAdmin.liquidacio.colType')}</th>
                                    <th className="py-2 px-3 text-center">{t('financeAdmin.liquidacio.colCommissionable')}</th>
                                    <th className="py-2 px-3 text-center">{t('financeAdmin.liquidacio.colDocs')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colSold')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colCollected')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colPending')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colUnpaid')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colPurchased')}</th>
                                    <th className="py-2 px-4 text-right text-indigo-900">{t('financeAdmin.liquidacio.colNetCollected')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-medium">
                                  {row.per_article.map(ag => (
                                    <tr key={ag.key} className="hover:bg-slate-50/60">
                                      <td className="py-2.5 px-4 font-bold text-slate-800">{ag.article_nom}</td>
                                      <td className="py-2.5 px-3 text-center">
                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                          ag.tipus === 'projecte'
                                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                            : ag.tipus === 'venda'
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : ag.tipus === 'compra'
                                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                                        }`}>
                                          {ag.tipus === 'projecte'
                                            ? t('financeAdmin.liquidacio.typeProject')
                                            : ag.tipus === 'venda'
                                            ? t('financeAdmin.liquidacio.typeSale')
                                            : ag.tipus === 'compra'
                                            ? t('financeAdmin.liquidacio.typePurchase')
                                            : t('financeAdmin.liquidacio.typeExpense')}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-3 text-center">
                                        {ag.tipus === 'projecte' ? (
                                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap" title={t('financeAdmin.liquidacio.splitPctTooltip')}>
                                            {t('financeAdmin.liquidacio.splitPctBadge')}
                                          </span>
                                        ) : ag.tipus === 'venda' ? (
                                          ag.comissionable ? (
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                              {t('financeAdmin.liquidacio.yesZap')}
                                            </span>
                                          ) : (
                                            <span className="text-[10px] text-slate-400">{t('financeAdmin.liquidacio.no')}</span>
                                          )
                                        ) : (
                                          <span className="text-[10px] text-slate-300">—</span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3 text-center font-mono text-slate-500">{ag.num_moviments}</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">{ag.venut > 0 ? `${ag.venut.toFixed(2)} €` : '—'}</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">{ag.cobrat > 0 ? `${ag.cobrat.toFixed(2)} €` : '—'}</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-amber-700">{ag.pendent > 0 ? `${ag.pendent.toFixed(2)} €` : '—'}</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-rose-700">{ag.impagat > 0 ? `${ag.impagat.toFixed(2)} €` : '—'}</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-rose-700">{ag.comprat > 0 ? `-${ag.comprat.toFixed(2)} €` : '—'}</td>
                                      <td className={`py-2.5 px-4 text-right font-mono font-black ${ag.net_sobre_cobrat >= 0 ? 'text-indigo-900' : 'text-rose-700'}`}>
                                        {ag.net_sobre_cobrat.toFixed(2)} €
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>

                          {/* 2. Desglossament de Comissions Cedides i Rebudes */}
                          <div className="bg-white rounded-xl border border-purple-200 overflow-hidden">
                            <div className="px-4 py-2.5 bg-purple-50/70 border-b border-purple-200 flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-bold text-xs text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
                                <ArrowRightLeft className="w-3.5 h-3.5 text-purple-700" />
                                {t('financeAdmin.liquidacio.commDetailTitle', { name: row.entrenador_nom })}
                              </h4>
                              <div className="flex items-center gap-3 text-[11px] font-mono font-bold">
                                <span className="text-rose-700">{t('financeAdmin.liquidacio.givenLabel', { amount: comCedida.toFixed(2) })}</span>
                                <span className="text-emerald-700">{t('financeAdmin.liquidacio.receivedLabel', { amount: comRebuda.toFixed(2) })}</span>
                                <span className="text-indigo-950 bg-white px-2 py-0.5 rounded border border-purple-200">
                                  {t('financeAdmin.liquidacio.finalLabel', { amount: liqFinal.toFixed(2) })}
                                </span>
                                {row.entrenador_id !== '__none__' && row.entrenador_id !== '__estructura__' && (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation()
                                      onOpenCreateComissio(row.entrenador_id)
                                    }}
                                    className="font-sans px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" /> {t('financeAdmin.liquidacio.addCommissionerBtn')}
                                  </button>
                                )}
                              </div>
                            </div>

                            {!row.detall_comissions || row.detall_comissions.length === 0 ? (
                              <div className="p-4 text-center text-xs text-slate-500">
                                {t('financeAdmin.liquidacio.commDetailEmpty', { name: row.entrenador_nom, month: liquidacioMes })}
                              </div>
                            ) : (
                              <table className="w-full text-left text-[11px]">
                                <thead>
                                  <tr className="border-b border-purple-100 text-slate-400 uppercase text-[10px] font-bold">
                                    <th className="py-2 px-4">{t('financeAdmin.liquidacio.colDirCounterpart')}</th>
                                    <th className="py-2 px-3">{t('financeAdmin.liquidacio.colScope')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colPct')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colCollectedBaseTotal')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colCommOnBase')}</th>
                                    <th className="py-2 px-3 text-right">{t('financeAdmin.liquidacio.colCommOnTotal')}</th>
                                    <th className="py-2 px-3 text-right text-amber-800">{t('financeAdmin.liquidacio.colProjectedOnSold')}</th>
                                    <th className="py-2 px-4 text-right text-purple-950">{t('financeAdmin.liquidacio.colAppliedOnCollected')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-purple-50 font-medium">
                                  {row.detall_comissions.map((dc, idx) => (
                                    <tr key={`${dc.regla_id}-${dc.direccio}-${idx}`} className="hover:bg-purple-50/30">
                                      <td className="py-2.5 px-4">
                                        <div className="flex items-center gap-2">
                                          {dc.direccio === 'cedida' ? (
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                                              {t('financeAdmin.liquidacio.badgeGivesTo')}
                                            </span>
                                          ) : (
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                              {t('financeAdmin.liquidacio.badgeReceivesFrom')}
                                            </span>
                                          )}
                                          <span className="font-bold text-slate-900">{dc.contrapart_nom}</span>
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-3 text-slate-600">{dc.ambit_descripcio}</td>
                                      <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-800">{dc.percentatge.toFixed(2)} %</td>
                                      <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                        <div>{dc.volum_cobrat_base.toFixed(2)} € <span className="text-slate-400">/</span> {dc.volum_cobrat_total.toFixed(2)} €</div>
                                        {dc.volum_venut_total > dc.volum_cobrat_total + 0.009 && (
                                          <div className="text-[10px] text-amber-700">{t('financeAdmin.liquidacio.soldShort', { amount: dc.volum_venut_total.toFixed(2) })}</div>
                                        )}
                                      </td>
                                      <td className={`py-2.5 px-3 text-right font-mono ${liquidacioModeCalcul === 'base' || dc.base_calcul_regla === 'base' ? 'font-bold text-amber-800' : 'text-slate-500'}`}>
                                        {dc.import_sobre_base.toFixed(2)} €
                                      </td>
                                      <td className={`py-2.5 px-3 text-right font-mono ${liquidacioModeCalcul === 'total' || dc.base_calcul_regla === 'total' ? 'font-bold text-indigo-800' : 'text-slate-500'}`}>
                                        {dc.import_sobre_total.toFixed(2)} €
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono text-amber-800 font-semibold">
                                        {dc.direccio === 'cedida' ? `-${(dc.import_previst_venut || 0).toFixed(2)} €` : `+${(dc.import_previst_venut || 0).toFixed(2)} €`}
                                      </td>
                                      <td className={`py-2.5 px-4 text-right font-mono font-black ${
                                        dc.import_aplicat === 0
                                          ? 'text-slate-500'
                                          : dc.direccio === 'cedida'
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }`}>
                                        {dc.import_aplicat === 0
                                          ? '0.00 €'
                                          : dc.direccio === 'cedida'
                                          ? `-${dc.import_aplicat.toFixed(2)} €`
                                          : `+${dc.import_aplicat.toFixed(2)} €`}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Històric / Taula de Liquidacions Fetes (fin_liquidacions_entrenador) */}
      <div className="glass-card overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600" />
              {t('financeAdmin.liquidacio.historyTitle', { count: liquidacioData?.liquidacions_tancades?.length || 0 })}
            </h3>
            <p className="text-[11px] text-slate-500">
              {t('financeAdmin.liquidacio.historySubtitle')}
            </p>
          </div>
        </div>

        {!liquidacioData?.liquidacions_tancades || liquidacioData.liquidacions_tancades.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {t('financeAdmin.liquidacio.historyEmpty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[900px]">
              <thead className="bg-slate-50/60 border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-4">{t('financeAdmin.liquidacio.colMonth')}</th>
                  <th className="py-2.5 px-3">{t('financeAdmin.liquidacio.colCoach')}</th>
                  <th className="py-2.5 px-3">{t('financeAdmin.liquidacio.colCloseDate')}</th>
                  <th className="py-2.5 px-3 text-center">{t('financeAdmin.liquidacio.colSettledInvoices')}</th>
                  <th className="py-2.5 px-3 text-right">{t('financeAdmin.liquidacio.colCollected')}</th>
                  <th className="py-2.5 px-3 text-right">{t('financeAdmin.liquidacio.colPurchased')}</th>
                  <th className="py-2.5 px-3 text-right">{t('financeAdmin.liquidacio.colCommGivenReceived')}</th>
                  <th className="py-2.5 px-3 text-right">{t('financeAdmin.liquidacio.colFinalSettlement')}</th>
                  <th className="py-2.5 px-3">{t('financeAdmin.liquidacio.colNotes')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.liquidacio.colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {liquidacioData.liquidacions_tancades.map(lt => (
                  <tr key={lt.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono font-bold text-indigo-800">{lt.mes}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{lt.entrenador_nom}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{lt.data_liquidacio}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">{lt.num_factures_liquidades}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">{lt.cobrat.toFixed(2)} €</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-700">{lt.comprat > 0 ? `-${lt.comprat.toFixed(2)} €` : '0.00 €'}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-[11px]">
                      <span className="text-rose-700">-{lt.comissio_cedida.toFixed(2)} €</span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-emerald-700">+{lt.comissio_rebuda.toFixed(2)} €</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-950">{lt.liquidacio_final.toFixed(2)} €</td>
                    <td className="py-2.5 px-3 text-slate-500 truncate max-w-[180px]">{lt.notes || '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onReobrirLiquidacio(lt.id, lt.entrenador_nom, lt.mes)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> {t('financeAdmin.liquidacio.reopenBtn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
