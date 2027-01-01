import React, { useEffect, useRef } from 'react'

// Splits the message into plain and highlighted pieces, one per verified quote.
function toSegments(text, items) {
  const spans = items.flatMap((item) =>
    [item.span, item.secondary_span].filter(Boolean).map((span) => ({ ...span, item }))
  )
  const points = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b)
  return points.slice(0, -1).map((start, i) => {
    const end = points[i + 1]
    const owners = spans
      .filter((s) => s.start <= start && s.end >= end)
      .sort((a, b) => a.end - a.start - (b.end - b.start))
      .map((s) => s.item)
    return { start, text: text.slice(start, end), owners }
  })
}

export default function SourceText({ text, items, activeId, onSelect }) {
  const activeRef = useRef(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeId])

  let activeSeen = false
  return (
    <p className="whitespace-pre-wrap break-words leading-loose">
      {toSegments(text, items).map(({ start, text: piece, owners }) => {
        if (!owners.length) return <span key={start}>{piece}</span>
        const active = owners.some((o) => o.id === activeId)
        const confirmed = owners[0].label === 'Confirmed'
        const first = active && !activeSeen
        if (first) activeSeen = true
        return (
          <mark
            key={start}
            ref={first ? activeRef : undefined}
            onClick={() => onSelect(owners[0].id)}
            className={`cursor-pointer rounded px-1 py-0.5 ${
              active ? 'bg-brand-700 text-white' : confirmed ? 'bg-mint text-ink' : 'bg-peach text-ink'
            }`}
          >
            {piece}
          </mark>
        )
      })}
    </p>
  )
}
