import React, { useState } from 'react'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { analyzeRequest } from '../lib/api'
import { EXAMPLE_REQUEST, MAX_INPUT_LENGTH, PRIVACY_NOTICE } from '../lib/constants'
import { redactPII } from '../lib/privacy'
import { Mark } from '../components/Layout'
import { Button, Notice, fieldClass } from '../components/ui'

export default function StartPage({ hidePII, setHidePII, onDone, hasProjects }) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return setError('Paste a client message first.')
    if (trimmed.length > MAX_INPUT_LENGTH)
      return setError(`That message is too long. The limit is ${MAX_INPUT_LENGTH.toLocaleString()} characters.`)
    setError('')
    setLoading(true)
    try {
      onDone(await analyzeRequest(hidePII ? redactPII(trimmed) : trimmed))
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  return (
    <div className="grid lg:min-h-[calc(100vh-3rem)] lg:grid-cols-[2fr_3fr]">
      <div className="flex flex-col justify-between gap-10 bg-rail px-6 py-10 text-white sm:px-10 lg:p-14">
        <span className="flex items-center gap-3 text-xl font-bold">
          <Mark />
          BriefReady
        </span>
        <div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight lg:text-5xl lg:leading-[1.15]">Know what is agreed before you build</h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-white/75">
            See what your client confirmed, what is unclear and what to ask next.
          </p>
        </div>
        <p className="hidden text-white/75 lg:block">No quote, no confirmation.</p>
      </div>

      <form onSubmit={submit} className="mx-auto w-full max-w-2xl self-center px-6 py-10 sm:px-10 lg:px-14">
        {hasProjects && (
          <a href="#/projects" className="-ml-3 mb-6 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Your projects
          </a>
        )}
        <div className="mb-1 flex items-center justify-between">
          <label htmlFor="request" className="font-semibold">Client message</label>
          <Button variant="quiet" className="-mr-4" onClick={() => setText(EXAMPLE_REQUEST)} disabled={loading}>
            Try an example
          </Button>
        </div>
        <textarea
          id="request"
          rows={9}
          value={text}
          disabled={loading}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste a WhatsApp message, email or chat here"
          className={`${fieldClass} p-5 leading-relaxed`}
        />
        <label className="mt-4 flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={hidePII}
            onChange={(e) => setHidePII(e.target.checked)}
            className="size-4 accent-brand-700"
          />
          Hide phone numbers and emails
        </label>
        {error && <div className="mt-4"><Notice tone="red" role="alert">{error}</Notice></div>}
        <Button type="submit" variant="primary" disabled={loading} className="mt-5 min-h-12 w-full text-base">
          {loading && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
          {loading ? 'Reading the message and checking quotes' : 'Create brief'}
        </Button>
        <p className="mt-5 text-sm leading-relaxed text-muted">{PRIVACY_NOTICE}</p>
      </form>
    </div>
  )
}
