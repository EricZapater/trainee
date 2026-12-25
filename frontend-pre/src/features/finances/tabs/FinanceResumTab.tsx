import React from 'react'
import { useTranslation } from 'react-i18next'
import { Building2, Download, Users } from 'lucide-react'
import { downloadAuthenticatedCsv, type FinInformeResultats } from '../../../api/finances'

export interface FinanceResumTabProps {
  reportMode: 'emissio' | 'prorratejat'
  setReportMode: React.Dispatch<React.SetStateAction<'emissio' | 'prorratejat'>>
  reportStart: string
  setReportStart: React.Dispatch<React.SetStateAction<string>>
  reportEnd: string
  setReportEnd: React.Dispatch<React.SetStateAction<string>>
  reportData: FinInformeResultats | null
}

export const FinanceResumTab: React.FC<FinanceResumTabProps> = ({
  reportMode,
  setReportMode,
  reportStart,
  setReportStart,
  reportEnd,
  setReportEnd,
  reportData
}) => {
  const { t } = useTranslation()

  return (
    <div className="space-y-6">
      {/* Filter Bar with Toggle: Emissió vs Prorratejat */}
      <div className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500">{t('financeAdmin.resum.criteriaLabel')}</span>
          <div className="bg-slate-100 p-0.5 rounded-xl flex border border-slate-200">
            <button
              onClick={() => setReportMode('emissio')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                reportMode === 'emissio' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('financeAdmin.resum.modeIssued')}
            </button>
            <button
              onClick={() => setReportMode('prorratejat')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                reportMode === 'prorratejat' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('financeAdmin.resum.modeProrated')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={reportStart}
            onChange={e => setReportStart(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-border-light text-xs font-semibold bg-white"
          />
          <span className="text-xs text-slate-400">{t('financeAdmin.resum.dateTo')}</span>
          <input
            type="date"
            value={reportEnd}
            onChange={e => setReportEnd(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-border-light text-xs font-semibold bg-white"
          />
          <button
            type="button"
            onClick={() =>
              downloadAuthenticatedCsv(
                `/finances/informes/resultats/csv?data_inici=${reportStart}&data_fi=${reportEnd}&mode=${reportMode}`,
                `informe_resultats_${reportMode}_${reportStart}_${reportEnd}.csv`
              )
            }
            className="p-1.5 rounded-xl bg-white border border-border-light text-slate-700 hover:text-emerald-700 shadow-sm text-xs font-bold flex items-center gap-1"
            title={t('financeAdmin.resum.csvTooltip')}
          >
            <Download className="w-4 h-4" /> CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {reportData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card p-5 border-l-4 border-l-emerald-500">
            <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.resum.kpiSales')}</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_vendes.toFixed(2)} €</div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">{t('financeAdmin.resum.kpiVatOut', { amount: reportData.iva_repercutit.toFixed(2) })}</div>
          </div>

          <div className="glass-card p-5 border-l-4 border-l-rose-500">
            <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.resum.kpiPurchases')}</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_compres.toFixed(2)} €</div>
            <div className="text-[11px] text-rose-600 font-semibold mt-0.5">{t('financeAdmin.resum.kpiVatIn', { amount: reportData.iva_suportat.toFixed(2) })}</div>
          </div>

          <div className="glass-card p-5 border-l-4 border-l-amber-500">
            <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.resum.kpiExpenses')}</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{reportData.total_despeses.toFixed(2)} €</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{t('financeAdmin.resum.kpiExpensesSub')}</div>
          </div>

          <div className={`glass-card p-5 border-l-4 ${reportData.resultat_global >= 0 ? 'border-l-indigo-500' : 'border-l-red-600'}`}>
            <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.resum.kpiResult')}</div>
            <div className={`text-2xl font-black mt-1 ${reportData.resultat_global >= 0 ? 'text-indigo-900' : 'text-red-600'}`}>
              {reportData.resultat_global.toFixed(2)} €
            </div>
            <div className="text-[11px] font-bold text-slate-600 mt-0.5">
              {t('financeAdmin.resum.kpiMarginPct', { pct: reportData.marge_global_pct.toFixed(1) })}
            </div>
          </div>
        </div>
      )}

      {/* Results by Business Unit */}
      <div className="glass-card overflow-hidden">
        <div className="p-4 border-b border-border-light bg-slate-50 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" /> {t('financeAdmin.resum.byUnitTitle')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                <th className="py-2.5 px-4">{t('financeAdmin.resum.colUnit')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colSalesBase')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colPurchasesBase')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colExpenses')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colNetResult')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colMarginPct')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-medium">
              {reportData?.per_unitat_negoci.map(u => (
                <tr key={u.group_id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-bold text-slate-800">{u.group_nom}</td>
                  <td className="py-3 px-4 text-right text-emerald-700 font-bold">{u.vendes_base.toFixed(2)} €</td>
                  <td className="py-3 px-4 text-right text-rose-700">{u.compres_base.toFixed(2)} €</td>
                  <td className="py-3 px-4 text-right text-amber-700">{u.despeses_import.toFixed(2)} €</td>
                  <td className={`py-3 px-4 text-right font-black ${u.resultat_net >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                    {u.resultat_net.toFixed(2)} €
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-slate-700">{u.marge_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Results by Coach */}
      <div className="glass-card overflow-hidden">
        <div className="p-4 border-b border-border-light bg-slate-50 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" /> {t('financeAdmin.resum.byCoachTitle')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                <th className="py-2.5 px-4">{t('financeAdmin.resum.colCoachConcept')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colGeneratedSales')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colCoachInvoice')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colOtherExpenses')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colNetMargin')}</th>
                <th className="py-2.5 px-4 text-right">{t('financeAdmin.resum.colMarginPct')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-medium">
              {reportData?.per_entrenador.map(c => (
                <tr key={c.group_id} className={`hover:bg-slate-50/60 ${c.group_id === '__none__' ? 'bg-slate-50/40 font-semibold' : ''}`}>
                  <td className="py-3 px-4 font-bold text-slate-800">{c.group_nom}</td>
                  <td className="py-3 px-4 text-right text-emerald-700 font-bold">{c.vendes_base.toFixed(2)} €</td>
                  <td className="py-3 px-4 text-right text-rose-700">{c.compres_base.toFixed(2)} €</td>
                  <td className="py-3 px-4 text-right text-amber-700">{c.despeses_import.toFixed(2)} €</td>
                  <td className={`py-3 px-4 text-right font-black ${c.resultat_net >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                    {c.resultat_net.toFixed(2)} €
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-slate-700">{c.marge_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
