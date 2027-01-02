// @vitest-environment jsdom
import {it, expect, vi} from 'vitest'
import {renderHook, act, waitFor} from '@testing-library/react'
import {useRitual} from './useRitual'

it('continues a saved question, handles double tap and retries a lost reply using one id',async () => {
  const bodies: string[] = []
  const parent = {reading_id:'parent',question:'Какой проект выбрать?',cards:[{id:1}]}
  const spreads = [{id:'daily',positions:['day']},{id:'one-question',positions:['answer']}]
  const request = async (path:string, init?:RequestInit) => {
    if(path.endsWith('/catalog')) return Response.json({spreads,cards:Array(78)})
    if(path.endsWith('/history')) return Response.json({readings:[parent]})
    bodies.push(String(init?.body))
    if(bodies.length === 1) throw Error('offline')
    return Response.json({...parent,reading_id:'next'})
  }
  const uuid = vi.fn(() => 'next')
  const {result,unmount} = renderHook(() => useRitual(request,uuid))
  await waitFor(() => expect(result.current.history).toHaveLength(1))
  act(() => result.current.start(result.current.history[0]))
  expect(result.current.spreads.map(s=>s.id)).toEqual(['one-question'])
  act(() => {result.current.ask('Что изменилось?');result.current.pick(77)})
  await act(async () => {await Promise.all([result.current.submit(),result.current.submit()])})
  expect(bodies).toHaveLength(1)
  expect(result.current.error).toBeTruthy()
  await act(async () => result.current.submit())
  expect(bodies[1]).toBe(bodies[0])
  expect(JSON.parse(bodies[0])).toMatchObject({previous_id:'parent',request_id:'next',choices:[77]})
  expect(uuid).toHaveBeenCalledTimes(1)
  expect(result.current.history).toHaveLength(2)
  unmount()
})

import {useReadingMemory} from './useReadingMemory'

it('compares only by request, ignores a cancelled response and saves a personal note', async () => {
  const reading = {reading_id:'one', timestamp:'2026-01-01', question:'Уеду на поезде?', cards:[]}
  const dream = {dream_description:'Мимо проехал поезд',id:'2',created_at:'2026-01-02'}
  const update = vi.fn()
  let deliver!: (response:Response)=>void
  const request = vi.fn()
    .mockImplementationOnce(()=>new Promise<Response>(resolve=>{deliver=resolve}))
    .mockResolvedValueOnce(Response.json({dreams:[dream]}))
    .mockResolvedValueOnce(Response.json({...reading,reflection:'В пути'}))
  const {result} = renderHook(()=>useReadingMemory(request,reading,update))
  expect(request).not.toHaveBeenCalled()
  let pending!: Promise<void>
  act(()=>{ pending=result.current.compare() })
  await act(()=>result.current.compare())
  await act(async()=>{deliver(Response.json({dreams:[dream]})); await pending})
  expect(result.current.matches).toBeUndefined()
  await act(()=>result.current.compare())
  expect(result.current.matches?.[0].excerpt).toBe(dream.dream_description)
  act(()=>result.current.change(' В пути '))
  expect(result.current.matches).toBeUndefined()
  await act(()=>result.current.save())
  expect(update).toHaveBeenCalledWith('В пути')
  expect(request.mock.calls[2][1].body).toBe(JSON.stringify({text:'В пути'}))
})
