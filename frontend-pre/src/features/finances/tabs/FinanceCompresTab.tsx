import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Eye, Filter, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { RowActionsMenu, type RowActionItem } from '../../../components/RowActionsMenu'
import type { FinArticle, FinCompra, FinProveidor } from '../../../api/finances'
import { getQuickDatePresetRange, type QuickDatePreset } from '../financeUtils'

export interface FinanceCompresTabProps {
  compres: FinCompra[]
  proveidors: FinProveidor[]
  articles: FinArticle[]
  onOpenCreateCompra: () => void
  onOpenEditCompra: (c: FinCompra) => void
  onTogglePagamentCompra: (c: FinCompra) => void
  onDeleteCompra: (id: string) => void
}

export const FinanceCompresTab: React.FC<FinanceCompresTabProps> = ({
  compres,
  proveidors,
  articles,
  onOpenCreateCompra,
  onOpenEditCompra,
  onTogglePagamentCompra,
  onDeleteCompra
}) => {
  const { t } = useTranslation()
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendent' | 'pagada'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [proveidorId, setProveidorId] = useState('')
  const [articleId, setArticleId] = useState('')
  const [search, setSearch] = useState('')

  const applyPreset = (preset: QuickDatePreset) => {
    const range = getQuickDatePresetRange(preset)
    setDateFrom(range.from)
    setDateTo(range.to)
  }

  const filteredCompres = compres.filter(c => {
    if (statusFilter === 'pendent' && c.estat_pagament === 'pagada') return false
    if (statusFilter === 'pagada' && c.estat_pagament !== 'pagada') return false
    if (dateFrom && c.data_emissio < dateFrom) return false
    if (dateTo && c.data_emissio > dateTo) return false
    if (proveidorId && c.proveidor_id !== proveidorId) return false
    if (articleId && c.article_id !== articleId) return false
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      const hay = `${c.num_factura_proveidor || ''} ${c.proveidor_nom || ''} ${c.article_nom || ''} ${c.concepte || ''} ${c.notes || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const sumCompresTotal = filteredCompres.reduce((acc, c) => acc + (c.total_pagar || 0), 0)
  const sumCompresPendent = filteredCompres.filter(c => c.estat_pagament !== 'pagada').reduce((acc, c) => acc + (c.total_pagar || 0), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">{t('financeAdmin.compres.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('financeAdmin.compres.subtitle')}</p>
        </div>
        <button
          onClick={onOpenCreateCompra}
          className="btn-primary text-xs py-2 px-3.5 bg-rose-600 hover:bg-rose-700 flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> {t('financeAdmin.compres.newBtn')}
        </button>
      </div>

      {/* Barra de Filtres Compres */}
      <div className="glass-card p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-1.5 text-slate-700 font-bold">
            <Filter className="w-3.5 h-3.5 text-rose-600" />
            <span>{t('financeAdmin.compres.filtersTitle')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => applyPreset('this_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.compres.presetThisMonth')}</button>
            <button type="button" onClick={() => applyPreset('last_month')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.compres.presetLastMonth')}</button>
            <button type="button" onClick={() => applyPreset('this_year')} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">{t('financeAdmin.compres.presetThisYear')}</button>
            {(dateFrom || dateTo || proveidorId || articleId || search || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                  setProveidorId('')
                  setArticleId('')
                  setSearch('')
                  setStatusFilter('all')
                }}
                className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px]"
              >
                {t('financeAdmin.compres.clearFilters')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label htmlFor="finance-compres-tab-compres-date-from" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.compres.dateFrom')}</label>
            <input id="finance-compres-tab-compres-date-from" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-compres-tab-compres-date-to" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.compres.dateTo')}</label>
            <input id="finance-compres-tab-compres-date-to" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white" />
          </div>
          <div>
            <label htmlFor="finance-compres-tab-compres-supplier-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.compres.supplierLabel')}</label>
            <select id="finance-compres-tab-compres-supplier-label" value={proveidorId} onChange={e => setProveidorId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.compres.allSuppliers')}</option>
              {proveidors.map(p => <option key={p.id} value={p.id}>{p.nom_fiscal}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="finance-compres-tab-compres-article-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.compres.articleLabel')}</label>
            <select id="finance-compres-tab-compres-article-label" value={articleId} onChange={e => setArticleId(e.target.value)} className="w-full mt-0.5 p-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">{t('financeAdmin.compres.allArticles')}</option>
              {articles.filter(a => a.tipus === 'compra' || a.tipus === 'ambdos').map(a => <option key={a.id} value={a.id}>{a.nom}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="finance-compres-tab-compres-search-label" className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.compres.searchLabel')}</label>
            <div className="relative mt-0.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input id="finance-compres-tab-compres-search-label"
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('financeAdmin.compres.searchPlaceholder')}
                className="w-full pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
            {([
              { id: 'all', label: t('financeAdmin.compres.statusAll', { count: compres.length }) },
              { id: 'pendent', label: t('financeAdmin.compres.statusPending', { count: compres.filter(c => c.estat_pagament !== 'pagada').length }) },
              { id: 'pagada', label: t('financeAdmin.compres.statusPaid', { count: compres.filter(c => c.estat_pagament === 'pagada').length }) }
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
              <span className="text-slate-400 font-semibold">{t('financeAdmin.compres.sumFiltered')}</span>
              <span className="font-black text-slate-900">{sumCompresTotal.toFixed(2)} €</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold">{t('financeAdmin.compres.sumPending')}</span>
              <span className="font-black text-amber-700">{sumCompresPendent.toFixed(2)} €</span>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-light text-slate-400 uppercase text-[10px] font-bold bg-slate-50/50">
                <th className="py-2.5 px-2.5">{t('financeAdmin.compres.colSupplier')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.compres.colInvoiceUnit')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.compres.colArticleConcept')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.compres.colAmount')}</th>
                <th className="py-2.5 px-2.5">{t('financeAdmin.compres.colStatus')}</th>
                <th className="py-2.5 px-2.5 text-right">{t('financeAdmin.compres.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-medium">
              {filteredCompres.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {t('financeAdmin.compres.emptyFiltered')}
                  </td>
                </tr>
              ) : filteredCompres.map(c => {
                const isPagada = c.estat_pagament === 'pagada'
                const menuItems: RowActionItem[] = [
                  ...(isPagada
                    ? [
                        {
                          key: 'pendent',
                          label: t('financeAdmin.compres.actionMarkPending'),
                          icon: <RotateCcw className="w-3.5 h-3.5" />,
                          tone: 'amber' as const,
                          onClick: () => onTogglePagamentCompra(c)
                        }
                      ]
                    : [
                        {
                          key: 'edit',
                          label: t('financeAdmin.compres.actionEdit'),
                          icon: <Pencil className="w-3.5 h-3.5" />,
                          onClick: () => onOpenEditCompra(c)
                        }
                      ]),
                  {
                    key: 'delete',
                    label: t('financeAdmin.compres.actionDelete'),
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    tone: 'danger',
                    dividerBefore: true,
                    onClick: () => onDeleteCompra(c.id)
                  }
                ]

                return (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-2.5 font-bold text-slate-900">
                      <div className="max-w-[165px] truncate" title={c.proveidor_nom}>{c.proveidor_nom}</div>
                      <div className="text-[10px] text-slate-400 font-mono font-normal">{c.proveidor_nif || t('financeAdmin.compres.noNif')}</div>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <div className="text-slate-800 font-mono font-bold">{c.num_factura_proveidor}</div>
                      <span className="inline-block mt-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">
                        {c.unitat_negoci_nom || t('financeAdmin.compres.generalUnit')}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-700 max-w-[230px]">
                      <div className="flex flex-wrap items-center gap-1 mb-0.5">
                        {c.article_nom && (
                          <span className="inline-block px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold max-w-full truncate">
                            {c.article_nom}
                          </span>
                        )}
                        {c.training_camp_titol && (
                          <span className="inline-block px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold max-w-full truncate">
                            {t('financeAdmin.compres.projectBadge', { title: c.training_camp_titol })}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-slate-800 truncate" title={c.concepte}>{c.concepte}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {t('financeAdmin.compres.datesMeta', { issued: c.data_emissio, due: c.data_venciment })}{c.entrenador_nom ? ` · ${c.entrenador_nom}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                      <div className="font-black text-slate-900">{c.total_pagar.toFixed(2)} €</div>
                      <div className="text-[10px] text-slate-400">
                        {t('financeAdmin.compres.baseLabel', { amount: c.base_imposable.toFixed(2) })}<span className="text-emerald-700">+{c.iva_import.toFixed(2)} €</span>
                      </div>
                      {c.irpf_import > 0 && (
                        <div className="text-[10px] text-rose-700 font-semibold">{t('financeAdmin.compres.irpfLabel', { amount: c.irpf_import.toFixed(2) })}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      {isPagada ? (
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {t('financeAdmin.compres.badgePaid')}
                        </span>
                      ) : (
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {t('financeAdmin.compres.badgePending')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {c.fitxer_adjunt_path && (
                          <a
                            href={c.fitxer_adjunt_path}
                            target="_blank"
                            rel="noreferrer"
                            title={t('financeAdmin.compres.viewAttachmentTooltip')}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {!isPagada ? (
                          <button
                            type="button"
                            onClick={() => onTogglePagamentCompra(c)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                            title={t('financeAdmin.compres.markPaidTooltip')}
                          >
                            {t('financeAdmin.compres.markPaidBtn')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenEditCompra(c)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors inline-flex items-center gap-1"
                            title={t('financeAdmin.compres.editTooltip')}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t('financeAdmin.compres.editBtn')}</span>
                          </button>
                        )}
                        <RowActionsMenu items={menuItems} ariaLabel={t('financeAdmin.compres.actionsAriaLabel', { num: c.num_factura_proveidor })} />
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
