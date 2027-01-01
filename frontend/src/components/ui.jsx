import React from 'react'
import { AlertTriangle, Ban, CheckCircle2, CircleHelp, Copy, XCircle } from 'lucide-react'

const TONES = {
  green: 'bg-green-50 text-green-800',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-800',
  grey: 'bg-slate-100 text-slate-700',
  purple: 'bg-brand-100 text-brand-900',
}

const STATUS = {
  Confirmed: ['green', CheckCircle2],
  'Confirmed by user': ['green', CheckCircle2],
  Ready: ['green', CheckCircle2],
  Agreed: ['green', CheckCircle2],
  Unclear: ['amber', AlertTriangle],
  Partial: ['amber', AlertTriangle],
  Suggested: ['amber', AlertTriangle],
  High: ['amber', AlertTriangle],
  Missing: ['red', CircleHelp],
  Blocked: ['red', XCircle],
  Critical: ['red', XCircle],
  Excluded: ['grey', Ban],
}

export function Badge({ children, tone }) {
  const [preset, Icon] = STATUS[children] || ['grey', null]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone || preset]}`}>
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {children}
    </span>
  )
}

const BUTTONS = {
  primary: 'bg-brand-700 text-white hover:bg-brand-900',
  secondary: 'border border-line bg-white text-brand-900 hover:border-brand-700 hover:bg-brand-50',
  quiet: 'text-brand-700 hover:bg-brand-100',
}

export function Button({ variant = 'secondary', icon: Icon, className = '', children, ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60 ${BUTTONS[variant]} ${className}`}
      {...props}
    >
      {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
      {children}
    </button>
  )
}

export const CopyButton = ({ onCopy, children, ...props }) => (
  <Button icon={Copy} onClick={onCopy} {...props}>
    {children}
  </Button>
)

// Every page shares one frame: title, main column and a quiet side panel.
export function Page({ title, text, actions, aside, children }) {
  return (
    <div className="grid items-start gap-12 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-14">
      <div className="min-w-0">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-ink">{title}</h1>
            <p className="mt-2 text-muted">{text}</p>
          </div>
          {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
        </div>
        {children}
      </div>
      <aside className="space-y-10 xl:sticky xl:top-12">{aside}</aside>
    </div>
  )
}

export const Panel = ({ title, link, children }) => (
  <section>
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-lg font-bold">{title}</h2>
      {link}
    </div>
    {children}
  </section>
)

export const Card = ({ as: Tag = 'div', className = '', ...props }) => (
  <Tag className={`rounded-2xl bg-white shadow-[0_6px_24px_rgba(59,30,84,0.06)] ${className}`} {...props} />
)

export const Tile = ({ icon: Icon, color }) => (
  <span className={`hidden size-14 shrink-0 items-center justify-center rounded-xl sm:flex ${color}`}>
    <Icon className="size-6 text-rail" aria-hidden="true" />
  </span>
)

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="-mx-1 mb-6 flex gap-6 overflow-x-auto px-1 pb-1">
      {tabs.map(([name, count]) => {
        const active = name === value
        return (
          <button
            key={name}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(name)}
            className={`shrink-0 border-b-2 py-2 ${active ? 'border-brand-700 font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {name} <span className="text-sm text-muted">{count}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Bars({ data, max, label }) {
  return (
    <Card className="p-5">
      <ul aria-label={label} className="flex h-44 items-end gap-3">
        {data.map(({ name, value, title, color = 'bg-brand-100' }) => (
          <li key={title || name} title={title} className="flex h-full flex-1 flex-col items-center justify-end gap-2 text-center">
            <span className="text-sm font-semibold">{value}</span>
            <span className={`w-full rounded-lg ${color}`} style={{ height: `${Math.max(4, (value / (max || 1)) * 100)}px` }} />
            <span className="text-xs text-muted">{name}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function Notice({ tone = 'amber', role, children }) {
  return (
    <div role={role} className={`flex items-start gap-2.5 rounded-xl px-5 py-4 text-sm ${TONES[tone]}`}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

export const Empty = ({ children }) => (
  <p className="rounded-2xl bg-white px-6 py-14 text-center text-muted">{children}</p>
)

export const fieldClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-base text-ink placeholder:text-slate-500 focus:border-brand-700'
