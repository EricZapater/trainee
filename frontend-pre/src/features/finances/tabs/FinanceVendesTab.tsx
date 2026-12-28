import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Eye,
  Filter,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2
} from 'lucide-react'
import { RowActionsMenu, type RowActionItem } from '../../../components/RowActionsMenu'
import {
  openFacturaDocument,
  type FinArticle,
  type FinClient,
  type FinFacturaVenda
} from '../../../api/finances'
import { getQuickDatePresetRange, type QuickDatePreset } from '../financeUtils'

export type VendesStatusFilter =
  | 'all'
  | 'pendent'
  | 'parcial'
  | 'pagada'
  | 'impagada'
  | 'esborrany'
  | 'liquidada'
  | 'no_liquidada'

export interface FinanceVendesTabProps {
  factures: FinFacturaVenda[]
  clients: FinClient[]
  entrenadorsList: { id: string; nom: string }[]
  articles: FinArticle[]
  statusFilter: VendesStatusFilter
  setStatusFilter: React.Dispatch<React.SetStateAction<VendesStatusFilter>>
  onOpenCreateModal: () => void
  onDeleteFactura: (id: string, numeroComplet?: string) => void
  onConciliarFactura: (id: string, numeroComplet?: string) => void
  onMarcarImpagada: (id: string, numeroComplet?: string) => void
  onOpenAbonamentModal: (facturaId: string, defaultMotiu: string) => void
  onChangeFacturaEntrenador: (facturaId: string, entrenadorId: string) => void
  onToggleFacturaLiquidada: (f: FinFacturaVenda) => void
  onEmetreFactura: (id: string, numeroComplet?: string) => void
  onOpenCobramentsModal: (f: FinFacturaVenda) => void
  onNotify: (type: 'success' | 'error', text: string) => void
}

export const FinanceVendesTab: React.FC<FinanceVendesTabProps> = ({
  factures,
  clients,
  entrenadorsList,
  articles,
  statusFilter,
  setStatusFilter,
  onOpenCreateModal,
  onDeleteFactura,
  onConciliarFactura,
  onMarcarImpagada,
  onOpenAbonamentModal,
  onChangeFacturaEntrenador,
  onToggleFacturaLiquidada,
  onEmetreFactura,
  onOpenCobramentsModal,
  onNotify
}) => {
  const { t } = useTranslation()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [clientId, setClientId] = useState('')
  const [entrenadorId, setEntrenadorId] = useState('')
  const [articleId, setArticleId] = useState('')
  const [search, setSearch] = useState('')

  const applyPreset = (preset: QuickDatePreset) => {
    const range = getQuickDatePresetRange(preset)
    setDateFrom(range.from)
    setDateTo(range.to)
  }

  const filteredFactures = factures.filter(f => {
    if (statusFilter === 'esborrany' && f.estat_document !== 'esborrany') return false
    if (statusFilter === 'pendent' && (f.estat_document !== 'emesa' || f.estat_cobrament !== 'pendent')) return false
    if (statusFilter === 'parcial' && f.estat_cobrament !== 'parcial') return false
    if (statusFilter === 'pagada' && f.estat_cobrament !== 'pagada') return false
    if (statusFilter === 'impagada' && f.estat_cobrament !== 'impagada') return false
    if (statusFilter === 'liquidada' && !f.liquidada) return false
    if (statusFilter === 'no_liquidada' && (f.estat_document !== 'emesa' || !!f.liquidada)) return false
    if (dateFrom && f.data_emissio < dateFrom) return false
    if (dateTo && f.data_emissio > dateTo) return false
    if (clientId && f.client_id !== clientId) return false
    if (entrenadorId === '__none__' && f.entrenador_id) return false
    if (entrenadorId && entrenadorId !== '__none__' && f.entrenador_id !== entrenadorId) return false
    if (articleId && f.article_id !== articleId) return false
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      const hay = `${f.numero_complet || ''} ${f.client_nom || ''} ${f.entrenador_nom || ''} ${f.article_nom || ''} ${f.concepte || ''} ${f.descripcio_detall || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const sumTotalFacturat = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.total_factura || 0), 0)
  const sumTotalCobrat = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.import_cobrat ?? (f.estat_cobrament === 'pagada' ? f.total_factura : 0)), 0)
  const sumTotalPendent = filteredFactures.filter(f => f.estat_document === 'emesa').reduce((acc, f) => acc + (f.import_pendent ?? (f.estat_cobrament === 'pagada' || f.estat_cobrament === 'compensada' ? 0 : f.total_factura)), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">{t('financeAdmin.vendes.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('financeAdmin.vendes.subtitle')}</p>
        </div>
        <button
          onClick={onOpenCreateModal}
          className="btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700"
        >
          <Plus className="w-4 h-4" /> {t('financeAdmin.vendes.newBtn')}
        </button>
      </div>

      {/* Barra de Filtres Vendes */}
      <div className="glass-card p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-700 font-bold">
            <Filter className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('financeAdmin.vendes.filtersTitle')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => applyPreset('this_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.vendes.presetThisMonth')}</button>
            <button type="button" onClick={() => applyPreset('last_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.vendes.presetLastMonth')}</button>
            <button type="button" onClick={() => applyPreset('this_year')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.vendes.presetThisYear')}</button>
            {(dateFrom || dateTo || clientId || entrenadorId || articleId || search || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                  setClientId('')
                  setEntrenadorId('')
                  setArticleId('')
                  setSearch('')
                  setStatusFilter('all')
                }}
                className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
              >
                {t('financeAdmin.vendes.clearFilters')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label htmlFor="finance-vendes-tab-vendes-date-from" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.dateFrom')}</label>
            <input id="finance-vendes-tab-vendes-date-from" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-vendes-tab-vendes-date-to" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.dateTo')}</label>
            <input id="finance-vendes-tab-vendes-date-to" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-vendes-tab-vendes-client-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.clientLabel')}</label>
            <select id="finance-vendes-tab-vendes-client-label" value={clientId} onChange={e => setClientId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.vendes.allClients')}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.nom_fiscal}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="finance-vendes-tab-vendes-coach-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.coachLabel')}</label>
            <select id="finance-vendes-tab-vendes-coach-label" value={entrenadorId} onChange={e => setEntrenadorId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.vendes.allCoaches')}</option>
              {entrenadorsList.map(en => <option key={en.id} value={en.id}>{en.nom}</option>)}
              <option value="__none__">{t('financeAdmin.vendes.noCoach')}</option>
            </select>
          </div>
          <div>
            <label htmlFor="finance-vendes-tab-vendes-article-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.articleLabel')}</label>
            <select id="finance-vendes-tab-vendes-article-label" value={articleId} onChange={e => setArticleId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.vendes.allArticles')}</option>
              {articles.filter(a => a.tipus !== 'compra').map(a => <option key={a.id} value={a.id}>{a.nom}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="finance-vendes-tab-vendes-search-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.vendes.searchLabel')}</label>
            <div className="relative mt-0.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input id="finance-vendes-tab-vendes-search-label"
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('financeAdmin.vendes.searchPlaceholder')}
                className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            {([
              { id: 'all', label: t('financeAdmin.vendes.statusAll', { count: factures.length }) },
              { id: 'pendent', label: t('financeAdmin.vendes.statusPending', { count: factures.filter(f => f.estat_document === 'emesa' && f.estat_cobrament === 'pendent').length }) },
              { id: 'parcial', label: t('financeAdmin.vendes.statusPartial', { count: factures.filter(f => f.estat_cobrament === 'parcial').length }) },
              { id: 'pagada', label: t('financeAdmin.vendes.statusPaid', { count: factures.filter(f => f.estat_cobrament === 'pagada').length }) },
              { id: 'impagada', label: t('financeAdmin.vendes.statusUnpaid', { count: factures.filter(f => f.estat_cobrament === 'impagada').length }) },
              { id: 'liquidada', label: t('financeAdmin.vendes.statusSettled', { count: factures.filter(f => f.liquidada).length }) },
              { id: 'no_liquidada', label: t('financeAdmin.vendes.statusUnsettled', { count: factures.filter(f => f.estat_document === 'emesa' && !f.liquidada).length }) },
              { id: 'esborrany', label: t('financeAdmin.vendes.statusDraft', { count: factures.filter(f => f.estat_document === 'esborrany').length }) }
            ] as const).map(st => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  statusFilter === st.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.vendes.sumInvoiced')}</span>
              <span className="font-black text-slate-900">{sumTotalFacturat.toFixed(2)} €</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.vendes.sumCollected')}</span>
              <span className="font-black text-emerald-700">{sumTotalCobrat.toFixed(2)} €</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.vendes.sumPending')}</span>
              <span className="font-black text-amber-700">{sumTotalPendent.toFixed(2)} €</span>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colNumber')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colClient')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colCoach')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colArticleConcept')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.vendes.colAmount')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colDates')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.vendes.colStatusSettled')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.vendes.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-medium">
              {filteredFactures.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    {t('financeAdmin.vendes.emptyFiltered')}
                  </td>
                </tr>
              ) : filteredFactures.map(f => {
                const isEmesa = f.estat_document === 'emesa'
                const isPagada = f.estat_cobrament === 'pagada'
                const isParcial = f.estat_cobrament === 'parcial'
                const isImpagada = f.estat_cobrament === 'impagada'
                const isCompensada = f.estat_cobrament === 'compensada'
                const isLiquidada = !!f.liquidada
                const numDisplay = f.numero_complet || t('financeAdmin.vendes.draftFallback')
                const cobrat = f.import_cobrat ?? (isPagada ? f.total_factura : 0)
                const pendent = f.import_pendent ?? (isPagada || isCompensada ? 0 : f.total_factura)

                const menuItems: RowActionItem[] = []
                if (!isEmesa) {
                  menuItems.push({
                    key: 'delete',
                    label: t('financeAdmin.vendes.actionDeleteDraft'),
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    onClick: () => onDeleteFactura(f.id, f.numero_complet || f.concepte)
                  })
                }
                if (isEmesa && !isPagada && !isCompensada) {
                  menuItems.push({
                    key: 'conciliar',
                    label: t('financeAdmin.vendes.actionReconcile100'),
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                    tone: 'emerald',
                    onClick: () => onConciliarFactura(f.id, f.numero_complet || f.concepte)
                  })
                  if (!isImpagada) {
                    menuItems.push({
                      key: 'impagat',
                      label: t('financeAdmin.vendes.actionMarkUnpaid'),
                      icon: <AlertCircle className="w-3.5 h-3.5" />,
                      tone: 'amber',
                      onClick: () => onMarcarImpagada(f.id, f.numero_complet || f.concepte)
                    })
                  }
                }
                if (isEmesa && f.tipus_factura !== 'R1') {
                  menuItems.push({
                    key: 'abonament',
                    label: t('financeAdmin.vendes.actionCreditNote'),
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    dividerBefore: menuItems.length > 0,
                    onClick: () =>
                      onOpenAbonamentModal(
                        f.id,
                        t('financeAdmin.vendes.defaultCreditNoteReason', { num: f.numero_complet || f.id.slice(0, 8) })
                      )
                  })
                }

                return (
                  <tr key={f.id} className={`hover:bg-slate-50/60 ${isLiquidada ? 'bg-indigo-50/20' : ''}`}>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        {f.tipus_factura === 'R1' && <span className="text-[10px] bg-red-100 text-red-800 px-1.5 py-0.5 rounded font-black">R</span>}
                        {numDisplay}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{f.unitat_negoci_nom}</div>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <div className="font-bold text-slate-800 max-w-[160px] truncate" title={f.client_nom}>{f.client_nom}</div>
                      <div className="text-[10px] text-slate-400">{f.client_nif || t('financeAdmin.vendes.noNif')}</div>
                    </td>
                    <td className="py-2.5 px-2.5">
                      {f.training_camp_id ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-[140px] truncate"
                          title={t('financeAdmin.vendes.projectTooltip', { title: f.training_camp_titol || 'Training Camp' })}
                        >
                          {t('financeAdmin.vendes.projectBadge', { title: f.training_camp_titol || 'Training Camp' })}
                        </span>
                      ) : isLiquidada ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold" title={t('financeAdmin.vendes.lockedCoachTooltip')}>
                          <Lock className="w-3 h-3 text-indigo-600" />
                          {f.entrenador_nom || t('financeAdmin.vendes.noCoach')}
                        </span>
                      ) : (
                        <select
                          value={f.entrenador_id || ''}
                          onChange={e => onChangeFacturaEntrenador(f.id, e.target.value)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-800 max-w-[120px]"
                          title={t('financeAdmin.vendes.assignCoachTooltip')}
                        >
                          <option value="">{t('financeAdmin.vendes.noCoach')}</option>
                          {entrenadorsList.map(en => (
                            <option key={en.id} value={en.id}>{en.nom}</option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-700 max-w-[200px]">
                      {f.article_nom && (
                        <span className="inline-block mb-0.5 px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold max-w-full truncate">
                          {f.article_nom}
                        </span>
                      )}
                      <div className="font-semibold text-slate-800 truncate" title={f.concepte}>{f.concepte}</div>
                      {f.descripcio_detall && <div className="text-[10px] text-slate-400 truncate" title={f.descripcio_detall}>{f.descripcio_detall}</div>}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                      <div className="font-black text-slate-900">{f.total_factura.toFixed(2)} €</div>
                      <div className="text-[10px] text-slate-400">{t('financeAdmin.vendes.baseLabel', { amount: f.base_imposable.toFixed(2) })}</div>
                      {pendent > 0.005 && (
                        <div className="text-[10px] font-bold text-amber-700">{t('financeAdmin.vendes.pendLabel', { amount: pendent.toFixed(2) })}</div>
                      )}
                      {cobrat > 0.005 && pendent > 0.005 && (
                        <div className="text-[10px] font-bold text-indigo-700">{t('financeAdmin.vendes.cobLabel', { amount: cobrat.toFixed(2) })}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                      <div>{t('financeAdmin.vendes.issuedPrefix', { date: f.data_emissio })}</div>
                      <div>{t('financeAdmin.vendes.duePrefix', { date: f.data_venciment })}</div>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <div className="flex flex-col gap-1 items-start">
                        {!isEmesa ? (
                          <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('financeAdmin.vendes.badgeDraft')}</span>
                        ) : isPagada ? (
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 w-fit">
                            <CheckCircle2 className="w-3 h-3" /> {t('financeAdmin.vendes.badgePaid')}
                          </span>
                        ) : isParcial ? (
                          <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full w-fit inline-block">
                            {t('financeAdmin.vendes.badgePartial')}
                          </span>
                        ) : isCompensada ? (
                          <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full w-fit inline-block">
                            {t('financeAdmin.vendes.badgeCompensated')}
                          </span>
                        ) : isImpagada ? (
                          <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 w-fit">
                            <AlertCircle className="w-3 h-3" /> {t('financeAdmin.vendes.badgeUnpaid')}
                          </span>
                        ) : (
                          <span className="bg-blue-50 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full">{t('financeAdmin.vendes.badgePending')}</span>
                        )}

                        {isEmesa && (
                          <button
                            type="button"
                            onClick={() => onToggleFacturaLiquidada(f)}
                            title={isLiquidada ? t('financeAdmin.vendes.settledTooltip') : t('financeAdmin.vendes.unsettledTooltip')}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                              isLiquidada
                                ? 'bg-indigo-100 text-indigo-900 border-indigo-300 hover:bg-indigo-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {isLiquidada ? (
                              <>
                                <Lock className="w-2.5 h-2.5" /> {t('financeAdmin.vendes.settledBadge')}
                              </>
                            ) : (
                              <span>{t('financeAdmin.vendes.unsettledBadge')}</span>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await openFacturaDocument(f.id)
                            } catch {
                              onNotify('error', t('financeAdmin.vendes.errOpenDocument'))
                            }
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          title={t('financeAdmin.vendes.viewInvoiceTooltip')}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {!isEmesa && (
                          <button
                            type="button"
                            onClick={() => onEmetreFactura(f.id, f.numero_complet || f.concepte)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                          >
                            {t('financeAdmin.vendes.issueBtn')}
                          </button>
                        )}

                        {isEmesa && f.tipus_factura !== 'R1' && !isCompensada && (
                          <button
                            type="button"
                            onClick={() => onOpenCobramentsModal(f)}
                            className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                            title={t('financeAdmin.vendes.paymentsTooltip')}
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>{t('financeAdmin.vendes.paymentsBtn')}</span>
                          </button>
                        )}

                        <RowActionsMenu items={menuItems} ariaLabel={t('financeAdmin.vendes.actionsAriaLabel', { num: numDisplay })} />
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
