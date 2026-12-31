import React, { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Calendar, ExternalLink, HeartPulse, MessageSquareText, X } from 'lucide-react'
import type { AtletaSubmissionSummary } from '../api/entrenador'
import type { SlotEntry } from '../types'

export interface AthleteCommentItem {
  id: string
  sourceType: 'week' | 'activity' | 'wellness'
  originTitle: string
  originSubtitle?: string
  activityColor?: string
  dayIndex?: number
  text: string
}

export function getSlotCommentId(slot: SlotEntry, daySlotIndex: number): string {
  return slot.id || `slot-${slot.dia}-${slot.ordre}-${daySlotIndex}`
}

export function sortSlotsByDayAndOrder(slots: SlotEntry[] | undefined): SlotEntry[] {
  return [...(slots || [])].sort((a, b) => {
    if (a.dia !== b.dia) return a.dia - b.dia
    return (a.ordre ?? 0) - (b.ordre ?? 0)
  })
}

export function collectAthleteComments(
  athlete: AtletaSubmissionSummary,
  weekStart: string,
  daysShort: string[],
  formatDate: (dateStr: string, offsetDays?: number) => string,
  t: TFunction
): AthleteCommentItem[] {
  const items: AthleteCommentItem[] = []
  const weekRange = t('coachSubmissions.commentsOriginWeek', {
    start: formatDate(weekStart, 0),
    end: formatDate(weekStart, 6),
  })

  const weekNotes = athlete.notes_setmana?.trim()
  if (weekNotes) {
    items.push({
      id: 'week',
      sourceType: 'week',
      originTitle: weekRange,
      text: weekNotes,
    })
  }

  const sortedSlots = sortSlotsByDayAndOrder(athlete.slots)
  const dayCounts: Record<number, number> = {}
  for (const slot of sortedSlots) {
    const posInDay = dayCounts[slot.dia] ?? 0
    dayCounts[slot.dia] = posInDay + 1

    const slotNotes = slot.notes?.trim()
    if (!slotNotes) continue

    items.push({
      id: getSlotCommentId(slot, posInDay),
      sourceType: 'activity',
      originTitle: t('coachSubmissions.commentsOriginActivity', {
        hours: slot.durada_hores,
        activity: slot.activitat_nom || t('coachSubmissions.commentsDefaultActivity'),
      }),
      originSubtitle: t('coachSubmissions.commentsOriginDay', {
        day: daysShort[slot.dia] || '',
        date: formatDate(weekStart, slot.dia),
      }),
      activityColor: slot.activitat_color || '#e3001b',
      dayIndex: slot.dia,
      text: slotNotes,
    })
  }

  const wellnessNotes = athlete.wellness?.ha_respost ? athlete.wellness.notes?.trim() : ''
  if (wellnessNotes) {
    items.push({
      id: 'wellness',
      sourceType: 'wellness',
      originTitle: t('coachSubmissions.commentsOriginWellness'),
      originSubtitle: weekRange,
      text: wellnessNotes,
    })
  }

  return items
}

interface AthleteCommentsModalProps {
  isOpen: boolean
  onClose: () => void
  atletaNom: string
  weekRangeLabel: string
  comments: AthleteCommentItem[]
  highlightedCommentId?: string
  onOpenFullDetail?: () => void
}

export const AthleteCommentsModal: React.FC<AthleteCommentsModalProps> = ({
  isOpen,
  onClose,
  atletaNom,
  weekRangeLabel,
  comments,
  highlightedCommentId,
  onOpenFullDetail,
}) => {
  const { t } = useTranslation()
  const titleId = useId()

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const countLabel =
    comments.length === 1
      ? t('coachSubmissions.commentsCountOne')
      : t('coachSubmissions.commentsCountMany', { count: comments.length })

  return (
    <div
      className="fixed inset-0 z-[80] overflow-y-auto bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-start justify-between gap-3 bg-white/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shadow-2xs shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 id={titleId} className="text-base sm:text-lg font-black text-text-primary truncate">
                  {t('coachSubmissions.commentsModalTitle')} — {atletaNom}
                </h3>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border bg-amber-100 text-amber-900 border-amber-300 shrink-0">
                  {countLabel}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{weekRangeLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-primary rounded-xl hover:bg-bg-hover transition-colors shrink-0 cursor-pointer"
            title={t('common.close')}
            aria-label={t('common.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {comments.map((item) => {
            const isHighlighted = Boolean(highlightedCommentId && item.id === highlightedCommentId)

            return (
              <article
                key={item.id}
                className={`p-3.5 rounded-xl border space-y-2 transition-colors ${
                  isHighlighted
                    ? 'border-amber-400 bg-amber-50/70 ring-2 ring-amber-300/60'
                    : 'border-border-light bg-bg-surface/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.sourceType === 'activity' && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-white border border-border-light text-text-secondary">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: item.activityColor || '#e3001b' }}
                          />
                          {t('coachSubmissions.commentsTypeActivity')}
                        </span>
                        <span className="text-xs font-extrabold text-text-primary">
                          {item.originTitle}
                        </span>
                        {item.originSubtitle && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                            {item.originSubtitle}
                          </span>
                        )}
                      </>
                    )}

                    {item.sourceType === 'week' && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-indigo-50 border border-indigo-200 text-indigo-800">
                          <Calendar className="w-3 h-3 shrink-0" />
                          {t('coachSubmissions.commentsTypeWeek')}
                        </span>
                        <span className="text-xs font-extrabold text-text-primary">
                          {item.originTitle}
                        </span>
                      </>
                    )}

                    {item.sourceType === 'wellness' && (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-rose-50 border border-rose-200 text-rose-800">
                          <HeartPulse className="w-3 h-3 shrink-0" />
                          {t('coachSubmissions.commentsTypeWellness')}
                        </span>
                        <span className="text-xs font-extrabold text-text-primary">
                          {item.originTitle}
                        </span>
                        {item.originSubtitle && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                            {item.originSubtitle}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {isHighlighted && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300">
                      {t('coachSubmissions.commentsHighlightedBadge')}
                    </span>
                  )}
                </div>

                <p className="text-sm text-text-primary whitespace-pre-wrap break-words leading-relaxed">
                  {item.text}
                </p>
              </article>
            )
          })}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-between gap-2 bg-white/80">
          <div>
            {onOpenFullDetail && (
              <button
                type="button"
                onClick={onOpenFullDetail}
                className="px-3.5 py-2 text-xs font-bold rounded-xl border border-border-light bg-bg-surface hover:bg-white text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t('coachSubmissions.viewFullDetailTitle')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-primary text-xs font-bold py-2 px-5 shadow-sm cursor-pointer"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
