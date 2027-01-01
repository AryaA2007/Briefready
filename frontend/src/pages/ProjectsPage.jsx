import React, { useState } from 'react'
import { FolderOpen, Pencil, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Tile, fieldClass } from '../components/ui'
import { isDeliverable, projectName, withStatus } from '../lib/selectors'

const COLORS = ['bg-mint', 'bg-violet', 'bg-peach', 'bg-sky', 'bg-rose']
const colorFor = (id) => COLORS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length]
const when = (time) => new Date(time).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function ProjectCard({ project, current, onOpen, onRename, onRemove }) {
  const [name, setName] = useState(null)
  const title = projectName(project)
  const open = withStatus(project, 'open').length
  const items = project.items.filter(isDeliverable)
  const ready = items.filter((i) => project.readiness.some((r) => r.item_id === i.id && r.status === 'Ready')).length
  const iconButton = 'rounded-xl p-3 text-muted hover:bg-brand-100 hover:text-brand-900'

  if (name !== null) {
    return (
      <Card as="li" className="p-5">
        <form
          className="flex flex-wrap gap-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) onRename(name.trim())
            setName(null)
          }}
        >
          <input autoFocus maxLength={80} aria-label="Project name" className={`${fieldClass} flex-1 basis-56`} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="primary">Save</Button>
          <Button onClick={() => setName(null)}>Cancel</Button>
        </form>
      </Card>
    )
  }

  return (
    <Card as="li" className="flex items-center gap-2 p-5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-5 rounded-lg text-left">
        <Tile icon={FolderOpen} color={colorFor(project.id)} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="break-words text-lg font-semibold">{title}</span>
            {current && <Badge tone="purple">Open now</Badge>}
          </span>
          <span className="mt-1.5 block text-sm text-muted">
            {open} open question{open === 1 ? '' : 's'} · {ready} of {items.length} ready · {when(project.updatedAt)}
          </span>
        </span>
      </button>
      <button type="button" aria-label={`Rename ${title}`} onClick={() => setName(title)} className={iconButton}>
        <Pencil className="size-4.5" aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Delete ${title}`} onClick={onRemove} className={iconButton}>
        <Trash2 className="size-4.5" aria-hidden="true" />
      </button>
    </Card>
  )
}

export default function ProjectsPage({ projects, currentId, onOpen, onRename, onRemove, onRemoveAll }) {
  return (
    <div className="max-w-4xl pt-3">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your projects</h1>
          <p className="mt-2 text-muted">Saved only in this browser. Each one keeps its own messages and answers.</p>
        </div>
        <a href="#/new" className="inline-flex min-h-11 items-center rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-900">
          New project
        </a>
      </div>
      <ul className="space-y-4">
        {projects.map((p) => (
          <ProjectCard
            key={p.id}
            project={p}
            current={p.id === currentId}
            onOpen={() => onOpen(p.id)}
            onRename={(name) => onRename(p.id, name)}
            onRemove={() => onRemove(p)}
          />
        ))}
      </ul>
      <Button variant="quiet" className="-ml-4 mt-8" icon={Trash2} onClick={onRemoveAll}>Delete all my data</Button>
    </div>
  )
}
