import React, { useState } from 'react'
import QuestionCard from '../components/QuestionCard'
import { Bars, Button, Card, CopyButton, Empty, Page, Panel, Tabs } from '../components/ui'
import { questionsText } from '../lib/format'
import { withStatus } from '../lib/selectors'

export default function QuestionsPage({ project, answer, clearAnswer, copy }) {
  const [tab, setTab] = useState('Ask now')
  const [openId, setOpenId] = useState(undefined)
  const open = withStatus(project, 'open')
  const top = open.filter((d) => d.show_in_top)
  const groups = {
    'Ask now': top,
    'Ask later': open.filter((d) => !d.show_in_top),
    Answered: withStatus(project, 'answered'),
    'Not applicable': withStatus(project, 'not_applicable'),
  }
  const list = groups[tab]
  const asking = tab === 'Ask now' || tab === 'Ask later'
  // Until the user picks one, the first question is open.
  const shownId = openId === undefined || (openId && !list.some((d) => d.id === openId)) ? list[0]?.id : openId

  return (
    <Page
      title="Ask the client"
      text="The costliest gaps come first."
      actions={
        <CopyButton variant="primary" disabled={!top.length} onCopy={() => copy(questionsText(project), 'Questions')}>
          Copy questions
        </CopyButton>
      }
      aside={
        top.length > 0 && (
          <Panel title="Cost of guessing">
            <Bars
              label="Risk score out of 5 for each question to ask now"
              max={5}
              data={top.map((d, i) => ({
                name: `Q${i + 1}`,
                title: `${d.question} Risk ${d.risk.score} of 5`,
                value: d.risk.score,
                color: i === 0 ? 'bg-brand-700' : 'bg-violet',
              }))}
            />
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Risk out of 5, based on function, dependencies and rework. These are first estimates.
            </p>
          </Panel>
        )
      }
    >
      <Tabs label="Show questions" tabs={Object.entries(groups).map(([k, v]) => [k, v.length])} value={tab} onChange={(t) => { setTab(t); setOpenId(undefined) }} />

      {list.length === 0 && <Empty>{tab === 'Ask now' ? 'Every question is answered.' : 'Nothing here.'}</Empty>}
      <ul className="space-y-4">
        {list.map((d, i) =>
          asking ? (
            <QuestionCard
              key={d.id}
              number={tab === 'Ask now' ? i + 1 : null}
              decision={d}
              open={d.id === shownId}
              onToggle={() => setOpenId(d.id === shownId ? null : d.id)}
              onAnswer={(a) => {
                setOpenId(undefined)
                answer(d.id, a)
              }}
            />
          ) : (
            <Card as="li" key={d.id} className="flex items-center justify-between gap-5 p-6">
              {tab === 'Answered' ? (
                <>
                  <span>
                    <span className="block text-sm text-muted">{d.question}</span>
                    <span className="mt-1 block text-lg font-semibold">{d.answer_text}</span>
                  </span>
                  <Button onClick={() => clearAnswer(d.id)} aria-label={`Change the answer to: ${d.question}`}>Change</Button>
                </>
              ) : (
                <span className="text-muted">{d.question}</span>
              )}
            </Card>
          )
        )}
      </ul>
    </Page>
  )
}
