# Atom Studio 0.6.0

Editor web local em português com Three.js, Rapier e um núcleo de cálculo C++20 compilado para WebAssembly. A interface, o modelo de projeto e a coordenação da simulação são JavaScript. O lançador Windows abre um navegador.

## Abrir o editor

1. Extraia o ZIP inteiro para uma pasta gravável. Use Node.js 22 ou superior e um navegador com WebGL 2.
2. No Windows, execute **Start.cmd**. Em outros sistemas, rode `node server.mjs` e visite http://127.0.0.1:8731/. Mantenha o terminal aberto.
3. Abra **Novo projeto** e escolha 3D ou Modelo. Experimente no assistente `quadrado azul; triângulo; retângulo verde; círculo`.
4. Guarde uma cópia em **Exportar → Projeto Atom**. Os dados automáticos do navegador dependem do endereço usado. Para migrar um projeto aberto por arquivo ou em outra porta, exporte JSON na versão antiga e importe nesta.

A distribuição já contém dist/. O editor funciona sem instalar pacotes npm e sem baixar modelos. Abrir index.html diretamente não é suportado. Os jogos exportados em HTML continuam independentes do servidor.

## Assistente e automação

O assistente usa regras locais. Ele aceita até 12 formas numa solicitação de até 512 caracteres. Separe as formas com ponto e vírgula ou uma por linha. Um item inválido cancela o pedido inteiro. Use “ajuda” para ver exemplos.

| Pedido | Forma criada |
| --- | --- |
| quadrado, retângulo | Caixa fina com lados iguais ou proporção 2 por 1 |
| triângulo, círculo | Sólido fino voltado para o eixo Z |
| cubo, esfera, cilindro, cone, prisma, pirâmide | Primitiva da biblioteca |
| anel, hexágono, cápsula, plano | Forma da biblioteca |

Aceita nomes sem acento e cores como azul, verde, rosa, vermelho e laranja. Os objetos são posicionados em sequência no eixo X com uma estimativa de espaço livre. A estimativa considera a transformação dos grupos e as rotações das caixas delimitadoras. Em 2D use a biblioteca. Efeitos, personagens, scripts e cenários continuam disponíveis nos painéis e pela API. A integração externa é separada e opcional. Veja [AUTOMATION.md](AUTOMATION.md).

## Editar e exportar

- Em **Modelagem**, converta uma peça em malha. Selecione uma face e use extrusão, subdivisão ou UV. Faça uma cópia antes de combinar sólidos.
- Em **Animação**, registre poses em tempos diferentes. O formato GLB transporta canais animados e materiais. OBJ e STL exportam geometria estática.
- Em **Partículas**, ajuste vento, gravidade e escala final. O vento e a gravidade atuam durante a vida de cada partícula. Em 2D o eixo Z fica fixo.
- Importe áudio próprio na biblioteca. O script `sound("nome do recurso")` toca um efeito. A reprodução pode depender de uma interação com o navegador.
- Em **Código**, teste scripts JS com Play. Use Parar para restaurar a edição. A exportação EXE é um lançador x64 sem assinatura que grava o HTML temporário e abre o navegador. O rodapé ATOMHTML e o tamanho são verificados, sem autenticação de conteúdo. Depois de fechar o jogo, o HTML com nome Atom seguido de dígitos hexadecimais pode ser removido manualmente de %TEMP%.
- **Roblox Studio** produz um ZIP Rojo da cena ou seleção. Extraia o ZIP e execute `rojo build default.project.json -o Atom.rbxm`. Importe o modelo no Studio. São peças ancoradas, uma unidade por stud. Cubos, esferas, cilindros e círculos recebem cor, transparência e transformação global. Arestas arredondadas ficam retas. Confira report.json para objetos omitidos. Malhas livres, cisalhamento, scripts, texturas, física dinâmica, animações, áudio e partículas não são convertidos.

### Materiais e animação

No Inspetor de uma primitiva 3D, abra **Grafo de material**. Escolha cor, mistura, multiplicação, ruído ou xadrez. Cada cartão referencia nós anteriores por índice. Escolha a entrada da superfície e confirme em Aplicar. O projeto guarda o grafo. O GLB recebe os parâmetros PBR e uma textura de 128 × 128 nos padrões procedurais. Para voltar à textura da peça, abra o grafo e clique em Desvincular. Use malha com UVs para os padrões.

O exemplo `examples/skin-job.json` cria uma malha com pesos e duas poses. Use a CLI descrita em AUTOMATION.md e abra o JSON gerado no editor. Edite os ângulos no Inspetor e grave poses na linha do tempo. Use a API para definir ossos e pesos. O editor não inclui pintura de pesos. Alterações de topologia exigem desvincular a malha.

No painel Mundo, ajuste os volumes geral, música e efeitos. O Web Audio decodifica uma vez por recurso na partida. Clique ou pressione uma tecla se o navegador bloquear o áudio. Em navegadores sem AudioContext, o modo de compatibilidade usa até oito efeitos simultâneos.

Em Exportar, **Roblox com prismas** gera duas cunhas ancoradas para cada triângulo ou prisma elegível. O formato padrão permanece igual. A exportação aproxima chanfros por arestas retas e requer importação manual no Roblox Studio.

## C++ opcional

Para escrever novos scripts C++ no editor, coloque **clang-wasm-0.3.0.zip** ao lado de Start.cmd, sem extrair. Também pode escolher esse ZIP pelo botão de pasta no painel de código. O pacote é solicitado apenas ao compilar. O núcleo WebAssembly e a execução de scripts já compilados independem desse arquivo.

O arquivo contém o manifesto, memfs, Clang, LLD e sysroot de @live-codes/clang-wasm 0.3.0. O antigo AtomCpp.bin contém os mesmos cinco arquivos. O botão de pasta ainda aceita o original. Consulte LICENSES.txt.

## Física, edição e desempenho

- O projeto continua no formato 4. A chave atom.active.v4 aponta para o último ID em IndexedDB (atom.studio.project). Se ele não estiver disponível e atom.migrated.v4 ainda não existir, a chave antiga atom-v1 é lida e migrada como uma cópia com novo ID e sufixo “importado”. A chave original é mantida. atom.migrated.v4 registra o ID importado após a gravação. Guarde uma cópia do JSON antes de migrar. Referências quebradas, articulações incompatíveis e valores fora das faixas aceitas agora geram erro.
- No Play, scale é bloqueado com aviso para corpos físicos. Altere as dimensões antes de jogar. A rotação respeita fixRot e em 2D só usa Z. Molas usam stiffness, springDamping, anchor e remoteAnchor locais. killY define a altura de queda.
- O raio do pincel é mundial. O anel é desenhado fora do objeto, e o cálculo de influência considera a escala mundial em cada eixo. Transformações com cisalhamento podem divergir. Aumente a resolução antes de esculpir, se necessário. Loop suaviza a subdivisão, Taubin reduz o encolhimento da suavização. Verifique emendas UV e superfícies abertas antes de operações booleanas.
- O diagnóstico de topologia usa os índices da malha. Vértices duplicados em costuras podem aparecer como bordas. Navegação por grade e teste de raio dos scripts C++ usam aproximações. O raio mede caixas mundiais. getRotation e getScale são locais. Use `#define ATOM_EXPLICIT_NAMESPACE` no início do código para exigir atom:: nos scripts novos.
- ATOM_SWIFTSHADER=1 habilita a opção de renderização por software no Chromium da automação quando necessário.

## Desenvolvimento

- `npm ci` instala as versões do lockfile para desenvolver, automatizar e testar. O pacote npm do compilador é necessário para reconstruir o worker. O download de desenvolvimento é maior que a distribuição do editor.
- `npm run build` compila a interface em dist/ e recria as licenças. O CSS é separado. physics.js e sandbox.js são carregados sob demanda e incorporados ao HTML ao exportar jogos.
- `npm run toolchain` também gera o ZIP opcional a partir dos arquivos do pacote npm.
- `./build-native.ps1 -Zig zig` em PowerShell com Zig 0.14.1 recompila native/core.wasm e native/player.exe, depois monta a interface. O núcleo implementa navegação, movimento, escultura, deformação, análise de triângulos, pesos e interpolação.
- `npm test` executa as suítes. O teste de compilação de scripts requer o ZIP opcional. Os artefatos ficam em test-results/ e exports/. Para localizar Chromium, defina ATOM_CHROME com o caminho do executável quando necessário.
- O único servidor HTTP, server.mjs, atende no loopback e restringe caminhos e métodos. O editor usa a porta 8731 por padrão. A CLI e o MCP usam portas temporárias, uma por sessão.

Veja [TESTS.md](TESTS.md) para os resultados e limites desta versão.
