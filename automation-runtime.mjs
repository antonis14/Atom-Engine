import fs from 'node:fs/promises'
import path from 'node:path'

// Downloads stay in the browser's temporary area until all formats finish.
export async function publishDownloads(page, pending, out) {
  if (page.errors.length) throw Error(page.errors.join(' '))
  await fs.mkdir(out, { recursive: true })
  for (const [dl, name] of pending) {
    let target = path.join(out, name)
    for (let i = 1; await fs.stat(target).catch(() => false); i++) target = path.join(out, i + '-' + name)
    if (page.errors.length) throw Error(page.errors.join(' '))
    await dl.saveAs(target)
    console.log(target)
  }
}
export function supervise(server, getBrowser, proc = process) {
  let closing
  const shutdown = () => (closing ??= Promise.resolve(getBrowser()?.close()))
  server.onclose = shutdown
  for (const sig of ['SIGINT', 'SIGTERM'])
    proc.once(sig, async () => {
      await shutdown()
      await server.close()
      proc.exit(0)
    })
}
