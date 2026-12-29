import type { Method, Request, Response, WorkerApi } from './protocol'

export type Progress = { done: number; total: number; name: string }

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const waiting = new Map<number, { resolve: (value: never) => void; reject: (e: Error) => void }>()
let nextId = 1
let progressListener: (progress: Progress) => void = () => {}

worker.onmessage = ({ data }: MessageEvent<Response>) => {
  if ('progress' in data) return progressListener(data.progress)
  const call = waiting.get(data.id)
  waiting.delete(data.id)
  if (data.ok) call?.resolve(data.result as never)
  else call?.reject(new Error(data.error))
}

worker.onerror = (event) => {
  const error = new Error(`O processamento parou: ${event.message || 'erro ao carregar o worker'}.`)
  for (const call of waiting.values()) call.reject(error)
  waiting.clear()
}

export function onProgress(listener: (progress: Progress) => void): void {
  progressListener = listener
}

export function call<M extends Method>(
  method: M,
  ...args: Parameters<WorkerApi[M]>
): Promise<ReturnType<WorkerApi[M]>> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    worker.postMessage({ id, method, args } satisfies Request)
  })
}
