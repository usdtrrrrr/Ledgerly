// components/vault/partial-key-recovery-sample-row.tsx — Memory-only sample row showing blank chars, full address, case-insensitive target match highlights, and reduced-motion pulse
'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { diffAddressWithTarget, diffFillInChars, type RecoveryLogEvent } from '@/lib/partial-key-recovery'

export interface PartialKeyRecoverySampleRowProps {
  readonly event: RecoveryLogEvent
  readonly previousFillIn?: string
  readonly targetAddress?: string
}

export const PartialKeyRecoverySampleRow = ({
  event,
  previousFillIn,
  targetAddress,
}: PartialKeyRecoverySampleRowProps): React.ReactElement => {
  const [copied, setCopied] = useState<boolean>(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const charDiffs = useMemo(
    () => (event.fillIn ? diffFillInChars(event.fillIn, previousFillIn) : []),
    [event.fillIn, previousFillIn],
  )

  const targetDiff = useMemo(
    () => diffAddressWithTarget(event.address, targetAddress),
    [event.address, targetAddress],
  )

  const handleCopyAddress = (): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(event.address).then(
        () => {
          setCopied(true)
          if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
          copyTimerRef.current = setTimeout(() => {
            copyTimerRef.current = null
            setCopied(false)
          }, 1200)
        },
        () => {},
      )
    }
  }

  const hasStrongRun = Boolean(targetDiff && (targetDiff.prefixRunLen >= 3 || targetDiff.suffixRunLen >= 3))

  return (
    <div
      data-sample-id={event.id}
      className="py-1.5 space-y-1 text-[11px] font-mono tabular-nums"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {event.fillIn ? (
            <span
              data-sample-fillin={event.fillIn}
              aria-label={`Blank characters ${event.fillIn}`}
              className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 tracking-wider shrink-0"
            >
              {charDiffs.map((d, idx) => (
                <span
                  key={idx}
                  data-changed={d.changed ? 'true' : 'false'}
                  className={d.changed ? 'text-amber-300 font-semibold' : 'text-slate-200'}
                >
                  {d.char}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-slate-500 shrink-0">—</span>
          )}
          <span className="text-sky-300 text-[10px]">#{event.offset}</span>
          <span className="text-slate-500 text-[10px]">{event.timeText}</span>
        </div>

        {targetDiff && (
          <span
            data-match-count={targetDiff.matchCount}
            data-prefix-run={targetDiff.prefixRunLen}
            data-suffix-run={targetDiff.suffixRunLen}
            className={`px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${
              hasStrongRun
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 font-semibold motion-safe:animate-pulse motion-reduce:animate-none'
                : targetDiff.matchCount > 0
                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            {targetDiff.matchCount}/40 match
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={handleCopyAddress}
        aria-label={`Copy full address ${event.address}`}
        title={`Tap to copy ${event.address}`}
        className="w-full flex items-start gap-1.5 min-w-0 text-left text-slate-200 hover:text-sky-300 cursor-pointer"
      >
        <span data-full-address={event.address} className="break-all leading-relaxed">
          {targetDiff ? (
            <>
              <span className="text-slate-400">{targetDiff.prefix}</span>
              {targetDiff.chars.map((c, idx) => (
                <span
                  key={idx}
                  data-target-match={c.matched ? 'true' : 'false'}
                  data-strong-run={c.strongRun ? 'true' : 'false'}
                  className={
                    c.strongRun
                      ? 'bg-emerald-500/35 text-emerald-100 font-bold ring-1 ring-emerald-400/70 rounded-[2px] motion-safe:animate-pulse motion-reduce:animate-none'
                      : c.matched
                        ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                        : 'text-slate-300'
                  }
                >
                  {c.char}
                </span>
              ))}
            </>
          ) : (
            event.address
          )}
        </span>
        {copied ? (
          <Check className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <Copy className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />
        )}
      </button>
    </div>
  )
}
