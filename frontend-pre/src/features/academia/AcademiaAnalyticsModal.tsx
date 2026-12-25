import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, Loader2, X } from 'lucide-react'
import { getAcademiaLlicoAnalitica } from '../../api/academia'
import { InlineMarkdown } from '../../components/MarkdownContent'
import { getDateLocale } from '../../i18n'
import { queryKeys } from '../../lib/queryKeys'
import { getApiErrorMessage } from '../../utils/errors'

interface AcademiaAnalyticsModalProps {
  lessonId: string
  onClose: () => void
}

export const AcademiaAnalyticsModal: React.FC<AcademiaAnalyticsModalProps> = ({
  lessonId,
  onClose,
}) => {
  const { t, i18n } = useTranslation()
  const [analyticsTab, setAnalyticsTab] = useState<'VISTOS' | 'PENDENTS' | 'MAGIC'>('VISTOS')
  const [analyticsSearch, setAnalyticsSearch] = useState('')

  const analyticsQuery = useQuery({
    queryKey: queryKeys.academia.analytics(lessonId),
    queryFn: () => getAcademiaLlicoAnalitica(lessonId),
  })

  const analyticsData = analyticsQuery.data ?? null

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-indigo-950 text-white">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
              {t('academiaManager.analyticsKicker')}
            </span>
            <h2 className="text-base sm:text-lg font-black">
              {analyticsData ? <InlineMarkdown text={analyticsData.titol} /> : t('academiaManager.analyticsLoadingTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {analyticsQuery.isError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-bold text-rose-700">
              {getApiErrorMessage(analyticsQuery.error, t('academiaManager.loadAnalyticsError'))}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              {t('common.close')}
            </button>
          </div>
        ) : analyticsQuery.isPending || !analyticsData ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            <p className="text-xs font-bold">{t('academiaManager.analyticsLoadingBody')}</p>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-5">
            {/* KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200">
                <p className="text-[11px] font-bold text-indigo-700">{t('academiaManager.kpiOpened')}</p>
                <p className="text-xl font-black text-indigo-950 mt-0.5">
                  {analyticsData.trainees_vistos}{' '}
                  <span className="text-xs font-bold text-indigo-600">
                    / {analyticsData.total_trainees_actius}
                  </span>
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <p className="text-[11px] font-bold text-emerald-700">{t('academiaManager.kpiCompleted')}</p>
                <p className="text-xl font-black text-emerald-950 mt-0.5">{analyticsData.trainees_completats}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                <p className="text-[11px] font-bold text-amber-800">{t('academiaManager.kpiPending')}</p>
                <p className="text-xl font-black text-amber-950 mt-0.5">{analyticsData.trainees_pendents}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200">
                <p className="text-[11px] font-bold text-sky-700">{t('academiaManager.kpiMagic')}</p>
                <p className="text-xl font-black text-sky-950 mt-0.5">{analyticsData.visitants_magic_link}</p>
              </div>
            </div>

            {/* Pestanyes + Cerca */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAnalyticsTab('VISTOS')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    analyticsTab === 'VISTOS' ? 'bg-white text-indigo-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('academiaManager.tabViewed', { count: analyticsData.vistos_interns.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsTab('PENDENTS')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    analyticsTab === 'PENDENTS' ? 'bg-white text-amber-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('academiaManager.tabPending', { count: analyticsData.pendents_interns.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsTab('MAGIC')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    analyticsTab === 'MAGIC' ? 'bg-white text-sky-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('academiaManager.tabMagic', { count: analyticsData.visitants_externs.length })}
                </button>
              </div>

              <input
                type="text"
                value={analyticsSearch}
                onChange={e => setAnalyticsSearch(e.target.value)}
                placeholder={t('academiaManager.analyticsSearchPlaceholder')}
                className="bg-bg-surface border border-border rounded-xl px-3.5 py-1.5 text-xs w-full sm:w-64"
              />
            </div>

            {analyticsTab === 'PENDENTS' ? (
              <div className="border border-border rounded-2xl overflow-hidden max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-border text-text-secondary font-black">
                    <tr>
                      <th className="px-4 py-2.5">{t('academiaManager.colActiveAthlete')}</th>
                      <th className="px-4 py-2.5">{t('academiaManager.colEmail')}</th>
                      <th className="px-4 py-2.5">{t('academiaManager.colAssignedCoach')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analyticsData.pendents_interns
                      .filter(p =>
                        `${p.nom} ${p.email} ${p.entrenador_nom}`
                          .toLowerCase()
                          .includes(analyticsSearch.trim().toLowerCase()),
                      )
                      .map(p => (
                        <tr key={p.usuari_id} className="hover:bg-bg-hover">
                          <td className="px-4 py-2.5 font-bold text-text-primary">{p.nom}</td>
                          <td className="px-4 py-2.5 text-text-muted">{p.email}</td>
                          <td className="px-4 py-2.5 font-semibold text-text-secondary">
                            {p.entrenador_nom || '—'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="border border-border rounded-2xl overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-border text-text-secondary font-black">
                    <tr>
                      <th className="px-4 py-2.5">{t('academiaManager.colPerson')}</th>
                      <th className="px-3 py-2.5">{t('academiaManager.colOpens')}</th>
                      <th className="px-3 py-2.5">{t('academiaManager.colLastVisit')}</th>
                      {analyticsData.videos.map((v, i) => (
                        <th key={v.id} className="px-3 py-2.5 whitespace-nowrap" title={v.titol}>
                          🎬 V{i + 1}: {v.titol.slice(0, 18)}
                          {v.titol.length > 18 ? '…' : ''}
                        </th>
                      ))}
                      {analyticsData.videos.length > 0 && <th className="px-3 py-2.5">{t('academiaManager.colAvg')}</th>}
                      {analyticsTab === 'VISTOS' && (analyticsData.checklist?.length || 0) > 0 && (
                        <th className="px-3 py-2.5 whitespace-nowrap">{t('academiaManager.colChecklist')}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(analyticsTab === 'VISTOS'
                      ? analyticsData.vistos_interns
                      : analyticsData.visitants_externs
                    )
                      .filter(r =>
                        `${r.nom} ${r.email}`.toLowerCase().includes(analyticsSearch.trim().toLowerCase()),
                      )
                      .map((row, idx) => (
                        <tr key={`${row.email}-${idx}`} className="hover:bg-bg-hover">
                          <td className="px-4 py-2.5">
                            <p className="font-bold text-text-primary">{row.nom}</p>
                            <p className="text-[11px] text-text-muted">{row.email}</p>
                          </td>
                          <td className="px-3 py-2.5 font-bold">{row.num_obertures}x</td>
                          <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(row.ultima_visita_at).toLocaleDateString(getDateLocale(i18n.language), {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </td>
                          {analyticsData.videos.map(v => {
                            const cell = row.progres_per_video?.[v.id]
                            const pct = cell?.percentatge || 0
                            const done = cell?.completat || pct >= 85
                            return (
                              <td key={v.id} className="px-3 py-2.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${
                                    done
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : pct > 0
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {done && <CheckCircle2 className="w-3 h-3" />}
                                  {pct}%
                                </span>
                              </td>
                            )
                          })}
                          {analyticsData.videos.length > 0 && (
                            <td className="px-3 py-2.5 font-black text-indigo-700">{row.mitjana_pct}%</td>
                          )}
                          {analyticsTab === 'VISTOS' && (analyticsData.checklist?.length || 0) > 0 && (() => {
                            const totalChk = analyticsData.checklist?.length || 0
                            const doneChk = row.checklist_completats?.length || 0
                            return (
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${
                                    doneChk >= totalChk
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : doneChk > 0
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {doneChk}/{totalChk}
                                </span>
                              </td>
                            )
                          })()}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
