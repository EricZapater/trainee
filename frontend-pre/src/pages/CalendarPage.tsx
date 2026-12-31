import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Copy, 
  Plus, 
  Trash2, 
  Save, 
  Check,
  CheckCircle2, 
  Bookmark, 
  Settings, 
  Clock, 
  AlertCircle,
  HeartPulse,
  Lock,
  Sparkles,
  X
} from 'lucide-react'
import { 
  getOpenWeeks, 
  getActivitats, 
  getMySubmission, 
  saveSubmission, 
  getWeekTemplates, 
  createWeekTemplate, 
  deleteWeekTemplate 
} from '../api/calendar'
import {
  appendActivitiesToDaySlots,
  calculateTotalHours,
  cloneDaySlotsForDay,
  getMondayISO,
  pickDefaultWeekStart,
  serializeSlotsForSubmission,
  toggleSelectedActivity,
  updateSlotDuration
} from '../features/calendar/calendarUtils'
import { getApiErrorMessage } from '../utils/errors'
import { AutoGrowTextarea } from '../components/AutoGrowTextarea'
import type { Week, Activitat, SlotEntry, WeekTemplate } from '../types'

const DURADES_OPTIONS = [
  { label: '1h', value: 1.0 },
  { label: '1.5h', value: 1.5 },
  { label: '2h', value: 2.0 },
  { label: '2.5h', value: 2.5 },
  { label: '3h', value: 3.0 },
  { label: '>3h', value: 4.0 },
]

export const CalendarPage: React.FC = () => {
  const { t } = useTranslation()
  const daysList = [
    t('calendar.days.0'),
    t('calendar.days.1'),
    t('calendar.days.2'),
    t('calendar.days.3'),
    t('calendar.days.4'),
    t('calendar.days.5'),
    t('calendar.days.6')
  ]
  const [searchParams] = useSearchParams()
  const weekParam = searchParams.get('week')

  const [weeks, setWeeks] = useState<Week[]>([])
  const [currentWeekStart, setCurrentWeekStart] = useState<string>('')
  const [loadedWeekStart, setLoadedWeekStart] = useState<string>('')
  const [wellnessData, setWellnessData] = useState<Record<string, unknown> | null>(null)
  const [activitats, setActivitats] = useState<Activitat[]>([])
  const [templates, setTemplates] = useState<WeekTemplate[]>([])
  const [slotsByDay, setSlotsByDay] = useState<{ [day: number]: SlotEntry[] }>({
    0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []
  })
  const [horesPerDia, setHoresPerDia] = useState<{ [day: number]: number }>({
    0: 1.0, 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.0, 6: 1.0
  })
  const [notesSetmana, setNotesSetmana] = useState<string>('')
  const [submissionEstat, setSubmissionEstat] = useState<string>('esborrany')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Mobile Accordion state: all days open by default
  const [expandedDays, setExpandedDays] = useState<{ [key: number]: boolean }>({
    0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true
  })

  // Selected Activities from Palette (supports multi-select & drag-and-drop)
  const [selectedActivities, setSelectedActivities] = useState<Activitat[]>([])
  const [dragOverDay, setDragOverDay] = useState<number | null>(null)

  // Template Modals
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false)
  const [showManageTemplatesModal, setShowManageTemplatesModal] = useState(false)
  const [newTemplateNom, setNewTemplateNom] = useState('')
  const [selectedTemplateId, setSelectedTemplateId] = useState('')

  const showNotification = useCallback((type: 'success' | 'error', text: string) => {
    setFeedbackMsg({ type, text })
    setTimeout(() => setFeedbackMsg(null), 4000)
  }, [])

  const loadInitialData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [weeksRes, activitatsRes, templatesRes] = await Promise.allSettled([
        getOpenWeeks(),
        getActivitats(),
        getWeekTemplates()
      ])

      const weeksData = weeksRes.status === 'fulfilled' ? weeksRes.value : []
      const sortedWeeks = [...weeksData].sort((a, b) => a.week_start.localeCompare(b.week_start))
      setWeeks(sortedWeeks)

      if (activitatsRes.status === 'fulfilled') {
        const activeActivitats = activitatsRes.value.filter(a => a.activa)
        setActivitats(activeActivitats)
        if (activeActivitats.length > 0) {
          setSelectedActivities([activeActivitats[0]])
        } else {
          setSelectedActivities([])
        }
      } else {
        console.error('Error loading activities:', activitatsRes.reason)
        showNotification('error', t('calendar.loadError'))
      }

      if (templatesRes.status === 'fulfilled') {
        setTemplates(templatesRes.value)
      } else {
        setTemplates([])
      }

      setCurrentWeekStart(pickDefaultWeekStart(sortedWeeks, getMondayISO(), weekParam))
    } catch (err) {
      console.error('Error loading calendar data:', err)
      showNotification('error', t('calendar.loadError'))
    } finally {
      setIsLoading(false)
    }
  }, [weekParam, showNotification, t])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) return loadInitialData()
    })
    return () => {
      cancelled = true
    }
  }, [loadInitialData])

  useEffect(() => {
    if (!currentWeekStart) return
    let cancelled = false
    const run = async () => {
      try {
        const [sub, welRes] = await Promise.all([
          getMySubmission(currentWeekStart).catch(() => ({ notes_setmana: '', estat: 'esborrany', slots: [] })),
          api.get(`/submissions/wellness/me?week_start=${currentWeekStart}`).catch(() => null)
        ])
        if (cancelled) return

        setNotesSetmana(sub.notes_setmana || '')
        setSubmissionEstat(sub.estat || 'esborrany')

        if (welRes && welRes.data && (welRes.data.fatiga !== undefined || welRes.data.wellness_fatiga !== undefined || welRes.data.score !== undefined)) {
          setWellnessData(welRes.data)
        } else {
          setWellnessData(null)
        }

        const newSlots: { [day: number]: SlotEntry[] } = {
          0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []
        }
        const newHores: { [day: number]: number } = {
          0: 1.0, 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.0, 6: 1.0
        }

        if (sub.slots && sub.slots.length > 0) {
          sub.slots.forEach(slot => {
            if (newSlots[slot.dia]) {
              newSlots[slot.dia].push(slot)
              if (newSlots[slot.dia].length === 1 && slot.durada_hores) {
                newHores[slot.dia] = slot.durada_hores
              }
            }
          })
        }

        setSlotsByDay(newSlots)
        setHoresPerDia(newHores)
      } catch (err) {
        console.error('Error loading submission:', err)
      } finally {
        if (!cancelled) {
          setLoadedWeekStart(currentWeekStart)
        }
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [currentWeekStart])

  const currentWeek = weeks.find(w => w.week_start === currentWeekStart)
  const isWeekOpen = currentWeek ? currentWeek.estat === 'oberta' : true
  const isWeekSubmissionLoading = Boolean(currentWeekStart && loadedWeekStart !== currentWeekStart)
  const todayMonday = getMondayISO()
  const nextOpenWeek =
    weeks.find(w => w.estat === 'oberta' && w.week_start >= todayMonday) ||
    weeks.find(w => w.estat === 'oberta')

  const formatDate = (baseDateStr: string, offsetDays: number = 0) => {
    if (!baseDateStr) return ''
    const d = new Date(baseDateStr + 'T00:00:00')
    d.setDate(d.getDate() + offsetDays)
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`
  }

  const toggleDayAccordion = (dia: number) => {
    setExpandedDays(prev => ({ ...prev, [dia]: !prev[dia] }))
  }

  const handleTogglePaletteActivity = (act: Activitat) => {
    setSelectedActivities(prev => toggleSelectedActivity(prev, act))
  }

  const handleAddActivitiesToDay = (dia: number, acts?: Activitat[]) => {
    if (!isWeekOpen || isWeekSubmissionLoading) return
    const targets = acts ?? selectedActivities
    if (targets.length === 0) {
      showNotification('error', t('calendar.selectActivityFirst'))
      return
    }

    setSlotsByDay(prev => ({
      ...prev,
      [dia]: appendActivitiesToDaySlots(prev[dia] || [], dia, targets, horesPerDia[dia] || 1.0)
    }))
  }

  const handlePaletteDragStart = (e: React.DragEvent<HTMLButtonElement>, act: Activitat) => {
    if (!isWeekOpen) {
      e.preventDefault()
      return
    }
    const isSelected = selectedActivities.some(item => item.id === act.id)
    const payload = isSelected ? selectedActivities : [act]
    e.dataTransfer.effectAllowed = 'copy'
    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'multi', activities: payload }))
  }

  const handleDayDragOver = (e: React.DragEvent<HTMLDivElement>, diaIndex: number) => {
    if (!isWeekOpen) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (dragOverDay !== diaIndex) {
      setDragOverDay(diaIndex)
    }
  }

  const handleDayDragLeave = (e: React.DragEvent<HTMLDivElement>, diaIndex: number) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dragOverDay === diaIndex) {
      setDragOverDay(null)
    }
  }

  const handleDayDrop = (e: React.DragEvent<HTMLDivElement>, diaIndex: number) => {
    setDragOverDay(null)
    if (!isWeekOpen) return
    e.preventDefault()
    const raw = e.dataTransfer.getData('application/json')
    if (!raw) return
    try {
      const parsed: unknown = JSON.parse(raw)
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'type' in parsed &&
        (parsed as { type?: unknown }).type === 'multi' &&
        'activities' in parsed &&
        Array.isArray((parsed as { activities?: unknown }).activities)
      ) {
        const droppedIds = (parsed as { activities: unknown[] }).activities
          .filter((item): item is { id: string } => typeof item === 'object' && item !== null && 'id' in item && typeof (item as { id?: unknown }).id === 'string')
          .map(item => activitats.find(a => a.id === item.id))
          .filter((item): item is Activitat => Boolean(item))
        if (droppedIds.length > 0) {
          handleAddActivitiesToDay(diaIndex, droppedIds)
        }
      }
    } catch {
      // Ignore malformed drag payload
    }
  }

  const handleRemoveSlot = (dia: number, index: number) => {
    if (!isWeekOpen) return
    setSlotsByDay(prev => ({
      ...prev,
      [dia]: prev[dia].filter((_, i) => i !== index)
    }))
  }

  const handleUpdateSlotNotes = (dia: number, index: number, notes: string) => {
    if (!isWeekOpen) return
    setSlotsByDay(prev => ({
      ...prev,
      [dia]: prev[dia].map((slot, i) => i === index ? { ...slot, notes } : slot)
    }))
  }

  const handleUpdateSlotDuration = (dia: number, index: number, duradaHores: number) => {
    if (!isWeekOpen) return
    setSlotsByDay(prev => ({
      ...prev,
      [dia]: updateSlotDuration(prev[dia] || [], index, duradaHores)
    }))
  }

  const handleSetHoresDia = (dia: number, hores: number) => {
    if (!isWeekOpen) return
    setHoresPerDia(prev => ({ ...prev, [dia]: hores }))
    setSlotsByDay(prev => ({
      ...prev,
      [dia]: prev[dia].map(slot => ({ ...slot, durada_hores: hores }))
    }))
  }

  const handleCopyDayToAll = (sourceDia: number) => {
    if (!isWeekOpen) return
    const sourceSlots = slotsByDay[sourceDia]
    const sourceHores = horesPerDia[sourceDia]

    const updatedSlots = { ...slotsByDay }
    const updatedHores = { ...horesPerDia }

    for (let d = 0; d < 7; d++) {
      if (d !== sourceDia) {
        updatedHores[d] = sourceHores
        updatedSlots[d] = cloneDaySlotsForDay(sourceSlots, d, sourceHores)
      }
    }

    setSlotsByDay(updatedSlots)
    setHoresPerDia(updatedHores)
    showNotification('success', t('calendar.copiedDay', { day: daysList[sourceDia] }))
  }

  const handleSave = async (completada: boolean = false) => {
    setIsSaving(true)
    const estat = completada ? 'completada' : 'esborrany'

    const allSlots = serializeSlotsForSubmission(slotsByDay, horesPerDia)

    try {
      await saveSubmission({
        week_start: currentWeekStart,
        notes_setmana: notesSetmana,
        estat,
        slots: allSlots
      })
      setSubmissionEstat(estat)
      showNotification('success', completada ? t('calendar.submittedSuccess') : t('calendar.draftSaved'))
    } catch (err: unknown) {
      console.error('Error saving submission:', err)
      showNotification('error', getApiErrorMessage(err, t('calendar.saveError')))
    } finally {
      setIsSaving(false)
    }
  }

  const handleApplyTemplate = () => {
    if (!selectedTemplateId) return
    const tpl = templates.find(temp => temp.id === selectedTemplateId)
    if (!tpl) return

    const newSlots: { [day: number]: SlotEntry[] } = {
      0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []
    }
    const newHores: { [day: number]: number } = {
      0: 1.0, 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.0, 6: 1.0
    }

    tpl.slots.forEach(ts => {
      const act = activitats.find(a => a.id === ts.activitat_id)
      if (newSlots[ts.dia]) {
        newSlots[ts.dia].push({
          dia: ts.dia,
          ordre: ts.ordre,
          activitat_id: ts.activitat_id,
          durada_hores: ts.durada_hores,
          notes: ts.notes || '',
          activitat_nom: act?.nom || t('calendar.defaultActivity'),
          activitat_icona: act?.icona || 'ti ti-activity',
          activitat_color: act?.color || '#e3001b'
        })
        if (newSlots[ts.dia].length === 1 && ts.durada_hores) {
          newHores[ts.dia] = ts.durada_hores
        }
      }
    })

    setSlotsByDay(newSlots)
    setHoresPerDia(newHores)
    showNotification('success', t('calendar.templateApplied', { name: tpl.nom }))
    setSelectedTemplateId('')
  }

  const handleSaveTemplate = async () => {
    if (!newTemplateNom.trim()) return
    const templateSlots: WeekTemplate['slots'] = []
    Object.keys(slotsByDay).forEach(diaKey => {
      const d = parseInt(diaKey)
      slotsByDay[d].forEach((s, idx) => {
        templateSlots.push({
          dia: d,
          ordre: idx,
          activitat_id: s.activitat_id,
          durada_hores: s.durada_hores || horesPerDia[d] || 1.0,
          notes: s.notes
        })
      })
    })

    try {
      const created = await createWeekTemplate(newTemplateNom.trim(), templateSlots)
      setTemplates(prev => [...prev, created])
      setNewTemplateNom('')
      setShowSaveTemplateModal(false)
      showNotification('success', t('calendar.templateSaved'))
    } catch (err) {
      console.error('Error saving template:', err)
      showNotification('error', t('calendar.templateSaveError'))
    }
  }

  const handleDeleteTemplate = async (id: string) => {
    try {
      await deleteWeekTemplate(id)
      setTemplates(prev => prev.filter(tpl => tpl.id !== id))
      showNotification('success', t('calendar.templateDeleted'))
    } catch (err) {
      console.error('Error deleting template:', err)
      showNotification('error', t('calendar.templateDeleteError'))
    }
  }

  // Calculate total hours
  const totalHores = calculateTotalHours(slotsByDay)

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-text-muted font-medium">{t('calendar.loading')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Notification */}
      {feedbackMsg && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border animate-fade-in ${
          feedbackMsg.type === 'success' 
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 ring-2 ring-emerald-500/20' 
            : 'bg-rose-50 border-rose-300 text-rose-900 ring-2 ring-rose-500/20'
        }`}>
          {feedbackMsg.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />}
          <span className="text-sm font-bold">{feedbackMsg.text}</span>
        </div>
      )}

      {/* Wellness Reminder Banner */}
      <div className={`glass-card p-4 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
        wellnessData 
          ? 'bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-transparent border-emerald-500/30' 
          : 'bg-gradient-to-r from-amber-500/15 via-brand-500/5 to-transparent border-amber-500/40'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            wellnessData ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'
          }`}>
            {wellnessData ? <CheckCircle2 className="w-6 h-6" /> : <HeartPulse className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-sm sm:text-base text-text-primary">
                {t('calendar.wellnessBannerTitle')}
              </h4>
              <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                wellnessData ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'
              }`}>
                {wellnessData ? t('calendar.wellnessDone') : t('calendar.wellnessPending')}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {wellnessData 
                ? t('calendar.wellnessDoneDesc') 
                : t('calendar.wellnessPendingDesc')}
            </p>
          </div>
        </div>
        <Link 
          to={`/wellness?week=${currentWeekStart}`} 
          className={`text-xs sm:text-sm py-2 px-4 rounded-xl font-bold shrink-0 flex items-center gap-1.5 self-end sm:self-center transition-all shadow-sm ${
            wellnessData
              ? 'bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300'
              : 'bg-brand-500 hover:bg-brand-600 text-white'
          }`}
        >
          {wellnessData ? <Sparkles className="w-4 h-4 text-emerald-600" /> : <Sparkles className="w-4 h-4" />}
          {wellnessData ? t('calendar.wellnessEditBtn') : t('calendar.wellnessStartBtn')}
        </Link>
      </div>

      {/* Header & Week Navigation */}
      <div className="glass-card p-4 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto justify-between md:justify-start">
          <button 
            onClick={() => {
              const idx = weeks.findIndex(w => w.week_start === currentWeekStart)
              if (idx > 0) setCurrentWeekStart(weeks[idx - 1].week_start)
            }}
            disabled={weeks.findIndex(w => w.week_start === currentWeekStart) <= 0}
            className="p-2 rounded-xl bg-white/60 hover:bg-white text-text-primary border border-border-light shadow-sm disabled:opacity-40 transition-colors"
            title={t('calendar.prevWeek')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center space-y-1">
            <div className="flex items-center justify-center gap-2">
              <CalendarIcon className="w-5 h-5 text-brand-500 shrink-0" />
              {weeks.length > 0 ? (
                <select
                  value={currentWeekStart}
                  onChange={(e) => setCurrentWeekStart(e.target.value)}
                  className="text-base sm:text-xl font-bold text-text-primary bg-transparent border-b border-dashed border-border-light hover:border-brand-500 cursor-pointer focus:outline-none"
                  title={t('calendar.changeWeek')}
                >
                  {weeks.map(w => (
                    <option key={w.id} value={w.week_start} className="bg-bg-surface text-text-primary text-sm font-semibold">
                      {t('calendar.weekRangeOption', {
                        start: formatDate(w.week_start),
                        end: formatDate(w.week_start, 6),
                        status: t(`weeksManager.statusNames.${w.estat}`, { defaultValue: w.estat })
                      })}
                    </option>
                  ))}
                </select>
              ) : (
                <h2 className="text-base sm:text-xl font-bold text-text-primary">
                  {t('calendar.weekRange', { start: formatDate(currentWeekStart), end: formatDate(currentWeekStart, 6) })}
                </h2>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 mt-1">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                isWeekOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
              }`}>
                {t('calendar.weekStatusLabel', {
                  status: t(`weeksManager.statusNames.${currentWeek?.estat || 'oberta'}`, { defaultValue: currentWeek?.estat || 'oberta' })
                })}
              </span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                submissionEstat === 'completada' ? 'bg-indigo-100 text-indigo-800' : 'bg-amber-100 text-amber-800'
              }`}>
                {submissionEstat === 'completada' ? t('calendar.statusSent') : t('calendar.statusDraft')}
              </span>
              <span className="text-xs text-text-muted font-medium">
                {t('calendar.total')} <strong className="text-brand-600">{totalHores}h</strong>
              </span>
            </div>
          </div>

          <button 
            onClick={() => {
              const idx = weeks.findIndex(w => w.week_start === currentWeekStart)
              if (idx >= 0 && idx < weeks.length - 1) setCurrentWeekStart(weeks[idx + 1].week_start)
            }}
            disabled={weeks.findIndex(w => w.week_start === currentWeekStart) >= weeks.length - 1}
            className="p-2 rounded-xl bg-white/60 hover:bg-white text-text-primary border border-border-light shadow-sm disabled:opacity-40 transition-colors"
            title={t('calendar.nextWeek')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Templates Bar */}
        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap justify-end">
          {templates.length > 0 && (
            <select
              value={selectedTemplateId}
              onChange={(e) => {
                setSelectedTemplateId(e.target.value)
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/80 border border-border-light text-text-primary shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            >
              <option value="">{t('calendar.applyTemplatePlaceholder')}</option>
              {templates.map(tpl => (
                <option key={tpl.id} value={tpl.id}>{tpl.nom}</option>
              ))}
            </select>
          )}

          {selectedTemplateId && (
            <button
              onClick={handleApplyTemplate}
              className="btn-primary text-xs py-1.5 px-3"
            >
              {t('calendar.applyBtn')}
            </button>
          )}

          <button
            onClick={() => setShowSaveTemplateModal(true)}
            className="p-2 rounded-xl bg-white/60 hover:bg-white text-text-secondary hover:text-brand-600 border border-border-light shadow-sm text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t('calendar.saveTemplateTitle')}
          >
            <Bookmark className="w-4 h-4" />
            <span className="hidden sm:inline">{t('calendar.saveTemplateShort')}</span>
          </button>

          {templates.length > 0 && (
            <button
              onClick={() => setShowManageTemplatesModal(true)}
              className="p-2 rounded-xl bg-white/60 hover:bg-white text-text-secondary hover:text-text-primary border border-border-light shadow-sm text-xs font-medium flex items-center gap-1.5 transition-colors"
              title={t('calendar.manageTemplatesTitle')}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Closed Week Warning Banner */}
      {!isWeekOpen && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-xs sm:text-sm font-semibold">{t('calendar.closedWeekBanner')}</p>
          </div>
          {nextOpenWeek && nextOpenWeek.week_start !== currentWeekStart && (
            <button
              type="button"
              onClick={() => setCurrentWeekStart(nextOpenWeek.week_start)}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 self-end sm:self-center transition-colors shadow-sm"
            >
              {t('calendar.jumpToOpenWeek')} ({formatDate(nextOpenWeek.week_start)})
            </button>
          )}
        </div>
      )}

      {/* Activity Palette (Multi-Select & Drag-and-Drop) */}
      <div className="glass-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-brand-500" /> {t('calendar.paletteTitle')}
            </span>
            {selectedActivities.length > 0 && (
              <>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                  {t('calendar.selectedCount', { count: selectedActivities.length })}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedActivities([])}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted hover:text-rose-600 transition-colors"
                >
                  <X className="w-3 h-3" />
                  {t('calendar.clearSelection')}
                </button>
              </>
            )}
          </div>
          <span className="text-[11px] text-text-muted">
            {t('calendar.paletteHint')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 py-1">
          {activitats.map(act => {
            const selectedIdx = selectedActivities.findIndex(item => item.id === act.id)
            const isSelected = selectedIdx !== -1
            return (
              <button
                type="button"
                key={act.id}
                aria-pressed={isSelected}
                draggable={isWeekOpen}
                onDragStart={(e) => handlePaletteDragStart(e, act)}
                onClick={() => handleTogglePaletteActivity(act)}
                className={`flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm border ${
                  isWeekOpen ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer opacity-70'
                } ${
                  isSelected
                    ? 'border-brand-500 ring-2 ring-brand-500/30'
                    : 'border-border-light hover:border-slate-300 bg-white/70'
                }`}
                style={{
                  backgroundColor: isSelected ? `${act.color}15` : undefined,
                  color: act.color || '#1e293b'
                }}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: act.color || '#e3001b' }}
                />
                <span>{act.nom}</span>
                {isSelected && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-brand-500 text-white text-[10px] font-black leading-none">
                    {selectedActivities.length > 1 ? selectedIdx + 1 : <Check className="w-3 h-3" />}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ============================================================ */}
      {/* DESKTOP CALENDAR VIEW (>= 768px: 7 Column Grid) */}
      {/* ============================================================ */}
      <div className="hidden md:grid grid-cols-7 gap-3">
        {daysList.map((nomDia, diaIndex) => {
          const slots = slotsByDay[diaIndex] || []
          const hores = horesPerDia[diaIndex] || 1.0

          return (
            <div 
              key={diaIndex}
              onDragOver={(e) => handleDayDragOver(e, diaIndex)}
              onDragLeave={(e) => handleDayDragLeave(e, diaIndex)}
              onDrop={(e) => handleDayDrop(e, diaIndex)}
              className={`glass-card p-3 flex flex-col justify-between min-h-[380px] border transition-all group ${
                dragOverDay === diaIndex
                  ? 'border-brand-500 ring-2 ring-brand-500/30 bg-brand-50/20'
                  : 'border-border-light/60 hover:border-brand-500/40'
              }`}
            >
              {/* Day Header */}
              <div>
                <div className="flex items-center justify-between pb-2 border-b border-border-light">
                  <div>
                    <span className="font-bold text-sm text-text-primary">{nomDia.substring(0, 3)}</span>
                    <span className="text-[11px] text-text-muted ml-1.5">{formatDate(currentWeekStart, diaIndex)}</span>
                  </div>
                  <button 
                    onClick={() => handleCopyDayToAll(diaIndex)}
                    disabled={!isWeekOpen}
                    title={t('calendar.copyDayToAll', { day: nomDia })}
                    className="opacity-0 group-hover:opacity-100 p-1 text-text-muted hover:text-brand-600 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Duration selector */}
                <div className="flex items-center justify-between mt-2 mb-3 bg-bg-surface/60 px-2 py-1 rounded-lg border border-border-light text-xs">
                  <span className="text-text-muted flex items-center gap-1 font-medium">
                    <Clock className="w-3 h-3" /> {t('calendar.durationLabel')}
                  </span>
                  <select
                    value={hores}
                    onChange={(e) => handleSetHoresDia(diaIndex, parseFloat(e.target.value))}
                    disabled={!isWeekOpen}
                    className="bg-transparent font-bold text-text-primary focus:outline-none cursor-pointer"
                  >
                    {DURADES_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                {/* Slots List */}
                <div className="space-y-2">
                  {slots.map((slot, sIdx) => (
                    <div 
                      key={sIdx}
                      className="p-2 rounded-xl bg-white shadow-sm border border-border-light text-xs space-y-1 relative group/slot animate-scale-up"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span 
                          className="font-bold flex items-center gap-1.5 min-w-0 truncate"
                          style={{ color: slot.activitat_color || '#1e293b' }}
                        >
                          <span 
                            className="w-2 h-2 rounded-full shrink-0" 
                            style={{ backgroundColor: slot.activitat_color || '#e3001b' }}
                          />
                          <span className="truncate">{slot.activitat_nom || t('calendar.defaultActivity')}</span>
                        </span>
                        {isWeekOpen && (
                          <button 
                            type="button"
                            onClick={() => handleRemoveSlot(diaIndex, sIdx)}
                            className="text-text-muted hover:text-rose-600 transition-colors shrink-0"
                            title={t('calendar.removeSlot')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-text-muted shrink-0" />
                        <select
                          aria-label={t('calendar.slotDurationAria', { activity: slot.activitat_nom || t('calendar.defaultActivity') })}
                          value={slot.durada_hores ?? hores}
                          onChange={(e) => handleUpdateSlotDuration(diaIndex, sIdx, parseFloat(e.target.value))}
                          disabled={!isWeekOpen}
                          className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-bg-surface border border-border-light text-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-500/40 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {slot.durada_hores !== undefined && !DURADES_OPTIONS.some(opt => opt.value === slot.durada_hores) && (
                            <option value={slot.durada_hores}>{slot.durada_hores}h</option>
                          )}
                          {DURADES_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>

                      <AutoGrowTextarea
                        variant="compact"
                        rows={2}
                        aria-label={t('calendar.slotNotesAria', { activity: slot.activitat_nom || t('calendar.defaultActivity') })}
                        placeholder={t('calendar.slotNotesPlaceholder')}
                        value={slot.notes || ''}
                        onChange={(e) => handleUpdateSlotNotes(diaIndex, sIdx, e.target.value)}
                        disabled={!isWeekOpen}
                        className="bg-bg-surface/50 border-transparent focus:border-border-light focus:bg-white rounded outline-none transition-colors"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Button */}
              {isWeekOpen && (
                <button
                  type="button"
                  disabled={isWeekSubmissionLoading}
                  onClick={() => handleAddActivitiesToDay(diaIndex)}
                  className="mt-3 w-full py-2 border-2 border-dashed border-border-light hover:border-brand-500/50 hover:bg-brand-50/20 text-text-muted hover:text-brand-600 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 transition-all disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />{' '}
                  {selectedActivities.length > 1
                    ? t('calendar.addSelectedCount', { count: selectedActivities.length })
                    : t('calendar.addBtn')}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* ============================================================ */}
      {/* MOBILE CALENDAR VIEW (< 768px: Touch Accordion Cards) */}
      {/* ============================================================ */}
      <div className="block md:hidden space-y-3">
        {daysList.map((nomDia, diaIndex) => {
          const slots = slotsByDay[diaIndex] || []
          const hores = horesPerDia[diaIndex] || 1.0
          const isOpen = expandedDays[diaIndex]

          return (
            <div 
              key={diaIndex}
              className="glass-card overflow-hidden border border-border-light"
            >
              {/* Accordion Bar */}
              <div 
                onClick={() => toggleDayAccordion(diaIndex)}
                className="p-3.5 flex items-center justify-between cursor-pointer select-none bg-white/40 active:bg-white/80"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-sm text-text-primary">{nomDia}</span>
                  <span className="text-xs text-text-muted">{formatDate(currentWeekStart, diaIndex)}</span>
                  {slots.length > 0 && (
                    <span className="bg-brand-100 text-brand-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {t('calendar.activityCount', { count: slots.length })}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <select
                    value={hores}
                    onChange={(e) => handleSetHoresDia(diaIndex, parseFloat(e.target.value))}
                    disabled={!isWeekOpen}
                    className="text-xs font-bold px-2 py-1 rounded-lg bg-white border border-border-light text-text-primary shadow-sm"
                  >
                    {DURADES_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>

                  <button
                    onClick={() => handleCopyDayToAll(diaIndex)}
                    disabled={!isWeekOpen}
                    title={t('calendar.copyDayShort')}
                    className="p-1.5 rounded-lg bg-white border border-border-light text-text-muted hover:text-brand-600 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Accordion Content */}
              {isOpen && (
                <div className="p-3.5 pt-1 space-y-2.5 bg-bg-surface/30 border-t border-border-light/60">
                  {slots.length === 0 ? (
                    <p className="text-xs text-text-muted italic py-1">{t('calendar.emptyDay')}</p>
                  ) : (
                    slots.map((slot, sIdx) => (
                      <div 
                        key={sIdx}
                        className="p-2.5 rounded-xl bg-white shadow-sm border border-border-light flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span 
                            className="font-bold text-xs flex items-center gap-2 min-w-0 truncate"
                            style={{ color: slot.activitat_color || '#1e293b' }}
                          >
                            <span 
                              className="w-2.5 h-2.5 rounded-full shrink-0" 
                              style={{ backgroundColor: slot.activitat_color || '#e3001b' }}
                            />
                            <span className="truncate">{slot.activitat_nom}</span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              aria-label={t('calendar.slotDurationAria', { activity: slot.activitat_nom || t('calendar.defaultActivity') })}
                              value={slot.durada_hores ?? hores}
                              onChange={(e) => handleUpdateSlotDuration(diaIndex, sIdx, parseFloat(e.target.value))}
                              disabled={!isWeekOpen}
                              className="text-xs font-bold px-2 py-1 rounded-lg bg-bg-surface border border-border-light text-brand-600 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {slot.durada_hores !== undefined && !DURADES_OPTIONS.some(opt => opt.value === slot.durada_hores) && (
                                <option value={slot.durada_hores}>{slot.durada_hores}h</option>
                              )}
                              {DURADES_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                            {isWeekOpen && (
                              <button 
                                type="button"
                                onClick={() => handleRemoveSlot(diaIndex, sIdx)}
                                className="text-text-muted hover:text-rose-600 p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <AutoGrowTextarea
                          variant="mobile"
                          rows={2}
                          aria-label={t('calendar.slotNotesAria', { activity: slot.activitat_nom || t('calendar.defaultActivity') })}
                          placeholder={t('calendar.slotNotesMobilePlaceholder')}
                          value={slot.notes || ''}
                          onChange={(e) => handleUpdateSlotNotes(diaIndex, sIdx, e.target.value)}
                          disabled={!isWeekOpen}
                          className="bg-bg-surface/60 border-border-light rounded-lg focus:bg-white outline-none"
                        />
                      </div>
                    ))
                  )}

                  {isWeekOpen && (
                    <button
                      type="button"
                      disabled={isWeekSubmissionLoading}
                      onClick={() => handleAddActivitiesToDay(diaIndex)}
                      className="w-full py-2.5 bg-white border border-border-light hover:border-brand-500 rounded-xl text-xs font-bold text-brand-600 flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      {selectedActivities.length === 0
                        ? t('calendar.selectActivityShort')
                        : selectedActivities.length === 1
                          ? t('calendar.addActivity', { name: selectedActivities[0].nom })
                          : t('calendar.addMultipleActivities', { count: selectedActivities.length })}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Week Notes */}
      <div className="glass-card p-4 sm:p-6 space-y-2">
        <label htmlFor="calendar-page-calendar-week-notes-label" className="block text-sm font-bold text-text-primary">
          {t('calendar.weekNotesLabel')}
        </label>
        <textarea id="calendar-page-calendar-week-notes-label"
          rows={3}
          value={notesSetmana}
          onChange={(e) => setNotesSetmana(e.target.value)}
          disabled={!isWeekOpen}
          placeholder={t('calendar.weekNotesPlaceholder')}
          className="w-full text-sm p-3 rounded-xl bg-white/70 border border-border-light focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </div>

      {/* Action Buttons */}
      {isWeekOpen && (
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-border-light">
          <button
            onClick={() => handleSave(false)}
            disabled={isSaving}
            className="w-full sm:w-auto px-5 py-3 rounded-xl border border-border-light bg-white text-text-primary hover:bg-bg-hover text-sm font-bold shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-text-muted" /> {t('calendar.saveDraftBtn')}
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={isSaving}
            className="w-full sm:w-auto px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-black shadow-lg shadow-emerald-600/30 ring-2 ring-emerald-500/40 flex items-center justify-center gap-2.5 transition-all transform hover:-translate-y-0.5 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{submissionEstat === 'completada' ? t('calendar.updateCompletedBtn') : t('calendar.completeBtn')}</span>
          </button>
        </div>
      )}

      {/* Modal: Save Template */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 animate-scale-up">
            <h3 className="font-bold text-lg text-text-primary flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-brand-500" /> {t('calendar.saveTemplateModalTitle')}
            </h3>
            <p className="text-xs text-text-muted">
              {t('calendar.saveTemplateModalDesc')}
            </p>
            <input
              type="text"
              placeholder={t('calendar.templateNamePlaceholder')}
              value={newTemplateNom}
              onChange={(e) => setNewTemplateNom(e.target.value)}
              className="w-full text-sm p-3 rounded-xl border border-border-light focus:ring-2 focus:ring-brand-500/30 outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowSaveTemplateModal(false)}
                className="px-4 py-2 text-xs font-bold text-text-secondary hover:text-text-primary rounded-xl"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleSaveTemplate}
                disabled={!newTemplateNom.trim()}
                className="btn-primary text-xs py-2 px-4 disabled:opacity-50"
              >
                {t('calendar.saveTemplateSubmit')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manage Templates */}
      {showManageTemplatesModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 p-6 rounded-2xl max-w-md w-full shadow-2xl space-y-4 animate-scale-up">
            <h3 className="font-bold text-lg text-text-primary flex items-center gap-2">
              <Settings className="w-5 h-5 text-brand-500" /> {t('calendar.myTemplatesTitle')}
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {templates.map(tpl => (
                <div key={tpl.id} className="p-3 rounded-xl bg-bg-surface flex items-center justify-between border border-border-light">
                  <span className="text-sm font-semibold text-text-primary">{tpl.nom}</span>
                  <button
                    onClick={() => handleDeleteTemplate(tpl.id)}
                    className="text-text-muted hover:text-rose-600 p-1"
                    title={t('calendar.deleteTemplateTitle')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowManageTemplatesModal(false)}
                className="btn-primary text-xs py-2 px-4"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
