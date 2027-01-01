import React, { useState } from 'react'
import { ChevronDown, CircleCheck, CircleDashed, CircleX, Trash2 } from 'lucide-react'
import { Badge, Bars, Button, Card, CopyButton, Empty, Page, Panel, Tile, fieldClass } from '../components/ui'
import NextQuestions from '../components/NextQuestions'
import { checklistText, doneText } from '../lib/format'
import { isDeliverable } from '../lib/selectors'

function Criteria({ itemId, criteria, setCriteria }) {
  const [text, setText] = useState('')
  const patch = (id, change) => setCriteria((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)))

  return (
    <div className="mt-6 border-t border-line pt-6">
      <h3 className="font-semibold">Done when</h3>
      <p className="text-sm text-muted">Tick a line once the client agrees to it.</p>
      <ul className="mt-2 space-y-1">
        {criteria.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={c.confirmed}
              aria-label={`Client agreed: ${c.text}`}
              onChange={(e) => patch(c.id, { confirmed: e.target.checked })}
              className="size-5 shrink-0 accent-green-700"
            />
            <input
              aria-label="Edit criterion"
              value={c.text}
              // Agreement covers the exact wording, so an edit needs a new yes.
              onChange={(e) => patch(c.id, { text: e.target.value, confirmed: false })}
              className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-2 hover:border-line"
            />
            <Badge>{c.confirmed ? 'Agreed' : 'Suggested'}</Badge>
            <button
              type="button"
              aria-label={`Delete: ${c.text}`}
              onClick={() => setCriteria((all) => all.filter((x) => x.id !== c.id))}
              className="rounded-lg p-2.5 text-muted hover:bg-red-50 hover:text-red-800"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          const criterion = { id: `dod-u-${Date.now()}`, deliverable_id: itemId, text: text.trim(), confirmed: false, source: 'user' }
          setCriteria((all) => [...all, criterion])
          setText('')
        }}
      >
        <input aria-label="New criterion" placeholder="Add something you can test" className={fieldClass} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit">Add</Button>
      </form>
    </div>
  )
}

const STATUS = {
  Ready: [CircleCheck, 'bg-mint'],
  Partial: [CircleDashed, 'bg-peach'],
  Blocked: [CircleX, 'bg-rose'],
}

export default function DeliverablesPage({ project, setCriteria, copy }) {
  const [openId, setOpenId] = useState(null)
  const items = project.items.filter(isDeliverable)
  const readiness = (item) => project.readiness.find((r) => r.item_id === item.id)
  const count = (status) => items.filter((i) => readiness(i)?.status === status).length

  return (
    <Page
      title="Deliverables"
      text="What you can start, and when it is finished."
      actions={
        items.length > 0 && (
          <>
            <CopyButton variant="primary" onCopy={() => copy(checklistText(project), 'Checklist')}>Copy checklist</CopyButton>
            <CopyButton onCopy={() => copy(doneText(project), 'Definition of done')}>Copy “done when”</CopyButton>
          </>
        )
      }
      aside={
        <>
          <Panel title="Readiness">
            <Bars
              label="Number of deliverables by readiness"
              max={items.length}
              data={Object.keys(STATUS).map((name) => ({ name, value: count(name), color: STATUS[name][1] }))}
            />
          </Panel>
          <NextQuestions project={project} />
        </>
      }
    >
      {items.length === 0 && <Empty>No deliverables are confirmed yet. Confirm one in the brief first.</Empty>}
      <ul className="space-y-4">
        {items.map((item) => {
          const ready = readiness(item)
          const [icon, color] = STATUS[ready?.status] || STATUS.Partial
          const criteria = project.dod_criteria.filter((c) => c.deliverable_id === item.id)
          const agreed = criteria.filter((c) => c.confirmed).length
          const open = item.id === openId
          const more = (ready?.reasons.length || 0) - 1
          return (
            <Card as="li" key={item.id}>
              <h2>
                <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : item.id)} className="flex w-full items-center gap-5 rounded-2xl p-5 text-left">
                  <Tile icon={icon} color={color} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold">{item.title}</span>
                    <span className="mt-1 block text-sm text-muted">{agreed} of {criteria.length} “done” points agreed</span>
                  </span>
                  {ready && <Badge>{ready.status}</Badge>}
                  <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              </h2>
              {open && (
                <div className="px-6 pb-6">
                  {ready && (
                    <p>
                      {ready.reasons[0]}{' '}
                      {more > 0 && (
                        <a href="#/questions" className="rounded font-semibold text-brand-700 hover:underline">
                          and {more} more
                        </a>
                      )}
                    </p>
                  )}
                  <Criteria itemId={item.id} criteria={criteria} setCriteria={setCriteria} />
                </div>
              )}
            </Card>
          )
        })}
      </ul>
    </Page>
  )
}
