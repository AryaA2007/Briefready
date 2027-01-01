import React, { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { analyzeReply } from '../lib/api'
import { MAX_REPLY_LENGTH } from '../lib/constants'
import { redactPII } from '../lib/privacy'
import { findTarget } from '../lib/useProjects'
import NextQuestions from '../components/NextQuestions'
import { Badge, Button, Card, Empty, Notice, Page, Panel, fieldClass } from '../components/ui'

const CHANGE = { added: ['Added', 'green'], changed: ['Changed', 'amber'], removed: ['Removed', 'red'] }

function Proposal({ status, onAccept, onReject, blocked, children }) {
  return (
    <Card as="li" className="flex flex-wrap items-center justify-between gap-5 p-6">
      <div className="min-w-0 flex-1 basis-72">{children}</div>
      {status !== 'pending' ? (
        <Badge tone={status === 'accepted' ? 'green' : 'grey'}>{status === 'accepted' ? 'Accepted' : 'Rejected'}</Badge>
      ) : blocked ? (
        <p className="max-w-60 text-sm text-amber-800">{blocked}</p>
      ) : (
        <div className="flex gap-2">
          <Button variant="primary" onClick={onAccept}>Accept</Button>
          <Button onClick={onReject}>Reject</Button>
        </div>
      )}
    </Card>
  )
}

export default function ReplyPage({ project, hidePII, reply, setReply, acceptFromReply }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { text, result } = reply

  const submit = async (e) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return setError('Paste the client’s reply first.')
    if (trimmed.length > MAX_REPLY_LENGTH) return setError(`That reply is too long. The limit is ${MAX_REPLY_LENGTH.toLocaleString()} characters.`)
    setError('')
    setLoading(true)
    try {
      setReply({ text, result: await analyzeReply(hidePII ? redactPII(trimmed) : trimmed, project) })
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }

  const mark = (ids, status) => {
    const apply = (list) => list.map((p) => (ids.includes(p.id) ? { ...p, status } : p))
    setReply({
      text,
      result: {
        ...result,
        proposed_answers: apply(result.proposed_answers),
        proposed_scope_changes: apply(result.proposed_scope_changes),
      },
    })
  }

  const accept = (answers, changes) => {
    acceptFromReply(answers, changes, result.reply_text)
    mark([...answers, ...changes].map((p) => p.id), 'accepted')
  }

  const answers = result?.proposed_answers || []
  const changes = result?.proposed_scope_changes || []
  const noTarget = (c) => c.change_type !== 'added' && !findTarget(project.items, c)
  const pendingAnswers = answers.filter((a) => a.status === 'pending')
  const pendingChanges = changes.filter((c) => c.status === 'pending' && !noTarget(c))

  return (
    <Page
      title="Client reply"
      text="Nothing changes until you accept it."
      aside={
        <>
          {project.replies?.length > 0 && (
            <Panel title="Earlier replies">
              <ul className="space-y-3">
                {project.replies.map((r, i) => (
                  <Card as="li" key={i} className="whitespace-pre-wrap break-words p-5 text-sm leading-relaxed">{r}</Card>
                ))}
              </ul>
            </Panel>
          )}
          <NextQuestions project={project} />
        </>
      }
    >
      <form onSubmit={submit}>
        <textarea
          aria-label="Client reply"
          rows={5}
          value={text}
          disabled={loading}
          onChange={(e) => setReply({ text: e.target.value, result: null })}
          placeholder="Paste the client’s reply here"
          className={`${fieldClass} p-5 leading-relaxed`}
        />
        {error && <div className="mt-3"><Notice tone="red" role="alert">{error}</Notice></div>}
        <Button type="submit" variant="primary" disabled={loading} className="mt-4">
          {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {loading ? 'Checking the reply' : 'Check reply'}
        </Button>
      </form>

      {result && (
        <div className="mt-10">
          {!result.ai_used && <Notice role="alert">{result.ai_fallback_reason}</Notice>}
          {result.ai_used && !answers.length && !changes.length && <Empty>No answers or changes found in this reply.</Empty>}

          {pendingAnswers.length + pendingChanges.length > 1 && (
            <div className="mb-4 flex justify-end">
              <Button onClick={() => accept(pendingAnswers, pendingChanges)}>
                Accept all {pendingAnswers.length + pendingChanges.length}
              </Button>
            </div>
          )}

          {answers.length > 0 && (
            <section className="mb-10">
              <h2 className="text-lg font-bold text-brand-900">Answers to your questions</h2>
              <ul className="mt-4 space-y-4">
                {answers.map((a) => (
                  <Proposal key={a.id} status={a.status} onAccept={() => accept([a], [])} onReject={() => mark([a.id], 'rejected')}>
                    <p className="text-sm text-muted">{a.question}</p>
                    <p className="mt-0.5 font-semibold">{a.answer_text}</p>
                    <p className="mt-1 text-sm italic text-muted">“{a.quote}”</p>
                  </Proposal>
                ))}
              </ul>
            </section>
          )}

          {changes.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-brand-900">Changes to the scope</h2>
              <ul className="mt-4 space-y-4">
                {changes.map((c) => (
                  <Proposal
                    key={c.id}
                    status={c.status}
                    blocked={noTarget(c) && 'This is not in the current brief, so there is nothing to update.'}
                    onAccept={() => accept([], [c])}
                    onReject={() => mark([c.id], 'rejected')}
                  >
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={CHANGE[c.change_type][1]}>{CHANGE[c.change_type][0]}</Badge>
                      <span className="font-semibold">{c.title}</span>
                    </p>
                    {c.change_type === 'changed' && (
                      <p className="mt-1.5">
                        <del className="text-muted">{c.old_value || findTarget(project.items, c)?.value}</del>
                        <span className="mx-2" aria-label="becomes">→</span>
                        {c.new_value}
                      </p>
                    )}
                    {c.tentative && <p className="mt-1 text-sm text-amber-800">The client sounds unsure, so this will be added as Unclear.</p>}
                    <p className="mt-1 text-sm italic text-muted">“{c.quote}”</p>
                  </Proposal>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Page>
  )
}
