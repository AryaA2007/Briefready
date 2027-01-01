async function post(path, body, fallbackMessage) {
  let res
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(typeof err.detail === 'string' ? err.detail : fallbackMessage)
  }
  return res.json()
}

export const analyzeRequest = (text) =>
  post('/api/analyze', { text }, 'Could not analyse the request. Please try again.')

export const analyzeReply = (replyText, project) =>
  post(
    '/api/reply',
    {
      reply_text: replyText,
      current_items: project.items,
      open_decisions: project.decisions.filter((d) => d.status === 'open'),
      project_type: project.project_type,
    },
    'Could not analyse the reply. Please try again.'
  )

export const recompute = (project) =>
  post(
    '/api/recompute',
    {
      project_type: project.project_type,
      source_text: project.source_text,
      items: project.items,
      answered_decisions: project.answered_decisions || {},
      existing_dod: project.dod_criteria,
    },
    'Could not update questions and readiness.'
  )
