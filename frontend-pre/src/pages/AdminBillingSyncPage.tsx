import React, { useState, useEffect, useMemo } from 'react'
import {
  FileSpreadsheet,
  RefreshCw,
  Zap,
  CheckCircle2,
  AlertCircle,
  Search,
  Building2,
  UserCheck,
  Check
} from 'lucide-react'
import {
  getAdminBillingSyncPreview,
  applyAdminBillingSync,
  type AdminBillingSyncPreviewResponse,
  type AdminBillingSyncRow,
  type AdminBillingSyncApplyItem
} from '../api/admin'

interface RowEditState {
  checked: boolean
  usuari_id: string
  nom_fiscal: string
  tipus_id_fiscal: string
  nif_cif: string
  adreca: string
  cp: string
  poblacio: string
  provincia: string
  pais: string
  telefon: string
  unitat_negoci_ids: string[]
}

export const AdminBillingSyncPage: React.FC = () => {
  const [data, setData] = useState<AdminBillingSyncPreviewResponse | null>(null)
  const [selectedFormId, setSelectedFormId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState(false)
  const [applyingRowId, setApplyingRowId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [filterTier, setFilterTier] = useState<'pendents' | 'verd' | 'ambar' | 'gris' | 'sincronitzat' | 'tots'>('pendents')
  const [search, setSearch] = useState('')

  // Mapatge global Activitat -> 1..N UNEs
  const [activityMap, setActivityMap] = useState<Record<string, string[]>>({})
  // Estat editable fila a fila
  const [rowEdits, setRowEdits] = useState<Record<string, RowEditState>>({})

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 4500)
  }

  const loadPreview = async (formId?: string) => {
    setLoading(true)
    try {
      const res = await getAdminBillingSyncPreview(formId)
      setData(res)
      setSelectedFormId(res.selected_form_id)
      setActivityMap(res.default_map_une || {})

      const nextEdits: Record<string, RowEditState> = {}
      for (const r of res.files) {
        const autoCheck = r.semafor === 'verd' && !r.es_duplicat_antic && !!r.matched_usuari_id
        nextEdits[r.response_id] = {
          checked: autoCheck,
          usuari_id: r.matched_usuari_id || '',
          nom_fiscal: r.nom_fiscal || r.nom_candidat || '',
          tipus_id_fiscal: r.tipus_id_fiscal || 'NIF',
          nif_cif: r.nif_cif || '',
          adreca: r.adreca || '',
          cp: r.cp || '',
          poblacio: r.poblacio || '',
          provincia: r.provincia || '',
          pais: r.pais || 'ES',
          telefon: r.telefon_candidat || '',
          unitat_negoci_ids: r.suggested_une_ids || []
        }
      }
      setRowEdits(nextEdits)
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Error carregant la previsualització de quadratura')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPreview()
  }, [])

  // Quan l'admin modifica el mapatge global d'una activitat -> UNE, actualitzem les files pendents d'aquella activitat
  const toggleGlobalActivityUNE = (activity: string, uneId: string) => {
    const curr = activityMap[activity] || []
    const exists = curr.includes(uneId)
    const nextForAct = exists ? curr.filter(x => x !== uneId) : [...curr, uneId]
    const nextMap = { ...activityMap, [activity]: nextForAct }
    setActivityMap(nextMap)

    if (!data) return
    setRowEdits(prev => {
      const copy = { ...prev }
      for (const r of data.files) {
        if (r.semafor === 'sincronitzat' || r.activitat_raw !== activity) continue
        const edit = copy[r.response_id]
        if (!edit) continue
        const athleteExisting = data.atletes.find(a => a.usuari_id === edit.usuari_id)?.unitat_negoci_ids || []
        const merged = Array.from(new Set([...athleteExisting, ...nextForAct]))
        copy[r.response_id] = { ...edit, unitat_negoci_ids: merged }
      }
      return copy
    })
  }

  const updateRowField = <K extends keyof RowEditState>(responseId: string, field: K, value: RowEditState[K]) => {
    setRowEdits(prev => {
      const curr = prev[responseId]
      if (!curr) return prev
      return { ...prev, [responseId]: { ...curr, [field]: value } }
    })
  }

  const handleSelectAthleteForRow = (r: AdminBillingSyncRow, usuariId: string) => {
    if (!data) return
    const ath = data.atletes.find(a => a.usuari_id === usuariId)
    const actUNEs = activityMap[r.activitat_raw] || []
    const mergedUNEs = Array.from(new Set([...(ath?.unitat_negoci_ids || []), ...actUNEs]))
    setRowEdits(prev => {
      const curr = prev[r.response_id]
      if (!curr) return prev
      return {
        ...prev,
        [r.response_id]: {
          ...curr,
          usuari_id: usuariId,
          checked: !!usuariId && !r.es_duplicat_antic,
          unitat_negoci_ids: mergedUNEs
        }
      }
    })
  }

  const toggleRowUNE = (responseId: string, uneId: string) => {
    setRowEdits(prev => {
      const curr = prev[responseId]
      if (!curr) return prev
      const has = curr.unitat_negoci_ids.includes(uneId)
      return {
        ...prev,
        [responseId]: {
          ...curr,
          unitat_negoci_ids: has
            ? curr.unitat_negoci_ids.filter(x => x !== uneId)
            : [...curr.unitat_negoci_ids, uneId]
        }
      }
    })
  }

  const visibleRows = useMemo(() => {
    if (!data) return []
    const q = search.trim().toLowerCase()
    return data.files.filter(r => {
      if (filterTier === 'pendents' && r.semafor === 'sincronitzat') return false
      if ((filterTier === 'verd' || filterTier === 'ambar' || filterTier === 'gris' || filterTier === 'sincronitzat') && r.semafor !== filterTier) {
        return false
      }
      if (q) {
        const hay = `${r.nom_candidat} ${r.email_candidat} ${r.nom_fiscal} ${r.nif_cif} ${r.matched_nom || ''} ${r.activitat_raw}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data, filterTier, search])

  const selectedCount = useMemo(() => {
    if (!data) return 0
    return data.files.filter(r => rowEdits[r.response_id]?.checked && !!rowEdits[r.response_id]?.usuari_id).length
  }, [data, rowEdits])

  const buildItemPayload = (responseId: string): AdminBillingSyncApplyItem | null => {
    const e = rowEdits[responseId]
    if (!e || !e.usuari_id) return null
    return {
      response_id: responseId,
      usuari_id: e.usuari_id,
      nom_fiscal: e.nom_fiscal,
      tipus_id_fiscal: e.tipus_id_fiscal,
      nif_cif: e.nif_cif,
      adreca: e.adreca,
      cp: e.cp,
      poblacio: e.poblacio,
      provincia: e.provincia,
      pais: e.pais,
      telefon: e.telefon,
      unitat_negoci_ids: e.unitat_negoci_ids
    }
  }

  const handleApplyBatch = async () => {
    if (!data) return
    const items: AdminBillingSyncApplyItem[] = []
    for (const r of data.files) {
      if (!rowEdits[r.response_id]?.checked) continue
      const item = buildItemPayload(r.response_id)
      if (item) items.push(item)
    }
    if (items.length === 0) {
      notify('error', 'No hi ha cap fila amb atleta assignat seleccionada')
      return
    }
    try {
      setApplying(true)
      const res = await applyAdminBillingSync(items)
      if (res.errors && res.errors.length > 0) {
        notify('error', `Aplicats ${res.aplicats}, amb avisos: ${res.errors.join(' | ')}`)
      } else {
        notify('success', `✓ ${res.aplicats} fitxes d'atletes i UNEs actualitzades i sobreescrites amb èxit!`)
      }
      await loadPreview(selectedFormId)
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Error aplicant la quadratura massiva')
    } finally {
      setApplying(false)
    }
  }

  const handleApplySingleRow = async (responseId: string) => {
    const item = buildItemPayload(responseId)
    if (!item) {
      notify('error', "Selecciona primer a quin atleta correspon aquesta resposta")
      return
    }
    try {
      setApplyingRowId(responseId)
      const res = await applyAdminBillingSync([item])
      if (res.errors && res.errors.length > 0) {
        notify('error', res.errors.join(' | '))
      } else {
        notify('success', "Fitxa d'atleta i UNEs actualitzades!")
      }
      await loadPreview(selectedFormId)
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Error aplicant la fila')
    } finally {
      setApplyingRowId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-20">
      {toast && (
        <div
          className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border animate-fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600" />
          )}
          <span className="text-xs sm:text-sm font-semibold">{toast.text}</span>
        </div>
      )}

      {/* 1. Capçalera */}
      <div className="glass-card p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
              Eina Ad-Hoc d'Administració
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary mt-1 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-purple-600" />
            <span>Quadratura Formulari «Datos Facturación» → Atletes & UNEs</span>
          </h1>
          <p className="text-xs text-text-muted mt-0.5 max-w-3xl">
             Vincula les respostes del formulari amb els atletes registrats, <strong>sobreescriu</strong> les seves dades fiscals (`fin_clients`) i els assigna <strong>1 o N Unitats de Negoci</strong> (ex. <em>Entrenaments</em>, <em>Gitraining</em>).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {data && data.forms.length > 0 && (
            <select
              value={selectedFormId}
              onChange={e => {
                setSelectedFormId(e.target.value)
                loadPreview(e.target.value)
              }}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
            >
              {data.forms.map(f => (
                <option key={f.id} value={f.id}>
                  {f.titol} ({f.responses_count} resp.)
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => loadPreview(selectedFormId)}
            disabled={loading}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            title="Refrescar dades"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-purple-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Mapatge Global d'Activitat del Formulari -> 1..N Unitats de Negoci */}
      {data && data.activitats_uniques.length > 0 && (
        <div className="glass-card p-4 bg-purple-50/30 border border-purple-200/70 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-purple-950">
            <Building2 className="w-4 h-4 text-purple-600" />
            <span>Mapatge Automàtic de la Pregunta «Actividad que realizas» cap a Unitats de Negoci (1 o N):</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.activitats_uniques.map(act => {
              const mapped = activityMap[act] || []
              return (
                <div key={act} className="bg-white p-3 rounded-xl border border-purple-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">«{act}» →</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {data.unitats_negoci.map(une => {
                      const active = mapped.includes(une.id)
                      return (
                        <button
                          key={une.id}
                          type="button"
                          onClick={() => toggleGlobalActivityUNE(act, une.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                            active
                              ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-purple-300'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {une.nom}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 3. Barra de Filtres i Botó d'Execució Massiva */}
      {data && (
        <div className="glass-card p-4 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'pendents', label: `Pendents (${data.total_respostes - data.ja_sincronitzats})` },
                { id: 'verd', label: `🟢 Exactes (${data.verds})` },
                { id: 'ambar', label: `🟡 Per Nom (${data.ambars})` },
                { id: 'gris', label: `⚪ Sense vincle (${data.grisos})` },
                { id: 'sincronitzat', label: `✓ Ja aplicades (${data.ja_sincronitzats})` },
                { id: 'tots', label: `Totes (${data.total_respostes})` }
              ] as const
            ).map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTier(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  filterTier === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cerca atleta, NIF, email..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-purple-500"
              />
            </div>

            <button
              type="button"
              onClick={handleApplyBatch}
              disabled={applying || selectedCount === 0}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center gap-1.5"
            >
              {applying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>Sobreescriure i Quadrar ({selectedCount}) Seleccionats</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. Llistat de Respostes i Editor en Línia */}
      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-xs text-text-muted flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-purple-600" />
            <span>Analitzant respostes i creuant amb la base d'atletes...</span>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <p className="text-sm font-bold text-slate-700">
              {(data?.total_respostes ?? 0) === 0
                ? `El formulari «${data?.selected_form_nom || 'DATOS FACTURACION'}» encara no té cap resposta en aquest entorn.`
                : 'Cap resposta en aquest filtre.'}
            </p>
            <p className="text-xs text-text-muted">
              Quan l'obris a PRO amb totes les respostes d'atletes, aquí veuràs cada fila puntejada pel semàfor llesta per aplicar d'una tacada.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {visibleRows.map(r => {
              const edit = rowEdits[r.response_id]
              if (!edit) return null
              const isRowSaving = applyingRowId === r.response_id

              return (
                <div
                  key={r.response_id}
                  className={`p-4 space-y-3 transition-colors ${
                    edit.checked ? 'bg-purple-50/20' : r.semafor === 'sincronitzat' ? 'bg-slate-50/60' : 'bg-white'
                  }`}
                >
                  {/* Fila superior: Checkbox + Origen Formulari + Selector d'Atleta Destí + Acció Individual */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={edit.checked}
                        disabled={!edit.usuari_id}
                        onChange={e => updateRowField(r.response_id, 'checked', e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-purple-600"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              r.semafor === 'verd'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : r.semafor === 'ambar'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : r.semafor === 'sincronitzat'
                                ? 'bg-teal-100 text-teal-800 border border-teal-300'
                                : 'bg-slate-100 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {r.semafor === 'verd'
                              ? '🟢 Match Exacte'
                              : r.semafor === 'ambar'
                              ? '🟡 Match per Nom'
                              : r.semafor === 'sincronitzat'
                              ? '✓ Ja Sincronitzat'
                              : '⚪ Sense Match'}
                          </span>

                          {r.es_duplicat_antic && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              Resposta antiga duplicada (desmarcada)
                            </span>
                          )}

                          <span className="text-xs font-black text-slate-900">{r.nom_candidat}</span>
                          <span className="text-xs text-slate-500 font-mono">{r.email_candidat}</span>
                          <span className="text-[11px] text-slate-400">
                            · {new Date(r.created_at).toLocaleDateString('ca-ES')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{r.motiu_match}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-purple-600 shrink-0" />
                        <select
                          value={edit.usuari_id}
                          onChange={e => handleSelectAthleteForRow(r, e.target.value)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                            edit.usuari_id
                              ? 'bg-white border-emerald-300 text-slate-900'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          <option value="">— Selecciona Atleta de TrainEE —</option>
                          {data?.atletes.map(a => (
                            <option key={a.usuari_id} value={a.usuari_id}>
                              {a.nom_complet} ({a.email}){!a.actiu ? ' [Inactiu]' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={!edit.usuari_id || isRowSaving}
                        onClick={() => handleApplySingleRow(r.response_id)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        {isRowSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>Aplicar</span>
                      </button>
                    </div>
                  </div>

                  {/* Fila inferior: Camps Fiscals Editables + Selecció 1..N UNEs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pl-0 lg:pl-7 text-xs">
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Nom Fiscal Complet</label>
                      <input
                        type="text"
                        value={edit.nom_fiscal}
                        onChange={e => updateRowField(r.response_id, 'nom_fiscal', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                        {edit.tipus_id_fiscal} / Document
                        {r.nif_actual_atleta && r.nif_actual_atleta !== edit.nif_cif && (
                          <span className="text-amber-700 ml-1" title={`Sobreescriurà NIF antic: ${r.nif_actual_atleta}`}>
                            (antic: {r.nif_actual_atleta})
                          </span>
                        )}
                      </label>
                      <div className="flex gap-1">
                        <select
                          value={edit.tipus_id_fiscal}
                          onChange={e => updateRowField(r.response_id, 'tipus_id_fiscal', e.target.value)}
                          className="px-1.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-bold"
                        >
                          <option value="NIF">NIF</option>
                          <option value="NIE">NIE</option>
                          <option value="CIF">CIF</option>
                          <option value="Passaport">Pass.</option>
                          <option value="Altre">Altre</option>
                        </select>
                        <input
                          type="text"
                          value={edit.nif_cif}
                          onChange={e => updateRowField(r.response_id, 'nif_cif', e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Domicili Fiscal</label>
                      <input
                        type="text"
                        value={edit.adreca}
                        onChange={e => updateRowField(r.response_id, 'adreca', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">CP</label>
                        <input
                          type="text"
                          value={edit.cp}
                          onChange={e => updateRowField(r.response_id, 'cp', e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">País</label>
                        <input
                          type="text"
                          value={edit.pais}
                          onChange={e => updateRowField(r.response_id, 'pais', e.target.value)}
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs uppercase font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Població</label>
                      <input
                        type="text"
                        value={edit.poblacio}
                        onChange={e => updateRowField(r.response_id, 'poblacio', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Província</label>
                      <input
                        type="text"
                        value={edit.provincia}
                        onChange={e => updateRowField(r.response_id, 'provincia', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Telèfon</label>
                      <input
                        type="text"
                        value={edit.telefon}
                        onChange={e => updateRowField(r.response_id, 'telefon', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-bold text-purple-800 uppercase mb-0.5">
                        Unitats de Negoci de l'Atleta (1 o N) {r.activitat_raw ? `· Resp: «${r.activitat_raw}»` : ''}
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {data?.unitats_negoci.map(une => {
                          const active = edit.unitat_negoci_ids.includes(une.id)
                          return (
                            <button
                              key={une.id}
                              type="button"
                              onClick={() => toggleRowUNE(r.response_id, une.id)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                                active
                                  ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-purple-300'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {une.nom}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
