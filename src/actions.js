import { editGraph } from './graph-editor.js'
import { RELEASE } from './version.js'
import { I, b, icons, opt } from './icons.js'
import { $, $$, clone, fail, esc, id, normalize, download, safeName } from './util.js'
import { add, piece, duplicate, nextScene, switchScene, roots, remove } from './project.js'
import { queryDB } from './state.js'
import { snippets } from './scripts.js'
import { deliver } from './delivery.js'
import { buildScene } from './gallery.js'
import { reparent } from './inspector.js'
import { readTransform } from './animate.js'
import * as T from 'three'

export async function dispatch(ui, action, el) {
  const [k, ...rest] = action.split(':'),
    val = rest.join(':'),
    a = ui.a,
    p = a.p,
    v = a.view,
    o = a.item,
    sim = a.sim
  const d = ui.dialogs,
    model = v.modeling
  let source = el || { clientX: Math.round(innerWidth * 0.37), clientY: Math.round(innerHeight * 0.35) }
  if (el?.closest?.('#popup'))
    source = { clientX: el.getBoundingClientRect().x, clientY: el.getBoundingClientRect().y }
  d.hideMenu()
  switch (k) {
    case 'confirm':
      return d.confirm()
    case 'close':
      return d.close()
    case 'menu':
      return d.popup(source, val)
    case 'play':
      return sim.start()
    case 'restart':
      return sim.restart()
    case 'pause':
      return sim.pause()
    case 'stop':
      if (a.game) {
        if (!sim.loading) {
          sim.stop()
          ui.endGame()
        }
      } else sim.stop()
      return
    case 'step':
      if (a.paused) sim.step(1 / 60, true)
      return
    case 'big':
      document.body.classList.toggle('big')
      ui.playControls()
      return
    case 'showLeft':
      ui.toggleSide('Left')
      return
    case 'showRight':
      ui.toggleSide('Right')
      return
    case 'smallDock':
      document.body.classList.remove('growDock')
      document.body.classList.toggle('short')
      return
    case 'growDock':
      document.body.classList.remove('short')
      document.body.classList.toggle('growDock')
      return
    case 'resetLayout':
      document.body.classList.remove('big', 'noLeft', 'noRight', 'short', 'growDock')
      $('#work').removeAttribute('style')
      return
  }
  if (a.running) return
  if (k === 'game' || k === 'scene' || k === 'space') {
    if (!(await ui.applyDraftAsync())) return
    ui.space(k === 'game' ? 'jogo' : k === 'scene' ? 'cena' : val)
    return
  }
  if (a.preview) {
    ui.space('cena')
  }
  switch (k) {
    case 'new':
      return d.newProject()
    case 'newMode':
      return d.templatePrompt(buildScene(val))
    case 'open':
      return d.openDialog()
    case 'chooseProject':
      d.close()
      $('#projectFile').click()
      return
    case 'loadImport':
      d.close()
      $('#importFile').click()
      return
    case 'recent':
      await ui.open(await queryDB(val), true)
      d.close()
      return
    case 'save':
      if (await ui.applyDraftAsync()) await a.saveNow()
      return
    case 'saveAs':
      d.rename('copy')
      return
    case 'rename':
      d.rename('project')
      return
    case 'renameItem':
      return d.rename('item')
    case 'renameAsset':
      return d.rename('asset', val)
    case 'deleteAsset': {
      const asset = p.assets.find((t) => t.id === val)
      if (!asset) return
      const used =
        [p, ...p.scenes].some(
          (s) => s.settings.music === val || s.items.some((i) => [i.source, i.tex].includes(val)),
        ) || p.assets.some((t) => t.id !== val && JSON.stringify(t).includes(val))
      if (used) fail('Há objetos ou cenas usando este recurso.')
      return d.modal(
        'Remover recurso',
        '<p>Remover “' + esc(asset.name) + '” da biblioteca?</p>',
        'Remover',
        () => a.change('Recurso removido', () => (p.assets = p.assets.filter((t) => t.id !== val))),
      )
    }
    case 'export':
    case 'exportSelection':
      d.export(k === 'exportSelection')
      return
    case 'deliver': {
      let scope = $('#scope')?.value === 'selection' && ['glb', 'obj', 'stl', 'rojo', 'wedges'].includes(val)
      if (el) el.disabled = true
      try {
        await deliver(a, val === 'wedges' ? 'rojo' : val, scope, { wedges: val === 'wedges' })
        d.close()
      } finally {
        if (el) el.disabled = false
      }
      return
    }
    case 'link':
      return d.link()
    case 'copyJson': {
      $('#jsonProject').select()
      try {
        await navigator.clipboard.writeText($('#jsonProject').value)
        $('#warning').textContent = 'JSON copiado.'
      } catch {
        $('#warning').textContent = 'Pressione Ctrl C para copiar a seleção.'
      }
      return
    }
    case 'pixels':
      return ui.pixels.open(val || 'new')
    case 'import':
      $('#importFile').click()
      return
    case 'asset':
      return ui.library.apply(+val)
    case 'folder':
      ui.library.folder = val
      $('#assetFilter').value = ''
      ui.library.render()
      return
    case 'prefab':
      return ui.library.save('prefab')
    case 'graphEdit':
      return editGraph(d, o)
    case 'materialSave':
      return ui.library.save('material')
    case 'scriptSave':
      return ui.library.save('script')
    case 'effects':
    case 'materials':
      ui.library.folder = k === 'materials' ? 'mats' : 'vfx'
      $('#assetFilter').value = ''
      ui.tab('assets')
      return
    case 'scenes':
      return d.scenes()
    case 'sceneRename':
      return d.rename('scene')
    case 'newScene':
    case 'cloneScene':
    case 'switch':
      if (!(await ui.applyDraftAsync())) return
      a.change('Cena alterada', () => {
        if (k === 'switch') switchScene(p, val)
        else nextScene(p, k === 'cloneScene')
        a.resetSelection()
        a.editMode = 'objeto'
        a.frame = 0
      })
      ui.tree.reset()
      ui.tree.render()
      ui.code.show('')
      v.reset()
      v.frame(false, true)
      d.close()
      return
    case 'deleteScene':
      return d.modal(
        'Excluir cena',
        '<p>A cena será removida do projeto. Use Desfazer se precisar recuperar.</p>',
        'Excluir',
        () => a.change('Cena excluída', () => (p.scenes = p.scenes.filter((s) => s.id !== val))),
      )
    case 'openChat':
      ui.rightTab(ui.right === 'chat' ? 'inspect' : 'chat')
      $('#cmd').focus()
      return
    case 'toggleChat':
      ui.rightTab(ui.right === 'chat' ? 'inspect' : 'chat')
      return
    case 'quickChat':
      d.popup(source, 'quick')
      return
    case 'aiPrefs':
      d.aiPrefs()
      return
    case 'say':
      return ui.ask(val)
    case 'inspect':
    case 'world':
      ui.rightTab(k)
      return
    case 'sceneSettings':
      ui.rightTab('world')
      return
    case 'reveal':
      ui.component(val)
      return
    case 'components':
      d.popup(source, 'sections')
      return
    case 'itemMenu':
      d.popup(source, 'item')
      return
    case 'undo':
      return a.history()
    case 'redo':
      return a.history(true)
    case 'sel':
      a.select(val)
      return
    case 'clearSearch':
      $('#treeFilter').value = ''
      ui.tree.render()
      return
    case 'collapseScene':
      ui.tree.rootClosed = !ui.tree.rootClosed
      ui.tree.render()
      return
    case 'fold':
      if (ui.tree.closed.has(val)) ui.tree.closed.delete(val)
      else ui.tree.closed.add(val)
      ui.tree.render()
      return
    case 'eye':
    case 'lock': {
      const t = a.get(val),
        field = k === 'eye' ? 'visible' : 'locked'
      a.change(
        k === 'eye' ? 'Visibilidade' : 'Bloqueio',
        () => {
          t[field] = !t[field]
          if (t === o) a.editMode = 'objeto'
        },
        { quiet: true },
      )
      return
    }
    case 'addMenu':
      return d.menuAdd(source)
    case 'insert': {
      let props = {}
      if (val === 'câmera' && !a.flat)
        props = {
          pos: v.cam.position.toArray(),
          rot: v.cam.rotation.toArray().slice(0, 3).map(T.MathUtils.radToDeg),
        }
      a.insert(val, props)
      ui.tree.reveal()
      return
    }
    case 'selectAll':
      a.select(p.items.filter((n) => !n.locked && n.visible && !n.parent).map((i) => i.id))
      return
    case 'delete':
      if (a.editMode === 'editar') model.operation('apagar')
      else a.deleteSelection()
      return
    case 'copy':
      return a.copySelection()
    case 'duplicate':
    case 'paste':
      return a.duplicate(k === 'paste')
    case 'group': {
      let list = roots(p.items, a.selected)
      if (!list.length) fail('Selecione os objetos a agrupar.')
      a.change('Grupo criado', () => {
        let pos = new T.Vector3()
        for (let x of list) pos.add(v.entries.get(x.id).group.getWorldPosition(new T.Vector3()))
        const parent = add(p, piece('grupo', { pos: pos.divideScalar(list.length).toArray() }))
        v.sync()
        for (let x of list) reparent(a, x.id, parent.id)
        a.selected = [parent.id]
        a.editMode = 'objeto'
      })
      return
    }
    case 'ungroup': {
      if (o?.tipo !== 'grupo') fail('Selecione um grupo.')
      a.change('Grupo desfeito', () => {
        const list = p.items.filter((i) => i.parent === o.id)
        for (let x of list) reparent(a, x.id, o.parent)
        remove(p, [o.id])
        a.selected = list.map((i) => i.id)
      })
      return
    }
    case 'ground':
      a.change('Seleção apoiada no chão', () => {
        for (const e of v.selectedEntries()) {
          if (e.o.locked) fail('Desbloqueie o objeto.')
          let n = e.group,
            box = new T.Box3().setFromObject(n)
          if (box.isEmpty()) continue
          let pos = n.getWorldPosition(new T.Vector3())
          pos.y -= box.min.y
          n.position.copy(n.parent.worldToLocal(pos))
          v.interact.record(e)
        }
      })
      return
    case 'resetTransform':
      if (o && !o.locked)
        a.change('Transformação redefinida', () => {
          let def = piece(o.tipo, {}, p.mode)
          o.pos = def.pos
          o.rot = def.rot
          o.dim = def.dim
        })
      return
    case 'frame':
    case 'focus':
      v.frame(k === 'focus')
      return
    case 'projection':
      v.orthographic = !v.orthographic
      v.invalidate()
      return
    case 'axis':
      v.aim(val)
      return
    case 'toggleLocal':
      a.local = !a.local
      break
    case 'snap':
      a.snap = !a.snap
      break
    case 'snapValue':
      d.popup(
        source,
        [0.05, 0.1, 0.25, 0.5, 1, 2].map((x) => ['gridSize:' + x, x + ' m', 'Magnet']),
      )
      return
    case 'gridSize':
      a.step = +val
      a.snap = true
      break
    case 'tool': {
      a.stopTimeline()
      a.tool = val
      if (['paint', 'erase'].includes(val)) {
        a.editMode = 'objeto'
        if (a.workspace === 'modelo') ui.space('cena')
        ui.tab('tiles')
      }
      if (a.editMode === 'esculpir' && !['orbit', 'pan'].includes(val)) a.editMode = 'objeto'
      break
    }
    case 'grid':
      a.showGrid = !a.showGrid
      v.environment()
      break
    case 'sky':
      a.showSky = !a.showSky
      v.environment()
      break
    case 'picture':
      a.picture = !a.picture
      v.invalidate()
      break
    case 'quality':
      v.quality(val)
      break
    case 'shade':
      d.popup(source, 'shader')
      return
    case 'style':
      a.style = val
      v.sync(true)
      break
    case 'useCamera':
      a.change('Câmera do jogo definida', () => {
        p.settings.cam = 'câmera'
        for (const x of p.items) if (x.tipo === 'câmera') x.visible = x === o
      })
      return
    case 'alignCamera':
      a.change('Câmera alinhada', () => {
        const n = v.entries.get(o.id).group
        n.position.copy(n.parent.worldToLocal(v.cam.position.clone()))
        n.quaternion.copy(n.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(v.cam.quaternion))
        readTransform(n, o)
      })
      return
    case 'meshEdit':
    case 'meshSculpt':
      if (!o) fail('Selecione o modelo no visor.')
      if (a.workspace !== 'modelo') ui.space('modelo')
      model.switch(k === 'meshSculpt' ? 'esculpir' : 'editar')
      return
    case 'component':
      a.editSelect = val
      model.clear()
      break
    case 'mod':
      return model.operation(val, val === 'extrudar' ? a.extrusion : undefined)
    case 'bool':
      return d.popup(source, 'boolean')
    case 'modMenu':
      return d.popup(source, 'model')
    case 'mirrorY':
    case 'mirrorZ':
      return model.operation('espelhar', k === 'mirrorY' ? 1 : 2)
    case 'singleFace':
      a.singleFace = !a.singleFace
      break
    case 'xray':
      a.xray = !a.xray
      break
    case 'sym':
      a.symmetry = !a.symmetry
      break
    case 'uv':
      if (!ui.tools.uv) {
        model.require()
        if (a.workspace !== 'modelo') ui.space('modelo')
        if (!o.mesh) model.operation('converter')
      }
      ui.tools.uv = !ui.tools.uv
      break
    case 'map':
      return model.operation('uv', a.proj || 'cubo')
    case 'uvTurn':
      return model.operation('uv-girar')
    case 'uvMore':
    case 'uvLess':
      return model.operation('uv-escala', k === 'uvMore' ? 1.15 : 1 / 1.15)
    case 'navPoint':
      return a.change('Ponto de patrulha adicionado', () => {
        if (o.navPath.length >= 50) fail('Use até 50 pontos por patrulha.')
        o.navPath.push(o.navOffset.slice())
      })
    case 'navClear':
      return a.change('Patrulha redefinida', () => (o.navPath = []))
    case 'navRemove':
      return a.change('Ponto removido', () => o.navPath.splice(+val, 1))
    case 'fxReset':
      return a.change('Cor padrão restaurada', () => (o.fxColor = ''))
    case 'tab':
      ui.tab(val)
      return
    case 'clearLogs':
      a.logs = []
      ui.logs()
      return
    case 'objectCode':
    case 'sceneCode':
      ui.space('codigo')
      ui.code.show(k === 'objectCode' ? o?.id : '')
      return
    case 'applyCode':
      return ui.code.apply()
    case 'checkCode':
      return ui.code.check()
    case 'codeRef':
      $('#codeRef').hidden = !$('#codeRef').hidden
      return
    case 'cppEdit':
      ui.code.show(ui.code.current === '@cpp' ? '' : '@cpp')
      return
    case 'compilerFile':
      $('#compilerFile').click()
      return
    case 'cppImport':
      $('#nativeSource').click()
      return
    case 'sourceDownload':
      return download(
        safeName(a.get(ui.code.current)?.nome || p.sceneName) + (ui.code.current === '@cpp' ? '.cpp' : '.js'),
        ui.code.cm.state.doc.toString(),
      )
    case 'discardCode':
      ui.code.drafts.delete(ui.code.current)
      ui.code.show()
      return
    case 'examples':
      return d.popup(
        source,
        Object.keys(ui.code.examples).map((k) => ['snippet:' + k, k, 'FileCode2']),
      )
    case 'snippet':
      ui.code.insertExample(val)
      return
    case 'jointReset':
    case 'jointRest':
      if (o && !o.locked)
        a.change('Pose redefinida', () => {
          if (k === 'jointRest') o.pose = {}
          else delete o.pose[ui.inspect.joint]
        })
      return
    case 'tlStart':
      return ui.timeline.seek(0)
    case 'tlPlay':
      return ui.timeline.play()
    case 'tlEnd':
      return ui.timeline.seek(a.settings.duration)
    case 'addKey':
    case 'delKey':
    case 'poseKey':
      return ui.timeline.key(k === 'delKey', k === 'poseKey')
    case 'tile':
    case 'tileImage':
      if (k === 'tile') a.tile = val
      a.tileImage = k === 'tileImage' ? val : ''
      a.tool = 'paint'
      ui.tools.tiles()
      break
    case 'shortcuts':
      return d.shortcuts()
    case 'manual':
      return d.manual()
    case 'about':
      return d.modal(
        'Atom Studio ' + RELEASE,
        '<p>Editor local de jogos, malhas e animação. Núcleo C++ / WebAssembly, Three.js, Rapier, CodeMirror e QuickJS. Ícones Lucide. Consulte LICENSES.txt no pacote do projeto.</p><p>O assistente integrado cria formas simples em 3D.</p>',
      )
    default:
      fail('Ação indisponível: ' + k)
  }
  v.selection()
  ui.tools.render()
  ui.nav()
}
