import {useEffect, useRef, useState} from 'react'
import type {components} from '@mirastros-universal/shared-core/api.generated'
import {findLinks, evidence, reflectionFor, type Ritual} from './links'

type Match = {key:string; date:string; reason:string; excerpt:string; prompt:string}
type Request = (path:string, options?:RequestInit) => Promise<Response>

function excerpt(text:string, label?:string) {
  const match = evidence(text, label).find(span => span.hit)
  const offset = match ? Math.max(0, text.indexOf(match.text) - 48) : 0
  return (offset ? '…' : '') + text.slice(offset, offset+148) + (text.length > offset+148 ? '…' : '')
}

// Mount one instance per account and reading. Never compare on page load.
export function useReadingMemory(request:Request, reading:Ritual, update:(note:string|null)=>void) {
  const [note, edit] = useState(reading.reflection ?? '')
  const [saving, wait] = useState(false)
  const [message, tell] = useState('')
  const [matches, display] = useState<Match[]>()
  const [looking, look] = useState(false)
  const version = useRef(0)
  useEffect(() => () => {version.current++}, [])
  const dirty = note.trim() !== (reading.reflection ?? '')
  function close() {
    version.current++
    display(undefined)
    look(false)
    tell('')
  }
  async function save() {
    if (!dirty || saving) return
    close()
    wait(true)
    try {
      const response = await request('/tarot/rituals/reading/'+reading.reading_id+'/reflection', {
        method:'PUT',body:JSON.stringify({text:note.trim()} satisfies components['schemas']['Reflection'])
      })
      if (!response.ok) throw Error()
      const saved = await response.json()
      if (saved.reading_id !== reading.reading_id || (saved.reflection ?? '') !== note.trim()) throw Error()
      edit(saved.reflection ?? '')
      update(saved.reflection)
      tell(saved.reflection ? 'Наблюдение сохранено' : 'Наблюдение удалено')
    } catch { tell('Не удалось сохранить наблюдение. Попробуйте ещё раз.') }
    finally {wait(false)}
  }
  async function compare() {
    if (matches || looking) return close()
    if (saving || dirty) return
    const id = ++version.current
    look(true)
    tell('')
    try {
      const response = await request('/dreams/history?limit=30', {cache:'no-store'})
      if (!response.ok) throw Error()
      const {dreams}:components['schemas']['DreamHistoryResponse'] = await response.json()
      if (version.current !== id) return
      display(findLinks(dreams, [reading]).slice(0,3).map(({dream, topics, selected}) => ({
        key:dream.id,
        date:new Date(dream.created_at).toLocaleDateString('ru'),
        reason:[selected ? 'Вы связали записи' : '',...topics].filter(Boolean).join(' · '),
        excerpt:excerpt(dream.dream_description,topics[0]),
        prompt:reflectionFor(topics[0]) ?? 'Что изменилось между этими записями?'
      })))
    } catch { if (version.current === id) tell('Не удалось открыть дневник. Попробуйте ещё раз.') }
    finally { if (version.current === id) look(false) }
  }
  return {note, change:(value:string)=>{close();edit(value)}, dirty, saving, save, message, compare, matches,
    label: looking ? 'Отменить поиск' : matches ? 'Закрыть сравнение' : 'Сравнить с моими снами',
    hint:'До 30 последних снов. Сравнение на устройстве, без передачи в ИИ. Совпадения не меняют расклад.',
    empty:'В последних снах пока нет общих образов с вопросом или заметкой.'}
}
