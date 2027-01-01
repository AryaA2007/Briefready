import React from 'react'
import { ChevronsUpDown, FileText, FolderOpen, ListChecks, MessageCircleQuestion, MessageSquareReply, Plus } from 'lucide-react'
import { projectName } from '../lib/selectors'

const PAGES = [
  ['brief', 'Brief', FileText],
  ['questions', 'Questions', MessageCircleQuestion],
  ['deliverables', 'Deliver', ListChecks],
  ['reply', 'Reply', MessageSquareReply],
]

export const Mark = ({ className = 'size-10' }) => (
  <svg viewBox="0 0 32 32" className={className} role="img" aria-label="BriefReady">
    <rect width="32" height="32" rx="10" fill="#7B4BB0" />
    <path d="M9 17l5 5 9-11" stroke="white" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const railButton =
  'flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-medium text-white/65 hover:bg-white/10 hover:text-white focus-visible:outline-white'

function Rail({ route }) {
  return (
    <div className="hidden w-24 shrink-0 bg-rail lg:block">
      <div className="sticky top-0 flex h-[calc(100vh-3rem)] flex-col items-center px-2.5 pb-6 pt-8">
        <Mark />
        <nav aria-label="Project pages" className="mt-10 w-full">
          <ul className="space-y-2">
            {PAGES.map(([id, label, Icon]) => (
              <li key={id}>
                <a
                  href={`#/${id}`}
                  aria-current={route === id ? 'page' : undefined}
                  className={`${railButton} ${route === id ? 'bg-white/15 text-white' : ''}`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto w-full space-y-2">
          <a href="#/projects" aria-current={route === 'projects' ? 'page' : undefined} className={`${railButton} ${route === 'projects' ? 'bg-white/15 text-white' : ''}`}>
            <FolderOpen className="size-5" aria-hidden="true" />
            Projects
          </a>
          <a href="#/new" className={railButton} aria-label="New project">
            <Plus className="size-5" aria-hidden="true" />
            New
          </a>
        </div>
      </div>
    </div>
  )
}

function MobileBars({ route }) {
  const top = 'rounded-xl p-3 text-muted hover:bg-brand-100'
  return (
    <>
      <header className="flex items-center justify-between px-5 pt-4 lg:hidden">
        <span className="flex items-center gap-2.5 text-lg font-bold text-brand-900">
          <Mark className="size-9" />
          BriefReady
        </span>
        <span className="flex">
          <a href="#/projects" className={top} aria-label="Projects">
            <FolderOpen className="size-5" aria-hidden="true" />
          </a>
          <a href="#/new" className={top} aria-label="New project">
            <Plus className="size-5" aria-hidden="true" />
          </a>
        </span>
      </header>
      <nav aria-label="Project pages" className="fixed inset-x-0 bottom-0 z-20 bg-rail lg:hidden">
        <ul className="mx-auto flex max-w-lg gap-1 p-2">
          {PAGES.map(([id, label, Icon]) => (
            <li key={id} className="flex-1">
              <a
                href={`#/${id}`}
                aria-current={route === id ? 'page' : undefined}
                className={`${railButton} py-2 ${route === id ? 'bg-white/15 text-white' : ''}`}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}

export default function Layout({ project, route, toast, children }) {
  const framed = project && route !== 'new'
  return (
    <div className="min-h-screen lg:bg-canvas lg:p-6">
      <div className="mx-auto flex max-w-[1400px] overflow-clip lg:min-h-[calc(100vh-3rem)] lg:rounded-[2rem] lg:bg-shell lg:shadow-2xl lg:shadow-brand-900/10">
        {framed && <Rail route={route} />}
        <div className="min-w-0 flex-1">
          {framed && <MobileBars route={route} />}
          <main className={framed ? 'px-5 pb-32 pt-6 sm:px-8 lg:px-12 lg:pb-16 lg:pt-9' : ''}>
            {framed && route !== 'projects' && (
              <a
                href="#/projects"
                aria-label={`Current project: ${projectName(project)}. Switch project`}
                className="-ml-3 mb-3 inline-flex max-w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100"
              >
                <span className="truncate">{projectName(project)}</span>
                <ChevronsUpDown className="size-4 shrink-0" aria-hidden="true" />
              </a>
            )}
            {children}
          </main>
        </div>
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4 lg:bottom-10">
        {toast && <span className="rounded-xl bg-rail px-5 py-3 text-sm font-medium text-white shadow-lg">{toast}</span>}
      </div>
    </div>
  )
}
