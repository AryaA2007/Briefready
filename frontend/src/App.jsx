import React, { useCallback, useRef, useState } from 'react'
import Layout from './components/Layout'
import { projectName } from './lib/selectors'
import { useProjects } from './lib/useProjects'
import { go, useRoute } from './lib/useRoute'
import BriefPage from './pages/BriefPage'
import DeliverablesPage from './pages/DeliverablesPage'
import ProjectsPage from './pages/ProjectsPage'
import QuestionsPage from './pages/QuestionsPage'
import ReplyPage from './pages/ReplyPage'
import StartPage from './pages/StartPage'

const EMPTY_REPLY = { text: '', result: null }

export default function App() {
  const [toast, setToast] = useState('')
  const [hidePII, setHidePII] = useState(true)
  const [replies, setReplies] = useState({}) // unfinished reply per project
  const timer = useRef()
  const route = useRoute()

  const notify = useCallback((message) => {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3000)
  }, [])

  const { projects, project, open, start, remove, rename, ...actions } = useProjects(notify)

  const copy = async (text, name) => {
    try {
      await navigator.clipboard.writeText(text)
      notify(`${name} copied`)
    } catch {
      notify('Your browser blocked copying. Please try again.')
    }
  }

  const confirmRemove = (question, ids, message) => {
    if (!window.confirm(question)) return
    remove(ids)
    notify(message)
  }

  const pages = {
    brief: () => <BriefPage project={project} saveItem={actions.saveItem} copy={copy} />,
    questions: () => (
      <QuestionsPage
        project={project}
        answer={(id, value) => {
          actions.answer(id, value)
          notify('Answer saved')
        }}
        clearAnswer={actions.clearAnswer}
        copy={copy}
      />
    ),
    deliverables: () => <DeliverablesPage project={project} setCriteria={actions.setCriteria} copy={copy} />,
    reply: () => (
      <ReplyPage
        project={project}
        hidePII={hidePII}
        reply={replies[project.id] || EMPTY_REPLY}
        setReply={(reply) => setReplies((all) => ({ ...all, [project.id]: reply }))}
        acceptFromReply={actions.acceptFromReply}
      />
    ),
    projects: () => (
      <ProjectsPage
        projects={projects}
        currentId={project.id}
        onOpen={(id) => {
          open(id)
          go('brief')
        }}
        onRename={rename}
        onRemove={(p) =>
          confirmRemove(`Delete “${projectName(p)}”? This cannot be undone.`, [p.id], 'Project deleted')
        }
        onRemoveAll={() =>
          confirmRemove(
            'Delete every project saved in this browser? This cannot be undone.',
            projects.map((p) => p.id),
            'Your data was deleted'
          )
        }
      />
    ),
  }
  const page = !project ? 'new' : route === 'new' || pages[route] ? route : 'brief'

  return (
    <Layout project={project} route={page} toast={toast}>
      {page === 'new' ? (
        <StartPage
          hidePII={hidePII}
          setHidePII={setHidePII}
          hasProjects={projects.length > 0}
          onDone={(data) => {
            start(data)
            go('brief')
          }}
        />
      ) : (
        <React.Fragment key={project.id}>{pages[page]()}</React.Fragment>
      )}
    </Layout>
  )
}
