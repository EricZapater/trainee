import React, { useState, useEffect, useCallback } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDialog } from '../context/DialogContext'
import {
  HardDrive,
  RefreshCw,
  FolderOpen,
  File as FileIcon,
  ExternalLink,
  Trash2,
  Loader2,
  Cloud,
  Server,
  AlertTriangle
} from 'lucide-react'
import { getR2StorageStats, deleteR2StorageObject, type R2StorageStats } from '../api/admin'
import { useAuth } from '../context/AuthContext'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let val = bytes
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(2)} ${units[i]}`
}

export const AdminR2StoragePage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const { isAdmin } = useAuth()
  const dateLocale = getDateLocale(i18n.language)

  const [stats, setStats] = useState<R2StorageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [deletingKey, setDeletingKey] = useState<string | null>(null)

  const loadStats = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true)
    else setLoading(true)
    setErrorMsg('')
    try {
      const data = await getR2StorageStats(forceRefresh)
      setStats(data)
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, t('adminStorage.loadError')))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [t])

  useEffect(() => {
    if (!isAdmin) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadStats(false)
    })
    return () => {
      cancelled = true
    }
  }, [isAdmin, loadStats])

  if (!isAdmin) return <Navigate to="/" replace />

  const handleDeleteObject = async (key: string) => {
    if (!(await confirm({ message: t('adminStorage.deleteConfirm', { key }), variant: 'danger' }))) {
      return
    }
    setDeletingKey(key)
    try {
      await deleteR2StorageObject(key)
      await loadStats(true)
    } catch (err: unknown) {
      await showAlert(getApiErrorMessage(err, t('adminStorage.deleteError')))
    } finally {
      setDeletingKey(null)
    }
  }

  const pct = Math.min(100, stats?.usage_percent || 0)
  const barColor =
    pct >= 85 ? 'bg-rose-500' : pct >= 65 ? 'bg-amber-500' : 'bg-emerald-500'
  const remainingBytes = Math.max(0, (stats?.free_tier_limit_bytes || 0) - (stats?.total_bytes || 0))

  return (
    <div className="space-y-6 pb-16">
      {/* Capçalera */}
      <div className="glass-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-l-purple-600">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-black uppercase tracking-wider">
              <HardDrive className="w-3.5 h-3.5" /> {t('adminStorage.badge')}
            </span>
            {stats && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                  stats.use_r2
                    ? 'bg-orange-50 text-orange-800 border-orange-200'
                    : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                {stats.use_r2 ? <Cloud className="w-3.5 h-3.5" /> : <Server className="w-3.5 h-3.5" />}
                {stats.use_r2
                  ? t('adminStorage.cloudStorage', { bucket: stats.bucket_name })
                  : t('adminStorage.localStorage')}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary">
            {t('adminStorage.title')}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary">
            {t('adminStorage.subtitle')}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => loadStats(true)}
            className="btn-primary px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? t('adminStorage.recalculating') : t('adminStorage.refreshNow')}</span>
          </button>
          {stats?.cached_at && (
            <span className="text-[11px] text-text-muted">
              {stats.from_cache ? t('adminStorage.cachedLabel') : t('adminStorage.liveUpdated')} ·{' '}
              {new Date(stats.cached_at).toLocaleTimeString(dateLocale, {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              })}
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="glass-card p-12 flex flex-col items-center justify-center gap-3 text-text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          <p className="text-xs sm:text-sm font-semibold">{t('adminStorage.loading')}</p>
        </div>
      ) : errorMsg ? (
        <div className="glass-card p-6 border-rose-200 bg-rose-50 text-rose-700 text-sm font-bold flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : stats ? (
        <>
          {/* Targeta Principal Quota 10 GB */}
          <div className="glass-card p-5 sm:p-7 space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-border">
                <p className="text-xs font-bold text-text-muted">{t('adminStorage.usedSpace')}</p>
                <p className="text-2xl font-black text-text-primary mt-1">{formatBytes(stats.total_bytes)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                <p className="text-xs font-bold text-emerald-800">{t('adminStorage.availableFreeTier')}</p>
                <p className="text-2xl font-black text-emerald-900 mt-1">{formatBytes(remainingBytes)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200">
                <p className="text-xs font-bold text-indigo-800">{t('adminStorage.totalFiles')}</p>
                <p className="text-2xl font-black text-indigo-950 mt-1">{stats.total_files}</p>
              </div>
              <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200">
                <p className="text-xs font-bold text-purple-800">{t('adminStorage.occupancyPct')}</p>
                <p className="text-2xl font-black text-purple-950 mt-1">{stats.usage_percent.toFixed(2)}%</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-text-secondary">
                  {t('adminStorage.usageProgress', { used: formatBytes(stats.total_bytes) })}
                </span>
                <span className={pct >= 85 ? 'text-rose-600' : pct >= 65 ? 'text-amber-700' : 'text-emerald-700'}>
                  {stats.usage_percent.toFixed(2)}%
                </span>
              </div>
              <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden border border-border">
                <div
                  className={`h-full ${barColor} transition-all duration-500 rounded-full`}
                  style={{ width: `${Math.max(pct > 0 ? 1.5 : 0, pct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Desglossament per Mòdul / Carpeta */}
          <div className="glass-card p-5 sm:p-6 space-y-4">
            <h2 className="text-sm sm:text-base font-black text-text-primary flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-brand-500" />
              {t('adminStorage.folderBreakdownTitle')}
            </h2>

            {stats.folders.length === 0 ? (
              <p className="text-xs text-text-muted italic">{t('adminStorage.bucketEmpty')}</p>
            ) : (
              <div className="space-y-3">
                {stats.folders.map(f => (
                  <div key={f.prefix} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-text-primary">
                        {f.label}{' '}
                        <span className="text-text-muted font-mono font-normal">
                          ({f.prefix}/ · {t('adminStorage.filesCount', { count: f.files_count })})
                        </span>
                      </span>
                      <span className="font-black text-text-primary">
                        {formatBytes(f.total_bytes)}{' '}
                        <span className="text-text-muted font-semibold">({f.percent.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{ width: `${Math.max(f.percent > 0 ? 1.5 : 0, f.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top 15 Fitxers Més Pesats */}
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-black text-text-primary flex items-center gap-2">
                <FileIcon className="w-5 h-5 text-indigo-600" />
                {t('adminStorage.topFilesTitle')}
              </h2>
              <span className="text-xs font-bold text-text-muted">{t('adminStorage.sortedDesc')}</span>
            </div>

            {stats.top_files.length === 0 ? (
              <p className="p-6 text-xs text-text-muted text-center">{t('adminStorage.noFiles')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-border text-text-secondary font-black uppercase text-[11px]">
                    <tr>
                      <th className="px-4 py-3">{t('adminStorage.colFolder')}</th>
                      <th className="px-4 py-3">{t('adminStorage.colKeyPath')}</th>
                      <th className="px-4 py-3">{t('adminStorage.colSize')}</th>
                      <th className="px-4 py-3">{t('adminStorage.colLastModified')}</th>
                      <th className="px-4 py-3 text-right">{t('adminStorage.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {stats.top_files.map(file => (
                      <tr key={file.key} className="hover:bg-bg-hover/60">
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-extrabold text-[11px]">
                            {file.folder}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-text-primary max-w-md truncate" title={file.key}>
                          {file.key}
                        </td>
                        <td className="px-4 py-3 font-black text-text-primary whitespace-nowrap">
                          {formatBytes(file.size_bytes)}
                        </td>
                        <td className="px-4 py-3 text-text-muted whitespace-nowrap">
                          {file.last_modified
                            ? new Date(file.last_modified).toLocaleDateString(dateLocale, {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {file.url && (
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg border border-border hover:bg-bg-hover text-text-secondary"
                                title={t('adminStorage.openFileTitle')}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={deletingKey === file.key}
                              onClick={() => handleDeleteObject(file.key)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200"
                              title={t('adminStorage.deleteFileTitle')}
                            >
                              {deletingKey === file.key ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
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
        </>
      ) : null}
    </div>
  )
}
