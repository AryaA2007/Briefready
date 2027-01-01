import React from 'react'
import { withStatus } from '../lib/selectors'
import { Panel } from './ui'

// The next three things to ask, with the most costly one highlighted.
export default function NextQuestions({ project }) {
  const open = withStatus(project, 'open')
  return (
    <Panel
      title="Ask next"
      link={open.length > 0 && <a href="#/questions" className="rounded text-sm font-medium text-brand-700 hover:underline">See all {open.length}</a>}
    >
      {open.length === 0 ? (
        <p className="text-muted">Nothing left to ask.</p>
      ) : (
        <ol className="space-y-2">
          {open.filter((d) => d.show_in_top).slice(0, 3).map((d, i) => (
            <li key={d.id}>
              <a
                href="#/questions"
                className={`flex items-center gap-4 rounded-2xl px-5 py-4 ${i === 0 ? 'bg-rail text-white' : 'hover:bg-white'}`}
              >
                <span className="text-lg font-bold">{i + 1}</span>
                <span className="text-sm leading-relaxed">{d.question}</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
