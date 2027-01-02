import type {components} from '@mirastros-universal/shared-core/api.generated'
import { useEffect, useRef, useState } from 'react'

type Request = (path: string, options?: RequestInit) => Promise<Response>
type Spread = {id: string; title: string; description: string; positions: string[]}
export type Reading = {
  reflection?: string | null
  reading_id: string; spread_id: string; question: string; interpretation: string
  timestamp: string; previous_id?: string
  cards: {id: number; position: string; name: string; reversed: boolean; interpretation: string}[]
}
const root = '/tarot/rituals/'
export function useRitual(request: Request, uuid: () => string) {
  const [spreads, setSpreads] = useState<Spread[]>([])
  const [history, setHistory] = useState<Reading[]>([])
  const [result, show] = useState<Reading>()
  const [parent, follow] = useState<Reading>()
  const [spreadId, select] = useState('daily')
  const [question, ask] = useState('')
  const [choices, choose] = useState<number[]>([])
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  const envelope = useRef<{key: string; id: string}>()
  const sending = useRef(false)
  const spread = spreads.find(item => item.id === spreadId)
  useEffect(() => {
    let live = true
    fail('')
    async function read(path: string) {
      const response = await request(root + path)
      if (!response.ok) throw Error()
      return response.json()
    }
    Promise.all([read('catalog'), read('history')]).then(([catalog, recent]) => {
      if (!live) return
      if (catalog.cards?.length !== 78 || !catalog.spreads?.length || !Array.isArray(recent.readings)) throw Error()
      setSpreads(catalog.spreads)
      setHistory(recent.readings)
    }).catch(() => { if (live) fail('Не удалось открыть колоду. Проверьте подключение и вход.') })
    return () => { live = false }
  }, [request, attempt])

  function start(item?: Reading) {
    follow(item)
    show(undefined)
    select(item ? 'one-question' : 'daily')
    ask('')
    choose([])
    fail('')
    envelope.current = undefined
  }

  function pick(index: number) {
    if (busy || !spread) return
    choose(prev => prev.includes(index) ? prev.filter(i => i !== index)
      : prev.length < spread.positions.length ? [...prev, index] : prev)
  }
  const ready = !!spread && choices.length === spread.positions.length && (!parent || !!question.trim())
  async function submit() {
    if (sending.current || !ready) return
    sending.current = true
    wait(true)
    fail('')
    try {
      const data = {spread_id: spreadId, previous_id: parent?.reading_id, choices,
        question: spreadId === 'daily' ? '' : question.trim()}
      const key = JSON.stringify(data)
      if (envelope.current?.key !== key) envelope.current = {key, id: uuid()}
      const response = await request(root + 'reading', {
        method: 'POST', body: JSON.stringify({...data, request_id: envelope.current.id} satisfies components['schemas']['RitualRequest'])
      })
      if (response.status === 409) {
        fail('Этот вопрос уже продолжен. Откройте последнюю запись в истории.')
        retry(n => n + 1)
        return
      }
      if (!response.ok) throw Error()
      const reading: Reading = await response.json()
      if (!reading.reading_id || !reading.cards?.length) throw Error()
      show(reading)
      setHistory(prev => [reading, ...prev.filter(x => x.reading_id !== reading.reading_id)].slice(0, 30))
    } catch {
      fail('Не удалось получить расклад. Повторите с теми же картами.')
    } finally {
      sending.current = false
      wait(false)
    }
  }
  function updateNote(note: string | null) {
    if (!result) return
    const apply = (entry: Reading) => entry.reading_id === result.reading_id ? {...entry,reflection:note} : entry
    setHistory(prev => prev.map(apply))
    show(current => current && apply(current))
  }
  return {updateNote, spreads: spreads.filter(s => !parent || s.id !== 'daily'), spread, choices, pick, question, ask,
    change: (id: string) => {select(id); choose([]); fail('')}, history, result, parent, start, show,
    busy, ready, error, submit, reload: () => retry(n => n + 1)}
}
