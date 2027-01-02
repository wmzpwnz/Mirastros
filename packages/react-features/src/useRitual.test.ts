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
