// components/vault/partial-key-recovery/partial-key-pair-template-section.tsx — Collapsible template summary with Edit template toggle reusing PartialKeyRecoveryGrid
'use client'

import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery/partial-key-recovery-grid'
import {
  formatBlankPositionsHeader,
  type KeyGranularity,
  type ParsedKeyTemplate,
} from '@/lib/partial-key-recovery'

export interface PartialKeyPairTemplateSectionProps {
  readonly template: string
  readonly granularity: KeyGranularity
  readonly disabled: boolean
  readonly parsed: ParsedKeyTemplate
  readonly displayLabel: string
  readonly idPrefix: string
  readonly onChangeTemplate: (nextTemplate: string) => void
}

const formatTemplateSummary = (parsed: ParsedKeyTemplate): string => {
  if (!parsed.isValid) {
    return 'Invalid template'
  }
  const posHeader = formatBlankPositionsHeader(parsed.slots)
  const posList = posHeader.replace(/^Blanks:\s*(?:pos\s*)?/, '')
  return `${parsed.knownCount} known · ${parsed.blankCount} blank: ${posList}`
}

export const PartialKeyPairTemplateSection = ({
  template,
  granularity,
  disabled,
  parsed,
  displayLabel,
  idPrefix,
  onChangeTemplate,
}: PartialKeyPairTemplateSectionProps): React.ReactElement => {
  const [expanded, setExpanded] = useState<boolean>(false)
  const gridPanelId = `${idPrefix}-grid-panel`
  const summaryText = useMemo(() => formatTemplateSummary(parsed), [parsed])

  return (
    <div className="space-y-2">
      <div
        data-template-summary={displayLabel}
        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded border border-slate-800 bg-slate-950/70 font-mono text-xs"
      >
        <div className="min-w-0 space-y-0.5">
          <p className={parsed.isValid ? 'text-slate-200 break-words' : 'text-rose-400 break-words'}>
            {summaryText}
          </p>
          {!parsed.isValid && parsed.error && !expanded && (
            <p role="alert" className="text-[10px] text-rose-400 break-words">
              {parsed.error}
            </p>
          )}
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={gridPanelId}
          aria-label={expanded ? `Hide ${displayLabel} template` : `Edit ${displayLabel} template`}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-[11px] font-medium text-sky-300 hover:bg-slate-800 cursor-pointer shrink-0"
        >
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{expanded ? 'Hide template' : 'Edit template'}</span>
        </button>
      </div>

      {expanded && (
        <div id={gridPanelId}>
          <PartialKeyRecoveryGrid
            template={template}
            granularity={granularity}
            disabled={disabled}
            error={parsed.error}
            ariaLabel={`${displayLabel} template`}
            idPrefix={idPrefix}
            compact
            onChangeTemplate={onChangeTemplate}
          />
        </div>
      )}
    </div>
  )
}
