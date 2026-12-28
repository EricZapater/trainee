import React from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, RefreshCw } from 'lucide-react'
import type { DynamicCashflowForecast, FinCashflowForecast } from '../../../api/finances'

export interface FinanceTresoreriaTabProps {
  dateLocale: string
  cfPastMonths: number
  cfFutureMonths: number
  onChangePastMonths: (val: number) => void
  onChangeFutureMonths: (val: number) => void
  dynamicCfData: DynamicCashflowForecast | null
  dynamicCfLoading: boolean
  cashflowData: FinCashflowForecast | null
  horizonDies: number
  setHorizonDies: React.Dispatch<React.SetStateAction<number>>
  inclouEndarrerits: boolean
  setInclouEndarrerits: React.Dispatch<React.SetStateAction<boolean>>
}

export const FinanceTresoreriaTab: React.FC<FinanceTresoreriaTabProps> = ({
  dateLocale,
  cfPastMonths,
  cfFutureMonths,
  onChangePastMonths,
  onChangeFutureMonths,
  dynamicCfData,
  dynamicCfLoading,
  cashflowData,
  horizonDies,
  setHorizonDies,
  inclouEndarrerits,
  setInclouEndarrerits
}) => {
  const { t } = useTranslation()

  return (
    <div className="space-y-6">
      {/* SECCIÓ DINÀMICA: FINESTRA TEMPORAL (-X A +Y MESOS) */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">{t('financeAdmin.tresoreria.badge')}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                {t('financeAdmin.tresoreria.maxWindowBadge')}
              </span>
            </div>
            <h3 className="text-lg font-black text-text-primary mt-0.5">{t('financeAdmin.tresoreria.title')}</h3>
            <p className="text-xs text-text-muted">
              {t('financeAdmin.tresoreria.subtitle')}
            </p>
          </div>

          {/* Selectors dinàmics */}
          <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl flex items-center gap-2 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">{t('financeAdmin.tresoreria.historyLabel')}</span>
              <select
                value={cfPastMonths}
                onChange={e => onChangePastMonths(parseInt(e.target.value) || 0)}
                className="p-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800"
              >
                <option value={0}>{t('financeAdmin.tresoreria.months0Future')}</option>
                <option value={1}>{t('financeAdmin.tresoreria.pastMonth1')}</option>
                <option value={3}>{t('financeAdmin.tresoreria.pastMonths3')}</option>
                <option value={6}>{t('financeAdmin.tresoreria.pastMonths6')}</option>
                <option value={12}>{t('financeAdmin.tresoreria.pastMonths12')}</option>
              </select>
            </div>

            <span className="text-slate-400">{t('financeAdmin.tresoreria.rangeTo')}</span>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">{t('financeAdmin.tresoreria.forecastLabel')}</span>
              <select
                value={cfFutureMonths}
                onChange={e => onChangeFutureMonths(parseInt(e.target.value) || 0)}
                className="p-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800"
              >
                <option value={0}>{t('financeAdmin.tresoreria.months0Past')}</option>
                <option value={3}>{t('financeAdmin.tresoreria.futureMonths3')}</option>
                <option value={6}>{t('financeAdmin.tresoreria.futureMonths6')}</option>
                <option value={9}>{t('financeAdmin.tresoreria.futureMonths9')}</option>
                <option value={12}>{t('financeAdmin.tresoreria.futureMonths12')}</option>
              </select>
            </div>
          </div>
        </div>

        {cfPastMonths + cfFutureMonths > 12 && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{t('financeAdmin.tresoreria.windowLimitWarn')}</span>
          </div>
        )}

        {/* Taula de Cashflow Dinàmica */}
        {dynamicCfLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-text-muted text-xs">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span>{t('financeAdmin.tresoreria.loading')}</span>
          </div>
        ) : dynamicCfData && dynamicCfData.columns.length > 0 ? (
          <div className="border border-border rounded-xl overflow-x-auto shadow-xs text-xs">
            <table className="w-full text-left border-collapse min-w-[750px]">
              <thead className="bg-slate-50/80 border-b border-border text-slate-600 font-bold text-[11px] uppercase">
                <tr>
                  <th className="p-2.5 bg-slate-100 text-slate-700 font-bold">{t('financeAdmin.tresoreria.colConceptFlow')}</th>
                  {dynamicCfData.columns.map(col => {
                    const badgeColor = col.tipus === 'past'
                      ? 'bg-slate-200 text-slate-700'
                      : col.tipus === 'current'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-blue-100 text-blue-800'
                    return (
                      <th key={col.month_key} className="p-2.5 text-right whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded ${badgeColor} font-bold text-[11px]`}>
                          {col.label}
                        </span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr className="bg-slate-50/60 font-semibold text-slate-600">
                  <td className="p-2.5 font-bold">{t('financeAdmin.tresoreria.rowInitialBalance')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono font-medium">
                      {c.saldo_inicial.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-bold text-emerald-800">{t('financeAdmin.tresoreria.rowRecurringQuotas')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-emerald-700">
                      {c.quotes_atletes > 0 ? `+${c.quotes_atletes.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-bold text-blue-800">{t('financeAdmin.tresoreria.rowSalesMilestones')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-blue-700">
                      {c.vendes_fites > 0 ? `+${c.vendes_fites.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-bold text-rose-800">{t('financeAdmin.tresoreria.rowPurchases')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-rose-600">
                      {c.compres > 0 ? `-${c.compres.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2.5 font-bold text-amber-800">{t('financeAdmin.tresoreria.rowFixedExpenses')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono font-medium text-amber-700">
                      {c.despeses > 0 ? `-${c.despeses.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : '—'}
                    </td>
                  ))}
                </tr>
                <tr className="bg-slate-100/70 font-bold border-t border-b border-slate-300">
                  <td className="p-2.5 text-slate-900">{t('financeAdmin.tresoreria.rowNetFlow')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className={`p-2.5 text-right font-mono font-black ${c.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {c.net >= 0 ? '+' : ''}{c.net.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </td>
                  ))}
                </tr>
                <tr className="bg-slate-900 text-white font-black">
                  <td className="p-2.5">{t('financeAdmin.tresoreria.rowFinalBalance')}</td>
                  {dynamicCfData.columns.map(c => (
                    <td key={c.month_key} className="p-2.5 text-right font-mono text-emerald-400 font-black">
                      {c.saldo_final.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* DESGLOSSAMENT DETALLAT A CURT TERMINI (CASHFLOW ENGINE EXISTING) */}
      {cashflowData && (
        <>
          <div className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500">{t('financeAdmin.tresoreria.horizonLabel')}</span>
              <div className="flex items-center gap-1">
                {[30, 60, 90, 180, 365].map(d => (
                  <button
                    key={d}
                    onClick={() => setHorizonDies(d)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      horizonDies === d ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t('financeAdmin.tresoreria.horizonDays', { days: d })}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inclouEndarrerits}
                onChange={e => setInclouEndarrerits(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{t('financeAdmin.tresoreria.includeOverdue')}</span>
            </label>
          </div>

          {/* Saldo summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.tresoreria.kpiReconciledBalance')}</div>
              <div className="text-2xl font-black text-slate-900 mt-1">{cashflowData.saldo_actual_conciliat.toFixed(2)} €</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{t('financeAdmin.tresoreria.kpiReconciledSub', { amount: cashflowData.saldo_inicial_tall.toFixed(2) })}</div>
            </div>

            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.tresoreria.kpiProjectedBalance', { days: horizonDies })}</div>
              <div className={`text-2xl font-black mt-1 ${cashflowData.saldo_final_projectat >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {cashflowData.saldo_final_projectat.toFixed(2)} €
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{t('financeAdmin.tresoreria.kpiProjectedSub')}</div>
            </div>

            <div className="glass-card p-5">
              <div className="text-xs font-bold uppercase text-slate-400">{t('financeAdmin.tresoreria.kpiMinBalance')}</div>
              <div className={`text-2xl font-black mt-1 ${cashflowData.saldo_minim_projectat >= 0 ? 'text-indigo-900' : 'text-rose-600'}`}>
                {cashflowData.saldo_minim_projectat.toFixed(2)} €
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{t('financeAdmin.tresoreria.kpiMinDate', { date: cashflowData.data_saldo_minim })}</div>
            </div>
          </div>

          {/* Monthly buckets */}
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-border-light bg-slate-50 font-bold text-sm text-slate-800">
              {t('financeAdmin.tresoreria.monthlyTitle')}
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold">
                  <th className="py-2.5 px-4">{t('financeAdmin.tresoreria.colMonth')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.tresoreria.colInitialBalance')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.tresoreria.colNetInflows')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.tresoreria.colNetOutflows')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.tresoreria.colNetFlux')}</th>
                  <th className="py-2.5 px-4 text-right">{t('financeAdmin.tresoreria.colFinalBalance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light font-medium">
                {cashflowData.evolucio_mensual.map(m => (
                  <tr key={m.mes} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-bold text-slate-800">{m.mes}</td>
                    <td className="py-3 px-4 text-right">{m.saldo_inicial.toFixed(2)} €</td>
                    <td className="py-3 px-4 text-right text-emerald-700 font-bold">+{m.entrades.toFixed(2)} €</td>
                    <td className="py-3 px-4 text-right text-rose-700 font-bold">-{m.sortides.toFixed(2)} €</td>
                    <td className={`py-3 px-4 text-right font-bold ${m.flux_net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {m.flux_net.toFixed(2)} €
                    </td>
                    <td className={`py-3 px-4 text-right font-black ${m.saldo_final >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                      {m.saldo_final.toFixed(2)} €
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
