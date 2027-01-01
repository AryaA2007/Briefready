import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api'
import { CURRENT_KEY, OLD_STORAGE_KEY, STORAGE_PREFIX } from './constants'
import { isDeliverable } from './selectors'

const isProject = (p) => p && Array.isArray(p.items) && Array.isArray(p.decisions)
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

// Each project has its own key, so two tabs never overwrite each other's work.
function loadAll() {
  const projects = {}
  try {
    const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY))
    if (isProject(old)) {
      const moved = { ...old, id: newId(), updatedAt: Date.now() }
      localStorage.setItem(STORAGE_PREFIX + moved.id, JSON.stringify(moved))
    }
    localStorage.removeItem(OLD_STORAGE_KEY)
  } catch {
    // Nothing usable from the earlier version.
  }
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(STORAGE_PREFIX))
      .forEach((key) => {
        try {
          const project = JSON.parse(localStorage.getItem(key))
          if (isProject(project)) projects[project.id] = project
        } catch {
          // Skip a damaged entry and keep the rest.
        }
      })
  } catch {
    // Storage is blocked. The app still works for this visit.
  }
  return projects
}

const newest = (projects) => Object.values(projects).sort((a, b) => b.updatedAt - a.updatedAt)

function lastOpened(projects) {
  try {
    const id = sessionStorage.getItem(CURRENT_KEY)
    if (projects[id]) return id
  } catch {
    // Fall through to the newest project.
  }
  return newest(projects)[0]?.id || null
}

function applyScopeChange(items, change) {
  if (change.change_type === 'added') {
    const item = {
      id: `reply-${change.id}-${Date.now()}`,
      category: change.category || 'deliverable',
      title: change.title,
      value: change.new_value || change.title,
      quote: change.quote,
      commitment: change.tentative ? 'tentative' : 'commitment',
      label: change.tentative ? 'Unclear' : 'Confirmed',
      excluded: false,
      source_kind: 'reply',
      confirmed_by_user: false,
    }
    return [...items, { ...item, in_checklist: isDeliverable(item) }]
  }
  const target = findTarget(items, change)
  return items.map((item) => {
    if (item !== target) return item
    const base = { ...item, quote: change.quote, secondary_quote: null, span: null, secondary_span: null, source_kind: 'reply' }
    return change.change_type === 'removed'
      ? { ...base, label: 'Confirmed', excluded: true, in_checklist: false }
      : { ...base, value: change.new_value || item.value }
  })
}

// The AI sometimes leaves out the id, so fall back to the title.
export function findTarget(items, change) {
  const title = change.title.toLowerCase()
  return (
    items.find((i) => i.id === change.target_item_id) ||
    items.find((i) => i.title.toLowerCase() === title) ||
    items.find((i) => title.includes(i.title.toLowerCase()) || i.title.toLowerCase().includes(title))
  )
}

export function useProjects(onError) {
  const [projects, setProjects] = useState(loadAll)
  const [currentId, setCurrentId] = useState(() => lastOpened(projects))
  const all = useRef(projects)
  const requestNo = useRef({})
  const project = projects[currentId] || null

  const show = useCallback((next) => {
    all.current = next
    setProjects(next)
  }, [])

  const store = useCallback(
    (next) => {
      const saved = { ...next, updatedAt: Date.now() }
      show({ ...all.current, [saved.id]: saved })
      try {
        localStorage.setItem(STORAGE_PREFIX + saved.id, JSON.stringify(saved))
      } catch {
        onError('Your browser could not save this change. Copy the brief before you leave.')
      }
    },
    [show, onError]
  )

  const open = useCallback((id) => {
    setCurrentId(id)
    try {
      sessionStorage.setItem(CURRENT_KEY, id)
    } catch {
      // Only affects which project opens after a refresh.
    }
  }, [])

  // Pick up projects changed in another tab.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === null || e.key.startsWith(STORAGE_PREFIX)) show(loadAll())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [show])

  // Show the edit at once, then let the server refresh questions and readiness.
  // Replies are matched to their own project, and older ones are ignored.
  const update = async (patch) => {
    const id = currentId
    const next = { ...all.current[id], ...patch }
    store(next)
    const mine = (requestNo.current[id] = (requestNo.current[id] || 0) + 1)
    try {
      const data = await api.recompute(next)
      if (mine === requestNo.current[id] && all.current[id]) store({ ...all.current[id], ...data })
    } catch (err) {
      if (mine === requestNo.current[id]) onError(err.message)
    }
  }

  const start = (data) => {
    const created = { ...data, id: newId(), answered_decisions: {}, replies: [] }
    store(created)
    open(created.id)
  }

  const remove = (ids) => {
    const left = { ...all.current }
    ids.forEach((id) => {
      delete left[id]
      try {
        localStorage.removeItem(STORAGE_PREFIX + id)
      } catch {
        onError('Your browser could not delete the saved copy.')
      }
    })
    show(left)
    if (!left[currentId]) setCurrentId(newest(left)[0]?.id || null)
  }

  const rename = (id, name) => store({ ...all.current[id], name })

  const answer = (decisionId, { optionId = null, text, quote = null, source = 'user' }) =>
    update({
      answered_decisions: {
        ...all.current[currentId].answered_decisions,
        [decisionId]: { option_id: optionId, answer_text: text, answer_quote: quote, answer_source: source },
      },
    })

  const clearAnswer = (decisionId) => {
    const answered = { ...all.current[currentId].answered_decisions }
    delete answered[decisionId]
    return update({ answered_decisions: answered })
  }

  const saveItem = (id, { title, value, status }) =>
    update({
      items: all.current[currentId].items.map((item) => {
        if (item.id !== id) return item
        const excluded = status === 'Excluded'
        const label = excluded ? 'Confirmed' : status
        const changed = value !== item.value || label !== item.label || excluded !== item.excluded
        const next = {
          ...item,
          title,
          value,
          label,
          excluded,
          needs_review: changed ? false : item.needs_review,
          review_reason: changed ? null : item.review_reason,
          source_kind: changed ? 'user' : item.source_kind,
          // A changed value is no longer what the client's quote proves.
          confirmed_by_user: label === 'Confirmed' && (changed || item.confirmed_by_user),
        }
        return { ...next, in_checklist: isDeliverable(next) }
      }),
    })

  // Accept any mix of answers and scope changes from one client reply.
  const acceptFromReply = (answers, changes, replyText) => {
    const answered = { ...all.current[currentId].answered_decisions }
    answers.forEach((a) => {
      answered[a.decision_id] = {
        option_id: a.option_id,
        answer_text: a.answer_text,
        answer_quote: a.quote,
        answer_source: 'reply',
      }
    })
    const replies = all.current[currentId].replies || []
    return update({
      answered_decisions: answered,
      items: changes.reduce(applyScopeChange, all.current[currentId].items),
      replies: replies.includes(replyText) ? replies : [...replies, replyText],
    })
  }

  // "Done" criteria never change readiness, so no server call is needed.
  const setCriteria = (fn) => store({ ...all.current[currentId], dod_criteria: fn(all.current[currentId].dod_criteria) })

  return {
    projects: newest(projects),
    project,
    open,
    start,
    remove,
    rename,
    answer,
    clearAnswer,
    saveItem,
    acceptFromReply,
    setCriteria,
  }
}
