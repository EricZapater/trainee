import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BarChart3,
  TrendingUp,
  Users,
  UserX,
  Clock,
  RefreshCw,
  Loader2,
  AlertCircle,
  PieChart,
  Euro,
  Target,
  FileSpreadsheet
} from 'lucide-react'
import {
  getStatisticsDashboard,
  type StatisticsDashboardResponse
} from '../api/statistics'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'

const PALETTE = [
  '#0ea5e9',
  '#10b981',
  '#6366f1',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#14b8a6',
  '#ec4899',
  '#84cc16',
  '#64748b'
]

const STATUS_COLORS: Record<string, string> = {
  acceptat: '#10b981',
  contactat: '#0ea5e9',
  pendent: '#f59e0b',
  descartat: '#f43f5e'
}

function formatEUR(val: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2
  }).format(val || 0)
}

interface DonutSlice {
  label: string
  value: number
  pct: number
  color: string
}

const DonutChart: React.FC<{
  slices: DonutSlice[]
  centerValue: string
  centerLabel: string
  size?: number
}> = ({ slices, centerValue, centerLabel, size = 190 }) => {
  const total = slices.reduce((acc, s) => acc + s.value, 0)
  const strokeWidth = 30
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          slices
            .filter(s => s.value > 0)
            .map((slice, idx) => {
              const frac = slice.value / total
              const dash = frac * circumference
              const offset = -cumulative * circumference
              cumulative += frac
              return (
                <circle
                  key={`${slice.label}-${idx}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                >
                  <title>
                    {slice.label}: {slice.value} ({slice.pct}%)
                  </title>
                </circle>
              )
            })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
        <span className="text-2xl font-black text-text-primary leading-none">{centerValue}</span>
        <span className="text-[11px] font-bold text-text-muted mt-1">{centerLabel}</span>
      </div>
    </div>
  )
}

export const StatisticsPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateLocale(i18n.language)
  const [months, setMonths] = useState<6 | 12 | 'all'>(12)
  const [withIva, setWithIva] = useState(true)
  const [evolutionMode, setEvolutionMode] = useState<'channel' | 'status'>('channel')
  const [data, setData] = useState<StatisticsDashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const statusLabel = useCallback(
    (key: string) => t(`statistics.statuses.${key}`, { defaultValue: key }),
    [t]
  )

  const formatMonthLabel = useCallback(
    (ym: string): string => {
      const parts = ym.split('-')
      if (parts.length !== 2) return ym
      const idx = parseInt(parts[1], 10) - 1
      if (idx < 0 || idx > 11) return ym
      return `${t(`statistics.monthsShort.${idx}`)} ${parts[0].slice(2)}`
    },
    [t]
  )

  const loadStats = useCallback(async (range: 6 | 12 | 'all') => {
    setLoading(true)
    setError('')
    try {
      const res = await getStatisticsDashboard(range)
      setData(res)
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, t('statistics.loadError')))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadStats(months)
    })
    return () => {
      cancelled = true
    }
  }, [months, loadStats])

  const onboardingSlices = useMemo<DonutSlice[]>(() => {
    if (!data) return []
    return data.onboarding_sales.by_status.map(s => ({
      label: statusLabel(s.label),
      value: s.count,
      pct: s.pct,
      color: STATUS_COLORS[s.label] || '#64748b'
    }))
  }, [data, statusLabel])

  const channelSlices = useMemo<DonutSlice[]>(() => {
    if (!data) return []
    return data.acquisition.by_channel.map((ch, idx) => ({
      label: ch.channel,
      value: ch.count,
      pct: ch.pct,
      color: PALETTE[idx % PALETTE.length]
    }))
  }, [data])

  const channelColorMap = useMemo(() => {
    const map: Record<string, string> = {}
    channelSlices.forEach(s => {
      map[s.label] = s.color
    })
    return map
  }, [channelSlices])

  const activeEvolutionKeys = useMemo(() => {
    if (!data) return []
    if (evolutionMode === 'status') {
      return ['acceptat', 'contactat', 'pendent', 'descartat']
    }
    const keys = data.acquisition.by_channel.map(c => c.channel)
    if (keys.length > 0) return keys
    const found = new Set<string>()
    data.acquisition.monthly_evolution.forEach(pt => {
      Object.keys(pt.by_channel || {}).forEach(k => found.add(k))
    })
    return Array.from(found)
  }, [data, evolutionMode])

  const maxMonthlyResp = useMemo(() => {
    if (!data || data.acquisition.monthly_evolution.length === 0) return 1
    return Math.max(
      1,
      ...data.acquisition.monthly_evolution.map(pt =>
        evolutionMode === 'status'
          ? pt.total
          : Object.values(pt.by_channel || {}).reduce((a, b) => a + b, 0)
      )
    )
  }, [data, evolutionMode])

  const maxMonthlyMRR = useMemo(() => {
    if (!data || data.mrr.monthly.length === 0) return 1
    return Math.max(
      1,
      ...data.mrr.monthly.map(pt => (withIva ? pt.total_amb_iva : pt.total_sense_iva))
    )
  }, [data, withIva])

  const altresSlice = useMemo(
    () => data?.acquisition.by_channel.find(c => c.channel === 'Altres' && c.altres_details?.length),
    [data]
  )

  return (
    <div className="space-y-6 pb-20">
      {/* Header & Controls */}
      <div className="glass-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{t('statistics.badge')}</span>
          </div>
          <h1 className="text-2xl font-black text-text-primary tracking-tight">{t('statistics.title')}</h1>
          <p className="text-xs sm:text-sm text-text-muted">
            {t('statistics.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* IVA switch */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setWithIva(true)}
              className={`px-3 py-1.5 rounded-lg transition ${
                withIva ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {t('statistics.withVat')}
            </button>
            <button
              type="button"
              onClick={() => setWithIva(false)}
              className={`px-3 py-1.5 rounded-lg transition ${
                !withIva ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {t('statistics.withoutVat')}
            </button>
          </div>

          {/* Period range */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-extrabold">
            {([
              { id: 6, label: '6m' },
              { id: 12, label: '12m' },
              { id: 'all', label: t('statistics.periodAll') }
            ] as const).map(opt => (
              <button
                key={String(opt.id)}
                type="button"
                onClick={() => setMonths(opt.id)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  months === opt.id ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadStats(months)}
            disabled={loading}
            className="p-2 rounded-xl bg-bg-surface border border-border hover:bg-bg-hover text-text-secondary transition disabled:opacity-50"
            title={t('statistics.refreshTitle')}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="glass-card p-16 flex flex-col items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          <p className="text-sm font-semibold">{t('statistics.loading')}</p>
        </div>
      ) : error ? (
        <div className="glass-card p-6 bg-rose-50 border-rose-200 text-rose-800 flex items-center gap-3 text-sm font-bold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-5 space-y-1.5 border-l-4 border-l-emerald-500">
              <div className="flex items-center justify-between text-xs font-bold text-text-muted uppercase">
                <span>{t('statistics.salesRatio')}</span>
                <Target className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-3xl font-black text-text-primary">
                {data.onboarding_sales.acceptat_pct.toFixed(1)}%
              </div>
              <p className="text-[11px] text-text-muted">
                {t('statistics.ofResponses', { count: data.onboarding_sales.total_responses })}{' '}
                <strong className="text-emerald-700">{data.onboarding_sales.closed_conversion_pct.toFixed(1)}%</strong>
              </p>
            </div>

            <div className="glass-card p-5 space-y-1.5 border-l-4 border-l-indigo-500">
              <div className="flex items-center justify-between text-xs font-bold text-text-muted uppercase">
                <span>
                  {t('statistics.avgMrrAthlete', {
                    mode: withIva ? t('statistics.vatIncludedShort') : t('statistics.baseShort')
                  })}
                </span>
                <Euro className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="text-3xl font-black text-text-primary">
                {formatEUR(
                  withIva
                    ? data.mrr.avg_last_3m_per_athlete_amb_iva
                    : data.mrr.avg_last_3m_per_athlete_sense_iva,
                  dateLocale
                )}
              </div>
              <p className="text-[11px] text-text-muted">
                {t('statistics.avgLast3m')}{' '}
                <strong className="text-indigo-700">
                  {formatEUR(
                    withIva
                      ? data.mrr.avg_contracted_per_athlete_amb_iva
                      : data.mrr.avg_contracted_per_athlete_sense_iva,
                    dateLocale
                  )}
                </strong>
              </p>
            </div>

            <div className="glass-card p-5 space-y-1.5 border-l-4 border-l-sky-500">
              <div className="flex items-center justify-between text-xs font-bold text-text-muted uppercase">
                <span>{t('statistics.avgActiveTime')}</span>
                <Clock className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-3xl font-black text-text-primary">
                {data.athlete_tenure.avg_active_months_all.toFixed(1)}{' '}
                <span className="text-base font-bold text-text-muted">{t('statistics.monthsUnit')}</span>
              </div>
              <p className="text-[11px] text-text-muted">
                {t('statistics.activeCount', { count: data.athlete_tenure.active_athletes })} ·{' '}
                {t('statistics.inactiveCount', { count: data.athlete_tenure.inactive_athletes })}
              </p>
            </div>

            <div className="glass-card p-5 space-y-1.5 border-l-4 border-l-rose-500">
              <div className="flex items-center justify-between text-xs font-bold text-text-muted uppercase">
                <span>{t('statistics.registeredDeactivations')}</span>
                <UserX className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-3xl font-black text-text-primary">
                {data.deactivation_reasons.total_deactivations}
              </div>
              <p className="text-[11px] text-text-muted">
                {t('statistics.mainReason')}{' '}
                <strong className="text-rose-700">
                  {data.deactivation_reasons.by_reason[0]?.label || t('statistics.noData')}
                </strong>
              </p>
            </div>
          </div>

          {/* 1. Ratio de venda (Onboarding) */}
          <div className="glass-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-text-primary flex items-center gap-2">
                  <Target className="w-5 h-5 text-emerald-600" />
                  <span>{t('statistics.section1Title')}</span>
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  {t('statistics.section1DescPrefix')}{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">onboarding</code>
                  {t('statistics.section1DescSuffix')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.onboarding_sales.forms.length > 0 ? (
                  data.onboarding_sales.forms.map(f => (
                    <span
                      key={f.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold"
                    >
                      <FileSpreadsheet className="w-3 h-3" />
                      <span>{f.titol}</span>
                      <span className="text-emerald-600">({f.responses_count})</span>
                    </span>
                  ))
                ) : (
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
                    {t('statistics.noOnboardingForm')}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-4 flex justify-center">
                <DonutChart
                  slices={onboardingSlices}
                  centerValue={`${data.onboarding_sales.acceptat_pct.toFixed(0)}%`}
                  centerLabel={t('statistics.acceptedCenter')}
                />
              </div>

              <div className="md:col-span-8 space-y-3">
                {data.onboarding_sales.by_status.map(s => (
                  <div key={s.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-2 text-text-primary">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: STATUS_COLORS[s.label] || '#64748b' }}
                        />
                        <span>{statusLabel(s.label)}</span>
                      </span>
                      <span className="text-text-secondary">
                        {s.count} ({s.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(0, Math.min(100, s.pct))}%`,
                          backgroundColor: STATUS_COLORS[s.label] || '#64748b'
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Per on ens han conegut (Formatget) + Evolució mensual amb switch */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-text-primary flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-sky-600" />
                  <span>{t('statistics.section2Title')}</span>
                </h2>
                {data.acquisition.matched_questions.length > 0 ? (
                  <p className="text-[11px] text-text-muted mt-0.5 truncate" title={data.acquisition.matched_questions.join(' · ')}>
                    {t('statistics.detectedQuestion', { question: data.acquisition.matched_questions[0] })}
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    {t('statistics.noQuestionFound')}
                  </p>
                )}
              </div>

              {channelSlices.length === 0 ? (
                <div className="py-12 text-center text-xs text-text-muted">{t('statistics.noChannelResponses')}</div>
              ) : (
                <div className="flex flex-col items-center gap-5">
                  <DonutChart
                    slices={channelSlices}
                    centerValue={String(channelSlices.reduce((a, b) => a + b.value, 0))}
                    centerLabel={t('statistics.mentionsCenter')}
                    size={195}
                  />
                  <div className="w-full space-y-2">
                    {channelSlices.map(s => (
                      <div key={s.label} className="flex items-center justify-between text-xs gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="font-semibold text-text-primary truncate">{s.label}</span>
                        </span>
                        <span className="font-bold text-text-secondary shrink-0">
                          {s.value} ({s.pct.toFixed(1)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                  {altresSlice?.altres_details && altresSlice.altres_details.length > 0 && (
                    <div className="w-full p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <p className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider">
                        {t('statistics.otherDetailsTitle')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {altresSlice.altres_details.map(d => (
                          <span
                            key={d.label}
                            className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[11px] font-semibold text-amber-900"
                          >
                            {d.label} ({d.count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 glass-card p-5 sm:p-6 space-y-4 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-black text-text-primary flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-indigo-600" />
                    <span>{t('statistics.evolutionTitle')}</span>
                  </h2>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    {t('statistics.evolutionSubtitle')}
                  </p>
                </div>

                {/* Switch Per canal / Per estat */}
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setEvolutionMode('channel')}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      evolutionMode === 'channel' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {t('statistics.byChannel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvolutionMode('status')}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      evolutionMode === 'status' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {t('statistics.byStatus')}
                  </button>
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                {activeEvolutionKeys.map((key, idx) => (
                  <span key={key} className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{
                        backgroundColor:
                          evolutionMode === 'status'
                            ? STATUS_COLORS[key] || '#64748b'
                            : channelColorMap[key] || PALETTE[idx % PALETTE.length]
                      }}
                    />
                    <span>{evolutionMode === 'status' ? statusLabel(key) : key}</span>
                  </span>
                ))}
              </div>

              {/* Stacked bar chart */}
              <div className="flex-1 overflow-x-auto pt-4">
                <div className="flex items-end gap-2 min-w-[460px] h-56 border-b border-slate-200 pb-1 px-1">
                  {data.acquisition.monthly_evolution.map(pt => {
                    const mapObj = evolutionMode === 'status' ? pt.by_status : pt.by_channel
                    const barTotal = activeEvolutionKeys.reduce((acc, k) => acc + (mapObj?.[k] || 0), 0)
                    const heightPct = (barTotal / maxMonthlyResp) * 100
                    return (
                      <div key={pt.month} className="flex-1 flex flex-col items-center justify-end h-full gap-1 group">
                        <span className="text-[10px] font-bold text-slate-600">{barTotal > 0 ? barTotal : ''}</span>
                        <div
                          className="w-full max-w-[38px] flex flex-col-reverse rounded-t-md overflow-hidden bg-slate-100/70 transition-all"
                          style={{ height: `${Math.max(barTotal > 0 ? 4 : 1, heightPct)}%` }}
                          title={`${formatMonthLabel(pt.month)}: ${barTotal}`}
                        >
                          {activeEvolutionKeys.map((key, idx) => {
                            const v = mapObj?.[key] || 0
                            if (v <= 0 || barTotal <= 0) return null
                            const segColor =
                              evolutionMode === 'status'
                                ? STATUS_COLORS[key] || '#64748b'
                                : channelColorMap[key] || PALETTE[idx % PALETTE.length]
                            return (
                              <div
                                key={key}
                                style={{ height: `${(v / barTotal) * 100}%`, backgroundColor: segColor }}
                                title={`${evolutionMode === 'status' ? statusLabel(key) : key}: ${v}`}
                              />
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="flex gap-2 min-w-[460px] px-1 pt-1.5">
                  {data.acquisition.monthly_evolution.map(pt => (
                    <div key={pt.month} className="flex-1 text-center text-[10px] font-bold text-text-muted truncate">
                      {formatMonthLabel(pt.month)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 5. MRR (Quota + Vendes) & MRR mig per atleta */}
          <div className="glass-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-text-primary flex items-center gap-2">
                  <Euro className="w-5 h-5 text-indigo-600" />
                  <span>{t('statistics.section5Title')}</span>
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  {t('statistics.section5DescPrefix')} <strong>{t('statistics.recurringQuotas')}</strong>{' '}
                  {t('statistics.section5DescAnd')} <strong>{t('statistics.otherSales')}</strong> (
                  {withIva ? t('statistics.withVat') : t('statistics.withoutVat')}).
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-bold">
                <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900">
                  {t('statistics.contractedQuota', {
                    amount: formatEUR(
                      withIva ? data.mrr.contracted_quota_amb_iva : data.mrr.contracted_quota_sense_iva,
                      dateLocale
                    )
                  })}
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                  {t('statistics.latestMonth', {
                    amount: formatEUR(
                      withIva ? data.mrr.latest_month_total_amb_iva : data.mrr.latest_month_total_sense_iva,
                      dateLocale
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-[11px] font-bold text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-indigo-600" /> {t('statistics.recurringQuotas')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-500" /> {t('statistics.otherSalesLegend')}
              </span>
            </div>

            <div className="overflow-x-auto">
              <div className="flex items-end gap-2.5 min-w-[540px] h-56 border-b border-slate-200 pb-1 px-1">
                {data.mrr.monthly.map(pt => {
                  const qVal = withIva ? pt.quota_amb_iva : pt.quota_sense_iva
                  const vVal = withIva ? pt.vendes_amb_iva : pt.vendes_sense_iva
                  const tot = withIva ? pt.total_amb_iva : pt.total_sense_iva
                  const avg = withIva ? pt.avg_per_athlete_amb_iva : pt.avg_per_athlete_sense_iva
                  const heightPct = tot > 0 ? Math.max(4, (tot / maxMonthlyMRR) * 100) : 1
                  return (
                    <div key={pt.month} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                      <span className="text-[10px] font-extrabold text-indigo-700 leading-none">
                        {tot > 0 ? `${Math.round(avg)}€` : ''}
                      </span>
                      <div
                        className="w-full max-w-[44px] flex flex-col-reverse rounded-t-md overflow-hidden bg-slate-100"
                        style={{ height: `${heightPct}%` }}
                        title={`${formatMonthLabel(pt.month)}\n${t('statistics.tooltipTotal')}: ${formatEUR(tot, dateLocale)}\n${t('statistics.tooltipQuotas')}: ${formatEUR(qVal, dateLocale)}\n${t('statistics.tooltipSales')}: ${formatEUR(vVal, dateLocale)}\n${t('statistics.tooltipActiveAthletes')}: ${pt.active_athletes}\n${t('statistics.tooltipAvgAthlete')}: ${formatEUR(avg, dateLocale)}`}
                      >
                        {qVal > 0 && tot > 0 && (
                          <div className="bg-indigo-600" style={{ height: `${Math.max(0, (qVal / tot) * 100)}%` }} />
                        )}
                        {vVal > 0 && tot > 0 && (
                          <div className="bg-emerald-500" style={{ height: `${Math.max(0, (vVal / tot) * 100)}%` }} />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex gap-2.5 min-w-[540px] px-1 pt-1.5">
                {data.mrr.monthly.map(pt => (
                  <div key={pt.month} className="flex-1 text-center">
                    <div className="text-[10px] font-bold text-text-muted">{formatMonthLabel(pt.month)}</div>
                    <div className="text-[9px] text-slate-400">
                      {pt.active_athletes} {t('statistics.athletesShort')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-text-muted">
              {t('statistics.mrrFootnotePrefix')} <strong>{t('statistics.mrrFootnoteStrong')}</strong>{' '}
              {t('statistics.mrrFootnoteSuffix', {
                mode: withIva ? t('statistics.vatIncludedFull') : t('statistics.taxBaseFull')
              })}
            </p>
          </div>

          {/* 3. Temps mig actiu + 4. Motius de baixa */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Tenure */}
            <div className="lg:col-span-6 glass-card p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-text-primary flex items-center gap-2">
                  <Clock className="w-5 h-5 text-sky-600" />
                  <span>{t('statistics.section3Title')}</span>
                </h2>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {t('statistics.section3Subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-center">
                  <div className="text-[10px] font-bold uppercase text-sky-700">{t('statistics.global')}</div>
                  <div className="text-xl font-black text-sky-900 mt-0.5">
                    {data.athlete_tenure.avg_active_months_all.toFixed(1)}m
                  </div>
                  <div className="text-[10px] text-sky-700/80">
                    {t('statistics.daysUnit', { count: Math.round(data.athlete_tenure.avg_active_days_all) })}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    {t('statistics.activeWithCount', { count: data.athlete_tenure.active_athletes })}
                  </div>
                  <div className="text-xl font-black text-emerald-900 mt-0.5">
                    {data.athlete_tenure.avg_active_months_active.toFixed(1)}m
                  </div>
                  <div className="text-[10px] text-emerald-700/80">
                    {t('statistics.daysUnit', { count: Math.round(data.athlete_tenure.avg_active_days_active) })}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-center">
                  <div className="text-[10px] font-bold uppercase text-slate-600">
                    {t('statistics.inactiveWithCount', { count: data.athlete_tenure.inactive_athletes })}
                  </div>
                  <div className="text-xl font-black text-slate-900 mt-0.5">
                    {data.athlete_tenure.avg_active_months_inactive.toFixed(1)}m
                  </div>
                  <div className="text-[10px] text-slate-600/80">
                    {t('statistics.daysUnit', { count: Math.round(data.athlete_tenure.avg_active_days_inactive) })}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {data.athlete_tenure.distribution.map(b => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-text-primary">{b.label}</span>
                      <span className="text-text-secondary">
                        {t('statistics.athletesWithCount', { count: b.count })} ({b.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(0, Math.min(100, b.pct))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Deactivation Reasons */}
            <div className="lg:col-span-6 glass-card p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-text-primary flex items-center gap-2">
                  <UserX className="w-5 h-5 text-rose-600" />
                  <span>{t('statistics.section4Title')}</span>
                </h2>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {t('statistics.section4Subtitle', { count: data.deactivation_reasons.total_deactivations })}
                </p>
              </div>

              {data.deactivation_reasons.by_reason.length === 0 ? (
                <div className="py-10 text-center text-xs text-text-muted">{t('statistics.noDeactivations')}</div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {data.deactivation_reasons.by_reason.map((r, idx) => (
                      <div key={r.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-text-primary">{r.label}</span>
                          <span className="text-text-secondary">
                            {r.count} ({r.pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(0, Math.min(100, r.pct))}%`,
                              backgroundColor: PALETTE[(idx + 4) % PALETTE.length]
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {data.deactivation_reasons.recent.length > 0 && (
                    <div className="pt-3 border-t border-border space-y-2 max-h-52 overflow-y-auto">
                      <div className="text-[11px] font-extrabold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" /> {t('statistics.recentDeactivations')}
                      </div>
                      {data.deactivation_reasons.recent.slice(0, 10).map((rec, i) => (
                        <div
                          key={`${rec.usuari_id}-${i}`}
                          className="p-2.5 rounded-xl bg-bg-surface border border-border flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-text-primary truncate">{rec.nom || rec.email}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-extrabold">
                                {rec.motiu}
                              </span>
                              {rec.observacions && (
                                <span className="text-[11px] text-text-muted italic truncate max-w-[200px]" title={rec.observacions}>
                                  {rec.observacions}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-[10px] text-text-muted whitespace-nowrap shrink-0">
                            {new Date(rec.created_at).toLocaleDateString(dateLocale)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
