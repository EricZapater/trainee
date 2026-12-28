import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Trash2, X } from 'lucide-react'
import {
  createAcademiaCategoria,
  deleteAcademiaCategoria,
  type AcademiaCategoria,
} from '../../api/academia'
import { useDialog } from '../../context/DialogContext'
import { queryKeys } from '../../lib/queryKeys'
import { getApiErrorMessage } from '../../utils/errors'

interface AcademiaCategoriesModalProps {
  categories: AcademiaCategoria[]
  onClose: () => void
}

export const AcademiaCategoriesModal: React.FC<AcademiaCategoriesModalProps> = ({
  categories,
  onClose,
}) => {
  const { t } = useTranslation()
  const { confirm, alert: showAlert } = useDialog()
  const queryClient = useQueryClient()
  const [newCatModalName, setNewCatModalName] = useState('')

  const createMutation = useMutation({
    mutationFn: (name: string) => createAcademiaCategoria(name, categories.length + 1),
    onSuccess: async () => {
      setNewCatModalName('')
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
    },
    onError: async (err: unknown) => {
      await showAlert(getApiErrorMessage(err, t('academiaManager.createCategoryError')))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAcademiaCategoria(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.academia.all })
    },
    onError: async (err: unknown) => {
      await showAlert(getApiErrorMessage(err, t('academiaManager.loadError')))
    },
  })

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newCatModalName.trim()
    if (!clean) return
    createMutation.mutate(clean)
  }

  const handleDelete = async (c: AcademiaCategoria) => {
    if (!(await confirm({ message: t('academiaManager.confirmDeleteCategory', { name: c.nom }), variant: 'danger' }))) {
      return
    }
    deleteMutation.mutate(c.id)
  }

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-black text-text-primary">{t('academiaManager.categoriesModalTitle')}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-xl hover:bg-bg-hover text-text-muted"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              value={newCatModalName}
              onChange={e => setNewCatModalName(e.target.value)}
              placeholder={t('academiaManager.newCategoryPlaceholder')}
              className="flex-1 bg-bg-surface border border-border rounded-xl px-3.5 py-2 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={createMutation.isPending || !newCatModalName.trim()}
              className="btn-primary px-4 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50"
            >
              {t('academiaManager.addBtn')}
            </button>
          </form>

          <div className="divide-y divide-border max-h-72 overflow-y-auto border border-border rounded-2xl">
            {categories.map(c => (
              <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-text-primary">{c.nom}</p>
                  <p className="text-[11px] text-text-muted font-mono">
                    {t('academiaManager.categoryMeta', { key: c.nom_normalitzat, count: c.num_llicons })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => void handleDelete(c)}
                  aria-label={t('common.delete')}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {categories.length === 0 && (
              <p className="p-4 text-center text-xs text-text-muted">{t('academiaManager.noCategories')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
