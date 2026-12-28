# Atom Studio 0.6.0 · Verificação no Windows

## Execução

- Node.js v26.13.1, Chromium via Playwright e Zig 0.14.1. Os testes usaram os pacotes de desenvolvimento já instalados e o compilador local clang-wasm-0.3.0.zip.
- `./build-native.ps1 -Zig zig` terminou com código 0. Gerou o núcleo WASM e o lançador Windows x64. `npm run build` terminou com código 0.
- `npm test` terminou com código 0 e 14 de 14 suítes aprovadas, inclusive native. Nenhuma suíte pulada. O teste de 20 mil triângulos mede somente a mediana de 15 chamadas a view.sync, sem desenhar o quadro.
- `rojo build test-results/default.project.json -o ../Atom06.rbxm` retornou `Built project to Atom06.rbxm`. `rojo build test-results/wedges.project.json -o ../Wedges06.rbxm` retornou `Built project to Wedges06.rbxm`. Os modelos estão em examples/Shapes.rbxm e examples/Wedges.rbxm.
- Uma execução anterior terminou em 12/13 por redeclaração de variável no novo teste regression. Corrigido e repetido. O sandbox impediu a resolução de caminhos pelo esbuild em uma tentativa. O build foi repetido com permissão no Windows. Após a formatação, o bundle foi reconstruído e as primeiras sete suítes foram repetidas individualmente.
- O erro proposital de Cena.cpp e o timeout de Código.js testam diagnósticos e interrupção de laços. O aviso de inicialização do Rapier e o aviso de leitura do Canvas 2D continuam presentes. O 404 local ao testar a distribuição sem compilador é intencional.

## Limites da evidência

- Os testes conferem PE, conteúdo exportado e execução dos dois EXEs inválidos com retorno 3. O lançamento de um EXE válido no navegador padrão e a assinatura digital não foram testados. Não há assinatura nem verificação criptográfica de integridade.
- O teste do encerramento envia SIGTERM por EventEmitter ao mesmo manipulador e confirma a desconexão de um Chromium real. Não envia um sinal Unix externo no Windows. O teste de pageerror injeta um erro antes de publicar e verifica a ausência de arquivo. O teste de porta ocupada e o de operação inválida iniciam processos reais.
- Web Audio foi verificado com PCM silencioso, sem avaliação auditiva. GLB foi verificado estruturalmente e nos fluxos internos de exportação e reimportação. Não houve importação manual no Blender, Unity ou Roblox Studio. Não houve ensaio em macOS ou Linux.
- A interpolação esférica usa Three.js no cliente. O WASM preserva o caminho linear. O bake de quatro influências trata posição e normal, sem canal de tangentes personalizado. A navegação continua em grade e o raycast C++ usa caixas delimitadoras. A edição de pesos é via dados. O grafo gera cor e propriedades PBR, sem shaders personalizados.

## Saída de npm test

```text
> atom-studio-local@0.6.0 test
> node build.mjs --probe && node tests/run.mjs

TEST regression
PASS validation, migration, WASM NaN and bounds
PASS PE and Windows rejection of truncated or corrupt payloads
PASS Web Audio • 12 simultaneous sources, one decoded buffer, three gains and stop
view.sync 20000 triangles median 0.10000000009313226 ms
PASS pageerror before write and SIGTERM handler closed Chromium
PASS UI, engine, physics, playback, server, CLI and mesh regression
TEST components
PASS project migration, shapes, particle motion and simulated audio lifecycle
TEST evolution
GLB [
  2,    true, 2,
  1,    65,   true,
  true
]
PASS visual material graph, persistent skin, hierarchy retarget and animated textured GLB
TEST features
PASS HTTP, shapes, refusal, retarget, skinning, mesh analysis and PBR graph
TEST protocol
PASS MCP C++ 287
PASS MCP stdio, 10 tools, revision guard, schema, preview, rollback and Rojo export
TEST integration
PASS Novo projeto pela interface
PASS Fogo em cena vazia, remoção, desfazer e refazer
PASS Fogo na seleção sem criar cubos repetidos
direct [ 0, 0.5, 0 ] [ 0.85151, 0.5, 0.24369 ]
gizmo [ 0, 1.2434, 0 ]
PASS Arraste direto 3D e alça Y
PASS Inspetor e sólidos distintos
PASS API em lote, rollback e validação
face 12 vértices · 2 faces
PASS Modelagem • extrusão, contorno, subdivisão, projeção UV e pincel
PASS Mapa de blocos, borracha e arraste em 2D
PASS Linha do tempo e interpolação
warning using deprecated parameters for the initialization function; pass a single object instead
PASS Programação JS, teclado, Play, pausa, passo e parada
timeout Código.js • interrupted · at <anonymous> (Código.js:2)     at <eval> (Código.js:4)
PASS Interrupção de script infinito
Luma [ -0.584641695022583, 1.9279162883758545, 1.5800000429153442 ]
PASS Movimento 3D e restauração íntegra
PASS Persistência em recarga
PASS Download e reimportação GLB
obj 1999
stl 1284
json 10550
png 36738
PASS OBJ, STL, JSON e imagem
warning using deprecated parameters for the initialization function; pass a single object instead
PASS HTML em execução, ZIP e conteúdo do executável
OK 16
TEST animation
animação Atom 10 12
Cena total GLB 3778500
PASS pose articulada, interpolação, GLB animado, reimportação de clipe e cena
TEST camera
PASS câmera auxiliar, escolha de qualidade e PNG sem guias
TEST navigation
PASS A* C++ • quinas bloqueadas e desvio [
   0,  6, 11, 16, 21,
  22, 23, 19, 14,  9,
   4
]
warning using deprecated parameters for the initialization function; pass a single object instead
[{"dim":"2D","last":[3.082014799118042,-0.6564698219299316,0],"log":[[-3.95,0,0],[-2.4,-1.13,0],[-0.96,-2.47,0],[1.04,-2.51,0],[2.51,-1.22,0],[3.08,-0.66,0],[3.08,-0.66,0],[3.08,-0.66,0],[3.08,-0.66,0],[3.08,-0.66,0]],"patrol":[-3.8000316619873047,-2.3000259399414062],"escaped":[1.221738338470459,4.267289161682129,0],"excursion":2.514069080352783,"errors":[]},{"dim":"3D","last":[2.9708895683288574,0.49876073002815247,0.47759103775024414],"log":[[-3.95,0.54,0],[-2.35,0.5,1.04],[-0.95,0.5,2.34],[1.03,0.5,2.36],[2.46,0.5,0.95],[2.97,0.5,0.48],[2.97,0.5,0.48],[2.97,0.5,0.48],[2.97,0.5,0.48],[2.97,0.5,0.48]],"patrol":[-3.8510398864746094,-2.2510337829589844],"escaped":[1.2405461072921753,0.4987642168998718,4.285992622375488],"excursion":2.3902039527893066,"errors":[]}]
PASS rotas 2D e 3D com obstáculos, perseguição, patrulha, fuga e Inspetor
TEST pixels
warning Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true. See: https://html.spec.whatwg.org/multipage/canvas.html#concept-canvas-will-read-frequently
PASS pintura, espelho, histórico, múltiplos quadros, persistência e textura 3D 2816
TEST playthrough
warning using deprecated parameters for the initialization function; pass a single object instead
[{"mode":"maze","score":3,"position":[570,6.69,-1.92,0.56,3],"hud":"3 / 3Você venceu!Jogar novamente","errors":[]},{"mode":"side","score":4,"position":[262,10.99,3.21,0.59,4],"hud":"4 / 4Você venceu!Jogar novamente","errors":[]},{"mode":"island","score":3,"position":[131,2.48,1.76,-1.29,3],"hud":"3 / 3Você venceu!Jogar novamente","errors":[]}]
PASS finais 2D e 3D por controle real da simulação
TEST release
warning using deprecated parameters for the initialization function; pass a single object instead
[ 16, 1, 6, 2 ]
PASS exportação das cores, seis áreas UV e animação em lote
TEST screen
{
  msg: 'Pronto. Arraste as peças no visor ou escolha Play para jogar.',
  markup: 'Atom\n' +
    'Arquivo\n' +
    'Editar\n' +
    'Objeto\n' +
    'Janela\n' +
    'Ajuda\n' +
    'Vale dos Cristais\n' +
    '3D\n' +
    'Salvando…\n' +
    'Conectar\n' +
    'Cena\n' +
    'Modelagem\n' +
    'Animação\n' +
    'Código\n' +
    'Play\n' +
    'Assistente\n' +
    'Exportar\n' +
    'Hierarquia\n' +
    'Ilha da Aurora\n' +
    'Terreno e trilha\n' +
    'Vegetação\n' +
    'Santuário\n' +
    'Cristais de luz\n' +
    'Luma\n',
  renderer: true
}
warning using deprecated parameters for the initialization function; pass a single object instead
errors []
TEST native
CPP Scripts salvos no projeto.
[
  { text: 'Scripts aplicados', type: 'info', at: '10:33:09' },
  {
    text: 'Em jogo • WASD ou setas, Espaço para pular, P para pausar, Esc para parar',
    type: 'info',
    at: '10:33:10'
  },
  { text: 'Código C++ válido!', type: 'info', at: '10:33:10' }
]
PASS compilação C++20, contador persistente, teclado, pontuação e efeito na partida
warning using deprecated parameters for the initialization function; pass a single object instead
PASS jogo C++ autossuficiente
erro proposital Cena.cpp:1:24: error: use of undeclared identifier 'erro'
    1 | void update(float dt){ erro(); }
      |                        ^~~~
1 error generated.
Error: process exited with code 1.
PASS diagnóstico de C++ e interrupção de laço infinito
Suítes aprovadas 14 / 14
```

## Repetição após a formatação

Cada nome de suíte abaixo foi executado com `node tests/NOME.mjs`.

```text
regression
PASS validation, migration, WASM NaN and bounds
PASS PE and Windows rejection of truncated or corrupt payloads
PASS Web Audio • 12 simultaneous sources, one decoded buffer, three gains and stop
view.sync 20000 triangles median 0.10000000009313226 ms
PASS pageerror before write and SIGTERM handler closed Chromium
PASS UI, engine, physics, playback, server, CLI and mesh regression
components
PASS project migration, shapes, particle motion and simulated audio lifecycle
evolution
GLB [
  2,    true, 2,
  1,    65,   true,
  true
]
PASS visual material graph, persistent skin, hierarchy retarget and animated textured GLB
features
PASS HTTP, shapes, refusal, retarget, skinning, mesh analysis and PBR graph
protocol
PASS MCP C++ 287
PASS MCP stdio, 10 tools, revision guard, schema, preview, rollback and Rojo export
integration
PASS Novo projeto pela interface
PASS Fogo em cena vazia, remoção, desfazer e refazer
PASS Fogo na seleção sem criar cubos repetidos
direct [ 0, 0.5, 0 ] [ 0.77501, 0.5, 0.22788 ]
gizmo [ 0, 1.26276, 0 ]
PASS Arraste direto 3D e alça Y
PASS Inspetor e sólidos distintos
PASS API em lote, rollback e validação
face 12 vértices · 2 faces
PASS Modelagem • extrusão, contorno, subdivisão, projeção UV e pincel
PASS Mapa de blocos, borracha e arraste em 2D
PASS Linha do tempo e interpolação
warning using deprecated parameters for the initialization function; pass a single object instead
PASS Programação JS, teclado, Play, pausa, passo e parada
timeout Código.js • interrupted · at <anonymous> (Código.js:2)     at <eval> (Código.js:4)
PASS Interrupção de script infinito
Luma [ -0.5013084411621094, 1.9279162883758545, 1.5800000429153442 ]
PASS Movimento 3D e restauração íntegra
PASS Persistência em recarga
PASS Download e reimportação GLB
obj 1999
stl 1284
json 10548
png 36813
PASS OBJ, STL, JSON e imagem
warning using deprecated parameters for the initialization function; pass a single object instead
PASS HTML em execução, ZIP e conteúdo do executável
OK 16
animation
animação Atom 10 12
Cena total GLB 3778496
PASS pose articulada, interpolação, GLB animado, reimportação de clipe e cena
```

## CLI

`node agent.mjs examples/skin-job.json ../cli06`

```text
Jogo 3D Cena principal 1 objetos
[work]\cli06\Jogo 3D.atom.json
[work]\cli06\Jogo 3D.glb
```

## Distribuição extraída

`node smoke.mjs` no ambiente de montagem, com o editor extraído isoladamente sem node_modules e sem ZIP de compilador. Teste do carregamento sob demanda, diagnóstico de C++, chat, Rojo e Play. O caminho local da pasta de trabalho foi abreviado nos registros.

```text
Atom em http://127.0.0.1:18731/

error Failed to load resource: the server responded with a status of 404 (Not Found)
PASS missing compiler diagnostic
warning using deprecated parameters for the initialization function; pass a single object instead
[ 1015, true, false ] []
PASS standalone clean distribution
```
