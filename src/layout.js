import { RELEASE } from './version.js'
import { I, logo, b, menuB } from './icons.js'
export function mount(game) {
  document.body.className = game ? 'standalone' : 'editor'
  document.body.innerHTML =
    '<header id="menuBar"><div class="brand">' +
    logo +
    '<strong>Atom</strong></div><nav id="mainMenu">' +
    menuB('file', 'Arquivo') +
    menuB('edit', 'Editar') +
    menuB('object', 'Objeto') +
    menuB('window', 'Janela') +
    menuB('help', 'Ajuda') +
    '</nav>' +
    '<div id="projectName"></div><div class="grow"></div><span id="saveState"></span>' +
    b('shortcuts', 'Keyboard', 'Atalhos de teclado') +
    b('link', 'Plug', 'Integração local e agentes', 'Conectar') +
    '</header><div id="ribbon"><div class="flex leftCommands">' +
    b('new', 'FilePlus2', 'Novo projeto • Ctrl Alt N') +
    b('open', 'FolderOpen', 'Abrir projeto • Ctrl O') +
    b('save', 'Save', 'Salvar neste navegador • Ctrl S') +
    '<i class="sep"></i>' +
    b('undo', 'Undo2', 'Desfazer • Ctrl Z') +
    b('redo', 'Redo2', 'Refazer • Ctrl Y') +
    '<i class="sep"></i>' +
    '<nav id="spaces">' +
    [
      ['cena', 'Box', 'Cena'],
      ['modelo', 'Waypoints', 'Modelagem'],
      ['animar', 'Clapperboard', 'Animação'],
      ['codigo', 'Braces', 'Código'],
    ]
      .map(([k, i, l]) => b('space:' + k, i, l, l))
      .join('') +
    '</nav></div>' +
    '<div id="transport">' +
    b('play', 'Play', 'Play • F5', 'Play', 'id="play"') +
    b('pause', 'Pause', 'Pausar / Continuar • P', '', 'id="pause" disabled') +
    b('stop', 'Square', 'Parar • Esc', '', 'id="stop" disabled') +
    b('step', 'StepForward', 'Avançar um passo de física', '', 'id="step" disabled') +
    '</div>' +
    '<div class="flex rightCommands">' +
    b('openChat', 'MessagesSquare', 'Assistente local', 'Assistente') +
    '<i class="sep"></i>' +
    b('export', 'Upload', 'Exportar modelos e jogos', 'Exportar', 'class="exportBtn"') +
    '</div></div>' +
    '<main id="work"><aside id="hierarchy" class="pane"><div class="tabline"><div class="paneTitle">' +
    I('ListTree') +
    'Hierarquia</div><div class="grow"></div>' +
    b('addMenu', 'Plus', 'Adicionar objeto • Shift A', '', 'class="activePlus"') +
    '</div>' +
    '<div class="filter">' +
    I('Search', 14) +
    '<input autocomplete="off" id="treeFilter" placeholder="Buscar na cena" aria-label="Buscar na cena">' +
    b('clearSearch', 'X', 'Limpar busca') +
    '</div><div id="sceneRoot"></div><div id="tree" class="scroll"></div>' +
    '<div id="treeFoot" class="footline"></div></aside>' +
    '<div id="viewport" class="pane"><div class="tabline sceneTabs"><div id="viewTabs">' +
    b('scene', 'Box', 'Cena editável', 'Cena') +
    b('game', 'Gamepad2', 'Visualizar câmera do jogo', 'Jogo') +
    b('uv', 'Grid2x2', 'Editor UV', 'UV') +
    '</div><div class="grow"></div><div class="viewAux flex">' +
    b('picture', 'MonitorPlay', 'Prévia da câmera do jogo') +
    b('sceneSettings', 'SlidersHorizontal', 'Configurar ambiente e câmera') +
    b('grid', 'Grid2x2', 'Exibir grade • G') +
    b('sky', 'CloudSun', 'Céu da cena') +
    b('shade', 'Blend', 'Sombreamento') +
    b('frame', 'Scan', 'Enquadrar tudo • Shift F') +
    '<i class="sep"></i></div>' +
    b('big', 'Maximize', 'Ampliar ou restaurar • Shift Espaço', '', 'id="big"') +
    '</div>' +
    '<div id="contextBar"></div><div id="viewArea"><section id="stage"><canvas id="cv" tabindex="0" aria-label="Visor interativo do Atom"></canvas>' +
    '<div id="cameraPreview" hidden><div>' +
    b('game', 'Video', 'Abrir a câmera do jogo', 'Jogo') +
    '<div class="grow"></div>' +
    b('picture', 'X', 'Fechar prévia') +
    '</div></div><div id="toolRail"></div><div id="cornerAxis"></div><div id="viewLabel"></div><div id="viewFoot"></div><div id="gameHUD"></div><div id="runtimeButtons"></div><div id="hint" role="status"></div></section>' +
    '<section id="uvArea" hidden><div class="strip" id="uvCommands"></div><canvas id="uvCanvas"></canvas></section></div></div>' +
    '<aside id="rightPane" class="pane"><div class="tabline"><nav id="rightTabs">' +
    b('inspect', 'SlidersHorizontal', 'Propriedades', 'Inspetor') +
    b('world', 'Globe2', 'Cena e física', 'Mundo') +
    b('openChat', 'MessagesSquare', 'Assistente local', 'Chat') +
    '</nav><div class="grow"></div>' +
    b('itemMenu', 'MoreHorizontal', 'Ações da seleção') +
    '</div>' +
    '<div id="inspector" class="scroll"></div><section id="assistant"><div id="aiTitle">' +
    I('MessagesSquare', 16) +
    '<strong>Assistente</strong><span class="offline"><i></i>Local</span><div class="grow"></div>' +
    b('aiPrefs', 'Settings2', 'Configurar assistente') +
    b('toggleChat', 'ChevronUp', 'Expandir ou recolher') +
    '</div>' +
    '<div id="chatHistory" class="scroll" aria-live="polite"></div><form id="chatForm"><textarea id="cmd" placeholder="Ex. cubo azul ou círculo…" aria-label="Comando do assistente" rows="2" spellcheck="false"></textarea><div class="flex chatActions">' +
    b('quickChat', 'Plus', 'Exemplos de pedidos') +
    '<span id="chatTarget"></span><div class="grow"></div><button id="send" aria-label="Enviar" type="submit" title="Enviar • Enter">' +
    I('ArrowUp', 17) +
    '</button></div></form></section></aside>' +
    '<section id="bottomPane" class="pane"><div class="tabline"><nav id="bottomTabs">' +
    [
      ['assets', 'FolderOpen', 'Projeto'],
      ['console', 'Terminal', 'Console'],
      ['timeline', 'Clapperboard', 'Animação'],
      ['code', 'Braces', 'Código'],
      ['tiles', 'Grid2x2', 'Mapa 2D'],
    ]
      .map(([k, i, t]) => b('tab:' + k, i, t, t))
      .join('') +
    '</nav><div class="grow"></div>' +
    b('growDock', 'Maximize2', 'Expandir painel') +
    b('smallDock', 'ChevronDown', 'Recolher painel') +
    '</div>' +
    '<section class="dock" id="assets"><div class="folders"><div class="folderHead">' +
    I('Folder', 14) +
    ' Biblioteca</div><div id="folders" class="scroll"></div></div><div class="files">' +
    '<div class="strip"><div id="crumb"></div><div class="grow"></div><div class="filter tiny">' +
    I('Search', 13) +
    '<input id="assetFilter" placeholder="Filtrar" aria-label="Buscar recursos"></div>' +
    b('import', 'Import', 'Importar recursos', 'Importar') +
    b('prefab', 'PackagePlus', 'Salvar seleção como prefab') +
    '</div><div id="assetList" class="scroll"></div></div></section>' +
    '<section class="dock" id="console" hidden><div class="strip">' +
    b('clearLogs', 'Trash2', 'Limpar mensagens', 'Limpar') +
    '<span id="logCount"></span></div><div id="logs" class="scroll"></div></section>' +
    '<section class="dock" id="timeline" hidden></section><section class="dock" id="code" hidden></section><section class="dock" id="tiles" hidden></section></section>' +
    '<div class="resizer" id="rLeft" data-resize="left"></div><div class="resizer" id="rRight" data-resize="right"></div><div class="resizer" id="rBottom" data-resize="bottom"></div></main>' +
    '<footer>' +
    b('showLeft', 'PanelLeft', 'Alternar Hierarquia') +
    b('smallDock', 'PanelBottom', 'Alternar painel inferior') +
    b('showRight', 'PanelRight', 'Alternar Inspetor') +
    '<i class="sep"></i><button id="msg" data-act="tab:console" title="Abrir o Console"></button><div class="grow"></div><span id="stats"></span><span class="statusBrand">Atom ' +
    RELEASE +
    '</span></footer>' +
    '<div id="popup" hidden class="scroll"></div><dialog id="modal"><div class="modalHeader"><h2 id="modalTitle"></h2><div class="grow"></div>' +
    b('close', 'X', 'Fechar') +
    '</div><div id="modalContent"></div><div id="warning" role="status"></div></dialog>' +
    '<input type="file" accept=".json" id="projectFile" hidden><input type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.glb,.gltf,.obj,.stl,.wav,.mp3,.ogg,.m4a,.js,.json" id="importFile" multiple hidden>'
}
