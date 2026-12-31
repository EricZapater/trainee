import React from 'react'
import { useTranslation } from 'react-i18next'
import { BookmarkCheck, Trash2, X } from 'lucide-react'
import type { FinConciliacioAlies } from '../../../api/finances'

interface ReconciliationAliesModalProps {
  aliesList: FinConciliacioAlies[]
  deletingId?: string | null
  onClose: () => void
  onDeleteAlies: (id: string) => void
}

export const ReconciliationAliesModal: React.FC<ReconciliationAliesModalProps> = ({
  aliesList,
  deletingId,
  onClose,
  onDeleteAlies,
}) => {
  const { t } = useTranslation()

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
        <div className="px-6 py-4 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-black text-indigo-950">{t('bankReconciliation.aliasModalTitle')}</h3>
              <p className="text-[11px] text-indigo-700">
                {t('bankReconciliation.aliasModalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 text-slate-500 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {aliesList.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {t('bankReconciliation.aliasEmpty')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {aliesList.map(a => (
                <div key={a.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-indigo-100 text-indigo-900 rounded font-mono font-bold">
                        «{a.label_original}»
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        {a.tipus_desti === 'client' ? (
                          <>
                            <span>
                              {t('bankReconciliation.aliasClientDest', {
                                name:
                                  a.client_noms && a.client_noms.length > 0
                                    ? a.client_noms.join(' + ')
                                    : a.client_nom || '',
                              })}
                            </span>
                            {a.client_noms && a.client_noms.length > 1 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                {t('bankReconciliation.aliasMultiClientBadge', { count: a.client_noms.length })}
                              </span>
                            )}
                          </>
                        ) : a.tipus_desti === 'proveidor' ? (
                          t('bankReconciliation.aliasSupplierDest', { name: a.proveidor_nom || '' })
                        ) : (
                          t('bankReconciliation.aliasExpenseDest', { cat: a.categoria_despesa, name: a.beneficiari_nom })
                        )}
                      </span>
                    </div>
                    {a.article_nom && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {t('bankReconciliation.aliasUsualArticle', { name: a.article_nom })}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === a.id}
                    onClick={() => onDeleteAlies(a.id)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg disabled:opacity-50"
                    title={t('bankReconciliation.deleteAliasTitle')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
