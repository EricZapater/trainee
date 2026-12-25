import React from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, CheckCircle2, Lock, RefreshCw, Trash2, X } from 'lucide-react'
import type { FinFacturaCobrament, FinFacturaVenda } from '../../../api/finances'
import type {
  ConciliarModalState,
  EmailPreviewModalState,
  ImpagatModalState,
  NewCobramentForm,
  TancarLiquidacioModalState
} from '../types'

export interface FinanceWorkflowModalsProps {
  // Conciliar cobrament
  conciliarModal: ConciliarModalState | null
  setConciliarModal: React.Dispatch<React.SetStateAction<ConciliarModalState | null>>
  onSubmitConciliar: (e: React.FormEvent) => void

  // Impagat
  impagatModal: ImpagatModalState | null
  setImpagatModal: React.Dispatch<React.SetStateAction<ImpagatModalState | null>>
  onSubmitImpagat: (e: React.FormEvent) => void

  // Cobraments parcials
  cobramentsModal: FinFacturaVenda | null
  setCobramentsModal: React.Dispatch<React.SetStateAction<FinFacturaVenda | null>>
  cobramentsList: FinFacturaCobrament[]
  cobramentsLoading: boolean
  newCobrament: NewCobramentForm
  setNewCobrament: React.Dispatch<React.SetStateAction<NewCobramentForm>>
  onAddCobrament: (e: React.FormEvent) => void
  onDeleteCobrament: (cobramentId: string) => void

  // Email preview
  emailPreviewModal: EmailPreviewModalState | null
  setEmailPreviewModal: React.Dispatch<React.SetStateAction<EmailPreviewModalState | null>>
  onOpenEmailPreview: (mode: 'entrenadors' | 'atletes', idioma?: 'CAT' | 'ESP' | 'ENG') => void

  // Tancar liquidació
  tancarLiquidacioModal: TancarLiquidacioModalState | null
  setTancarLiquidacioModal: React.Dispatch<React.SetStateAction<TancarLiquidacioModalState | null>>
  liquidacioMes: string
  liquidacioModeCalcul: 'total' | 'base'
  onConfirmTancarLiquidacio: (e: React.FormEvent) => void
}

export const FinanceWorkflowModals: React.FC<FinanceWorkflowModalsProps> = ({
  conciliarModal,
  setConciliarModal,
  onSubmitConciliar,
  impagatModal,
  setImpagatModal,
  onSubmitImpagat,
  cobramentsModal,
  setCobramentsModal,
  cobramentsList,
  cobramentsLoading,
  newCobrament,
  setNewCobrament,
  onAddCobrament,
  onDeleteCobrament,
  emailPreviewModal,
  setEmailPreviewModal,
  onOpenEmailPreview,
  tancarLiquidacioModal,
  setTancarLiquidacioModal,
  liquidacioMes,
  liquidacioModeCalcul,
  onConfirmTancarLiquidacio
}) => {
  const { t } = useTranslation()

  return (
    <>
      {/* POP-UP CONCILIACIÓ BANCÀRIA DE COBRAMENT */}
      {conciliarModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">{t('financeAdmin.modals.conciliar.title')}</h3>
                  {conciliarModal.numeroFactura && (
                    <p className="text-xs text-emerald-800 font-mono font-bold">{conciliarModal.numeroFactura}</p>
                  )}
                </div>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => setConciliarModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSubmitConciliar} className="space-y-4 text-xs">
              <div>
                <label htmlFor="finance-workflow-modals-conciliar-date-label" className="font-bold text-slate-700">{t('financeAdmin.modals.conciliar.dateLabel')}</label>
                <input id="finance-workflow-modals-conciliar-date-label"
                  type="date"
                  required
                  value={conciliarModal.dataConciliacio}
                  onChange={e => setConciliarModal({ ...conciliarModal, dataConciliacio: e.target.value })}
                  className="w-full mt-1 p-2.5 border rounded-xl font-medium"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {t('financeAdmin.modals.conciliar.help')}
                </p>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConciliarModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700 font-bold">
                  {t('financeAdmin.modals.conciliar.confirmBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POP-UP REGISTRAR IMPAGAT */}
      {impagatModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">{t('financeAdmin.modals.impagat.title')}</h3>
                  {impagatModal.numeroFactura && (
                    <p className="text-xs text-rose-700 font-mono font-bold">{impagatModal.numeroFactura}</p>
                  )}
                </div>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => setImpagatModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={onSubmitImpagat} className="space-y-4 text-xs">
              <div>
                <label htmlFor="finance-workflow-modals-impagat-reason-label" className="font-bold text-slate-700">{t('financeAdmin.modals.impagat.reasonLabel')}</label>
                <textarea id="finance-workflow-modals-impagat-reason-label"
                  rows={3}
                  required
                  placeholder={t('financeAdmin.modals.impagat.reasonPlaceholder')}
                  value={impagatModal.motiu}
                  onChange={e => setImpagatModal({ ...impagatModal, motiu: e.target.value })}
                  className="w-full mt-1 p-2.5 border rounded-xl"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {t('financeAdmin.modals.impagat.help')}
                </p>
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImpagatModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button type="submit" className="btn-primary py-2 px-4 bg-rose-600 hover:bg-rose-700 font-bold">
                  {t('financeAdmin.modals.impagat.confirmBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL COBRAMENTS I PAGOS PARCIALS */}
      {cobramentsModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono font-bold text-xs">
                    {cobramentsModal.numero_complet || t('financeAdmin.modals.cobraments.invoiceFallback')}
                  </span>
                  <span className="text-xs font-bold text-slate-700">{cobramentsModal.client_nom}</span>
                </div>
                <h3 className="font-black text-base text-slate-900 mt-1">{t('financeAdmin.modals.cobraments.title')}</h3>
                <p className="text-xs text-slate-500">{cobramentsModal.concepte}</p>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => setCobramentsModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            {(() => {
              const total = cobramentsModal.total_factura || 0
              const cobrat = cobramentsModal.import_cobrat || 0
              const pendent = cobramentsModal.import_pendent || 0
              const pct = total > 0 ? Math.min(100, Math.round((cobrat / total) * 100)) : 0
              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] uppercase font-bold text-slate-400">{t('financeAdmin.modals.cobraments.totalLabel')}</div>
                      <div className="text-base font-black text-slate-900 font-mono mt-0.5">{total.toFixed(2)} €</div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] uppercase font-bold text-emerald-700">{t('financeAdmin.modals.cobraments.collectedLabel', { pct })}</div>
                      <div className="text-base font-black text-emerald-800 font-mono mt-0.5">{cobrat.toFixed(2)} €</div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="text-[10px] uppercase font-bold text-amber-700">{t('financeAdmin.modals.cobraments.pendingLabel')}</div>
                      <div className="text-base font-black text-amber-900 font-mono mt-0.5">{pendent.toFixed(2)} €</div>
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })()}

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                {t('financeAdmin.modals.cobraments.historyTitle', { count: cobramentsList.length })}
              </h4>
              {cobramentsLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">{t('financeAdmin.modals.cobraments.loading')}</div>
              ) : cobramentsList.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                  {t('financeAdmin.modals.cobraments.empty')}
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                  {cobramentsList.map((cob, idx) => (
                    <div key={cob.id} className="p-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-800 flex items-center gap-2">
                          <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px]">#{idx + 1}</span>
                          <span>{cob.data_cobrament}</span>
                          <span className="text-[10px] uppercase px-2 py-0.2 rounded-full bg-slate-100 text-slate-600">{cob.metode_pagament}</span>
                        </div>
                        {cob.notes && <div className="text-[11px] text-slate-500 mt-0.5">{cob.notes}</div>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-emerald-700 text-sm">+{cob.import.toFixed(2)} €</span>
                        <button
                          type="button"
                          onClick={() => onDeleteCobrament(cob.id)}
                          title={t('financeAdmin.modals.cobraments.deleteTooltip')}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cobramentsModal.import_pendent > 0.009 ? (
              <form onSubmit={onAddCobrament} className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950">{t('financeAdmin.modals.cobraments.newPaymentTitle')}</span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '25%', val: Number((cobramentsModal.total_factura * 0.25).toFixed(2)) },
                      { label: '50%', val: Number((cobramentsModal.total_factura * 0.5).toFixed(2)) },
                      { label: t('financeAdmin.modals.cobraments.pct100Pending'), val: Number(cobramentsModal.import_pendent.toFixed(2)) }
                    ].map(btn => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => setNewCobrament(prev => ({ ...prev, import: Math.min(Number(cobramentsModal.import_pendent.toFixed(2)), btn.val) }))}
                        className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[10px]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="finance-workflow-modals-cobraments-amount-label" className="font-bold text-slate-700">{t('financeAdmin.modals.cobraments.amountLabel')}</label>
                    <input id="finance-workflow-modals-cobraments-amount-label"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={Number(cobramentsModal.import_pendent.toFixed(2))}
                      required
                      value={newCobrament.import}
                      onChange={e => setNewCobrament({ ...newCobrament, import: parseFloat(e.target.value) || 0 })}
                      className="w-full mt-1 p-2 border border-indigo-300 rounded-xl bg-white font-black font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="finance-workflow-modals-cobraments-date-label" className="font-bold text-slate-700">{t('financeAdmin.modals.cobraments.dateLabel')}</label>
                    <input id="finance-workflow-modals-cobraments-date-label"
                      type="date"
                      required
                      value={newCobrament.data_cobrament}
                      onChange={e => setNewCobrament({ ...newCobrament, data_cobrament: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="finance-workflow-modals-cobraments-method-label" className="font-bold text-slate-700">{t('financeAdmin.modals.cobraments.methodLabel')}</label>
                    <select id="finance-workflow-modals-cobraments-method-label"
                      value={newCobrament.metode_pagament}
                      onChange={e => setNewCobrament({ ...newCobrament, metode_pagament: e.target.value })}
                      className="w-full mt-1 p-2 border rounded-xl bg-white font-semibold"
                    >
                      <option value="transferencia">{t('financeAdmin.modals.cobraments.methodTransfer')}</option>
                      <option value="sepa">{t('financeAdmin.modals.cobraments.methodSepa')}</option>
                      <option value="targeta">{t('financeAdmin.modals.cobraments.methodCard')}</option>
                      <option value="bizum">{t('financeAdmin.modals.cobraments.methodBizum')}</option>
                      <option value="efectiu">{t('financeAdmin.modals.cobraments.methodCash')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="finance-workflow-modals-cobraments-notes-label" className="font-bold text-slate-700">{t('financeAdmin.modals.cobraments.notesLabel')}</label>
                  <input id="finance-workflow-modals-cobraments-notes-label"
                    type="text"
                    placeholder={t('financeAdmin.modals.cobraments.notesPlaceholder')}
                    value={newCobrament.notes}
                    onChange={e => setNewCobrament({ ...newCobrament, notes: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-xl bg-white"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button type="submit" className="btn-primary py-2 px-4 bg-indigo-600 hover:bg-indigo-700 font-bold">
                    {t('financeAdmin.modals.cobraments.submitBtn', { amount: newCobrament.import.toFixed(2) })}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{t('financeAdmin.modals.cobraments.fullyPaidBanner')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL PREVISUALITZACIÓ D'EMAILS */}
      {emailPreviewModal?.isOpen && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    emailPreviewModal.mode === 'entrenadors'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}>
                    {emailPreviewModal.mode === 'entrenadors'
                      ? t('financeAdmin.modals.emailPreview.badgeCoaches')
                      : t('financeAdmin.modals.emailPreview.badgeAthletes')}
                  </span>
                  {emailPreviewModal.data && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      emailPreviewModal.data.es_exemple
                        ? 'bg-slate-100 text-slate-600 border border-slate-200'
                        : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                    }`}>
                      {emailPreviewModal.data.es_exemple
                        ? t('financeAdmin.modals.emailPreview.badgeSample')
                        : t('financeAdmin.modals.emailPreview.badgeRecipients', { count: emailPreviewModal.data.previews.length })}
                    </span>
                  )}
                </div>
                <h3 className="font-black text-base text-slate-900 mt-1">{t('financeAdmin.modals.emailPreview.title')}</h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => onOpenEmailPreview('entrenadors', emailPreviewModal.idioma)}
                    className={`px-2.5 py-1 rounded-md ${emailPreviewModal.mode === 'entrenadors' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  >
                    {t('financeAdmin.modals.emailPreview.modeCoach')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenEmailPreview('atletes', emailPreviewModal.idioma)}
                    className={`px-2.5 py-1 rounded-md ${emailPreviewModal.mode === 'atletes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  >
                    {t('financeAdmin.modals.emailPreview.modeAthlete')}
                  </button>
                </div>

                {emailPreviewModal.mode === 'atletes' && (
                  <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                    {(['CAT', 'ESP', 'ENG'] as const).map(lang => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onOpenEmailPreview('atletes', lang)}
                        className={`px-2 py-1 rounded-md ${emailPreviewModal.idioma === lang ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600'}`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                )}

                <button type="button" aria-label={t('common.close')} onClick={() => setEmailPreviewModal(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {emailPreviewModal.loading ? (
              <div className="py-16 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
                <span>{t('financeAdmin.modals.emailPreview.loading')}</span>
              </div>
            ) : emailPreviewModal.data && emailPreviewModal.data.previews.length > 0 ? (() => {
              const previews = emailPreviewModal.data.previews
              const current = previews[emailPreviewModal.selectedIndex] || previews[0]
              return (
                <>
                  {previews.length > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-slate-600">{t('financeAdmin.modals.emailPreview.recipientLabel')}</span>
                      <select
                        value={emailPreviewModal.selectedIndex}
                        onChange={e => setEmailPreviewModal({ ...emailPreviewModal, selectedIndex: parseInt(e.target.value) || 0 })}
                        className="p-1.5 border border-slate-200 rounded-lg bg-white font-semibold text-slate-800"
                      >
                        {previews.map((p, idx) => (
                          <option key={idx} value={idx}>
                            {p.destinatari_nom} ({p.destinatari_email})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px] mr-2">{t('financeAdmin.modals.emailPreview.toLabel')}</span>
                      <span className="font-semibold text-slate-800">{current.destinatari_nom} &lt;{current.destinatari_email}&gt;</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px] mr-2">{t('financeAdmin.modals.emailPreview.subjectLabel')}</span>
                      <span className="font-bold text-slate-900">{current.subject}</span>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[380px] border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
                    <iframe
                      title={t('financeAdmin.modals.emailPreview.iframeTitle')}
                      sandbox=""
                      srcDoc={current.html}
                      className="w-full h-[420px] bg-white border-0"
                    />
                  </div>
                </>
              )
            })() : null}

            <div className="pt-2 border-t flex justify-end">
              <button
                type="button"
                onClick={() => setEmailPreviewModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                {t('financeAdmin.modals.emailPreview.closeBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MARCAR LIQUIDACIÓ COM A FETA */}
      {tancarLiquidacioModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">{t('financeAdmin.modals.tancarLiquidacio.title')}</h3>
                  <p className="text-xs text-slate-500">{t('financeAdmin.modals.tancarLiquidacio.subtitle', { month: liquidacioMes, mode: liquidacioModeCalcul === 'base' ? t('financeAdmin.modals.tancarLiquidacio.modeBase') : t('financeAdmin.modals.tancarLiquidacio.modeTotal') })}</p>
                </div>
              </div>
              <button type="button" aria-label={t('common.close')} onClick={() => setTancarLiquidacioModal(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={onConfirmTancarLiquidacio} className="space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-600">{t('financeAdmin.modals.tancarLiquidacio.coachesLabel')}</span>
                  <span className="font-black text-slate-900">{tancarLiquidacioModal.entrenadorNom}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-600">{t('financeAdmin.modals.tancarLiquidacio.finalAmountLabel')}</span>
                  <span className="font-mono font-black text-base text-indigo-950">{tancarLiquidacioModal.importFinal.toFixed(2)} €</span>
                </div>
                <p className="text-[11px] text-indigo-800 pt-1 border-t border-indigo-200/60">
                  {t('financeAdmin.modals.tancarLiquidacio.notePrefix')}<strong>{t('financeAdmin.modals.tancarLiquidacio.noteStrong')}</strong>.
                </p>
              </div>

              <div>
                <label htmlFor="finance-workflow-modals-tancar-liquidacio-date-label" className="font-bold text-slate-700">{t('financeAdmin.modals.tancarLiquidacio.dateLabel')}</label>
                <input id="finance-workflow-modals-tancar-liquidacio-date-label"
                  type="date"
                  required
                  value={tancarLiquidacioModal.dataLiquidacio}
                  onChange={e => setTancarLiquidacioModal({ ...tancarLiquidacioModal, dataLiquidacio: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl font-mono"
                />
              </div>

              <div>
                <label htmlFor="finance-workflow-modals-tancar-liquidacio-notes-label" className="font-bold text-slate-700">{t('financeAdmin.modals.tancarLiquidacio.notesLabel')}</label>
                <input id="finance-workflow-modals-tancar-liquidacio-notes-label"
                  type="text"
                  placeholder={t('financeAdmin.modals.tancarLiquidacio.notesPlaceholder')}
                  value={tancarLiquidacioModal.notes}
                  onChange={e => setTancarLiquidacioModal({ ...tancarLiquidacioModal, notes: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-xl"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTancarLiquidacioModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  {t('financeAdmin.modals.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={tancarLiquidacioModal.saving}
                  className="btn-primary py-2 px-4 bg-emerald-600 hover:bg-emerald-700 font-bold flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {tancarLiquidacioModal.saving ? t('financeAdmin.modals.tancarLiquidacio.saving') : t('financeAdmin.modals.tancarLiquidacio.confirmBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
