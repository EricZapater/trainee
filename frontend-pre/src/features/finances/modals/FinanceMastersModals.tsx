import React from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRightLeft, X } from 'lucide-react'
import type { FinArticle, FinSerie, FinUnitatNegoci } from '../../../api/finances'
import { calcReverseVat } from '../financeUtils'
import type {
  CoachOption,
  NewArticleForm,
  NewClientForm,
  NewComissioForm,
  NewImpostForm,
  NewProveidorForm,
  NewSerieForm,
  NewUnitatForm
} from '../types'

export interface FinanceMastersModalsProps {
  series: FinSerie[]
  unitats: FinUnitatNegoci[]
  articles: FinArticle[]
  entrenadorsList: CoachOption[]

  // Unitat de negoci
  showUnitatModal: boolean
  setShowUnitatModal: React.Dispatch<React.SetStateAction<boolean>>
  editingUnitatId: string | null
  newUnitat: NewUnitatForm
  setNewUnitat: React.Dispatch<React.SetStateAction<NewUnitatForm>>
  onSaveUnitat: (e: React.FormEvent) => void

  // Sèrie
  showSerieModal: boolean
  setShowSerieModal: React.Dispatch<React.SetStateAction<boolean>>
  editingSerieId: string | null
  newSerie: NewSerieForm
  setNewSerie: React.Dispatch<React.SetStateAction<NewSerieForm>>
  onSaveSerie: (e: React.FormEvent) => void

  // Impost
  showImpostModal: boolean
  setShowImpostModal: React.Dispatch<React.SetStateAction<boolean>>
  editingImpostId: string | null
  newImpost: NewImpostForm
  setNewImpost: React.Dispatch<React.SetStateAction<NewImpostForm>>
  onSaveImpost: (e: React.FormEvent) => void

  // Article
  showArticleModal: boolean
  setShowArticleModal: React.Dispatch<React.SetStateAction<boolean>>
  editingArticleId: string | null
  newArticle: NewArticleForm
  setNewArticle: React.Dispatch<React.SetStateAction<NewArticleForm>>
  onSaveArticle: (e: React.FormEvent) => void

  // Comissió
  showComissioModal: boolean
  setShowComissioModal: React.Dispatch<React.SetStateAction<boolean>>
  editingComissioId: string | null
  newComissio: NewComissioForm
  setNewComissio: React.Dispatch<React.SetStateAction<NewComissioForm>>
  onSaveComissio: (e: React.FormEvent) => void

  // Client
  showClientModal: boolean
  setShowClientModal: React.Dispatch<React.SetStateAction<boolean>>
  editingClientId: string | null
  newClient: NewClientForm
  setNewClient: React.Dispatch<React.SetStateAction<NewClientForm>>
  onSaveClient: (e: React.FormEvent) => void

  // Proveïdor
  showProveidorModal: boolean
  setShowProveidorModal: React.Dispatch<React.SetStateAction<boolean>>
  editingProveidorId: string | null
  newProveidor: NewProveidorForm
  setNewProveidor: React.Dispatch<React.SetStateAction<NewProveidorForm>>
  onSaveProveidor: (e: React.FormEvent) => void
}

export const FinanceMastersModals: React.FC<FinanceMastersModalsProps> = ({
  series,
  unitats,
  articles,
  entrenadorsList,
  showUnitatModal,
  setShowUnitatModal,
  editingUnitatId,
  newUnitat,
  setNewUnitat,
  onSaveUnitat,
  showSerieModal,
  setShowSerieModal,
  editingSerieId,
  newSerie,
  setNewSerie,
  onSaveSerie,
  showImpostModal,
  setShowImpostModal,
  editingImpostId,
  newImpost,
  setNewImpost,
  onSaveImpost,
  showArticleModal,
  setShowArticleModal,
  editingArticleId,
  newArticle,
  setNewArticle,
  onSaveArticle,
  showComissioModal,
  setShowComissioModal,
  editingComissioId,
  newComissio,
  setNewComissio,
  onSaveComissio,
  showClientModal,
  setShowClientModal,
  editingClientId,
  newClient,
  setNewClient,
  onSaveClient,
  showProveidorModal,
  setShowProveidorModal,
  editingProveidorId,
  newProveidor,
  setNewProveidor,
  onSaveProveidor
}) => {
  const { t } = useTranslation()

  return (
    <>
      {/* MODAL UNITAT DE NEGOCI (CREAR / EDITAR) */}
      {showUnitatModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingUnitatId ? t('financeAdmin.modals.unitat.titleEdit') : t('financeAdmin.modals.unitat.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowUnitatModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveUnitat} className="space-y-3 text-xs">
              <div>
                <label htmlFor="finance-masters-modals-unitat-code-label" className="font-bold text-slate-700">{t('financeAdmin.modals.unitat.codeLabel')}</label>
                <input id="finance-masters-modals-unitat-code-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.unitat.codePlaceholder')}
                  value={newUnitat.codi}
                  onChange={e => setNewUnitat({ ...newUnitat, codi: e.target.value.toUpperCase() })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                />
              </div>
              <div>
                <label htmlFor="finance-masters-modals-unitat-name-label" className="font-bold text-slate-700">{t('financeAdmin.modals.unitat.nameLabel')}</label>
                <input id="finance-masters-modals-unitat-name-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.unitat.namePlaceholder')}
                  value={newUnitat.nom}
                  onChange={e => setNewUnitat({ ...newUnitat, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label htmlFor="finance-masters-modals-unitat-desc-label" className="font-bold text-slate-700">{t('financeAdmin.modals.unitat.descLabel')}</label>
                <textarea id="finance-masters-modals-unitat-desc-label"
                  rows={2}
                  placeholder={t('financeAdmin.modals.unitat.descPlaceholder')}
                  value={newUnitat.descripcio}
                  onChange={e => setNewUnitat({ ...newUnitat, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label htmlFor="finance-masters-modals-unitat-default-series-label" className="font-bold text-slate-700">{t('financeAdmin.modals.unitat.defaultSeriesLabel')}</label>
                <select id="finance-masters-modals-unitat-default-series-label"
                  value={newUnitat.serie_defecte_id || ''}
                  onChange={e => setNewUnitat({ ...newUnitat, serie_defecte_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-medium"
                >
                  <option value="">{t('financeAdmin.modals.unitat.globalDefaultSeries')}</option>
                  {series.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.codi} {s.prefix ? `(${s.prefix})` : ''} — {s.descripcio || s.tipus} {!s.activa ? t('financeAdmin.modals.unitat.inactiveSuffix') : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  {t('financeAdmin.modals.unitat.defaultSeriesHint')}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 space-y-1">
                <label className="flex items-center gap-2 font-bold text-purple-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newUnitat.comissionable}
                    onChange={e => setNewUnitat({ ...newUnitat, comissionable: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.unitat.commissionableLabel')}</span>
                </label>
                <p className="text-[10px] text-purple-700 pl-6">
                  {t('financeAdmin.modals.unitat.commissionableHint')}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newUnitat.activa}
                    onChange={e => setNewUnitat({ ...newUnitat, activa: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.unitat.activeLabel')}</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUnitatModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingUnitatId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.unitat.createBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SÈRIE DE FACTURACIÓ (CREAR / EDITAR) */}
      {showSerieModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingSerieId ? t('financeAdmin.modals.serie.titleEdit') : t('financeAdmin.modals.serie.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowSerieModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveSerie} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-serie-code-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.codeLabel')}</label>
                  <input id="finance-masters-modals-serie-code-label"
                    type="text"
                    required
                    placeholder={t('financeAdmin.modals.serie.codePlaceholder')}
                    value={newSerie.codi}
                    onChange={e => setNewSerie({ ...newSerie, codi: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-serie-type-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.typeLabel')}</label>
                  <select id="finance-masters-modals-serie-type-label"
                    value={newSerie.tipus}
                    onChange={e => setNewSerie({ ...newSerie, tipus: e.target.value as 'ordinaria' | 'rectificativa' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="ordinaria">{t('financeAdmin.modals.serie.typeOrdinaria')}</option>
                    <option value="rectificativa">{t('financeAdmin.modals.serie.typeRectificativa')}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-serie-fiscal-year-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.fiscalYearLabel')}</label>
                  <input id="finance-masters-modals-serie-fiscal-year-label"
                    type="number"
                    required
                    value={newSerie.any_fiscal}
                    onChange={e => setNewSerie({ ...newSerie, any_fiscal: parseInt(e.target.value) || 2026 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-serie-prefix-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.prefixLabel')}</label>
                  <input id="finance-masters-modals-serie-prefix-label"
                    type="text"
                    placeholder={t('financeAdmin.modals.serie.prefixPlaceholder')}
                    value={newSerie.prefix}
                    onChange={e => setNewSerie({ ...newSerie, prefix: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-serie-last-num-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.lastNumLabel')}</label>
                  <input id="finance-masters-modals-serie-last-num-label"
                    type="number"
                    value={newSerie.ultim_numero || 0}
                    onChange={e => setNewSerie({ ...newSerie, ultim_numero: parseInt(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newSerie.activa}
                      onChange={e => setNewSerie({ ...newSerie, activa: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>{t('financeAdmin.modals.serie.activeLabel')}</span>
                  </label>
                </div>
              </div>
              <div>
                <label htmlFor="finance-masters-modals-serie-desc-label" className="font-bold text-slate-700">{t('financeAdmin.modals.serie.descLabel')}</label>
                <input id="finance-masters-modals-serie-desc-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.serie.descPlaceholder')}
                  value={newSerie.descripcio}
                  onChange={e => setNewSerie({ ...newSerie, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSerieModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingSerieId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.serie.createBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPOST IVA / IRPF (CREAR / EDITAR) */}
      {showImpostModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingImpostId ? t('financeAdmin.modals.impost.titleEdit') : t('financeAdmin.modals.impost.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowImpostModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveImpost} className="space-y-3 text-xs">
              <div>
                <label htmlFor="finance-masters-modals-impost-name-label" className="font-bold text-slate-700">{t('financeAdmin.modals.impost.nameLabel')}</label>
                <input id="finance-masters-modals-impost-name-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.impost.namePlaceholder')}
                  value={newImpost.nom}
                  onChange={e => setNewImpost({ ...newImpost, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-impost-type-label" className="font-bold text-slate-700">{t('financeAdmin.modals.impost.typeLabel')}</label>
                  <select id="finance-masters-modals-impost-type-label"
                    value={newImpost.tipus}
                    onChange={e => setNewImpost({ ...newImpost, tipus: e.target.value as 'iva' | 'irpf' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="iva">{t('financeAdmin.modals.impost.typeIva')}</option>
                    <option value="irpf">{t('financeAdmin.modals.impost.typeIrpf')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-impost-pct-label" className="font-bold text-slate-700">{t('financeAdmin.modals.impost.pctLabel')}</label>
                  <input id="finance-masters-modals-impost-pct-label"
                    type="number"
                    step="0.01"
                    required
                    value={newImpost.percentatge}
                    onChange={e => setNewImpost({ ...newImpost, percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="finance-masters-modals-impost-exemption-label" className="font-bold text-slate-700">{t('financeAdmin.modals.impost.exemptionLabel')}</label>
                <input id="finance-masters-modals-impost-exemption-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.impost.exemptionPlaceholder')}
                  value={newImpost.causa_exempcio}
                  onChange={e => setNewImpost({ ...newImpost, causa_exempcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newImpost.per_defecte}
                    onChange={e => setNewImpost({ ...newImpost, per_defecte: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.impost.defaultLabel')}</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newImpost.actiu}
                    onChange={e => setNewImpost({ ...newImpost, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.impost.activeLabel')}</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImpostModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingImpostId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.impost.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ARTICLE / SERVEI (CREAR / EDITAR) */}
      {showArticleModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingArticleId ? t('financeAdmin.modals.article.titleEdit') : t('financeAdmin.modals.article.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowArticleModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveArticle} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-article-code-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.codeLabel')}</label>
                  <input id="finance-masters-modals-article-code-label"
                    type="text"
                    placeholder={t('financeAdmin.modals.article.codePlaceholder')}
                    value={newArticle.codi}
                    onChange={e => setNewArticle({ ...newArticle, codi: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-article-use-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.useLabel')}</label>
                  <select id="finance-masters-modals-article-use-label"
                    value={newArticle.tipus}
                    onChange={e => setNewArticle({ ...newArticle, tipus: e.target.value as 'venda' | 'compra' | 'ambdos' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="venda">{t('financeAdmin.modals.article.typeVenda')}</option>
                    <option value="compra">{t('financeAdmin.modals.article.typeCompra')}</option>
                    <option value="ambdos">{t('financeAdmin.modals.article.typeAmbos')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-article-category-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.categoryLabel')}</label>
                  <select id="finance-masters-modals-article-category-label"
                    value={newArticle.categoria}
                    onChange={e => setNewArticle({ ...newArticle, categoria: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="entrenament_recurrent">{t('financeAdmin.modals.article.catTraining')}</option>
                    <option value="training_camp">{t('financeAdmin.modals.article.catCamp')}</option>
                    <option value="puntual">{t('financeAdmin.modals.article.catOneOff')}</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newArticle.es_recurrent}
                      onChange={e => setNewArticle({ ...newArticle, es_recurrent: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>{t('financeAdmin.modals.article.recurringLabel')}</span>
                  </label>
                  {newArticle.es_recurrent && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {t('financeAdmin.modals.article.recurringBadge')}
                    </span>
                  )}
                </div>

                {newArticle.es_recurrent && (
                  <div>
                    <label htmlFor="finance-masters-modals-article-periodicity-label" className="font-bold text-slate-700 block mb-1">{t('financeAdmin.modals.article.periodicityLabel')}</label>
                    <select id="finance-masters-modals-article-periodicity-label"
                      value={newArticle.periodicitat_mesos}
                      onChange={e => setNewArticle({ ...newArticle, periodicitat_mesos: (parseInt(e.target.value) || 1) as 1 | 3 | 6 | 12 })}
                      className="w-full p-2 border border-slate-300 rounded-xl font-bold bg-white text-slate-900"
                    >
                      <option value={1}>{t('financeAdmin.modals.article.period1')}</option>
                      <option value={3}>{t('financeAdmin.modals.article.period3')}</option>
                      <option value={6}>{t('financeAdmin.modals.article.period6')}</option>
                      <option value={12}>{t('financeAdmin.modals.article.period12')}</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="finance-masters-modals-article-name-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.nameLabel')}</label>
                <input id="finance-masters-modals-article-name-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.article.namePlaceholder')}
                  value={newArticle.nom}
                  onChange={e => setNewArticle({ ...newArticle, nom: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div>
                <label htmlFor="finance-masters-modals-article-unit-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.unitLabel')}</label>
                <select id="finance-masters-modals-article-unit-label"
                  value={newArticle.unitat_negoci_id}
                  onChange={e => {
                    const nextUnId = e.target.value
                    const selUn = unitats.find(u => u.id === nextUnId)
                    setNewArticle({
                      ...newArticle,
                      unitat_negoci_id: nextUnId,
                      comissionable: !editingArticleId && selUn ? !!selUn.comissionable : newArticle.comissionable
                    })
                  }}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  <option value="">{t('financeAdmin.modals.article.selectUnit')}</option>
                  {unitats.map(u => (
                    <option key={u.id} value={u.id}>{u.nom} ({u.codi}){u.comissionable ? t('financeAdmin.modals.article.unitCommissionSuffix') : ''}</option>
                  ))}
                </select>
              </div>
              <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-bold text-purple-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newArticle.comissionable}
                    onChange={e => setNewArticle({ ...newArticle, comissionable: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.article.commissionableLabel')}</span>
                </label>
                {newArticle.comissionable && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">{t('financeAdmin.modals.article.commissionableBadge')}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-article-final-price-label" className="font-bold text-emerald-800">{t('financeAdmin.modals.article.finalPriceLabel')}</label>
                  <input id="finance-masters-modals-article-final-price-label"
                    type="number"
                    step="0.01"
                    required
                    value={newArticle.preu_final}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newArticle.iva_percentatge)
                      setNewArticle({ ...newArticle, preu_final: pvp, preu_base: base })
                    }}
                    className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-black font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-article-vat-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.vatLabel')}</label>
                  <select id="finance-masters-modals-article-vat-label"
                    value={newArticle.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newArticle.preu_final, iva)
                      setNewArticle({ ...newArticle, iva_percentatge: iva, preu_base: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value={21}>{t('financeAdmin.modals.article.vat21')}</option>
                    <option value={10}>{t('financeAdmin.modals.article.vat10')}</option>
                    <option value={4}>{t('financeAdmin.modals.article.vat4')}</option>
                    <option value={0}>{t('financeAdmin.modals.article.vat0')}</option>
                  </select>
                </div>
              </div>
              {(() => {
                const { base, iva, pvp } = calcReverseVat(newArticle.preu_final, newArticle.iva_percentatge)
                return (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-[11px] font-mono">
                    <div>
                      <span className="text-slate-500">{t('financeAdmin.modals.article.summaryBase')}</span>
                      <strong className="text-slate-900">{base.toFixed(2)} €</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">{t('financeAdmin.modals.article.summaryVat', { pct: newArticle.iva_percentatge })}</span>
                      <strong className="text-slate-900">{iva.toFixed(2)} €</strong>
                    </div>
                    <div className="text-emerald-700 font-black">
                      {t('financeAdmin.modals.article.summaryPvp', { amount: pvp.toFixed(2) })}
                    </div>
                  </div>
                )
              })()}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-article-irpf-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.irpfLabel')}</label>
                  <input id="finance-masters-modals-article-irpf-label"
                    type="number"
                    step="0.01"
                    value={newArticle.irpf_percentatge || 0}
                    onChange={e => setNewArticle({ ...newArticle, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={newArticle.actiu}
                      onChange={e => setNewArticle({ ...newArticle, actiu: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded"
                    />
                    <span>{t('financeAdmin.modals.article.activeLabel')}</span>
                  </label>
                </div>
              </div>
              <div>
                <label htmlFor="finance-masters-modals-article-desc-label" className="font-bold text-slate-700">{t('financeAdmin.modals.article.descLabel')}</label>
                <textarea id="finance-masters-modals-article-desc-label"
                  rows={2}
                  placeholder={t('financeAdmin.modals.article.descPlaceholder')}
                  value={newArticle.descripcio}
                  onChange={e => setNewArticle({ ...newArticle, descripcio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowArticleModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingArticleId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.article.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGLA DE COMISSIÓ ENTRE ENTRENADORS (CREAR / EDITAR) */}
      {showComissioModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                  {editingComissioId ? t('financeAdmin.modals.comissio.titleEdit') : t('financeAdmin.modals.comissio.titleNew')}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t('financeAdmin.modals.comissio.subtitle')}
                </p>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowComissioModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={onSaveComissio} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="finance-masters-modals-comissio-origin-coach-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.originCoachLabel')}</label>
                <select id="finance-masters-modals-comissio-origin-coach-label"
                  value={newComissio.entrenador_origen_id}
                  onChange={e => setNewComissio({ ...newComissio, entrenador_origen_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-bold text-slate-900"
                  required
                >
                  <option value="">{t('financeAdmin.modals.comissio.selectOriginCoach')}</option>
                  {entrenadorsList.map(en => (
                    <option key={en.id} value={en.id}>{en.nom}</option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-purple-50/50 border border-purple-200 rounded-xl space-y-3">
                <div>
                  <span className="font-bold text-purple-950 block mb-1.5">{t('financeAdmin.modals.comissio.beneficiaryTypeLabel')}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewComissio({ ...newComissio, tipus_beneficiari: 'entrenador' })}
                      className={`p-2 rounded-xl border font-bold text-left transition-all ${
                        newComissio.tipus_beneficiari === 'entrenador'
                          ? 'bg-white border-purple-500 text-purple-950 shadow-sm'
                          : 'bg-transparent border-slate-200 text-slate-600'
                      }`}
                    >
                      {t('financeAdmin.modals.comissio.typeCoachBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewComissio({ ...newComissio, tipus_beneficiari: 'estructura' })}
                      className={`p-2 rounded-xl border font-bold text-left transition-all ${
                        newComissio.tipus_beneficiari === 'estructura'
                          ? 'bg-white border-amber-500 text-amber-950 shadow-sm'
                          : 'bg-transparent border-slate-200 text-slate-600'
                      }`}
                    >
                      {t('financeAdmin.modals.comissio.typeStructureBtn')}
                    </button>
                  </div>
                </div>

                {newComissio.tipus_beneficiari === 'entrenador' && (
                  <div>
                    <label htmlFor="finance-masters-modals-comissio-beneficiary-coach-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.beneficiaryCoachLabel')}</label>
                    <select id="finance-masters-modals-comissio-beneficiary-coach-label"
                      value={newComissio.entrenador_beneficiari_id}
                      onChange={e => setNewComissio({ ...newComissio, entrenador_beneficiari_id: e.target.value })}
                      className="w-full mt-1 p-2 border border-purple-300 bg-white rounded-xl font-bold text-slate-900"
                      required
                    >
                      <option value="">{t('financeAdmin.modals.comissio.selectBeneficiaryCoach')}</option>
                      {entrenadorsList
                        .filter(en => en.id !== newComissio.entrenador_origen_id)
                        .map(en => (
                          <option key={en.id} value={en.id}>{en.nom}</option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="finance-masters-modals-comissio-pct-label" className="font-bold text-purple-900">{t('financeAdmin.modals.comissio.pctLabel')}</label>
                  <input id="finance-masters-modals-comissio-pct-label"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    required
                    value={newComissio.percentatge}
                    onChange={e => setNewComissio({ ...newComissio, percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border border-purple-300 bg-purple-50/30 rounded-xl font-black font-mono text-sm text-purple-900"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-comissio-base-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.baseLabel')}</label>
                  <select id="finance-masters-modals-comissio-base-label"
                    value={newComissio.base_calcul}
                    onChange={e => setNewComissio({ ...newComissio, base_calcul: e.target.value as 'ambdues' | 'total' | 'base' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="ambdues">{t('financeAdmin.modals.comissio.baseBoth')}</option>
                    <option value="total">{t('financeAdmin.modals.comissio.baseTotal')}</option>
                    <option value="base">{t('financeAdmin.modals.comissio.baseNet')}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="finance-masters-modals-comissio-scope-label" className="font-bold text-slate-700 block">{t('financeAdmin.modals.comissio.scopeLabel')}</label>
                <select id="finance-masters-modals-comissio-scope-label"
                  value={newComissio.ambit}
                  onChange={e => setNewComissio({ ...newComissio, ambit: e.target.value as 'tot_comissionable' | 'unitat_negoci' | 'article' })}
                  className="w-full p-2 border rounded-xl font-bold"
                >
                  <option value="tot_comissionable">{t('financeAdmin.modals.comissio.scopeAll')}</option>
                  <option value="unitat_negoci">{t('financeAdmin.modals.comissio.scopeUnit')}</option>
                  <option value="article">{t('financeAdmin.modals.comissio.scopeArticle')}</option>
                </select>

                {newComissio.ambit === 'unitat_negoci' && (
                  <div>
                    <label htmlFor="finance-masters-modals-comissio-unit-label" className="font-bold text-slate-600">{t('financeAdmin.modals.comissio.unitLabel')}</label>
                    <select id="finance-masters-modals-comissio-unit-label"
                      value={newComissio.unitat_negoci_id}
                      onChange={e => setNewComissio({ ...newComissio, unitat_negoci_id: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl"
                      required
                    >
                      <option value="">{t('financeAdmin.modals.comissio.selectUnit')}</option>
                      {unitats.map(u => (
                        <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                      ))}
                    </select>
                  </div>
                )}

                {newComissio.ambit === 'article' && (
                  <div>
                    <label htmlFor="finance-masters-modals-comissio-article-label" className="font-bold text-slate-600">{t('financeAdmin.modals.comissio.articleLabel')}</label>
                    <select id="finance-masters-modals-comissio-article-label"
                      value={newComissio.article_id}
                      onChange={e => setNewComissio({ ...newComissio, article_id: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl"
                      required
                    >
                      <option value="">{t('financeAdmin.modals.comissio.selectArticle')}</option>
                      {articles.filter(a => a.tipus !== 'compra').map(a => (
                        <option key={a.id} value={a.id}>{a.nom}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="finance-masters-modals-comissio-start-month-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.startMonthLabel')}</label>
                  <input id="finance-masters-modals-comissio-start-month-label"
                    type="month"
                    required
                    value={newComissio.mes_inici}
                    onChange={e => setNewComissio({ ...newComissio, mes_inici: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-comissio-end-month-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.endMonthLabel')}</label>
                  <input id="finance-masters-modals-comissio-end-month-label"
                    type="month"
                    value={newComissio.mes_fi}
                    onChange={e => setNewComissio({ ...newComissio, mes_fi: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">{t('financeAdmin.modals.comissio.endMonthHint')}</p>
                </div>
              </div>

              <div>
                <label htmlFor="finance-masters-modals-comissio-notes-label" className="font-bold text-slate-700">{t('financeAdmin.modals.comissio.notesLabel')}</label>
                <input id="finance-masters-modals-comissio-notes-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.comissio.notesPlaceholder')}
                  value={newComissio.notes}
                  onChange={e => setNewComissio({ ...newComissio, notes: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newComissio.actiu}
                    onChange={e => setNewComissio({ ...newComissio, actiu: e.target.checked })}
                    className="w-4 h-4 text-purple-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.comissio.activeLabel')}</span>
                </label>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowComissioModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-purple-600 hover:bg-purple-700">
                  {editingComissioId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.comissio.createBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CLIENT FISCAL (CREAR / EDITAR) */}
      {showClientModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingClientId ? t('financeAdmin.modals.client.titleEdit') : t('financeAdmin.modals.client.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowClientModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveClient} className="space-y-3 text-xs">
              <div>
                <label htmlFor="finance-masters-modals-client-name-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.nameLabel')}</label>
                <input id="finance-masters-modals-client-name-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.client.namePlaceholder')}
                  value={newClient.nom_fiscal}
                  onChange={e => setNewClient({ ...newClient, nom_fiscal: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-client-id-type-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.idTypeLabel')}</label>
                  <select id="finance-masters-modals-client-id-type-label"
                    value={newClient.tipus_id_fiscal}
                    onChange={e => setNewClient({ ...newClient, tipus_id_fiscal: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="NIF">{t('financeAdmin.modals.client.idNif')}</option>
                    <option value="CIF">{t('financeAdmin.modals.client.idCif')}</option>
                    <option value="NIE">{t('financeAdmin.modals.client.idNie')}</option>
                    <option value="Passaport">{t('financeAdmin.modals.client.idPassport')}</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label htmlFor="finance-masters-modals-client-tax-id-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.taxIdLabel')}</label>
                  <input id="finance-masters-modals-client-tax-id-label"
                    type="text"
                    required
                    placeholder="12345678Z"
                    value={newClient.nif_cif}
                    onChange={e => setNewClient({ ...newClient, nif_cif: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-client-email-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.emailLabel')}</label>
                  <input id="finance-masters-modals-client-email-label"
                    type="email"
                    placeholder={t('financeAdmin.modals.client.emailPlaceholder')}
                    value={newClient.email}
                    onChange={e => setNewClient({ ...newClient, email: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-client-phone-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.phoneLabel')}</label>
                  <input id="finance-masters-modals-client-phone-label"
                    type="text"
                    placeholder="+34 600..."
                    value={newClient.telefon}
                    onChange={e => setNewClient({ ...newClient, telefon: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="finance-masters-modals-client-address-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.addressLabel')}</label>
                <input id="finance-masters-modals-client-address-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.client.addressPlaceholder')}
                  value={newClient.adreca}
                  onChange={e => setNewClient({ ...newClient, adreca: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-client-postal-code-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.postalCodeLabel')}</label>
                  <input id="finance-masters-modals-client-postal-code-label"
                    type="text"
                    placeholder="08001"
                    value={newClient.cp}
                    onChange={e => setNewClient({ ...newClient, cp: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-client-city-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.cityLabel')}</label>
                  <input id="finance-masters-modals-client-city-label"
                    type="text"
                    placeholder="Barcelona"
                    value={newClient.poblacio}
                    onChange={e => setNewClient({ ...newClient, poblacio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-client-province-label" className="font-bold text-slate-700">{t('financeAdmin.modals.client.provinceLabel')}</label>
                  <input id="finance-masters-modals-client-province-label"
                    type="text"
                    placeholder="Barcelona"
                    value={newClient.provincia}
                    onChange={e => setNewClient({ ...newClient, provincia: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newClient.actiu}
                    onChange={e => setNewClient({ ...newClient, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.client.activeLabel')}</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingClientId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.client.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PROVEÏDOR (CREAR / EDITAR) */}
      {showProveidorModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-base text-slate-900">
                {editingProveidorId ? t('financeAdmin.modals.proveidor.titleEdit') : t('financeAdmin.modals.proveidor.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowProveidorModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSaveProveidor} className="space-y-3 text-xs">
              <div>
                <label htmlFor="finance-masters-modals-proveidor-name-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.nameLabel')}</label>
                <input id="finance-masters-modals-proveidor-name-label"
                  type="text"
                  required
                  placeholder={t('financeAdmin.modals.proveidor.namePlaceholder')}
                  value={newProveidor.nom_fiscal}
                  onChange={e => setNewProveidor({ ...newProveidor, nom_fiscal: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-tax-id-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.taxIdLabel')}</label>
                  <input id="finance-masters-modals-proveidor-tax-id-label"
                    type="text"
                    placeholder="B12345678"
                    value={newProveidor.nif_cif}
                    onChange={e => setNewProveidor({ ...newProveidor, nif_cif: e.target.value.toUpperCase() })}
                    className="w-full mt-1 p-2 border rounded-xl font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-default-vat-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.defaultVatLabel')}</label>
                  <input id="finance-masters-modals-proveidor-default-vat-label"
                    type="number"
                    step="0.01"
                    value={newProveidor.iva_defecte}
                    onChange={e => setNewProveidor({ ...newProveidor, iva_defecte: parseFloat(e.target.value) || 21 })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-email-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.emailLabel')}</label>
                  <input id="finance-masters-modals-proveidor-email-label"
                    type="email"
                    placeholder={t('financeAdmin.modals.proveidor.emailPlaceholder')}
                    value={newProveidor.email}
                    onChange={e => setNewProveidor({ ...newProveidor, email: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-phone-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.phoneLabel')}</label>
                  <input id="finance-masters-modals-proveidor-phone-label"
                    type="text"
                    placeholder="+34 93..."
                    value={newProveidor.telefon}
                    onChange={e => setNewProveidor({ ...newProveidor, telefon: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="finance-masters-modals-proveidor-iban-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.ibanLabel')}</label>
                <input id="finance-masters-modals-proveidor-iban-label"
                  type="text"
                  placeholder="ES00 0000 0000 0000 0000 0000"
                  value={newProveidor.iban}
                  onChange={e => setNewProveidor({ ...newProveidor, iban: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono"
                />
              </div>
              <div>
                <label htmlFor="finance-masters-modals-proveidor-address-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.addressLabel')}</label>
                <input id="finance-masters-modals-proveidor-address-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.proveidor.addressPlaceholder')}
                  value={newProveidor.adreca}
                  onChange={e => setNewProveidor({ ...newProveidor, adreca: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-postal-code-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.postalCodeLabel')}</label>
                  <input id="finance-masters-modals-proveidor-postal-code-label"
                    type="text"
                    placeholder="08220"
                    value={newProveidor.cp}
                    onChange={e => setNewProveidor({ ...newProveidor, cp: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-masters-modals-proveidor-city-label" className="font-bold text-slate-700">{t('financeAdmin.modals.proveidor.cityLabel')}</label>
                  <input id="finance-masters-modals-proveidor-city-label"
                    type="text"
                    placeholder="Terrassa"
                    value={newProveidor.poblacio}
                    onChange={e => setNewProveidor({ ...newProveidor, poblacio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newProveidor.actiu}
                    onChange={e => setNewProveidor({ ...newProveidor, actiu: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>{t('financeAdmin.modals.proveidor.activeLabel')}</span>
                </label>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProveidorModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700">
                  {editingProveidorId ? t('financeAdmin.modals.saveChanges') : t('financeAdmin.modals.proveidor.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
