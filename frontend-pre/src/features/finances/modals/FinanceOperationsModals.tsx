import React from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, X } from 'lucide-react'
import type { ClubTrainingCamp } from '../../../api/clubTrainingCamps'
import type { FinArticle, FinClient, FinProveidor, FinUnitatNegoci } from '../../../api/finances'
import { calcReverseVat } from '../financeUtils'
import type { CoachOption, NewCompraForm, NewDespesaForm, NewFacturaForm } from '../types'

export interface FinanceOperationsModalsProps {
  clients: FinClient[]
  proveidors: FinProveidor[]
  articles: FinArticle[]
  unitats: FinUnitatNegoci[]
  entrenadorsList: CoachOption[]
  campsList: ClubTrainingCamp[]
  uploadingFile: boolean
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>, target: 'compra' | 'despesa') => void

  // Factura Venda
  showFacturaModal: boolean
  setShowFacturaModal: React.Dispatch<React.SetStateAction<boolean>>
  newFactura: NewFacturaForm
  setNewFactura: React.Dispatch<React.SetStateAction<NewFacturaForm>>
  onSelectFacturaArticle: (articleId: string) => void
  onCreateFactura: (e: React.FormEvent) => void

  // Abonament / Rectificativa
  showAbonamentModal: string | null
  setShowAbonamentModal: React.Dispatch<React.SetStateAction<string | null>>
  abonamentMotiu: string
  setAbonamentMotiu: React.Dispatch<React.SetStateAction<string>>
  onCrearAbonament: () => void

  // Compra
  showCompraModal: boolean
  setShowCompraModal: React.Dispatch<React.SetStateAction<boolean>>
  editingCompraId: string | null
  newCompra: NewCompraForm
  setNewCompra: React.Dispatch<React.SetStateAction<NewCompraForm>>
  onSelectCompraArticle: (articleId: string) => void
  onSaveCompra: (e: React.FormEvent) => void

  // Despesa
  showDespesaModal: boolean
  setShowDespesaModal: React.Dispatch<React.SetStateAction<boolean>>
  editingDespesaId: string | null
  newDespesa: NewDespesaForm
  setNewDespesa: React.Dispatch<React.SetStateAction<NewDespesaForm>>
  onSaveDespesa: (e: React.FormEvent) => void
}

export const FinanceOperationsModals: React.FC<FinanceOperationsModalsProps> = ({
  clients,
  proveidors,
  articles,
  unitats,
  entrenadorsList,
  campsList,
  uploadingFile,
  onFileUpload,
  showFacturaModal,
  setShowFacturaModal,
  newFactura,
  setNewFactura,
  onSelectFacturaArticle,
  onCreateFactura,
  showAbonamentModal,
  setShowAbonamentModal,
  abonamentMotiu,
  setAbonamentMotiu,
  onCrearAbonament,
  showCompraModal,
  setShowCompraModal,
  editingCompraId,
  newCompra,
  setNewCompra,
  onSelectCompraArticle,
  onSaveCompra,
  showDespesaModal,
  setShowDespesaModal,
  editingDespesaId,
  newDespesa,
  setNewDespesa,
  onSaveDespesa
}) => {
  const { t } = useTranslation()

  return (
    <>
      {/* MODAL CREAR FACTURA VENDA */}
      {showFacturaModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">{t('financeAdmin.modals.factura.title')}</h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowFacturaModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={onCreateFactura} className="space-y-4 text-xs">
              <div>
                <label htmlFor="finance-operations-modals-factura-client-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.clientLabel')}</label>
                <select id="finance-operations-modals-factura-client-label"
                  value={newFactura.client_id}
                  onChange={e => setNewFactura({ ...newFactura, client_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  {clients.map(c => <option key={c.id} value={c.id}>{c.nom_fiscal} ({c.nif_cif || t('financeAdmin.modals.factura.noNif')})</option>)}
                </select>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-factura-article-label" className="font-bold text-emerald-800">{t('financeAdmin.modals.factura.articleLabel')}</label>
                <select id="finance-operations-modals-factura-article-label"
                  value={newFactura.article_id}
                  onChange={e => onSelectFacturaArticle(e.target.value)}
                  className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-bold text-slate-900"
                  required
                >
                  <option value="">{t('financeAdmin.modals.factura.selectArticle')}</option>
                  {articles.filter(a => a.actiu && a.tipus !== 'compra').map(a => {
                    const pvp = a.preu_final || Number((a.preu_base * (1 + a.iva_percentatge / 100)).toFixed(2))
                    return (
                      <option key={a.id} value={a.id}>
                        {t('financeAdmin.modals.factura.articleOptionVat', { name: a.nom, price: pvp.toFixed(2) })}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-factura-unit-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.unitLabel')}</label>
                  <select id="finance-operations-modals-factura-unit-label"
                    value={newFactura.unitat_negoci_id}
                    onChange={e => setNewFactura({ ...newFactura, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  >
                    {unitats.map(u => <option key={u.id} value={u.id}>{u.nom}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-factura-coach-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.coachLabel')}</label>
                  <select id="finance-operations-modals-factura-coach-label"
                    value={newFactura.entrenador_id}
                    disabled={!!newFactura.training_camp_id}
                    onChange={e => setNewFactura({ ...newFactura, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newFactura.training_camp_id ? t('financeAdmin.modals.factura.coachByProject') : t('financeAdmin.modals.factura.coachAuto')}</option>
                    {entrenadorsList.map(en => <option key={en.id} value={en.id}>{en.nom}</option>)}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label htmlFor="finance-operations-modals-factura-camp-label" className="font-bold text-indigo-800">{t('financeAdmin.modals.factura.campLabel')}</label>
                  <select id="finance-operations-modals-factura-camp-label"
                    value={newFactura.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      if (cp) {
                        const matchedArt = cp.article_id ? articles.find(a => a.id === cp.article_id) : undefined
                        if (matchedArt) {
                          const pvp = matchedArt.preu_final || Number((matchedArt.preu_base * (1 + matchedArt.iva_percentatge / 100)).toFixed(2))
                          const { base } = calcReverseVat(pvp, matchedArt.iva_percentatge, matchedArt.irpf_percentatge || 0)
                          setNewFactura(prev => ({
                            ...prev,
                            training_camp_id: cid,
                            entrenador_id: '',
                            article_id: matchedArt.id,
                            unitat_negoci_id: matchedArt.unitat_negoci_id || cp.unitat_negoci_id || prev.unitat_negoci_id,
                            concepte: matchedArt.nom,
                            total_pvp: pvp,
                            base_imposable: base,
                            iva_percentatge: matchedArt.iva_percentatge
                          }))
                          return
                        }
                        setNewFactura(prev => ({
                          ...prev,
                          training_camp_id: cid,
                          entrenador_id: '',
                          unitat_negoci_id: cp.unitat_negoci_id || prev.unitat_negoci_id
                        }))
                      } else {
                        setNewFactura(prev => ({ ...prev, training_camp_id: '' }))
                      }
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">{t('financeAdmin.modals.factura.campNone')}</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                  {newFactura.training_camp_id && (
                    <p className="text-[10px] text-indigo-700 font-semibold mt-1">
                      {t('financeAdmin.modals.factura.campHint')}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="finance-operations-modals-factura-concept-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.conceptLabel')}</label>
                <input id="finance-operations-modals-factura-concept-label"
                  type="text"
                  value={newFactura.concepte}
                  onChange={e => setNewFactura({ ...newFactura, concepte: e.target.value })}
                  placeholder={t('financeAdmin.modals.factura.conceptPlaceholder')}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div>
                <label htmlFor="finance-operations-modals-factura-detail-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.detailLabel')}</label>
                <input id="finance-operations-modals-factura-detail-label"
                  type="text"
                  value={newFactura.descripcio_detall}
                  onChange={e => setNewFactura({ ...newFactura, descripcio_detall: e.target.value })}
                  placeholder={t('financeAdmin.modals.factura.detailPlaceholder')}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-factura-final-price-label" className="font-bold text-emerald-800">{t('financeAdmin.modals.factura.finalPriceLabel')}</label>
                  <input id="finance-operations-modals-factura-final-price-label"
                    type="number"
                    step="0.01"
                    value={newFactura.total_pvp}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newFactura.iva_percentatge, newFactura.irpf_percentatge)
                      setNewFactura({ ...newFactura, total_pvp: pvp, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-black font-mono"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-factura-vat-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.vatLabel')}</label>
                  <input id="finance-operations-modals-factura-vat-label"
                    type="number"
                    value={newFactura.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newFactura.total_pvp, iva, newFactura.irpf_percentatge)
                      setNewFactura({ ...newFactura, iva_percentatge: iva, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-factura-irpf-label" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.irpfLabel')}</label>
                  <input id="finance-operations-modals-factura-irpf-label"
                    type="number"
                    value={newFactura.irpf_percentatge}
                    onChange={e => setNewFactura({ ...newFactura, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>

              {(() => {
                const { base, iva, irpf, total } = calcReverseVat(newFactura.total_pvp, newFactura.iva_percentatge, newFactura.irpf_percentatge)
                return (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] font-mono">
                    <span>{t('financeAdmin.modals.factura.summaryBase')}<strong>{base.toFixed(2)} €</strong></span>
                    <span>{t('financeAdmin.modals.factura.summaryVat')}<strong>+{iva.toFixed(2)} €</strong></span>
                    {irpf > 0 && <span className="text-rose-700">{t('financeAdmin.modals.factura.summaryIrpf')}<strong>-{irpf.toFixed(2)} €</strong></span>}
                    <span className="text-emerald-800 font-black">{t('financeAdmin.modals.factura.summaryTotal', { amount: total.toFixed(2) })}</span>
                  </div>
                )
              })()}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-factura-issue-date" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.issueDate')}</label>
                  <input id="finance-operations-modals-factura-issue-date"
                    type="date"
                    value={newFactura.data_emissio}
                    onChange={e => setNewFactura({ ...newFactura, data_emissio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-factura-due-date" className="font-bold text-slate-700">{t('financeAdmin.modals.factura.dueDate')}</label>
                  <input id="finance-operations-modals-factura-due-date"
                    type="date"
                    value={newFactura.data_venciment}
                    onChange={e => setNewFactura({ ...newFactura, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-2 cursor-pointer font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={newFactura.emetre_directe}
                  onChange={e => setNewFactura({ ...newFactura, emetre_directe: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>{t('financeAdmin.modals.factura.issueDirectly')}</span>
              </label>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFacturaModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button
                  type="submit"
                  className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700"
                >
                  {t('financeAdmin.modals.factura.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ABONAMENT / RECTIFICATIVA */}
      {showAbonamentModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">{t('financeAdmin.modals.abonament.title')}</h3>
            <p className="text-xs text-slate-500">
              {t('financeAdmin.modals.abonament.desc')}
            </p>
            <div>
              <label htmlFor="finance-operations-modals-abonament-reason-label" className="text-xs font-bold text-slate-700">{t('financeAdmin.modals.abonament.reasonLabel')}</label>
              <textarea id="finance-operations-modals-abonament-reason-label"
                value={abonamentMotiu}
                onChange={e => setAbonamentMotiu(e.target.value)}
                className="w-full mt-1 p-2 border rounded-xl text-xs"
                rows={3}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowAbonamentModal(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
              >
                {t('financeAdmin.modals.cancel')}
              </button>
              <button
                onClick={onCrearAbonament}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs"
              >
                {t('financeAdmin.modals.abonament.submitBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR COMPRA */}
      {showCompraModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">
                {editingCompraId ? t('financeAdmin.modals.compra.titleEdit') : t('financeAdmin.modals.compra.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowCompraModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={onSaveCompra} className="space-y-4 text-xs">
              <div>
                <label htmlFor="finance-operations-modals-compra-supplier-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.supplierLabel')}</label>
                <select id="finance-operations-modals-compra-supplier-label"
                  value={newCompra.proveidor_id}
                  onChange={e => setNewCompra({ ...newCompra, proveidor_id: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                >
                  {proveidors.map(p => <option key={p.id} value={p.id}>{p.nom_fiscal} ({p.nif_cif})</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-compra-invoice-num-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.invoiceNumLabel')}</label>
                  <input id="finance-operations-modals-compra-invoice-num-label"
                    type="text"
                    value={newCompra.num_factura_proveidor}
                    onChange={e => setNewCompra({ ...newCompra, num_factura_proveidor: e.target.value })}
                    placeholder={t('financeAdmin.modals.compra.invoiceNumPlaceholder')}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-compra-payment-status-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.paymentStatusLabel')}</label>
                  <select id="finance-operations-modals-compra-payment-status-label"
                    value={newCompra.estat_pagament}
                    onChange={e => setNewCompra({ ...newCompra, estat_pagament: e.target.value as 'pendent' | 'pagada' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="pendent">{t('financeAdmin.modals.compra.statusPending')}</option>
                    <option value="pagada">{t('financeAdmin.modals.compra.statusPaid')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-compra-article-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.articleLabel')}</label>
                <select id="finance-operations-modals-compra-article-label"
                  value={newCompra.article_id}
                  onChange={e => onSelectCompraArticle(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-xl"
                >
                  <option value="">{t('financeAdmin.modals.compra.noArticle')}</option>
                  {articles.filter(a => a.tipus === 'compra' || a.tipus === 'ambdos').map(a => {
                    const pvp = a.preu_final || Number((a.preu_base * (1 + a.iva_percentatge / 100)).toFixed(2))
                    return (
                      <option key={a.id} value={a.id}>{t('financeAdmin.modals.compra.articleOptionVat', { name: a.nom, price: pvp.toFixed(2) })}</option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-compra-concept-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.conceptLabel')}</label>
                <input id="finance-operations-modals-compra-concept-label"
                  type="text"
                  value={newCompra.concepte}
                  onChange={e => setNewCompra({ ...newCompra, concepte: e.target.value })}
                  placeholder={t('financeAdmin.modals.compra.conceptPlaceholder')}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-compra-unit-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.unitLabel')}</label>
                  <select id="finance-operations-modals-compra-unit-label"
                    value={newCompra.unitat_negoci_id}
                    onChange={e => setNewCompra({ ...newCompra, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="">{t('financeAdmin.modals.compra.noUnit')}</option>
                    {unitats.map(u => (
                      <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-compra-coach-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.coachLabel')}</label>
                  <select id="finance-operations-modals-compra-coach-label"
                    value={newCompra.entrenador_id}
                    disabled={!!newCompra.training_camp_id}
                    onChange={e => setNewCompra({ ...newCompra, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newCompra.training_camp_id ? t('financeAdmin.modals.compra.coachByProject') : t('financeAdmin.modals.compra.noCoach')}</option>
                    {entrenadorsList.map(en => (
                      <option key={en.id} value={en.id}>{en.nom}</option>
                    ))}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label htmlFor="finance-operations-modals-compra-camp-label" className="font-bold text-indigo-800">{t('financeAdmin.modals.compra.campLabel')}</label>
                  <select id="finance-operations-modals-compra-camp-label"
                    value={newCompra.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      setNewCompra(prev => ({
                        ...prev,
                        training_camp_id: cid,
                        entrenador_id: cid ? '' : prev.entrenador_id,
                        unitat_negoci_id: cp?.unitat_negoci_id || prev.unitat_negoci_id
                      }))
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">{t('financeAdmin.modals.compra.campNone')}</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-compra-amount-with-vat-label" className="font-bold text-rose-800">{t('financeAdmin.modals.compra.amountWithVatLabel')}</label>
                  <input id="finance-operations-modals-compra-amount-with-vat-label"
                    type="number"
                    step="0.01"
                    value={newCompra.preu_amb_iva}
                    onChange={e => {
                      const pvp = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(pvp, newCompra.iva_percentatge, newCompra.irpf_percentatge)
                      setNewCompra({ ...newCompra, preu_amb_iva: pvp, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border border-rose-300 bg-rose-50/40 rounded-xl font-black font-mono"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-compra-vat-input-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.vatInputLabel')}</label>
                  <input id="finance-operations-modals-compra-vat-input-label"
                    type="number"
                    value={newCompra.iva_percentatge}
                    onChange={e => {
                      const iva = parseFloat(e.target.value) || 0
                      const { base } = calcReverseVat(newCompra.preu_amb_iva, iva, newCompra.irpf_percentatge)
                      setNewCompra({ ...newCompra, iva_percentatge: iva, base_imposable: base })
                    }}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-compra-irpf-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.irpfLabel')}</label>
                  <input id="finance-operations-modals-compra-irpf-label"
                    type="number"
                    value={newCompra.irpf_percentatge}
                    onChange={e => setNewCompra({ ...newCompra, irpf_percentatge: parseFloat(e.target.value) || 0 })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  />
                </div>
              </div>

              {(() => {
                const { base, iva, irpf, total } = calcReverseVat(newCompra.preu_amb_iva, newCompra.iva_percentatge, newCompra.irpf_percentatge)
                return (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] font-mono">
                    <span>{t('financeAdmin.modals.compra.summaryBase')}<strong>{base.toFixed(2)} €</strong></span>
                    <span>{t('financeAdmin.modals.compra.summaryVat')}<strong>+{iva.toFixed(2)} €</strong></span>
                    {irpf > 0 && <span className="text-rose-700">{t('financeAdmin.modals.compra.summaryIrpf')}<strong>-{irpf.toFixed(2)} €</strong></span>}
                    <span className="text-slate-900 font-black">{t('financeAdmin.modals.compra.summaryNetPay', { amount: total.toFixed(2) })}</span>
                  </div>
                )
              })()}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-compra-issue-date" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.issueDate')}</label>
                  <input id="finance-operations-modals-compra-issue-date"
                    type="date"
                    value={newCompra.data_emissio}
                    onChange={e => setNewCompra({ ...newCompra, data_emissio: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-compra-due-date" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.dueDate')}</label>
                  <input id="finance-operations-modals-compra-due-date"
                    type="date"
                    value={newCompra.data_venciment}
                    onChange={e => setNewCompra({ ...newCompra, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-compra-attachment-label" className="font-bold text-slate-700">{t('financeAdmin.modals.compra.attachmentLabel')}</label>
                <input id="finance-operations-modals-compra-attachment-label"
                  type="file"
                  onChange={e => onFileUpload(e, 'compra')}
                  className="w-full mt-1 text-xs"
                />
                {uploadingFile && <div className="text-[11px] text-amber-600 font-semibold mt-1">{t('financeAdmin.modals.uploadingFile')}</div>}
                {newCompra.fitxer_adjunt_path && (
                  <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                    {t('financeAdmin.modals.fileAttached')}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCompraModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-rose-600 hover:bg-rose-700">
                  {editingCompraId ? t('financeAdmin.modals.compra.updateBtn') : t('financeAdmin.modals.compra.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR DESPESA */}
      {showDespesaModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="font-bold text-lg text-slate-900">
                {editingDespesaId ? t('financeAdmin.modals.despesa.titleEdit') : t('financeAdmin.modals.despesa.titleNew')}
              </h3>
              <button type="button" aria-label={t('common.close')} onClick={() => setShowDespesaModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={onSaveDespesa} className="space-y-4 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-700 block">{t('financeAdmin.modals.despesa.periodicityLabel')}</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewDespesa({ ...newDespesa, es_recurrent: false })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      !newDespesa.es_recurrent
                        ? 'bg-white border-amber-500 shadow-sm text-slate-900 font-bold'
                        : 'bg-transparent border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      {t('financeAdmin.modals.despesa.oneOffTitle')}
                    </div>
                    <p className="text-[10px] text-slate-400 font-normal mt-0.5">{t('financeAdmin.modals.despesa.oneOffDesc')}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewDespesa({ ...newDespesa, es_recurrent: true })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      newDespesa.es_recurrent
                        ? 'bg-indigo-50 border-indigo-500 shadow-sm text-indigo-950 font-bold'
                        : 'bg-transparent border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                      <RefreshCw className="w-3 h-3" />
                      {t('financeAdmin.modals.despesa.recurringTitle')}
                    </div>
                    <p className="text-[10px] text-indigo-400 font-normal mt-0.5">{t('financeAdmin.modals.despesa.recurringDesc')}</p>
                  </button>
                </div>

                {newDespesa.es_recurrent && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs animate-fade-in">
                    <span className="text-slate-600 font-medium">{t('financeAdmin.modals.despesa.dayOfMonthLabel')}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.dayLabel')}</span>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={newDespesa.dia_mes_generacio}
                        onChange={e => setNewDespesa({ ...newDespesa, dia_mes_generacio: parseInt(e.target.value) || 1 })}
                        className="w-16 p-1 border rounded-lg text-center font-bold text-indigo-700"
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-despesa-category-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.categoryLabel')}</label>
                  <select id="finance-operations-modals-despesa-category-label"
                    value={newDespesa.categoria}
                    onChange={e => setNewDespesa({ ...newDespesa, categoria: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="nomina">{t('financeAdmin.despeses.catNomina')}</option>
                    <option value="seguretat_social">{t('financeAdmin.despeses.catSS')}</option>
                    <option value="banc">{t('financeAdmin.despeses.catBanc')}</option>
                    <option value="impostos">{t('financeAdmin.despeses.catImpostos')}</option>
                    <option value="dietes">{t('financeAdmin.despeses.catDietes')}</option>
                    <option value="altres">{t('financeAdmin.despeses.catAltres')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-despesa-payment-status-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.paymentStatusLabel')}</label>
                  <select id="finance-operations-modals-despesa-payment-status-label"
                    value={newDespesa.estat_pagament}
                    onChange={e => setNewDespesa({ ...newDespesa, estat_pagament: e.target.value as 'pendent' | 'pagada' })}
                    className="w-full mt-1 p-2 border rounded-xl font-bold"
                  >
                    <option value="pendent">{t('financeAdmin.modals.despesa.statusPending')}</option>
                    <option value="pagada">{t('financeAdmin.modals.despesa.statusPaid')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-despesa-beneficiary-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.beneficiaryLabel')}</label>
                <input id="finance-operations-modals-despesa-beneficiary-label"
                  type="text"
                  value={newDespesa.beneficiari_nom}
                  onChange={e => setNewDespesa({ ...newDespesa, beneficiari_nom: e.target.value })}
                  placeholder={t('financeAdmin.modals.despesa.beneficiaryPlaceholder')}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div>
                <label htmlFor="finance-operations-modals-despesa-concept-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.conceptLabel')}</label>
                <input id="finance-operations-modals-despesa-concept-label"
                  type="text"
                  value={newDespesa.concepte}
                  onChange={e => setNewDespesa({ ...newDespesa, concepte: e.target.value })}
                  placeholder={t('financeAdmin.modals.despesa.conceptPlaceholder')}
                  className="w-full mt-1 p-2 border rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-despesa-unit-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.unitLabel')}</label>
                  <select id="finance-operations-modals-despesa-unit-label"
                    value={newDespesa.unitat_negoci_id}
                    onChange={e => setNewDespesa({ ...newDespesa, unitat_negoci_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                  >
                    <option value="">{t('financeAdmin.modals.despesa.noUnit')}</option>
                    {unitats.map(u => (
                      <option key={u.id} value={u.id}>{u.nom} ({u.codi})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-despesa-coach-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.coachLabel')}</label>
                  <select id="finance-operations-modals-despesa-coach-label"
                    value={newDespesa.entrenador_id}
                    disabled={!!newDespesa.training_camp_id}
                    onChange={e => setNewDespesa({ ...newDespesa, entrenador_id: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">{newDespesa.training_camp_id ? t('financeAdmin.modals.despesa.coachByProject') : t('financeAdmin.modals.despesa.noCoach')}</option>
                    {entrenadorsList.map(en => (
                      <option key={en.id} value={en.id}>{en.nom}</option>
                    ))}
                  </select>
                </div>
              </div>

              {campsList.length > 0 && (
                <div>
                  <label htmlFor="finance-operations-modals-despesa-camp-label" className="font-bold text-indigo-800">{t('financeAdmin.modals.despesa.campLabel')}</label>
                  <select id="finance-operations-modals-despesa-camp-label"
                    value={newDespesa.training_camp_id}
                    onChange={e => {
                      const cid = e.target.value
                      const cp = campsList.find(item => item.id === cid)
                      setNewDespesa(prev => ({
                        ...prev,
                        training_camp_id: cid,
                        entrenador_id: cid ? '' : prev.entrenador_id,
                        unitat_negoci_id: cp?.unitat_negoci_id || prev.unitat_negoci_id
                      }))
                    }}
                    className="w-full mt-1 p-2 border border-indigo-200 bg-indigo-50/40 rounded-xl font-bold text-indigo-950"
                  >
                    <option value="">{t('financeAdmin.modals.despesa.campNone')}</option>
                    {campsList.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.titol} ({cp.data_inici})</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="finance-operations-modals-despesa-total-amount-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.totalAmountLabel')}</label>
                <input id="finance-operations-modals-despesa-total-amount-label"
                  type="number"
                  step="0.01"
                  value={newDespesa.import_total}
                  onChange={e => setNewDespesa({ ...newDespesa, import_total: parseFloat(e.target.value) || 0 })}
                  className="w-full mt-1 p-2 border rounded-xl font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="finance-operations-modals-despesa-accrual-date" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.accrualDate')}</label>
                  <input id="finance-operations-modals-despesa-accrual-date"
                    type="date"
                    value={newDespesa.data_devengo}
                    onChange={e => setNewDespesa({ ...newDespesa, data_devengo: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="finance-operations-modals-despesa-due-date" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.dueDate')}</label>
                  <input id="finance-operations-modals-despesa-due-date"
                    type="date"
                    value={newDespesa.data_venciment}
                    onChange={e => setNewDespesa({ ...newDespesa, data_venciment: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="finance-operations-modals-despesa-attachment-label" className="font-bold text-slate-700">{t('financeAdmin.modals.despesa.attachmentLabel')}</label>
                <input id="finance-operations-modals-despesa-attachment-label"
                  type="file"
                  onChange={e => onFileUpload(e, 'despesa')}
                  className="w-full mt-1 text-xs"
                />
                {uploadingFile && <div className="text-[11px] text-amber-600 font-semibold mt-1">{t('financeAdmin.modals.uploadingFile')}</div>}
                {newDespesa.fitxer_adjunt_path && (
                  <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                    {t('financeAdmin.modals.fileAttached')}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDespesaModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-amber-600 hover:bg-amber-700">
                  {editingDespesaId ? t('financeAdmin.modals.despesa.updateBtn') : t('financeAdmin.modals.despesa.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
