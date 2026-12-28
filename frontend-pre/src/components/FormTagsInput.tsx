import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Tag, Plus, X } from 'lucide-react'

const DEFAULT_TAG_SUGGESTIONS = ['1r contacte', 'força', 'trail', 'nutrició', 'onboarding']

interface FormTagsInputProps {
  tags: string[]
  onChange: (nextTags: string[]) => void
  existingTags?: string[]
  placeholder?: string
}

export const FormTagsInput: React.FC<FormTagsInputProps> = ({
  tags,
  onChange,
  existingTags = [],
  placeholder
}) => {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const resolvedPlaceholder = placeholder ?? t('formTags.placeholder')

  const addRawTags = (raw: string) => {
    const parts = raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    if (parts.length === 0) return

    const next = [...tags]
    for (const p of parts) {
      const exists = next.some(tagItem => tagItem.toLowerCase() === p.toLowerCase())
      if (!exists) next.push(p)
    }
    onChange(next)
    setDraft('')
  }

  const removeTag = (target: string) => {
    onChange(tags.filter(tagItem => tagItem !== target))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addRawTags(draft)
    } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
      onChange(tags.slice(0, -1))
    }
  }

  const suggestions = useMemo(() => {
    const pool: string[] = []
    const seen = new Set<string>(tags.map(tagItem => tagItem.toLowerCase()))
    for (const candidate of [...existingTags, ...DEFAULT_TAG_SUGGESTIONS]) {
      const clean = candidate.trim()
      if (!clean) continue
      const low = clean.toLowerCase()
      if (seen.has(low)) continue
      seen.add(low)
      pool.push(clean)
    }
    return pool.slice(0, 12)
  }, [tags, existingTags])

  return (
    <div className="space-y-2">
      {/* Tags seleccionats + input */}
      <div className="bg-bg-surface border border-border rounded-xl p-2 focus-within:border-brand-500 transition-colors">
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {tags.map(tag => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
              >
                <Tag className="w-3 h-3 text-indigo-500" />
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="ml-0.5 text-indigo-400 hover:text-indigo-800 rounded-full p-0.5 transition-colors"
                  title={t('formTags.removeTagTitle', { tag })}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (draft.trim()) addRawTags(draft)
            }}
            placeholder={resolvedPlaceholder}
            className="flex-1 bg-transparent px-2 py-1 text-xs sm:text-sm text-text-primary placeholder-text-muted outline-none"
          />
          {draft.trim() && (
            <button
              type="button"
              onClick={() => addRawTags(draft)}
              className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>{t('formTags.addBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Suggeriments ràpids 1-clic */}
      {suggestions.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-text-muted font-semibold">{t('formTags.quickSuggestions')}</span>
          {suggestions.map(sug => (
            <button
              key={sug}
              type="button"
              onClick={() => addRawTags(sug)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-bg-hover hover:bg-indigo-50 text-text-secondary hover:text-indigo-700 border border-border hover:border-indigo-200 transition-colors"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>{sug}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
