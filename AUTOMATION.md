# Automação do Atom

## Cliente MCP

Execute `npm ci` na pasta extraída. Configure seu cliente para iniciar o servidor com Node por stdio. Adapte o caminho ao diretório extraído. Use o comando node diretamente para manter stdout reservado ao protocolo.

```json
{
  "mcpServers": {
    "atom": {
      "command": "node",
      "args": ["C:/Projetos/Atom/mcp.mjs"]
    }
  }
}
```

Cada processo usa uma cena privada no Chromium em memória. Ela começa em Modelo. A aba pessoal do editor e seus projetos não são acessados. Antes de encerrar, use atom_export com json para guardar o trabalho. O servidor grava arquivos com nomes únicos em exports/. Não há chamada a provedor de IA. Se usar um cliente ligado à nuvem, considere quais dados o cliente vai repassar ao modelo.

| Ferramenta | Uso |
| --- | --- |
| atom_schema | Consultar tipos, configurações e exemplo de objeto |
| atom_state | Ler IDs, seleção, revisão e transformações |
| atom_read | Consultar um objeto por id |
| atom_new | Substituir a cena privada por um modelo inicial |
| atom_preview | Simular operations sem gravar. IDs novos são temporários |
| atom_apply | Aplicar operations na revision atual. Em caso de conflito, reler o estado |
| atom_mesh | Obter vértices, triângulos, degenerados e área no espaço local de uma malha simples |
| atom_script | Verificar JavaScript na VM do editor ou compilar C++ com language cpp |
| atom_undo | Desfazer uma edição |
| atom_export | Gerar json, glb, obj, stl, png, rojo, html ou zip |

[tools.json](tools.json) contém os JSON Schemas de entrada usados pelo SDK e pelo Ajv. Os lotes têm até 500 operações. Propriedades específicas da cena passam pela validação adicional do editor. Os resultados são JSON em content[0].text. Verifique isError antes de avançar.

## Uma transação

Leia atom_state, simule com atom_preview passando apenas operations e depois envie o objeto abaixo para atom_apply, substituindo 1 pela revisão lida. Sem id, a operação usa a última seleção. Use sempre o ID retornado quando houver nomes repetidos.

```json
{
  "revision": 1,
  "operations": [
    {"op":"add","tipo":"cubo","props":{"bevel":0,"nome":"Bloco"}},
    {"op":"convert"},
    {"op":"subdivide"},
    {"op":"keyframe","time":0},
    {"op":"set","props":{"pos":[0,2,0],"efeito":"faíscas","fxWind":[0.3,0,0]}},
    {"op":"keyframe","time":1}
  ]
}
```

- **retarget** usa from e id. O mapping opcional relaciona nomes de origem e destino. Primeiro aplica esse mapa, depois nomes iguais e por fim caminhos de índices de irmãos em esqueletos personalizados. Mantém posição, rotação e escala de raiz do destino. A ordem dos irmãos deve ser compatível ou mapeada. Não há IK nem ajuste automático das proporções.
- **skin** conserva a deformação destrutiva com links em triplas (dois índices e peso do segundo) ou oito valores por vértice (quatro índices seguidos de quatro pesos). matrices contém até 128 matrizes 4×4 em ordem de coluna relativas à pose de vinculação.
- Para um esqueleto animado, use **add** ou **set** em malha com props.skin. bones contém até 128 entradas com name, parent (índice anterior ou -1) e pos (translação local de repouso). indices e weights têm quatro entradas por vértice. Pesos entre zero e um são normalizados no modelo. Grave rotações locais em graus com pose e keyframe. Use slerp true para rotação esférica. Para desvincular, defina skin como null, pose como {} e remova as poses incompatíveis das chaves. Veja examples/skin-job.json.
- **material** salva até 64 nós em matGraph. color usa value em #RRGGBB. mix usa os índices a e b e factor. multiply multiplica duas cores. checker e noise usam a, b e scale inteiro de 1 a 64. surface encerra o grafo com color, metal, rough e glow. As referências começam em zero.
- **script** define código JS da cena ou, com id, do objeto. A operação command obedece ao mesmo limite de formas simples do chat.
- O exemplo completo de cliente está em tests/protocol.mjs. Veja tests/features.mjs para pesos, materiais e poses.

## Linha de comando e navegador

```sh
node agent.mjs examples/triangle-job.json exports/triangle
node agent.mjs examples/animation-job.json exports/animation
node agent.mjs examples/skin-job.json exports/skin
```

A CLI aceita template ou project com o caminho de um JSON salvo, operations e formats. Caminhos relativos partem do diretório de execução. A CLI valida as operações antes de abrir Chromium. Nomes repetidos recebem um prefixo numérico.

Na aba do editor, o console expõe window.atom. Use uma cena 3D vazia para este exemplo.

```js
atom.command('quadrado azul; círculo')
const id = atom.create('cubo', { pos: [3, 1, 0], bevel: 0 })
atom.preview([{op:'convert', id}, {op:'subdivide'}])
atom.batch([{op:'convert', id}, {op:'subdivide'}])
console.log(atom.inspectMesh(id))
await atom.download('glb')
```

Use atom.load para abrir um projeto e atom.project para ler uma cópia. O MCP não oferece leitura arbitrária de caminhos locais.

## C++ e Rojo

- `await atom.exportCpp("void start(){ addScore(1); }")` retorna source e wasm em base64 sem modificar a cena. Sem argumento usa a fonte do módulo ativo. Para aplicar use atom.cpp. O MCP aceita `{"language":"cpp","source":"void start(){}"}` em atom_script e informa valid e bytes. O compilador opcional precisa estar disponível na pasta do editor ou carregado na sessão. O padrão de atom_script continua sendo JS.
- Use `await atom.download("rojo",false,{wedges:true})` ou `{"format":"rojo","wedges":true}` em atom_export. Inspecione report.json antes de importar o RBXM. O MCP não exporta EXE.
