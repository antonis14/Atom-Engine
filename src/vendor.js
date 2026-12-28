export async function vendor(name) {
  const key = 'atom_' + name
  if (!globalThis[key])
    await new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = name + '.js'
      script.onload = resolve
      script.onerror = () => {
        script.remove()
        reject(Error('Não foi possível carregar ' + name))
      }
      document.head.append(script)
    })
  return globalThis[key]
}
