import { isDeliverable, withStatus } from './selectors'

const section = (title, lines, empty) => [title, ...(lines.length ? lines : [empty]), '']
const proof = (i) =>
  i.confirmed_by_user ? ' [confirmed by user]' : i.quote ? ` [client: "${i.quote}"]` : ''

export function briefText(project) {
  const confirmed = project.items.filter((i) => i.label === 'Confirmed' && !i.excluded)
  const excluded = project.items.filter((i) => i.excluded)
  const unclear = project.items.filter((i) => i.label !== 'Confirmed')
  const agreedDone = project.dod_criteria.filter((c) => c.confirmed)
  return [
    'PROJECT BRIEF',
    '',
    ...section('CONFIRMED', confirmed.map((i) => `- ${i.title}: ${i.value}${proof(i)}`), '- To be confirmed'),
    ...section(
      'DECIDED',
      withStatus(project, 'answered').map((d) => `- ${d.question} ${d.answer_text}`),
      '- Nothing decided yet'
    ),
    ...section(
      'NOT INCLUDED',
      excluded.map((i) => `- ${i.title}${proof(i)}`),
      '- Nothing ruled out'
    ),
    ...section(
      'TO BE CONFIRMED',
      [
        ...unclear.map((i) => `- ${i.title}: To be confirmed${i.quote ? ` (client wrote "${i.quote}")` : ''}`),
        ...withStatus(project, 'open').map((d) => `- ${d.question}`),
      ],
      '- Nothing open'
    ),
    ...section('DONE WHEN (agreed with client)', agreedDone.map((c) => `- ${c.text}`), '- To be confirmed'),
  ]
    .join('\n')
    .trim()
}

export function checklistText(project) {
  const items = project.items.filter(isDeliverable)
  return ['DELIVERABLES CHECKLIST', '', ...(items.length ? items.map((i) => `[ ] ${i.title}`) : ['To be confirmed'])].join('\n')
}

export function questionsText(project) {
  const open = withStatus(project, 'open')
  const top = open.filter((d) => d.show_in_top)
  if (!top.length) return 'No open questions.'
  return ['Hi! Before I start, could you help me with these?', '', ...top.map((d, i) => `${i + 1}. ${d.question}`)].join('\n')
}

export function doneText(project) {
  const blocks = project.items.filter(isDeliverable).flatMap((item) => {
    const list = project.dod_criteria.filter((c) => c.deliverable_id === item.id)
    return [
      item.title.toUpperCase(),
      ...list.filter((c) => c.confirmed).map((c) => `[agreed] ${c.text}`),
      ...list.filter((c) => !c.confirmed).map((c) => `[suggested, not agreed] ${c.text}`),
      '',
    ]
  })
  return ['DEFINITION OF DONE', '', ...(blocks.length ? blocks : ['To be confirmed'])].join('\n').trim()
}
