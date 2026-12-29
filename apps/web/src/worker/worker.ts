import { Batch } from '@ibpt/core'
import type { Request, Response, WorkerApi } from './protocol'

type Handlers = {
  [K in keyof WorkerApi]: (
    ...args: Parameters<WorkerApi[K]>
  ) => ReturnType<WorkerApi[K]> | Promise<ReturnType<WorkerApi[K]>>
}

/** Data civil da máquina do usuário. `toISOString` daria o dia em UTC. */
function today(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const post = (message: Response, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer })

let batch = new Batch(today())

const handlers: Handlers = {
  async addFiles(files) {
    for (const [done, file] of files.entries()) {
      post({ progress: { done, total: files.length, name: file.name } })
      batch.addFile(file.name, new Uint8Array(await file.arrayBuffer()))
    }
    post({ progress: { done: files.length, total: files.length, name: 'Validando o lote' } })
    return batch.refresh()
  },
  removeFile(id) {
    batch.removeFile(id)
    return batch.refresh()
  },
  setUf(id, uf) {
    batch.setUf(id, uf)
    return batch.refresh()
  },
  setMapping(id, mapping) {
    batch.setMapping(id, mapping)
    return batch.refresh()
  },
  previewRule: (rule) => batch.previewRule(rule),
  addRule(rule) {
    batch.addRule(rule)
    return batch.refresh()
  },
  removeRule(id) {
    batch.removeRule(id)
    return batch.refresh()
  },
  undo() {
    batch.undo()
    return batch.refresh()
  },
  clear() {
    batch = new Batch(today())
    return batch.refresh()
  },
  rows: (filter, offset, limit) => batch.rows(filter, offset, limit),
  issues: (filter, offset, limit) => batch.issues(filter, offset, limit),
  export: (mode, fileName) => batch.export(mode, fileName),
  report: (createdAt) => batch.report(createdAt),
}

async function handle({ id, method, args }: Request): Promise<void> {
  try {
    const run = handlers[method] as (...args: unknown[]) => unknown
    const result = await run(...args)
    const bytes = (result as { bytes?: Uint8Array<ArrayBuffer> }).bytes
    post({ id, ok: true, result }, bytes ? [bytes.buffer] : [])
  } catch (error) {
    post({ id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}

// Uma operação por vez: a importação é assíncrona e não pode se misturar com as demais.
let queue = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Request>) => {
  queue = queue.then(() => handle(data))
}
