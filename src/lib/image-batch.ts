import { zipSync } from 'fflate'
import type { JobReply, JobRequest } from './image-compress.worker'

/** 图片压缩的批处理部分：收集文件、分给多个 Worker、打包结果。 */

export interface Picked {
  /** 相对路径。选文件夹时带目录，打包时原样还原，解压即可覆盖回去 */
  path: string
  file: File
}

const IMAGE = /\.(png|jpe?g|webp)$/i
/** 构建产物和工具目录，里面的图是生成出来的，压了也没用 */
const IGNORED_DIR = /^(build|node_modules|intermediates|\.git|\.gradle|\.idea)$/

export function pickFromInput(list: FileList): Picked[] {
  return [...list]
    .map((file) => ({ path: file.webkitRelativePath || file.name, file }))
    .filter(({ path }) => IMAGE.test(path) && !path.split('/').slice(0, -1).some((d) => IGNORED_DIR.test(d)))
}

async function walk(entry: FileSystemEntry, out: Picked[]): Promise<void> {
  if (entry.isFile) {
    if (!IMAGE.test(entry.name)) return
    const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no))
    out.push({ path: entry.fullPath.replace(/^\//, ''), file })
    return
  }
  if (IGNORED_DIR.test(entry.name)) return
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  // readEntries 每次最多给 100 个，要一直读到空为止
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no))
    if (batch.length === 0) break
    for (const child of batch) await walk(child, out)
  }
}

/** 拖进来的可能是文件，也可能是整个文件夹 */
export async function pickFromDrop(data: DataTransfer): Promise<Picked[]> {
  // entry 必须在事件回调里同步取出来，等一个 await 之后 DataTransfer 就空了
  const entries = [...data.items].map((i) => i.webkitGetAsEntry()).filter((e) => e !== null)
  const out: Picked[] = []
  for (const e of entries) await walk(e, out)
  return out
}

/** 按文件名就能决定不压的图，返回原因 */
export function skipByName(path: string, keepIcons: boolean): string | null {
  const name = path.split('/').pop() ?? path
  if (/\.9\.png$/i.test(name)) return '.9 图，压缩会改坏边框标记'
  if (keepIcons && /^ic_launcher/i.test(name)) return '应用图标'
  return null
}

/**
 * 分给多个 Worker 并行处理，每完成一张回调一次。返回取消函数。
 */
export function runBatch(jobs: JobRequest[], onReply: (r: JobReply) => void): () => void {
  const queue = [...jobs]
  const workers = new Set<Worker>()
  let cancelled = false

  const start = () => {
    let current = queue.shift()
    if (!current) return
    const worker = new Worker(new URL('./image-compress.worker.ts', import.meta.url), { type: 'module' })
    workers.add(worker)
    worker.onmessage = (e: MessageEvent<JobReply>) => {
      if (cancelled) return // 取消前已经发出、还在排队的旧结果
      onReply(e.data)
      current = queue.shift()
      if (current) worker.postMessage(current)
      else {
        worker.terminate()
        workers.delete(worker)
      }
    }
    // 走到这里说明 Worker 本身崩了（多半是内存不够），换一个接着跑剩下的
    worker.onerror = () => {
      worker.terminate()
      workers.delete(worker)
      if (current) onReply({ id: current.id, type: 'fail', note: '处理时出错，可能是图片太大、内存不够' })
      start()
    }
    worker.postMessage(current)
  }

  const count = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1), jobs.length)
  for (let i = 0; i < count; i++) start()

  return () => {
    cancelled = true
    queue.length = 0
    for (const w of workers) w.terminate()
    workers.clear()
  }
}

/** 图片本身已经压过，zip 只打包不再压缩 */
export async function zipImages(files: Array<{ path: string; blob: Blob }>): Promise<Blob> {
  const tree: Record<string, Uint8Array> = {}
  for (const { path, blob } of files) tree[path] = new Uint8Array(await blob.arrayBuffer())
  return new Blob([zipSync(tree, { level: 0 }) as BlobPart], { type: 'application/zip' })
}

export function formatSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}
