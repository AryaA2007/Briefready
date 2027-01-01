import React, { useState } from 'react'
import { CalendarDays, FileText, Layers, Palette, Pencil, ShieldCheck, UserRound } from 'lucide-react'
import { sourceLabel } from '../lib/selectors'
import { Badge, Button, Card, Tile, fieldClass } from './ui'

const TILES = {
  deliverable: [FileText, 'bg-mint'],
  feature: [Layers, 'bg-violet'],
  style: [Palette, 'bg-peach'],
  date: [CalendarDays, 'bg-sky'],
  responsibility: [UserRound, 'bg-sky'],
  constraint: [ShieldCheck, 'bg-rose'],
  exclusion: [ShieldCheck, 'bg-rose'],
}

export default function BriefItem({ item, active, onSelect, onSave }) {
  const [draft, setDraft] = useState(null)
  const status = item.excluded ? 'Excluded' : item.label
  const [icon, color] = TILES[item.category] || TILES.feature

  if (draft) {
    const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value })
    return (
      <Card as="li" className="p-6">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onSave({ ...draft, title: draft.title.trim() || item.title, value: draft.value.trim() })
            setDraft(null)
          }}
        >
          <label className="block text-sm font-medium">
            Title
            <input autoFocus className={`${fieldClass} mt-1.5`} value={draft.title} onChange={set('title')} />
          </label>
          <label className="block text-sm font-medium">
            Details
            <textarea rows={2} className={`${fieldClass} mt-1.5`} value={draft.value} onChange={set('value')} />
          </label>
          <label className="block text-sm font-medium">
            Status
            <select className={`${fieldClass} mt-1.5`} value={draft.status} onChange={set('status')}>
              <option>Confirmed</option>
              <option>Unclear</option>
              <option>Missing</option>
              <option>Excluded</option>
            </select>
          </label>
          <div className="flex gap-2.5">
            <Button type="submit" variant="primary">Save</Button>
            <Button onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </form>
      </Card>
    )
  }

  return (
    <Card as="li" className={`flex items-center gap-5 p-5 ${active ? 'ring-2 ring-brand-700' : ''}`}>
      <Tile icon={icon} color={color} />
      <button type="button" onClick={onSelect} aria-pressed={active} className="min-w-0 flex-1 rounded-lg text-left">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="text-lg font-semibold">{item.title}</span>
          <Badge>{item.confirmed_by_user && !item.excluded ? 'Confirmed by user' : status}</Badge>
        </span>
        {active && item.value && item.value !== item.title && <span className="mt-2 block">{item.value}</span>}
        {item.quote && (
          <span className="mt-1.5 block text-sm text-muted">
            “{item.quote}”{item.secondary_quote && <> and “{item.secondary_quote}”</>}
            {item.source_kind !== 'original' && ` · ${sourceLabel(item.source_kind)}`}
          </span>
        )}
        {item.review_reason && <span className="mt-1.5 block text-sm text-amber-800">{item.review_reason}</span>}
      </button>
      <button
        type="button"
        aria-label={`Edit ${item.title}`}
        onClick={() => setDraft({ title: item.title, value: item.value, status })}
        className="rounded-xl p-3 text-muted hover:bg-brand-100 hover:text-brand-900"
      >
        <Pencil className="size-4.5" aria-hidden="true" />
      </button>
    </Card>
  )
}
