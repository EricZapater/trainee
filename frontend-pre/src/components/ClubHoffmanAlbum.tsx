import React, { useState, useEffect } from 'react'
import {
  Camera,
  Upload,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Mail,
  Sparkles,
  CheckSquare,
  Square
} from 'lucide-react'
import {
  uploadClubPhotoDirectR2,
  deleteClubFotoIntern,
  deleteClubFotosBatch,
  deletePublicClubFoto
} from '../api/clubSortides'

export interface ClubAlbumFoto {
  id: string
  r2_key: string
  url: string
  peu_foto: string
  amplada: number
  alcada: number
  mida_bytes: number
  pujat_per_usuari_id?: string | null
  pujat_per_nom: string
  pot_esborrar: boolean
  ordre: number
  created_at: string
}

interface ClubHoffmanAlbumProps {
  sortidaId: string
  publicToken: string
  sortidaTitol: string
  isPublicMode: boolean
  isAuthenticated: boolean
  canManageAlbum?: boolean
  allowUpload?: boolean
  entityLabel?: string
  fotos: ClubAlbumFoto[]
  savedEmail?: string
  manageToken?: string
  onFotosChanged: (nextFotos: any[]) => void
  customUploadPhoto?: (params: { rawFile: File; peuFoto: string }) => Promise<ClubAlbumFoto>
  customDeletePhoto?: (fotoId: string) => Promise<void>
  customDeleteBatch?: (payload: { fotoIds?: string[]; deleteAll?: boolean }) => Promise<any>
}

export const ClubHoffmanAlbum: React.FC<ClubHoffmanAlbumProps> = ({
  sortidaId,
  publicToken,
  sortidaTitol,
  isPublicMode,
  isAuthenticated,
  canManageAlbum = false,
  allowUpload = true,
  entityLabel = 'sortida',
  fotos,
  savedEmail = '',
  manageToken = '',
  onFotosChanged,
  customUploadPhoto,
  customDeletePhoto,
  customDeleteBatch
}) => {
  const [peuDraft, setPeuDraft] = useState('')
  const [externEmail, setExternEmail] = useState(savedEmail)
  const [showExternEmailGate, setShowExternEmailGate] = useState(false)
  const [uploadingProgress, setUploadingProgress] = useState<{ current: number; total: number } | null>(null)
  const [uploadError, setUploadError] = useState('')
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Selecció múltiple / esborrat d'àlbum sencer
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchDeleting, setBatchDeleting] = useState(false)

  useEffect(() => {
    if (savedEmail) setExternEmail(savedEmail)
  }, [savedEmail])

  useEffect(() => {
    if (lightboxIdx === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null)
      else if (e.key === 'ArrowRight') setLightboxIdx(i => (i !== null ? (i + 1) % fotos.length : null))
      else if (e.key === 'ArrowLeft') setLightboxIdx(i => (i !== null ? (i - 1 + fotos.length) % fotos.length : null))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxIdx, fotos.length])

  const effectivePublic = isPublicMode && !isAuthenticated

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    if (effectivePublic && !manageToken && !externEmail.trim()) {
      setShowExternEmailGate(true)
      setUploadError(`Indica primer el correu electrònic amb què et vas inscriure (${entityLabel}).`)
      return
    }

    setUploadError('')
    setUploadingProgress({ current: 0, total: files.length })

    const added: ClubAlbumFoto[] = []
    try {
      for (let idx = 0; idx < files.length; idx++) {
        setUploadingProgress({ current: idx + 1, total: files.length })
        const f = customUploadPhoto
          ? await customUploadPhoto({
              rawFile: files[idx],
              peuFoto: files.length === 1 ? peuDraft.trim() : ''
            })
          : await uploadClubPhotoDirectR2({
              rawFile: files[idx],
              peuFoto: files.length === 1 ? peuDraft.trim() : '',
              isPublicMode: effectivePublic,
              sortidaId,
              publicToken,
              email: externEmail.trim(),
              manageToken
            })
        added.push(f)
      }
      if (added.length > 0) {
        onFotosChanged([...added.reverse(), ...fotos])
        setPeuDraft('')
      }
    } catch (err: any) {
      if (added.length > 0) {
        onFotosChanged([...added.reverse(), ...fotos])
      }
      setUploadError(
        err.response?.data?.error || err.message || 'Error pujant les fotografies al servidor.'
      )
    } finally {
      setUploadingProgress(null)
    }
  }

  const handleDeletePhoto = async (e: React.MouseEvent, foto: ClubAlbumFoto) => {
    e.stopPropagation()
    if (!window.confirm('Vols eliminar aquesta fotografia de l’àlbum?')) return
    setDeletingId(foto.id)
    try {
      if (customDeletePhoto) {
        await customDeletePhoto(foto.id)
      } else if (effectivePublic) {
        await deletePublicClubFoto(publicToken, foto.id, {
          email: externEmail.trim(),
          manageToken
        })
      } else {
        await deleteClubFotoIntern(sortidaId, foto.id)
      }
      onFotosChanged(fotos.filter(x => x.id !== foto.id))
      if (lightboxIdx !== null) setLightboxIdx(null)
    } catch (err: any) {
      alert(err.response?.data?.error || 'No s’ha pogut esborrar aquesta fotografia.')
    } finally {
      setDeletingId(null)
    }
  }

  const toggleSelectOne = (fotoId: string) => {
    setSelectedIds(prev => (prev.includes(fotoId) ? prev.filter(x => x !== fotoId) : [...prev, fotoId]))
  }

  const handleSelectAll = () => {
    if (selectedIds.length === fotos.length) setSelectedIds([])
    else setSelectedIds(fotos.map(f => f.id))
  }

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return
    if (!window.confirm(`Vols eliminar les ${selectedIds.length} fotografies seleccionades de forma permanent?`)) return
    setBatchDeleting(true)
    try {
      if (customDeleteBatch) {
        await customDeleteBatch({ fotoIds: selectedIds })
      } else {
        await deleteClubFotosBatch(sortidaId, { fotoIds: selectedIds })
      }
      onFotosChanged(fotos.filter(f => !selectedIds.includes(f.id)))
      setSelectedIds([])
      setSelectionMode(false)
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error esborrant les fotografies seleccionades.')
    } finally {
      setBatchDeleting(false)
    }
  }

  const handleDeleteWholeAlbum = async () => {
    if (fotos.length === 0) return
    if (
      !window.confirm(
        `ATENCIÓ: Vols esborrar TOT l'àlbum sencer (${fotos.length} fotografies) de manera permanent?`
      )
    ) {
      return
    }
    setBatchDeleting(true)
    try {
      if (customDeleteBatch) {
        await customDeleteBatch({ deleteAll: true })
      } else {
        await deleteClubFotosBatch(sortidaId, { deleteAll: true })
      }
      onFotosChanged([])
      setSelectedIds([])
      setSelectionMode(false)
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error esborrant l’àlbum complet.')
    } finally {
      setBatchDeleting(false)
    }
  }

  const activeFoto = lightboxIdx !== null ? fotos[lightboxIdx] : null

  return (
    <div className="space-y-5">
      {/* Capçalera Àlbum Editorial */}
      <div className="glass-card p-5 sm:p-7 border-t-4 border-t-amber-500 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Àlbum de Fotos Col·laboratiu
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-text-primary">
            Records de: {sortidaTitol}
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            Obert a tothom qui hagi vingut! Les fotos s’optimitzen automàticament abans de pujar perquè carreguin ràpid des del mòbil.
          </p>
        </div>

        {/* Controls de pujada múltiple */}
        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          {allowUpload ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={peuDraft}
                onChange={e => setPeuDraft(e.target.value)}
                placeholder="Peu de foto opcional (per 1 foto)..."
                className="bg-bg-surface border border-border rounded-xl px-3 py-2 text-xs w-full sm:w-56"
              />
              <label
                className={`px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm transition ${
                  uploadingProgress ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                {uploadingProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>
                  {uploadingProgress
                    ? `Optimitzant i pujant (${uploadingProgress.current}/${uploadingProgress.total})...`
                    : '+ Pujar Fotos (en lot)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={Boolean(uploadingProgress)}
                  onChange={handleFilesSelected}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <span className="text-xs font-bold text-text-muted">
              Inicia sessió al club per pujar fotos a l’àlbum.
            </span>
          )}

          {canManageAlbum && fotos.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectionMode(v => !v)
                  setSelectedIds([])
                }}
                className="px-3 py-1.5 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                <span>{selectionMode ? 'Cancel·lar selecció' : 'Seleccionar fotos'}</span>
              </button>

              {selectionMode && (
                <>
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-extrabold"
                  >
                    {selectedIds.length === fotos.length ? 'Desmarcar totes' : 'Seleccionar totes'}
                  </button>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={batchDeleting}
                      onClick={handleDeleteSelected}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Esborrar ({selectedIds.length})</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                disabled={batchDeleting}
                onClick={handleDeleteWholeAlbum}
                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Esborrar àlbum sencer</span>
              </button>
            </div>
          )}

          {effectivePublic && (showExternEmailGate || !manageToken) && (
            <div className="flex items-center gap-2 text-xs">
              <Mail className="w-3.5 h-3.5 text-text-muted" />
              <input
                type="email"
                value={externEmail}
                onChange={e => setExternEmail(e.target.value)}
                placeholder="El teu email d’inscrit (per verificar i pujar fotos)"
                className="bg-bg-surface border border-border rounded-xl px-3 py-1.5 text-xs w-64"
              />
            </div>
          )}
        </div>
      </div>

      {uploadError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {uploadError}
        </div>
      )}

      {/* Graella tipus Masonry */}
      {fotos.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-2">
          <Camera className="w-10 h-10 text-text-muted mx-auto opacity-60" />
          <p className="text-sm font-black text-text-primary">Encara no hi ha cap foto a l’àlbum</p>
          <p className="text-xs text-text-muted">
            Sigues el primer a penjar els millors moments de la sortida!
          </p>
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
          {fotos.map((foto, idx) => {
            const isSel = selectedIds.includes(foto.id)
            return (
              <div
                key={foto.id}
                onClick={() => {
                  if (selectionMode) toggleSelectOne(foto.id)
                  else setLightboxIdx(idx)
                }}
                className={`relative break-inside-avoid bg-white p-2.5 pb-3.5 rounded-2xl border shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer group ${
                  isSel ? 'border-rose-500 ring-2 ring-rose-500/40' : 'border-slate-200'
                }`}
              >
                {selectionMode && (
                  <div className="absolute top-4 left-4 z-10 bg-white/95 rounded-lg p-1 shadow">
                    {isSel ? (
                      <CheckSquare className="w-5 h-5 text-rose-600" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                )}

                <div className="overflow-hidden rounded-xl bg-slate-100">
                  <img
                    src={foto.url}
                    alt={foto.peu_foto || sortidaTitol}
                    loading="lazy"
                    className="w-full h-auto object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>

                <div className="px-1 pt-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {foto.peu_foto && (
                      <p className="text-xs font-extrabold text-slate-800 leading-snug mb-0.5">
                        {foto.peu_foto}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 truncate">
                      📷 {foto.pujat_per_nom || 'Participant'} ·{' '}
                      {new Date(foto.created_at).toLocaleDateString('ca-ES', {
                        day: '2-digit',
                        month: 'short'
                      })}
                    </p>
                  </div>

                  {!selectionMode && foto.pot_esborrar && (
                    <button
                      type="button"
                      disabled={deletingId === foto.id}
                      onClick={e => handleDeletePhoto(e, foto)}
                      title="Eliminar foto de l’àlbum"
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition shrink-0"
                    >
                      {deletingId === foto.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Lightbox Pantalla Completa */}
      {activeFoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white text-xs">
              <span className="font-bold text-slate-300">
                📷 {activeFoto.pujat_per_nom || 'Participant'} · {lightboxIdx + 1} / {fotos.length}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={activeFoto.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Descarregar
                </a>
                {activeFoto.pot_esborrar && (
                  <button
                    type="button"
                    onClick={e => handleDeletePhoto(e, activeFoto)}
                    className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  className="px-3 py-1.5 rounded-xl bg-white text-slate-900 font-black inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" /> Tancar
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center w-full">
              {fotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx - 1 + fotos.length) % fotos.length)}
                  className="absolute left-2 sm:left-4 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={activeFoto.url}
                alt={activeFoto.peu_foto}
                className="max-h-[78vh] w-auto object-contain rounded-2xl border-4 border-white shadow-2xl"
              />

              {fotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % fotos.length)}
                  className="absolute right-2 sm:right-4 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {activeFoto.peu_foto && (
              <p className="text-sm font-bold text-white text-center bg-black/40 px-4 py-1.5 rounded-full">
                {activeFoto.peu_foto}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
