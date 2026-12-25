// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const srcRoot = fileURLToPath(new URL('..', import.meta.url))

function listTsxFiles(dir: string): string[] {
  const result: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      result.push(...listTsxFiles(full))
    } else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) {
      result.push(full)
    }
  }
  return result.sort()
}

describe('accessibility: label associations', () => {
  it('ensures every <label> either specifies htmlFor or wraps a native form control', () => {
    const violations: string[] = []
    const labelRegex = /<label\b([^>]*)>([\s\S]*?)<\/label>/g

    for (const file of listTsxFiles(srcRoot)) {
      const content = fs.readFileSync(file, 'utf8')
      let match: RegExpExecArray | null
      while ((match = labelRegex.exec(content)) !== null) {
        const attrs = match[1]
        const body = match[2]
        if (/\bhtmlFor\s*=/.test(attrs)) continue
        if (/<(input|select|textarea)\b/.test(body)) continue
        const line = content.slice(0, match.index).split('\n').length
        const rel = path.relative(srcRoot, file)
        violations.push(`${rel}:${line}`)
      }
    }

    expect(violations).toEqual([])
  })
})
