import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { vendor } from './vendor.js'
import { fail } from './util.js'
let ready
const init = () =>
  (ready ??= vendor('sandbox')
    .then((m) => newQuickJSWASMModuleFromVariant(m.default))
    .catch((err) => {
      ready = null
      throw err
    }))
// Only JSON crosses the boundary. Game scripts have no DOM, file, socket or
// editor bindings. Their commands are checked and applied by the simulator.
const PRELUDE = String.raw`
'use strict'
let time=0,dt=0,score=0,keys={},pressed={},list=[],me=null,player=null,objects=[],out=[],events=[],state={}
function key(k){return !!keys[k]||!!keys['Key'+k.toUpperCase()]}
function hit(k){return !!pressed[k]||!!pressed['Key'+k.toUpperCase()]}
function object(name){return typeof name==='object'?name:objects.find(o=>o.id===name||o.name===name)||null}
function tagged(name){return objects.filter(o=>o.tag===name)}
function send(name,obj,...args){if(out.length>=512)throw Error('Máximo de 512 ações por passo');out.push([name,obj?.id??obj,...args])}
function log(...args){send('log',null,args.map(String).join(' ').slice(0,512))}
const console={log,warn:log,error:log}
function move(o,x=0,y=0,z=0){send('move',o,x,y,z)}
function position(o,x,y,z=0){send('position',o,x,y,z)}
function velocity(o,x,y,z=0){send('velocity',o,x,y,z)}
function impulse(o,x,y,z=0){send('impulse',o,x,y,z)}
function rotate(o,x=0,y=0,z=0){send('rotate',o,x,y,z)}
function scale(o,x,y=x,z=x){send('scale',o,x,y,z)}
function color(o,value){send('color',o,value)}
function effect(o,name){send('effect',o,name)}
function animate(o,name){send('animate',o,name)}
function spawn(type,x=0,y=1,z=0,color='#e89d42',name=type,body='livre'){send('spawn',null,type,x,y,z,color,name,body)}
function destroy(o){send('destroy',o)}
function hud(text,seconds=2){send('hud',null,String(text),seconds)}
function sound(name){send('sound',null,name)}
function addScore(n=1){score+=n;send('score',null,n)}
function win(text='Você venceu!'){send('win',null,text)}
function lose(text='Fim de jogo'){send('lose',null,text)}
function scene(name){send('scene',null,name)}
function runGame(json){
 let d=JSON.parse(json)
 time=d.t;dt=d.dt;score=d.score;objects=d.objects;keys=d.keys;pressed=d.pressed;events=d.events;player=object(d.player);out=[]
 for(let s of list){
  me=s.id?object(s.id):null
  if(s.id&&!me)continue
  state=s.state
  if(!s.started){s.started=true;s.start?.()}
  for(let e of events){
   if(e[0]==='collect')s.onCollect?.(object(e[1])||e[2])
   if(e[0]==='key')s.onKey?.(e[1])
   if(e[0]==='touch'||e[0]==='trigger'||e[0]==='exit'){
    if(s.id&&s.id!==e[1]&&s.id!==e[2])continue
    let first=s.id===e[2]||(!s.id&&player?.id===e[2])?e[2]:e[1]
    let a=object(first),b=object(first===e[2]?e[1]:e[2])
    if(e[0]==='touch')s.onCollision?.(b,a)
    if(e[0]==='trigger')s.onTrigger?.(b,a)
    if(e[0]==='exit')s.onExit?.(b,a)
   }
  }
  s.update?.(dt)
 }
 return JSON.stringify(out)
}
`
function wrapper(src, key) {
  return (
    '(function(){\n' +
    src +
    '\n;list.push({id:' +
    JSON.stringify(key) +
    ',state:{},' +
    ['start', 'update', 'onCollision', 'onTrigger', 'onExit', 'onCollect', 'onKey']
      .map((k) => k + ': typeof ' + k + '==="function"?' + k + ':null')
      .join(',') +
    '})\n})()'
  )
}
export class Runtime {
  async setup(scripts) {
    const M = await init()
    this.rt = M.newRuntime()
    this.rt.setMemoryLimit(18 * 1024 * 1024)
    this.rt.setMaxStackSize(512 * 1024)
    this.rt.setInterruptHandler(() => performance.now() > this.until)
    this.ctx = this.rt.newContext()
    try {
      this.eval(PRELUDE, 'atom-kernel.js', 1000)
      for (const { src, key, label } of scripts)
        if (src?.trim()) this.eval(wrapper(src, key), label + '.js', 220)
      this.run = this.ctx.getProp(this.ctx.global, 'runGame')
    } catch (e) {
      this.dispose()
      throw e
    }
  }
  eval(src, name, ms) {
    this.until = performance.now() + ms
    const result = this.ctx.evalCode(src, name)
    this.check(result, name)
    result.value.dispose()
  }
  check(r, name) {
    if (!r.error) return
    this.until = performance.now() + 50
    let value
    try {
      value = this.ctx.dump(r.error)
    } finally {
      r.error.dispose()
    }
    let hint = String(value?.stack || '')
      .split('\n')
      .slice(0, 2)
      .join(' ')
      .trim()
    fail(name + ' • ' + (value?.message || String(value)) + (hint ? ' · ' + hint : ''))
  }
  tick(state) {
    let ctx = this.ctx,
      body = ctx.newString(JSON.stringify(state))
    this.until = performance.now() + 45
    try {
      const res = ctx.callFunction(this.run, ctx.undefined, body)
      this.check(res, 'Script')
      try {
        let output = ctx.getString(res.value)
        if (output.length > 300000) fail('O script gerou comandos demais.')
        let list = JSON.parse(output)
        if (!Array.isArray(list) || list.length > 512) fail('Retorno de script inválido.')
        return list
      } finally {
        res.value.dispose()
      }
    } finally {
      body.dispose()
    }
  }
  dispose() {
    if (this.run?.alive) this.run.dispose()
    if (this.ctx?.alive) this.ctx.dispose()
    if (this.rt?.alive) this.rt.dispose()
  }
}
export async function testScript(src) {
  const vm = new Runtime()
  try {
    await vm.setup([{ src, key: null, label: 'Código' }])
  } finally {
    vm.dispose()
  }
  return true
}
export const snippets = {
  Controles:
    "// Adicione à cena. Aplique impulso no jogador ao apertar F.\nfunction onKey(code) {\n  if (code === 'KeyF' && player) {\n    impulse(player, 0, 6, 0)\n    sound('jump')\n    hud('Salto extra!', 1)\n  }\n}",
  Giro: '// Adicione a uma peça visual.\nfunction update(dt) {\n  rotate(me, 0, 90 * dt, 0)\n}',
  Plataforma:
    '// Use em um objeto cinemático.\nlet y\nfunction start() { y = me.y }\nfunction update(dt) {\n  position(me, me.x, y + 1.1 * Math.sin(time * 1.8), me.z)\n}',
  Colisão:
    "// Use em um objeto fixo ou livre.\nfunction onCollision(other) {\n  if (other?.id === player?.id) {\n    color(me, '#ff752c')\n    effect(me, 'fogo')\n    sound('hit')\n  }\n}",
  'Chuva de bolas':
    "// Adicione à cena.\nlet count = 0\nfunction update(dt) {\n  if (time > count * 0.65 && count < 15) {\n    spawn('esfera', Math.sin(time) * 3, 6, 0, '#f68f40')\n    count++\n  }\n}",
  Coleta:
    "function onCollect(item) {\n  sound('coin')\n  hud('Pontos: ' + score, 2)\n  if (score >= 3) win('Tesouro recuperado!')\n}",
  Porta:
    "// Adicione a um sensor e crie uma segunda cena.\nfunction onTrigger(other) {\n  if (other?.id === player?.id) scene('Cena')\n}",
  Cronômetro:
    "function start(){ hud('Você tem 30 segundos!', 3) }\nfunction update(dt){\n  if (score >= 3) win()\n  else if (time >= 30) lose('Tempo esgotado')\n}",
}
