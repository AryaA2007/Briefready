import React, { useState } from 'react'
import { CheckCheck, MessageCircleQuestion } from 'lucide-react'
import BriefItem from '../components/BriefItem'
import NextQuestions from '../components/NextQuestions'
import SourceText from '../components/SourceText'
import { Badge, Card, CopyButton, Empty, Notice, Page, Panel, Tabs, Tile } from '../components/ui'
import { briefText } from '../lib/format'
import { withStatus } from '../lib/selectors'

function DecisionRow({ decision }) {
  const answered = decision.status === 'answered'
  return (
    <Card as="li" className="flex items-center gap-5 p-5">
      <Tile icon={answered ? CheckCheck : MessageCircleQuestion} color={answered ? 'bg-mint' : 'bg-rose'} />
      <div className="min-w-0 flex-1">
        <p className={answered ? 'text-sm text-muted' : 'font-semibold'}>{decision.question}</p>
        <p className={answered ? 'mt-1 text-lg font-semibold' : 'mt-1 text-sm text-muted'}>
          {answered ? decision.answer_text : 'To be confirmed'}
        </p>
        {answered && (
          <p className="mt-1 text-sm text-muted">{decision.answer_quote ? `“${decision.answer_quote}”` : 'Recorded by you'}</p>
        )}
      </div>
      {!answered && (
        <a href="#/questions" className="shrink-0 rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
          Answer<span className="sr-only"> {decision.question}</span>
        </a>
      )}
    </Card>
  )
}

export default function BriefPage({ project, saveItem, copy }) {
  const [activeId, setActiveId] = useState(null)
  const [tab, setTab] = useState('Confirmed')
  const confirmed = project.items.filter((i) => i.label === 'Confirmed' && !i.excluded)
  const answered = withStatus(project, 'answered')
  const unclear = project.items.filter((i) => i.label !== 'Confirmed')
  const open = withStatus(project, 'open')
  const excluded = project.items.filter((i) => i.excluded)

  const groups = {
    Confirmed: [...confirmed, ...answered],
    Unclear: unclear,
    Missing: open,
    'Not included': excluded,
  }

  // Selecting words in the message opens the tab that holds the point.
  const selectFromSource = (id) => {
    const item = project.items.find((i) => i.id === id)
    setTab(item.excluded ? 'Not included' : item.label === 'Confirmed' ? 'Confirmed' : 'Unclear')
    setActiveId(id)
  }

  // Beside the brief on wide screens, above it on smaller ones.
  const original = (
    <Panel title="Original request">
      <Card className="max-h-96 overflow-y-auto p-6">
        <SourceText text={project.source_text} items={project.items} activeId={activeId} onSelect={selectFromSource} />
        <div className="mt-5 flex flex-wrap gap-2">
          <Badge>Confirmed</Badge>
          <Badge>Unclear</Badge>
        </div>
      </Card>
    </Panel>
  )

  return (
    <Page
      title="Project brief"
      text="Select a point to see the client’s own words."
      actions={<CopyButton variant="primary" onCopy={() => copy(briefText(project), 'Brief')}>Copy brief</CopyButton>}
      aside={
        <>
          <div className="hidden xl:block">{original}</div>
          <NextQuestions project={project} />
        </>
      }
    >
      <div className="mb-6 space-y-3 empty:hidden">
        {!project.ai_used && (
          <Notice role="alert">{project.ai_fallback_reason || 'AI analysis was unavailable.'} Nothing was confirmed automatically.</Notice>
        )}
        {project.blocked_items_count > 0 && (
          <Notice tone="purple">
            {project.blocked_items_count === 1
              ? '1 AI suggestion had no matching quote, so we left it out.'
              : `${project.blocked_items_count} AI suggestions had no matching quote, so we left them out.`}
          </Notice>
        )}
      </div>

      <div className="mb-10 xl:hidden">{original}</div>

      <Tabs label="Show points that are" tabs={Object.entries(groups).map(([k, v]) => [k, v.length])} value={tab} onChange={setTab} />

      {groups[tab].length === 0 ? (
        <Empty>Nothing here.</Empty>
      ) : (
        <ul className="space-y-4">
          {groups[tab].map((x) =>
            x.question ? (
              <DecisionRow key={x.id} decision={x} />
            ) : (
              <BriefItem
                key={x.id}
                item={x}
                active={x.id === activeId}
                onSelect={() => setActiveId(x.id === activeId ? null : x.id)}
                onSave={(draft) => saveItem(x.id, draft)}
              />
            )
          )}
        </ul>
      )}
    </Page>
  )
}
