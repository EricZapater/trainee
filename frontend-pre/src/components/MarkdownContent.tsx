import React from 'react'

function parseInlineMarkdown(text: string, keyPrefix = 'in'): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  // Patrons en línia: **bold**, *italic*, `code`, [label](url)
  const regex = /(\*\*(.+?)\*\*|\*([^*]+?)\*|`([^`]+?)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g
  let lastIdx = 0
  let match: RegExpExecArray | null
  let idx = 0

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index))
    }
    if (match[2] !== undefined) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-black text-text-primary">
          {match[2]}
        </strong>
      )
    } else if (match[3] !== undefined) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {match[3]}
        </em>
      )
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-800 font-mono text-[0.9em] border border-slate-200"
        >
          {match[4]}
        </code>
      )
    } else if (match[5] !== undefined && match[6] !== undefined) {
      nodes.push(
        <a
          key={`${keyPrefix}-a-${idx++}`}
          href={match[6]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-600 hover:underline font-bold"
        >
          {match[5]}
        </a>
      )
    }
    lastIdx = regex.lastIndex
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx))
  }
  return nodes
}

export const InlineMarkdown: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  return <span className={className}>{parseInlineMarkdown(text || '')}</span>
}

export const MarkdownBlock: React.FC<{ content: string; className?: string }> = ({ content, className = '' }) => {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n')
  const elements: React.ReactNode[] = []
  let bulletItems: string[] = []
  let numberedItems: string[] = []
  let keyIdx = 0

  const flushLists = () => {
    if (bulletItems.length > 0) {
      elements.push(
        <ul key={`ul-${keyIdx++}`} className="list-disc pl-5 space-y-1.5 my-2.5 text-text-secondary">
          {bulletItems.map((it, i) => (
            <li key={i} className="leading-relaxed">
              {parseInlineMarkdown(it, `uli-${keyIdx}-${i}`)}
            </li>
          ))}
        </ul>
      )
      bulletItems = []
    }
    if (numberedItems.length > 0) {
      elements.push(
        <ol key={`ol-${keyIdx++}`} className="list-decimal pl-5 space-y-1.5 my-2.5 text-text-secondary">
          {numberedItems.map((it, i) => (
            <li key={i} className="leading-relaxed">
              {parseInlineMarkdown(it, `oli-${keyIdx}-${i}`)}
            </li>
          ))}
        </ol>
      )
      numberedItems = []
    }
  }

  for (const raw of lines) {
    const trimmed = raw.trim()
    if (!trimmed) {
      flushLists()
      continue
    }

    if (trimmed === '---' || trimmed === '***') {
      flushLists()
      elements.push(<hr key={`hr-${keyIdx++}`} className="my-4 border-border" />)
    } else if (trimmed.startsWith('### ')) {
      flushLists()
      elements.push(
        <h3 key={`h3-${keyIdx++}`} className="text-sm sm:text-base font-black text-text-primary mt-4 mb-1.5">
          {parseInlineMarkdown(trimmed.slice(4), `h3i-${keyIdx}`)}
        </h3>
      )
    } else if (trimmed.startsWith('## ')) {
      flushLists()
      elements.push(
        <h2 key={`h2-${keyIdx++}`} className="text-base sm:text-lg font-black text-text-primary mt-5 mb-2">
          {parseInlineMarkdown(trimmed.slice(3), `h2i-${keyIdx}`)}
        </h2>
      )
    } else if (trimmed.startsWith('# ')) {
      flushLists()
      elements.push(
        <h1 key={`h1-${keyIdx++}`} className="text-lg sm:text-xl font-black text-text-primary mt-5 mb-2">
          {parseInlineMarkdown(trimmed.slice(2), `h1i-${keyIdx}`)}
        </h1>
      )
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      if (numberedItems.length > 0) flushLists()
      bulletItems.push(trimmed.slice(2))
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (bulletItems.length > 0) flushLists()
      numberedItems.push(trimmed.replace(/^\d+\.\s+/, ''))
    } else if (trimmed.startsWith('> ')) {
      flushLists()
      elements.push(
        <blockquote
          key={`bq-${keyIdx++}`}
          className="border-l-4 border-brand-500 bg-brand-50/40 px-4 py-2.5 rounded-r-xl italic text-text-secondary my-3"
        >
          {parseInlineMarkdown(trimmed.slice(2), `bqi-${keyIdx}`)}
        </blockquote>
      )
    } else {
      flushLists()
      elements.push(
        <p key={`p-${keyIdx++}`} className="text-text-secondary leading-relaxed my-2">
          {parseInlineMarkdown(trimmed, `pi-${keyIdx}`)}
        </p>
      )
    }
  }
  flushLists()

  return <div className={`text-xs sm:text-sm ${className}`}>{elements}</div>
}
