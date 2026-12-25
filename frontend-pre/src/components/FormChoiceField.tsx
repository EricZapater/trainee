import React from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import type { FormQuestion } from '../api/forms'
import i18n from '../i18n'

export const ALTRES_TOKEN = '__ALTRES__'

export interface ChoiceAnswerValue {
  selected: string[]
  altresChecked: boolean
  altresText: string
}

export function serializeChoiceAnswer(tipus: 'select' | 'multiselect', val: ChoiceAnswerValue): string {
  const parts = [...val.selected.filter(s => s && s !== ALTRES_TOKEN)]
  if (val.altresChecked) {
    const clean = val.altresText.trim()
    parts.push(clean ? `Altres: ${clean}` : 'Altres:')
  }
  return tipus === 'select' ? (parts[0] || '') : parts.join(', ')
}

export function validateChoiceQuestion(q: FormQuestion, rawVal: string | undefined): string | null {
  const trimmed = (rawVal || '').trim()
  if (q.obligatori && !trimmed) {
    return i18n.t('publicForm.questionRequired', { question: q.pregunta })
  }
  if (q.permet_altres && (q.tipus === 'select' || q.tipus === 'multiselect') && trimmed) {
    const parts = q.tipus === 'multiselect' ? trimmed.split(',') : [trimmed]
    for (const p of parts) {
      const clean = p.trim()
      const low = clean.toLowerCase()
      if (
        low === 'altres' ||
        low === '__altres__' ||
        (low.startsWith('altres:') && clean.slice('altres:'.length).trim() === '')
      ) {
        return i18n.t('publicForm.otherSpecifyRequired', { question: q.pregunta })
      }
    }
  }
  return null
}

function parseRawChoice(tipus: 'select' | 'multiselect', raw: string): ChoiceAnswerValue {
  if (!raw) {
    return { selected: [], altresChecked: false, altresText: '' }
  }
  const tokens = tipus === 'multiselect' ? raw.split(',').map(s => s.trim()).filter(Boolean) : [raw.trim()]
  const selected: string[] = []
  let altresChecked = false
  let altresText = ''

  for (const tok of tokens) {
    const low = tok.toLowerCase()
    if (low === 'altres:' || low === 'altres') {
      altresChecked = true
    } else if (low.startsWith('altres:')) {
      altresChecked = true
      altresText = tok.slice('altres:'.length).trim()
    } else {
      selected.push(tok)
    }
  }
  return { selected, altresChecked, altresText }
}

interface FormChoiceFieldProps {
  question: FormQuestion
  value: string
  onChange: (serialized: string) => void
  accent?: 'brand' | 'indigo'
}

export const FormChoiceField: React.FC<FormChoiceFieldProps> = ({
  question,
  value,
  onChange,
  accent = 'brand'
}) => {
  const { t } = useTranslation()
  const opts = question.opcions
    ? question.opcions.split(',').map(s => s.trim()).filter(Boolean)
    : []

  const parsed = parseRawChoice(question.tipus === 'multiselect' ? 'multiselect' : 'select', value || '')
  const activeBorder = accent === 'indigo' ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-brand-500 bg-brand-50 text-brand-900'
  const activeCheck = accent === 'indigo' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-brand-500 border-brand-500 text-white'
  const focusBorder = accent === 'indigo' ? 'focus:border-indigo-500' : 'focus:border-brand-500'

  if (question.tipus === 'select') {
    const selectVal = parsed.altresChecked ? ALTRES_TOKEN : (parsed.selected[0] || '')
    return (
      <div className="space-y-2">
        <select
          required={question.obligatori}
          value={selectVal}
          onChange={e => {
            const next = e.target.value
            if (next === ALTRES_TOKEN) {
              onChange(serializeChoiceAnswer('select', { selected: [], altresChecked: true, altresText: parsed.altresText }))
            } else {
              onChange(next)
            }
          }}
          className={`w-full bg-bg-surface border border-border rounded-xl px-4 py-2.5 text-text-primary focus:outline-none ${focusBorder} text-sm font-semibold`}
        >
          <option value="">{t('publicForm.selectOption')}</option>
          {opts.map((opt, i) => (
            <option key={i} value={opt}>
              {opt}
            </option>
          ))}
          {question.permet_altres && (
            <option value={ALTRES_TOKEN}>{t('publicForm.otherSpecify')}</option>
          )}
        </select>

        {question.permet_altres && parsed.altresChecked && (
          <input
            type="text"
            required
            value={parsed.altresText}
            onChange={e =>
              onChange(serializeChoiceAnswer('select', { selected: [], altresChecked: true, altresText: e.target.value }))
            }
            placeholder={t('publicForm.otherPlaceholder')}
            className={`w-full bg-white border border-amber-300 rounded-xl px-3.5 py-2 text-sm text-text-primary placeholder-text-muted focus:outline-none ${focusBorder}`}
          />
        )}
      </div>
    )
  }

  // multiselect
  const toggleOpt = (opt: string) => {
    const exists = parsed.selected.includes(opt)
    const nextSelected = exists
      ? parsed.selected.filter(x => x !== opt)
      : [...parsed.selected, opt]
    onChange(serializeChoiceAnswer('multiselect', { ...parsed, selected: nextSelected }))
  }

  const toggleAltres = () => {
    const nextChecked = !parsed.altresChecked
    onChange(
      serializeChoiceAnswer('multiselect', {
        ...parsed,
        altresChecked: nextChecked,
        altresText: nextChecked ? parsed.altresText : ''
      })
    )
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {opts.map((opt, i) => {
          const checked = parsed.selected.includes(opt)
          return (
            <button
              key={i}
              type="button"
              onClick={() => toggleOpt(opt)}
              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2.5 transition ${
                checked ? activeBorder : 'bg-bg-surface border-border text-text-secondary hover:bg-bg-hover'
              }`}
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                  checked ? activeCheck : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" />
              </span>
              <span className="leading-snug">{opt}</span>
            </button>
          )
        })}

        {question.permet_altres && (
          <button
            type="button"
            onClick={toggleAltres}
            className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2.5 transition ${
              parsed.altresChecked ? 'border-amber-400 bg-amber-50 text-amber-900' : 'bg-bg-surface border-border text-text-secondary hover:bg-bg-hover'
            }`}
          >
            <span
              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                parsed.altresChecked ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-slate-300 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
            </span>
            <span>{t('publicForm.otherSpecify')}</span>
          </button>
        )}
      </div>

      {question.permet_altres && parsed.altresChecked && (
        <input
          type="text"
          required
          value={parsed.altresText}
          onChange={e =>
            onChange(serializeChoiceAnswer('multiselect', { ...parsed, altresText: e.target.value }))
          }
          placeholder={t('publicForm.otherMultiselectPlaceholder')}
          className={`w-full bg-white border border-amber-300 rounded-xl px-3.5 py-2 text-sm text-text-primary placeholder-text-muted focus:outline-none ${focusBorder}`}
        />
      )}
    </div>
  )
}
