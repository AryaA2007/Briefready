import React, { useState } from 'react'
import { ChevronDown, Columns3, Info } from 'lucide-react'
import { Badge, Button, Card, fieldClass } from './ui'

const pretty = (id) => id.replace(/_/g, ' ')

function Compare({ options, onChoose }) {
  return (
    <div className="mt-4">
      <p className="mb-3 text-sm font-medium text-amber-800">Possible interpretations, not agreed</p>
      <div className={`grid gap-3 ${options.length > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {options.map((o) => (
          <div key={o.id} className="flex flex-col rounded-xl border border-line p-4">
            <h3 className="font-semibold">{o.label}</h3>
            <p className="mt-1 text-sm text-muted">{o.description}</p>
            <dl className="mt-3 flex-1 space-y-2 text-sm">
              <div>
                <dt className="font-medium">Effort</dt>
                <dd className="text-muted">{o.complexity}</dd>
              </div>
              <div>
                <dt className="font-medium">You would build</dt>
                <dd className="text-muted">{o.affected_components.join(', ')}</dd>
              </div>
              {o.add_decisions.length > 0 && (
                <div>
                  <dt className="font-medium">Then ask about</dt>
                  <dd className="text-muted">{o.add_decisions.map(pretty).join(', ')}</dd>
                </div>
              )}
              {o.skip_decisions.length > 0 && (
                <div>
                  <dt className="font-medium">No need to ask about</dt>
                  <dd className="text-muted">{o.skip_decisions.map(pretty).join(', ')}</dd>
                </div>
              )}
            </dl>
            <Button className="mt-4" onClick={() => onChoose(o)}>Client chose this</Button>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function QuestionCard({ decision, number, open, onToggle, onAnswer }) {
  const [panel, setPanel] = useState(null)
  const [other, setOther] = useState('')
  const { risk, options } = decision
  const toggle = (name) => setPanel(panel === name ? null : name)
  const choose = (o) => onAnswer({ optionId: o.id, text: o.label })

  return (
    <Card as="li">
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-5 rounded-2xl p-6 text-left">
          {number && <span className="text-xl font-bold text-brand-700">{number}</span>}
          <span className="flex-1 text-lg font-semibold">{decision.question}</span>
          <Badge>{risk.priority}</Badge>
          <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div className="px-6 pb-6">
      {panel !== 'compare' && (
        <div className="flex flex-wrap gap-2.5">
          {options.map((o) => (
            <Button key={o.id} onClick={() => choose(o)}>{o.label}</Button>
          ))}
        </div>
      )}

      <div className="-ml-4 mt-3 flex flex-wrap">
        <Button variant="quiet" icon={Info} aria-expanded={panel === 'why'} onClick={() => toggle('why')}>
          Why ask?
        </Button>
        {options.length > 1 && (
          <Button variant="quiet" icon={Columns3} aria-expanded={panel === 'compare'} onClick={() => toggle('compare')}>
            {panel === 'compare' ? 'Close comparison' : 'Compare options'}
          </Button>
        )}
        <Button variant="quiet" aria-expanded={panel === 'other'} onClick={() => toggle('other')}>
          Other answer
        </Button>
      </div>

      {panel === 'why' && (
        <div className="mt-2 rounded-xl bg-brand-50 p-5 text-sm leading-relaxed">
          <p>{decision.reason}</p>
          <p className="mt-2 font-medium">
            Risk {risk.score} of 5 = 0.4 × {risk.F} function + 0.3 × {risk.D} dependencies + 0.3 × {risk.W} rework
          </p>
          <p className="mt-1 text-muted">
            {risk.blocks_start && 'Work cannot start without this. '}
            {risk.blocks_launch && 'The project cannot launch without this. '}
            These weights are our first estimates.
          </p>
        </div>
      )}
      {panel === 'compare' && <Compare options={options} onChoose={choose} />}
      {panel === 'other' && (
        <form
          className="mt-2 flex max-w-xl gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (other.trim()) onAnswer({ text: other.trim() })
          }}
        >
          <input
            autoFocus
            aria-label="The client's answer"
            placeholder="Type what the client said"
            className={fieldClass}
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
          <Button type="submit" variant="primary">Save</Button>
        </form>
      )}
        </div>
      )}
    </Card>
  )
}
