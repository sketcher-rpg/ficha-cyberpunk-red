# Arquitetura

O site é uma página só (`index.html`), servida pelo GitHub Pages. O `index.html` e a pasta `site/` são **gerados** e
não ficam no repositório: o código está em `src/`, e a ação Publicar monta tudo quando algo entra na `main`.
O CSS e o JavaScript grandes saem em arquivos próprios em `site/` (`01-estilos-<impressão>.css`,
`06-comunidade-<impressão>.js`…): o nome muda quando o conteúdo muda, então o navegador e o service worker
guardam cada um até a versão seguinte. Os scripts pequenos do `<head>` (modo escuro, RPG escolhido) ficam
no `index.html` pra rodar antes de a página aparecer. Termos de Uso e Privacidade são páginas próprias
(`termos.html`, `privacidade.html`, em `src/publico/`). Separar a ficha, a Comunidade e os livros em páginas
HTML diferentes não compensa: cada troca recarregaria a página, reconectaria o Firebase e releria o banco.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/pagina.html` | Esqueleto da página. A ordem das inclusões aqui é a ordem em que o CSS e o JS entram na página. |
| `src/paginas/` | O HTML de cada parte da tela, um arquivo por página: `barra`, `menu`, `anotacoes`, `historia`, `livros`, `livros-leitor`, `ficha-edicao`. A ficha (páginas 1–3) fica em `src/sistemas/<id>/ficha/paginas.html`; a Comunidade é montada pelo JS. O build junta tudo num `index.html` só (o site continua uma página única, pra Comunidade, a ficha e o modo offline seguirem juntos). |
| `src/estilos/<área>/` | CSS por área: `nucleo`, `celular`, `anotacoes`, `historia`, `livros`, `comunidade`. |
| `src/estilos/nucleo/tema-escuro.css` | A paleta do modo escuro: só troca o valor das variáveis de cor (ver "Claro e escuro"). |
| `src/scripts/<área>/` | JavaScript por área (mesmas áreas do CSS). |
| `src/sistemas/<id>/` | O que é de cada sistema de RPG. `ficha.js` registra a ficha (montar os campos, cálculos), `ficha.css` o visual dela e `ficha/paginas.html` as páginas (vão num `<template>`). No Cyberpunk RED, `ficha/` ainda tem o desenho das 3 páginas (`pagina-N.svg`, arte do PDF oficial) e o mapa de campos (`campos.json`: onde fica cada campo em cada página). |
| `src/publico/` | Copiado como está pra raiz do site: ponte do Firebase (`fb.js`), configuração, leitor de PDF local (`livros_local.js` + `lib/`), PWA (`manifest.webmanifest`, `sw.js`), ícones, imagens de exemplo. |
| `src/fontes/` | O build copia pra `site/` com a impressão digital no nome; o `<head>` pede cedo (preload) e o `sw.js` guarda. |
| `src/icones/` | Ícones do artista (SVG como ele exporta). O build enxuga e embute em `estilos/nucleo/icones.css`. |
| `src/inicio/` | O desenho da tela inicial em SVG (um por tamanho de tela, a moldura, o canto e os ícones dos sistemas), gerado dos arquivos do desenho. A moldura, o canto e os ícones entram no JS da tela (`nucleo/escolha-rpg.js`); cada arte vira um arquivo em `site/` e o aparelho baixa só a do tamanho dele (`cabeca/arte.js`), as outras só se a tela mudar de tamanho. |
| `tools/` | `build.mjs` (monta o site), `camadas.mjs` (camadas e @scope do CSS) e `barreiras.mjs` (confere as barreiras). Só Node, sem dependências. |
| `tests/` | Testes de ponta a ponta (Playwright) e comparação visual. |
| `firebase/firestore.rules` | Regras do banco. São publicadas à mão no console do Firebase. |
| `servidor/` | Servidor da sala ao vivo (Cloudflare Worker + Durable Object, plano grátis): hoje o chat da mesa, sem gastar leitura do Firestore. A Cloudflare publica sozinha a partir do GitHub. Ver `servidor/LEIA-ME.md`. |
| `app/` | App do Windows (Electron). Abre o site online; o GitHub monta o instalador. |
| `docs/` | Esta documentação, o plano de refatoração e a configuração do Firebase. Os kits `dominio-sketcher-rpg/` (repositório `sketcher-rpg.github.io`, prova do app Android) e `endereco-antigo/` (repositório `matheusbarraso.github.io`, devolve as fichas de quem usava o endereço antigo) vão em repositórios à parte. |

## CSS: barreiras por tela

Cada regra do CSS de uma tela fica presa a ela: pela raiz da tela (`.p6 …`, ou `:where(.p6) …`, que não muda o peso
da regra) ou por um nome com o prefixo dela (`.cm-…`, `.lv-…`, `.sk-cria-…`). Assim uma regra de uma tela não pega
elemento de outra. O `npm run conferir` falha se aparecer regra sem barreira nas pastas de tela (`tools/barreiras.mjs`,
com as raízes e prefixos de cada área). Peça usada por várias telas vai em `estilos/nucleo/pecas.css`, dizendo quem usa.

## CSS: camadas e @scope

O build põe cada arquivo de CSS numa camada (`@layer base, nucleo, telas, celular, escuro, ajustes`, nessa ordem): uma
regra de camada de cima ganha de qualquer uma de baixo, sem depender de peso, então não precisa de `!important` pra uma
tela passar por cima do núcleo. A lista de cada arquivo, e as poucas regras que ficam numa camada diferente da do arquivo
(pra nada mudar na tela), estão em `tools/camadas.mjs`; arquivo de CSS novo tem que entrar lá, senão o build para.
Nas telas, a regra que passa pela raiz (`.p6 …`, `:where(#comu) …`) vai pra dentro de `@scope (raízes da tela)`: o
navegador prende a regra na tela. Como navegador sem `@scope` jogaria fora o bloco inteiro, o build gera duas versões do
CSS (com e sem `@scope`) e um script no `<head>` carrega a certa (`window.CSSScopeRule`; nos testes, `localStorage`
`sk-sem-scope=1` força a versão sem). O sino, a conta e os avisos da Comunidade ficam presos onde aparecem:
`:where(.toolbar,#lvbar,#comu)` nos botões, `:where(.cm-pop)` nos painéis, `:where(.cm-toasts)` nos avisos.

## Claro e escuro

As cores neutras das telas saem de variáveis em `estilos/nucleo/base.css`: superfícies (`--bg`, `--campo`, `--paper`,
`--cartao`, `--janela`, `--barra`, `--faixa`), textos (`--ink`, `--tx1`, `--tx2`, `--tx3`), contornos (`--linha`,
`--risco`, `--contorno`) e a cor do site como letra (`--red-tx`). O branco e o preto de lá valem na impressão; na tela
quem dá o valor é `estilos/nucleo/tema-claro.css` (cinza-lilás, contorno no grupo, cor do site só no que importa) ou
`estilos/nucleo/tema-escuro.css`, cada um com uma paleta própria; nenhuma regra é copiada. Regra nova usa a variável: `background:#fff` numa tela fica
branco também no escuro. As variáveis `--e-*` (dos temas) e `--c-*` (só do claro) aparecem com o valor de
base do lado (`var(--e-recuo,#efefef)`). O que é sempre escuro nos dois modos (barra de cima, menus de vidro, barras da leitura)
tem as próprias cores. As telas de HUD (Anotações, Quadro, Criação rápida, ficha rápida) têm variáveis próprias, trocadas no
`tema-claro.css`; o que a pessoa escreveu ou desenhou nelas é gravado sempre na cor clara e no claro só aparece mais escuro. A impressão sai sempre no claro.
Quem nunca escolheu tema segue o do aparelho (`prefers-color-scheme`), inclusive se ele mudar com o site aberto; a chave
"Modo escuro" do menu da conta grava a escolha em `cpr-escuro`, e daí em diante vale ela (script no `<head>` de `pagina.html`).
O escuro tem três tons: Grafite (o principal), Preto e Vinho. A escolha aparece embaixo da chave quando o escuro está ligado e
fica em `sk-escuro-tom` / `html[data-escuro]`; no Vinho as superfícies puxam pra cor do site.

## Build

```
npm run build       # gera o site em montado/ (index.html + site/ + arquivos de src/publico/); os testes usam essa pasta
npm run conferir    # falha se o site não monta ou se tem CSS sem barreira (o GitHub roda isso a cada envio)
```

`montado/` está no `.gitignore`: nunca vai no commit, então duas tarefas ao mesmo tempo não batem nos arquivos gerados.
Quem publica é `.github/workflows/publicar.yml` (Settings → Pages → Source precisa estar em **GitHub Actions**). Se a
montagem falhar, o site fica na versão anterior.

Diretivas que o build entende (em `src/pagina.html` e nos arquivos incluídos):

- `{{> caminho}}` — conteúdo de `src/caminho`, como está.
- `{{base64 caminho}}` — o arquivo em base64 (imagens embutidas no CSS).
- `{{arquivo caminho}}` — copia o arquivo pra `site/` (as fontes) e vira o nome dele lá, com a impressão digital.
- `{{svg caminho}}` — o SVG enxuto como `data:` URL (`tools/svg.mjs`). Ícone novo: põe o `.svg` em `src/icones/`
  e uma linha `--ic-<nome>` + `.ic-<nome>` em `icones.css`. No HTML: `<i class="ic ic-<nome>" aria-hidden="true"></i>`;
  no JS: `icone('<nome>')`. Na Comunidade, `btn('＋ Texto')`, `btn('← Texto')`, `btn('Texto ›')` já viram ícone.
  O desenho é corpo preto com contorno branco; em fundo escuro (barras pretas, modo escuro) o CSS inverte (`filter:invert`).
- `__CPR_BUILD__` — vira a impressão digital da versão; o site compara com a do servidor e avisa
  quando sai versão nova.

- `__CSP__` — a proteção contra código malicioso (`tools/csp.mjs`): a lista do que pode rodar na página e com quem ela
  conversa. O navegador barra o resto. **Serviço novo de fora (script, conexão, janela, imagem) entra lá**; os `<script>`
  de dentro da página entram sozinhos, e `onclick="…"` no HTML não roda. Os testes falham se ela barrar algo do site.

O build também confere a sintaxe de todo `<script>` montado e avisa sobre arquivos de `src/` que ninguém inclui.

## Como as partes conversam (estado atual)

Herança do jeito que o site cresceu — a refatoração vai trocando isso por módulos com contratos claros
(ver `PLANO.md`).

- **Script principal** (ficha, celular, leitor, anotações, história): os arquivos de `src/scripts/` e as
  fichas de `src/sistemas/` que entram no mesmo `<script>` dividem o escopo global. Funções globais usadas
  pelo resto: `$()`, `el()`, `showPage(i)`, `applyScale()`, `openMenu(abrir)`, `save()`, `load()`,
  `lerCampos()`, `recalc()`, `setMob()`, `setLand()`,
  `aoEsc()`, `abrirEscolhaRpg()`, `applyTheme(cor)` / `corDaFicha()` (cor do site, `nucleo/cores.js`),
  `dobrar(cabeçalho, corpo, fechar, animar)` (abre/fecha uma seção do menu ☰ com o glitch, `nucleo/dobra.js`).
- **Efeitos**: glitch ao passar o mouse em itens do menu e botões (`nucleo/glitch.js` + `glitch.css`) e glitch
  ao abrir/fechar as seções do menu (`nucleo/dobra.js` + `dobra.css`); no leitor de livros, as duas barras e o
  painel (páginas salvas, busca, estante) somem e se montam em cubos (`livros/cubos.js`, `efeitoCubos()`: recorta
  o elemento com `clip-path: path()` e desenha os cubos num canvas). Todos respeitam "menos movimento".
  O menu ☰ tem cara de visor (scouter): pontas afiadas e lascas nas bordas por `clip-path`, luzinha, mira e
  réguas na cor do site (`estilos/nucleo/menu-scouter.css`); as lascas só mordem a margem, nunca o texto. O painel
  é vidro transparente tingido com a cor do site (dá pra ver a página atrás, só levemente borrada): bordas
  acesas e texto claro com sombra nos dois modos; o canto de baixo à direita é cortado (com uma lasquinha) e o
  vidro tem trincas finas só no espaço vazio no fim da lista (a lista é uma coluna e o `::after` ocupa a sobra)
  e na beirada direita, nunca atrás do texto. Abrindo, o menu desliza inteiro e, quando para, o caco do canto
  quebrado fica preto e cai (`nucleo/menu-quebra.js`, chamado pelo `openMenu()`; o desenho do canto lá tem que bater com o
  clip-path do CSS). As cores neutras ficam em variáveis `--vd-*`
  (iguais nos dois modos).
  Tamanho dos botões: `estilos/nucleo/botoes.css` põe `zoom:var(--zb)` em todo `<button>` (fora os cartões
  `.sk-escolha`); `--zb` é 1,25 por padrão e a pessoa escolhe de 50% a 300% numa barra (100% no meio) no menu da conta → Aparência
  (`scripts/cabeca/botoes.js`, salvo em `sk-botoes`, aplicado já no `<head>`); as barras da leitura de livros crescem em altura (o painel e a página acompanham) e as barras do
  celular que já repartem a largura (anotações) ficam só mais altas. Quem mede posição dentro de um botão
  (ex.: `glitch.js`) tem que converter pela escala (`getBoundingClientRect().width / offsetWidth`).
  O menu da conta (`#cm-conta-painel`) é o mesmo vidro de visor (`estilos/comunidade/conta-visor.css`, cores em
  `--cv-*`): títulos com led e régua, mira no cabeçalho, Perfil/Sessões lado a lado. Abrindo, ele liga como um
  visor: aparece uma linha acesa, o vidro desce em degraus com uma linha de varredura (`@property --cv-y` no
  clip-path), as partes entram uma a uma e os títulos se decodificam (`ligarVisor()` em `comunidade/novidades.js`;
  a classe `cv-abre` só fica durante o efeito).
- **Peças de tela do núcleo**: `criarMoldura()` (`nucleo/moldura.js`, a moldura de folha com cantos
  cortados) e o cartão de escolha `.sk-escolha` / `.sk-esc-*` (`estilos/nucleo/escolha.css`). A Comunidade
  e a escolha de RPG usam as mesmas.
- **Comunidade** (`src/scripts/comunidade/`): é uma função só, cortada em arquivos por recurso —
  `estado.js` abre a função e declara o estado `S`; `combate-menu.js` fecha. Usa as globais acima e
  expõe pontes `window.__cm*`. Todo ouvinte do banco passa por `sub()` (`assinaturas.js`): se o servidor
  recusar (regras novas ainda não publicadas, acesso recém-liberado), ele liga de novo sozinho algumas vezes
  (5 s, 15 s… até 5 min) enquanto a tela ainda precisar.
- **Pontes `window.__*`**: a ficha expõe `__fichaColetar`, `__fichaAplicar`, `__fichaLocal`,
  `__fichaRemota`, `__fichaVoltarLocal`; anotações e quadro expõem `__notes*`/`__board*`; o leitor expõe
  `__livro*`; o modo escuro, `__cprEscuro`; o Firebase, `__cmLogin`, `__cmLogout`, `__cmConta` (com `provedor`:
  `google` ou `senha`) e, pra conta de e-mail e senha, `__cmEntrarEmail`, `__cmCriarConta` e `__cmEsqueciSenha`.
- **Firebase sob demanda** (`scripts/cabeca/firebase.js`, curto, no `<head>`; o resto em `nucleo/firebase.js`): o `fb.js` (e os ~180 KB do Firebase que ele
  busca no Google) só é baixado quando precisa. Vem na abertura se a pessoa tem conta neste aparelho
  (`sk-conta-vista`, login guardado pelo próprio Firebase no IndexedDB, a aba já usou o Firebase — `sk-fb` no
  sessionStorage — ou voltando do login por redirecionamento) ou se o site está sem `firebase-config.js`. Sem conta,
  vem só quando a pessoa pede pra entrar: `__cmLogin` já existe antes (carrega e chama o de verdade; se a carga passou
  de 1 s, pede um toque de novo pra a janela do Google não ser bloqueada), `contaEmail` chama `__fbCarregar()` e
  `window.claude.use()` também carrega. Apertar um botão de entrar (ou chegar nele pelo teclado) já começa a baixar; passar o mouse não, porque a caixa de entrar aparece debaixo do mouse ao escolher Mestre/Player.
  `__fbPrecisa` diz à Comunidade se conecta na abertura; sem conta, ela fica em `S.semConta` e mostra o Entrar.
  O App Check continua dentro do `fb.js`, antes do Firestore.
- **Conta por e-mail e senha**: as janelas de Entrar, Criar conta e Esqueci a senha ficam em `nucleo/conta-email.js`
  (`contaEmail.abrir(modo, { antes })`, no visual da tela inicial), usadas pela tela inicial e pela Comunidade (lobby e
  menu da conta, que antes de entrar anota `cpr-com-poslogin` pra voltar pra entrada dela, sem a tela inicial no meio). Depois de entrar, o fb.js recarrega,
  igual ao Google. Excluir a conta de e-mail pede a senha (`pedirTexto`, em `nucleo/confirmar.js`). A tela inicial
  mostra a última conta vista neste aparelho (`sk-conta-vista`) até o Firebase chegar. O provedor E-mail/senha precisa
  estar ligado no console (`FIREBASE.md`, passo 2).
- **Troca de página**: `showPage(i)` avisa antes (`sk:trocando-pagina`) e depois (`sk:pagina`), com
  `{ detail: { pagina } }`. Quem precisa reagir escuta o evento — não embrulhe a função.
- **Tecla Esc**: quem abre algo por cima registra `aoEsc(prioridade, fechar)` (ver `nucleo/esc.js`); um Esc
  fecha só a camada aberta de maior prioridade. Janelas modais tratam o próprio Esc e marcam o evento.
- **Páginas separadas ou rolando como PDF** (`nucleo/sequencia.js`, o CSS em `nucleo/palco.css`): a pessoa escolhe no menu da
  conta → Aparência (`jeitoPaginas`, em `comunidade/conta.js`), e fica no aparelho (`sk-paginas`); quem nunca escolheu vê separadas, uma por vez. Rolando (`.stage.rolar`), as páginas da ficha, Anotações e Quadro ficam
  uma embaixo da outra e quem rola é a janela, como num leitor de PDF. A página aberta (`.sheet.active`) é a que está na tela:
  quando a rolagem para, `sequencia` troca ela e manda os mesmos eventos com `rolando: true` (quem faz animação de entrada pega
  leve nesse caso). `showPage(i, f)` rola até a página. Quem muda tamanho passa por `applyScale()`, que segura a pessoa no mesmo
  ponto (giro, zoom, janela). Livros fica fora: é o leitor de tela cheia, com rolagem própria. O Quadro chega em repouso, com uma
  capa que deixa a página rolar (`usar()` em `historia/quadro.js`); tocar nele, ou abrir pelo menu, põe em uso. Ficha guardada
  mostra só as páginas da ficha; mestre sem ficha, só a escolha. Página fora da tela não é desenhada (`content-visibility`) e o
  Quadro só monta quando falta uma tela pra chegar nele.
- **Memória do navegador cheia** (`scripts/nucleo/aviso-cheio.js`): quem grava ficha, anotações, quadro ou marcações chama
  `avisoCheio(oque, erro, repetir)` quando falha e `avisoCheio(oque, null)` quando salva; a faixa fica embaixo da barra até tudo
  voltar a caber, com o botão que baixa a cópia do que está na tela.
- **Ficha no celular em pé** (`nucleo/nitidez.js`): abre no tamanho de leitura, com uma coluna do desenho na largura da tela, e a
  rolagem de lado para no começo de cada coluna (`colunas` do sistema, em `nucleo/sistemas.js`). "Página inteira" vale até a
  pessoa ampliar de novo; deitado abre na página inteira.
- **Ficha do player em dois aparelhos** (`scripts/comunidade/fichas-players.js`): cada aparelho guarda a `base`, a última ficha
  que ele e o servidor tinham igual, e junta o que mudou de cada lado. Ficha vazia nunca vai por cima de uma preenchida; se
  as duas estão preenchidas e não dá pra juntar, vale a do servidor (a que o mestre vê) e a do aparelho vai pra página Fichas.
  Cada gravação leva a ficha inteira, então vai junto a hora em que cada campo mudou (`carimbos: { ts, c: { campo: hora } }`; no
  navegador, `cpr-com-ficha-horas-<rpg>`): quando duas gravações se cruzam, em cada campo vale a mais nova, e quem percebe que
  falta algo no servidor manda de novo. O mestre grava com `fichaDoMestre()`. Quem gravar uma ficha de player sem os carimbos
  (página antiga) cai na conta de antes, pela `base`. Só vai pelo servidor da sala: as regras do Firestore não aceitam o campo.
- **A mesma ficha em duas abas** (`scripts/nucleo/persistencia.js`): a ficha guardada é uma só pro navegador. Cada aba lembra como
  ela estava da última vez que olhou; antes de salvar, e no evento `storage`, põe na tela os campos que outra aba mudou e ela não.
  No mesmo campo vale a última. Se as duas salvam no mesmo instante e uma não viu a outra, quem nota que perdeu algo recém-salvo
  salva de novo. Anotações, quadro e livros têm chaves próprias e ainda não fazem isso.
- **Entrada, Suas sessões e Fichas** têm um desenho só, de menu de jogo (`estilos/comunidade/menu-jogo.css` e `fichas.css`), parente
  do menu ☰, da sala e de Livros: o que a pessoa usou por último abre a tela, grande, numa placa de visor (`.sk-placa`), e as linhas de
  lista acendem no mouse e no teclado (`.sk-tira`), as duas em `estilos/nucleo/pecas.css`. Nomes na letra de cartaz da sala; o nome do RPG
  na entrada usa a letra falhada (`fontes/sk-falha.woff2`, feita por `tools/fonte-falha.py`). A tela do player ainda usa o desenho antigo.
- **Página Fichas** (`scripts/comunidade/pagina-fichas.js` + `estilos/comunidade/fichas.css`; os dados ficam em `fichas-guardadas.js`):
  a última ficha mexida é a capa, as outras vêm embaixo, em retratos. Segurar uma ficha (450 ms, dedo ou mouse) marca ela, que fica na cor do
  site; com alguma marcada, um toque marca as outras e a barra de ações entra no lugar do título. Pelo teclado: Marcar no menu ⋮,
  Esc desmarca. O voltar do aparelho também desmarca (`CAMADAS` em `nucleo/voltar.js`). O botão Livros abre o leitor; com uma
  ficha guardada aberta, o menu ☰ tem as páginas dela e Livros.
- **Ficha padrão do mestre** (`fichas-guardadas.js`, `porPadrao()`): no menu ⋮ de cada ficha, "Tornar padrão" abre as
  sessões em que a pessoa é mestre, e ela escolhe uma ou mais (`padraoEm: [ids]` na cópia, só neste aparelho; cada sessão tem uma só).
  Nelas, o mestre cai nessa ficha ao entrar, como o player, com a sala a um toque; o que ela muda vai pra cópia e os players não veem. A ficha de um player ou NPC aberta pelo mestre
  passa na frente, e a padrão volta quando ele fecha. Sem padrão (ou com ela apagada) o mestre cai na sala.
  `padrao: true` é da primeira versão, que valia em todas: segue valendo onde não tem uma escolhida, até a pessoa abrir a janela e salvar. É separada de "Usar nas
  sessões", que troca a ficha com que a pessoa joga como player. Classe no `body`: `cm-padrao` (a guardada solta é `cm-guardada`).
- **Ficha rápida do mestre** (`scripts/comunidade/ficha-rapida.js`): 1 clique num card de Fichas ou Combate abre a janela curta;
  2 cliques abrem a completa. O que aparece sai de `SISTEMA.fichaRapida.resumo(dados)` (`sistemas/cpr/ficha-rapida.js`);
  sistema sem `fichaRapida` abre direto a completa. Só a vida é gravada por ali.
- **Páginas dos livros em segundo plano** (`publico/livros_fundo.js`, um worker que abre o PDF do IndexedDB): desenha a página, lê o texto e
  acha as letras fora da linha da tela, pra rolagem não engasgar. O trabalho em si está em `publico/livros_paginas.js`, que a tela usa
  (`pagina` em `livros_local.js`) quando o navegador não tem worker com `OffscreenCanvas` ou a página usa troca de tons. A camada de
  texto é montada aos poucos, nos momentos livres.
- **Zoom e busca do livro** (`livros/marcacoes.js`): no gesto (Ctrl + rodinha, dois dedos, A−/A+) só a pilha de páginas é esticada, com
  `transform`; quando ele acaba vira `--lvz` com a rolagem no mesmo ponto, e a página da tela é desenhada maior (`__livroNitida`). A busca
  roda enquanto a pessoa digita, em fatias, e cada busca nova cancela a anterior. Com mais de uma palavra vale a frase inteira; se ela não
  existe no livro, as páginas com todas as palavras. As setas da barrinha `#lvachados` andam por
  `ocorrencias()`, a mesma conta que faz as marcas, então a marca `data-n` da página é a vez que a seta procura.
- **Fila das páginas dos livros** (`livros_local.js`, `livros/fila-pdf.js`): desenha uma página por vez; a pedida por último vai primeiro. Na rolagem (`buildStack` em `livros/marcacoes.js`), as páginas perto da tela são pedidas da mais longe pra mais perto (a do meio da tela sai primeiro, depois as seguintes e só então as anteriores) e a que se afasta antes de começar sai da fila (`__livroCancelar`). O player baixa o livro da mesa em blocos de 8 MB, 3 por vez (`comunidade/arquivos.js`).
- **Painel do livro** (Páginas salvas, Buscar, Estante; `estilos/livros/painel.css`) e a janela de salvar página (`estilos/livros/pagina-salva.css`): peças cheias, sem contorno, com um corte só, embaixo à direita (`--corte`, 12 px; dentro de botão com zoom, dividido por `--zb`). A cor do grupo chega por `--g` na tira e nas páginas dele.
- **Estante dos livros**: começa vazia. `LIVROS` também guarda os que o sistema só conhece de nome (`sistemas.js`) e os que saíram do aparelho mas têm página salva; `naEstante()` (`livros/marcacoes.js`) diz quais aparecem: com PDF no aparelho ou mandados pra mesa. Página salva de um livro fora da estante abre o aviso dele (`__livroFora`), e o PDF adicionado ali volta na página salva.
- **Leitor de livros** (`paginas/livros-leitor.html`, `estilos/livros/leitura.css`): a página fica entre duas barras: em cima o livro (menu, nome, busca, painel, conta), embaixo a leitura (`#lvpe`: régua, página, letra, salvar). No PC, quando
  cabe (`umaBarra` em `livros/marcacoes.js`, `.lv-uma`), a leitura sobe pro centro da barra de cima, a régua vira a linha de baixo dela e `--lv-pe` é 0. As alturas
  são `--lv-topo` e `--lv-pe`; tocar na página esconde as duas (`body.lv-limpa`). A régua mostra o quanto já passou e as páginas
  salvas na cor do grupo. O painel (`#lvdrawer`: Páginas salvas, Buscar, Estante) cobre a tela até 699 px e é uma coluna à
  direita dali pra cima. A Estante e o aviso de tela cheia sem livro (`#lv-falta`, `body.lv-sem`) são de `publico/livros_local.js`.
- **Palavras pesquisadas marcadas na página, na cor secundária** (`marcarBusca` em `livros/marcacoes.js`): caixas em `.lv-marcas`, em %
  da página, no lugar que cada letra tem no próprio PDF (`__livroLetras`, que refaz as contas do desenho do pdf.js; a camada de texto
  usa outra fonte e não serve). Mesma regra da busca (sem acento nem maiúscula). Some ao limpar a busca. PDF só de imagem não tem o que marcar.
- **Girar o celular lendo um livro** (`livros/marcacoes.js`, o ponto de leitura): a cada rolagem o leitor anota a página, quanto dela já passou e o meio pro lado (zoom); quando a área de leitura muda de tamanho, um `ResizeObserver` volta pra esse ponto antes de a tela ser desenhada. Rolagem sem gesto nos 600 ms depois da mudança é do navegador e é desfeita.
- **Puxador do livro no celular** (`livros/puxador.js`): na leitura, só no celular, um puxador grande na borda direita
  desce e sobe o livro (arrastar, com a página num balão; tocar no trilho pula pra lá). Some com a gaveta aberta.
- **Voltar do aparelho/navegador** (`nucleo/voltar.js`): cada passo que a pessoa dá (trocar de tela — tela inicial,
  entrada, sessões, perfil, sala e aba, página da ficha — ou abrir algo por cima: menu ☰, Criação rápida, janelas,
  painéis; a lista está em `CAMADAS`) vira uma entrada no histórico (`pushState`, só com toque ou tecla, senão o Chrome
  pula a entrada). O voltar fecha o que está por cima com um Esc de mentira e depois volta pra tela anterior
  (`__comuLugar.ir` na Comunidade, `showPage` na ficha, `abrirEscolhaRpg` na tela inicial); do primeiro passo pra trás,
  sai do site. Os Termos não saem com o voltar. Algo novo por cima que deva fechar com o voltar: o seletor em `CAMADAS`
  e um `aoEsc`.
- **Sessões e sistemas**: a sessão guarda o RPG (`sistema`); `comunidade/sistema-sessao.js` troca o Sketcher
  quando a pessoa entra numa sessão de outro RPG e continua a entrada depois de recarregar (`sk-entrar` no
  sessionStorage). Ferramentas que dependem das regras de um sistema olham `SISTEMA.recursos`.
- **Acesso de mestre**: permissão da conta (`chaves/{uid}` no banco), conferida em `comunidade/acesso-mestre.js`
  (`S.lob.acessoMestre`) e pelo servidor (`mestreOk()`).
- **Eventos**: `cm-fechou` (Comunidade fechou), `cm-asset` (imagem chegou), `livros-mudaram`,
  `cpr-escuro` (tema trocou), `cm-gate-fim` (Comunidade liberou a ficha).

## Sistemas de RPG

O Sketcher roda **um sistema por carregamento** — trocar recarrega a página.

1. `scripts/cabeca/sistema.js` (no `<head>`, antes de tudo) decide qual: `#rpg=<id>` no endereço →
   última escolha (`sk-sistema`) → quem já tinha ficha do Cyberpunk RED fica nele → senão é a primeira
   visita (`html.sk-escolher`). Anota em `<html data-sistema="…">`.
2. `scripts/nucleo/sistemas.js` é o registro: `SISTEMAS` (id, nome, `previa` — uma frase curta —,
   páginas da ficha, `recursos` = ferramentas da Comunidade que valem pro sistema), `SISTEMA` (o aberto),
   `chaveLocal(nome)` / `chaveDe(sistema, nome)` (chave no navegador) e `trocarSistema(id)`.
3. `scripts/nucleo/escolha-rpg.js` é a **tela inicial** (o portal do Sketcher, desenho do Matheus): abre sozinha toda vez
   que o site abre (por cima da entrada da Comunidade, sem fechar até escolher) e por `abrirEscolhaRpg()`. São três
   composições fixas, uma por tamanho de tela — computador 1440×924, tablet 820×1159 e celular 390×1509 (o modo vai
   em `#sk-rpg[data-modo=pc|tab|cel]`, a partir de 1100 e 600 px de largura) —, e a composição inteira aumenta ou
   diminui pra caber (zoom em `--ini-z`: no celular ocupa a largura; nos maiores cabe na largura e cresce até caber em
   pé). Por baixo vai o desenho em SVG daquele tamanho (`src/inicio/arte-*.svg`: fundo, mascote, portal, enfeites e os
   textos fixos, já na fonte certa), a moldura esticada na página toda (`moldura-*.svg` + `canto.svg`) e as imagens de
   `publico/inicio/` (textura roxa, pergaminho, mascote). Por cima, nas coordenadas do desenho: os cards dos sistemas
   (ícones em vetor, `src/inicio/icone-*.svg`), a dica, o **Começar**, o card da conta, a engrenagem (configurações:
   "Efeitos arcanos" — estrelas piscando e a luz do portal, `sk-inicio-efeitos` — e a conta) e o "Bora jogar?" (também
   começa). Tocar num card marca; Começar entra. Quem volta já encontra o RPG de antes marcado (é só o Começar).
   Os cards são os do desenho (`CARDS_INICIO`): Cyberpunk RED, Dungeons & Dragons, Ordem Paranormal e "Em breve";
   o que não está em `SISTEMAS` aparece e avisa "em breve" (pra ligar um, registra o mesmo id). Fontes Alegreya e
   Caveat em arquivo próprio (`fontes/sk-*.woff`, só os caracteres usados); cores em variáveis (o modo escuro não mexe).
   A ordem ao abrir é sempre:
   Termos, se faltar aceitar (`termos.js` abre por cima de tudo, até da tela inicial) → escolher o RPG → entrada da
   Comunidade (sessões). Não pergunta no meio de um caminho: link com `#rpg=`, volta do login, entrada numa
   sessão de outro RPG (`sk-entrar`) e recarga pedida pelo site (`sk-pular-rpg` no sessionStorage, vale uma vez;
   os testes usam o mesmo pra pular a tela).
   Começar cai sempre na entrada, também pelo "Trocar de RPG" no meio de uma ficha ou sala (`sk-rpg-escolhido` →
   `irEntrada()` em `comunidade/painel.js`), nunca direto em Player ou Mestre: `S.lob.entrada` troca só a tela, e a sessão e
   o papel continuam por baixo. Fechar com Esc ou o voltar, sem escolher, fica onde estava.
   O player que entra numa sessão cai na ficha (a sala fica a um toque); o mestre cai na sala, ou na
   ficha padrão dele, se escolheu uma.

4. `scripts/nucleo/ficha.js` põe na tela as páginas de ficha do sistema aberto (`<template id="paginas-<id>">`,
   de `src/sistemas/<id>/ficha/paginas.html`) e completa com vagas escondidas as que ele não usa: as abas
   1–3 são da ficha e Anotações, Quadro (o antigo "História") e Livros são sempre as páginas 3, 4 e 5 (contando do 0).
   A ficha do sistema se registra com `registrarFicha(id, { montar(dados), remontar(dados),
   recalcular(), gatilhoCalculo })` — ver `nucleo/sistemas.js`.

**Criação rápida** (menu ☰ → Ficha → Criar personagem, vale pra qualquer sistema): `scripts/criacao/` + `estilos/criacao/criacao.css` (tela de
HUD: uma moldura só, em SVG de `hud.js`, refeita quando muda de tamanho; o quadro usa a versão cheia dela; passos numa
barra por passo; só o botão de seguir é cheio, sortear é contorno; a partir de 1000 px de
largura vira um menu de jogo, da família de `menu-jogo.css`: passos à esquerda, nomes em letra de cartaz, opções em faixas; tudo a partir de `--red` e `--acc2`). Trocar de
passo atravessa um túnel de anéis com números, queda de energia e dano (`passagem.js`, canvas por cima; o passo novo já
está na tela na hora), e a moldura se desgasta a cada passo (pixels mortos, rachadura). Nada
vem pronto: o mestre monta tudo no Configurar (`editor.js`), em etapas com blocos (texto, roleta, escolha, texto
livre, pontos, valor, página do livro, tabela do livro por opção) que escrevem nos campos da ficha aberta (os
`[data-f]`); uma etapa pode aparecer só pra quem respondeu algo em escolhas de outras etapas (`conds`, todas têm que
valer: ex.: jeito E Papel), e um bloco também (os fluxogramas do Lifepath: "Carreira solo" → "Já esteve num grupo?" →
"Por que saiu"); a resposta de uma escolha escondida não conta. A tabela por opção (`porOpcao`) lê do PDF uma página
com uma coluna por opção de uma escolha (o Papel: perícias, armas, equipamento, cyberware; `gradeDaPagina` de
`pdf.js`), no modo niveis (nome e nível, direto), pontos (os nomes viram pontos pra dividir) ou itens (o que tem "ou"
a pessoa marca); em que campo cada coisa cai é do sistema (`SISTEMA.criacao.porOpcao`: `pericia`, `custo`, `seguir`,
`itens`). As perícias aparecem em ordem alfabética (`SISTEMA.criacao.alfabetica` diz quais campos são); a criação
guardada e as respostas continuam por campo, na ordem da ficha.
Linha de roleta e opção de escolha preenchem mais campos com "texto | CAMPO = valor" (a tabela lida do PDF com
colunas de nome de campo, como INT e REF, já vem assim); no bloco de pontos cada item pode ter mínimo próprio. As dicas do editor trazem exemplos de um
tema sorteado (fantasia, terror, faroeste…), e a aba Livro mostra qualquer página do PDF carregado. O guia
(`guia.js`) mostra as etapas na ordem e termina no Pronto, que preenche a ficha. O ícone de sorteio (`sortear`,
o tambor do artista) fica no Girar da roleta, no Sortear da escolha e dos pontos e no
Sortear tudo da etapa: o guia decide e põe o resultado na hora (a animação de sorteio saiu em dez/2026). A roleta mostra
as linhas pra marcar e "Outra coisa" (pra escrever a sua); sem linhas, se o bloco diz onde está a tabela no livro
(`livro: { pag, tab, col, campos?, segue? }`; numa criação de antes ou da mesa vale a do modelo com o mesmo id), o guia
lê a tabela do PDF que a pessoa pôs em Livros (`tabelasDaPagina` de `pdf.js`), na hora e só na memória; sem o PDF,
um campo pra escrever. `campos`: tabela de atributos (cada linha preenche os 10; "Outros números" e sem o livro: à
mão); `segue`: texto livre com as opções da linha que outra roleta tirou (a língua, das línguas da região). A página
impressa → página do PDF vem do deslocamento mais votado nas páginas em volta (`paginaNoPdf`). Marcar uma opção
(escolha e linha de roleta) abre embaixo o complemento dela, quando tem: o "Sobre" (`| SOBRE = …` na opção, não vai
pra ficha) e o que mais ela põe na ficha (a seta ▾ saiu em dez/2026); quem pode mexer na criação (`D.podeEditar()`) vê o lápis (nome, Sobre e campos ali mesmo; trocar
o nome acompanha nas condições) e um + no fim da lista (menos no Jeito de criar); o + no fim dos passos põe uma etapa nova e abre no Configurar (o botão Configurar do topo saiu em dez/2026). A mudança vai por `D.editar(fn)`: na criação do aparelho e,
se a mesa usa a criação deste mestre, na da mesa na hora. As contas que a ficha não faz
sozinha são do sistema, via `registrarCriacao(id, { depois(o, mexeu, ficha) })` (no CPR,
`sistemas/cpr/criacao-regras.js`: Pontos de Vida, Ferido, Morte e Humanidade, e a Humanidade que o cyberware do
modelo tira; chaves `__` em `o` são contas internas e não vão pra ficha). O modelo do CPR segue o caminho do livro (págs.
40/44): Papel → Lifepath → Atributos → Perícias (Ratos de Rua: as do Papel com nível, pág. 86; Edgerunners: 86 pontos
nelas, de 2 a 6, pág. 88; Pacote Completo: pág. 90) → Modelo do Papel (Ratos de Rua e Edgerunners: armas pág. 98,
equipamento pág. 103, cyberware pág. 117 e 500 eb) ou Compras (Pacote Completo) → Estilo de Vida (pág. 105). O sistema pode ter um `modelo`
(no CPR, `sistemas/cpr/criacao-modelo.json`: a criação do jeito do livro, com as roletas vazias e onde está cada
tabela no livro): todo mundo começa com ele (uma vez só; quem apagar tudo pra montar do zero não ganha de novo, marca
`<chave>-modelo` com a `versao` do modelo; versão que troca tudo (`troca`): quem tem o de antes sem etapas próprias
passa pro novo, guardando as linhas que leu; as outras são `remendos[versão](config)`, que mexem só no que mudou), e quem é mestre
numa sessão sem criação manda a sua sozinho pra mesa. Criação da mesa sem começo (nenhuma etapa com bloco, ou todas
dependendo de uma escolha) conta como mesa sem criação: o player usa a do aparelho, o mestre na sala manda a dele de novo
sozinho, e "Mandar pra mesa" não manda criação assim (e avisa quais etapas da mesa sumiriam). A marca só entra quando a criação coube no
armazenamento: cheio, ela vale na memória e volta a cada abertura; marca sem criação guardada é de quem perdeu tudo assim e
recebe de novo. "Trazer a criação pronta" (na criação vazia, na que só tem etapas em branco e no Configurar) põe de volta
as etapas do modelo que faltam, sem mexer nas da pessoa (`repor()`). As respostas do guia ficam no `sessionStorage` da aba
(`sk-cria-andamento-<id>`) até preencher a ficha. Os dados ficam em `dados.js` (no
aparelho em `sk-cpr-criacao-tabelas` no CPR e `sk-<id>-criacao` nos outros, formato `{v:2, etapas}`; o formato antigo
vira etapas), com arquivo .json e "Mandar pra mesa" (`conteudo/criacao` no servidor da sala, um campo `dados` com o
JSON, até 1,2 MB; `window.__cmCriacao` em `comunidade/assinaturas.js`). Nada do texto do livro vem no site: a
roleta pode ler a tabela de uma página do PDF que o mestre carregou (`pdf.js`, com `__livroItensPag` do
`livros_local.js`).
Pro mestre, abrir pelo menu começa em branco e preencher cria uma ficha nova (NPC na sessão; fora dela, uma guardada na
página Fichas), sem mexer na que está aberta (`fichaDaCriacao`, `comunidade/marca-canto.js`). Pro player, preenche a dele.

**Interruptor Mestre** (barra de abas da Comunidade, `painel.js`): só o mestre vê. Desligado, a barra mostra as abas da
mesa (História, NPCs, Chat, Missões, Perfis); ligado, troca pelas ferramentas do mestre (Fichas, Combate, Geradores,
Netrun, Ver como player). Ligado = a seção `ferramentas` aberta, com `S.ferrVer` dizendo qual ferramenta; desligar volta
pra última aba da mesa (`S.secMesa`). Fica preso no canto direito da barra, também no celular.

**Geradores do mestre** (Comunidade › Ferramentas › Geradores; `comunidade/geradores.js`): inimigos prontos por nível
(Capangas, Tenentes, Minichefes, Chefe; "Quantos" começa no que o livro sugere pros players da mesa; "Criar ficha" põe
nas fichas do mestre como NPC ou monstro, do lado dos inimigos, numerando nomes repetidos), encontro (rolar d100 numa
das tabelas, ver a tabela toda e quem aparece, com o cartão pra criar a ficha) e Arquitetura NET (3d6 andares, D10
pros galhos, lobby nos 2 primeiros andares do principal, o resto na coluna da dificuldade, Programa ou Senha repetido
rola de novo; "Copiar" dá o texto). Tudo sai do PDF do livro na hora e fica só na memória: `scripts/geradores/ler.js`
lê as fichas prontas (`npcsDasPaginas`: nome girado na lateral, atributos "8 (6)" = sem e com armadura, a tabela de
armas/armadura que vem por cima da cópia escondida do modelo, Skill Bases, Cyberware) e as tabelas de encontro
(`encontrosDasPaginas`, `npcsDoEncontro`); a Arquitetura usa `tabelasDaPagina` (tabelas "(Nd6)" começam no N). O que é
do sistema fica em `SISTEMA.geradores` (no CPR, `sistemas/cpr/geradores.js`: as páginas — inimigos 412–416, encontros
417–425, NET 211 —, os níveis e `ficha(npc, nome)`, que leva cada perícia do livro, em inglês, pro campo da ficha:
nível = base − atributo; a habilidade do Papel vira Papel/Habilidade/Nível; cyberware no lugar dele; o que não tem
campo vai pras Notas). O livro usado é o Livro Básico (`livro: 'red'`) ou, sem ele, o escolhido na Criação rápida.

**Dentro do jogo** (sessão aberta): o visual fica em `estilos/comunidade/sala-cyber.css`, só com `.cm-jogo` no painel e
`.cm-jogo-on` no `<body>` (postas por `pintarTopo`). No combate, as abas dão lugar ao Voltar e a ordem de jogada
(`comunidade/ordem-lado.js`) vira uma coluna à direita, que o X fecha e o botão "Ordem de jogada" abre; no celular o botão
abre a lista em tela cheia. A ordem de verdade continua em `mestreEstado/ordem` (só o mestre); a mesa vê um resumo
(`vivo.ordem`: nomes, tipo e a vez; ficha oculta vai como `???`), que `publicarOrdem` grava quando muda. As outras seções
(antes a coluna do lado) ficam no Resumo, um painel que empurra a tela, aberto pelo puxador na beirada direita (`porResumo`). No ataque, quem ataca e quem recebe saem das fichas tocadas, de qualquer
lado: no player vira um ataque pendente; em NPC, monstro e demonstração o dano é aplicado na hora e fica anotado em
`ataques` com `estado: 'aplicado'`.

**Netrun** (Comunidade › Ferramentas › Netrun; `comunidade/netrun.js` + `estilos/comunidade/netrun.css`, só nos sistemas
com `geradores`): o mestre monta Arquiteturas NET num editor (principal + galhos que saem de um andar dele; cada andar tem
tipo — Senha, Arquivo, Nó de Controle, Black ICE, Demon, Outro —, nome, DV, REZ, anotações e a página do livro) e guarda
no aparelho (`sk-cpr-net-arquiteturas`); "Levar pra Netrun" no gerador de Arquitetura NET abre a gerada no editor. Na
mesa, "Começar Netrun" escolhe a Arquitetura e o Netrunner: o estado inteiro fica em `mestreEstado/netrun` (só o mestre
lê) e a mesa recebe só os andares mostrados, sem DV nem anotações, em `vivo.netrun` (`vivoGravar`). O mestre põe o
Netrunner num andar, mostra/esconde, marca vencido e mexe no REZ; avisos curtos vão pro chat. O player vê o painel
"NET ao vivo" no canto de baixo (por cima da ficha e da Comunidade); o Netrunner rola as Ações NET ali (1d10 +
Interface, com crítico), a Interface vem do Nível da Habilidade do Papel quando o Papel é Netrunner, e a rolagem cai no
chat. "Ver no livro" abre a página anotada no leitor de Livros. Nenhuma regra nova no banco nem no servidor.
Formato da Arquitetura: `principal` (andares em ordem), `ramos` (`{de, andares}`: um galho pendurado embaixo de
qualquer andar, do principal ou de outro galho) e `ligacoes` (`{a, b}`: pontes entre caminhos, o H). O mapa
(`netMapa`) é uma grade com as linhas num svg por baixo; no celular (até 640px) vira lista em árvore. A mesa recebe
também `pai` de cada andar, as pontes entre andares vistos e `ocultos`: o caminho que continua depois de um andar
visto aparece como "?", sem dizer o que é. O gerador tem formato: Do livro (regra do D10), Garfo, Tridente, H
(duas torres saindo do lobby com uma ponte no meio) ou Surpresa.

Pra acrescentar um sistema: uma entrada em `SISTEMAS`, o id na lista `conhecidos` de `cabeca/sistema.js`
(o `<head>` roda antes do registro) e o conteúdo próprio em `src/sistemas/<id>/` (`ficha.js`, `ficha.css`,
`ficha/paginas.html`), incluído em `src/pagina.html` ao lado dos outros.

Hoje só existe o Cyberpunk RED (o Sistema livre foi apagado em dez/2026). Mesmo com um sistema só, a
tela inicial é a primeira ao abrir o site; o card do sistema novo entra em `CARDS_INICIO` (ícone, nome e subtítulo); `#rpg=` desconhecido é ignorado. Dados `sk-livre-*` que ficaram no aparelho não são
apagados, só não aparecem mais.

**Livros por sistema**: os livros que o sistema já conhece ficam no registro (`livros`). PDFs guardados no aparelho levam o sistema (`sistema` no IndexedDB); os de antes do
Sketcher são do Cyberpunk RED.

## Dados

**No navegador** (por aparelho): RPG escolhido `sk-sistema`; do Cyberpunk RED, ficha `cpr-ficha-v1`,
anotações `cpr-notas-v2`, quadro `cpr-quadro-v2`, livros/marcações `cpr-livros-v1` (as chaves de antes do
Sketcher); dos outros sistemas, `sk-<id>-ficha`, `sk-<id>-notas`, `sk-<id>-quadro`, `sk-<id>-livros`;
jeito de ver as páginas `sk-paginas`; aparência `cpr-tema-v2`/`cpr-escuro`/`sk-escuro-tom`/`cpr-destaque`; PDFs dos livros no IndexedDB `cpr-livros` (nunca saem
do aparelho). Backup completo pelo menu (arquivo .json, com o sistema de onde saiu).
As anotações (`scripts/anotacoes/editor.js` + `terminal.js`, o terminal) guardam `{cur, pages:[{html, imgs, title, tipo}]}`;
cada linha do texto é um `<div>` (o CSS numera); as animações são cópias por cima e nunca mexem no texto salvo.
O quadro da ficha (`scripts/historia/quadro.js`, a mesa tática) não tem páginas: é um quadro só que cresce em pedaços de
1024 × 1024 (como os chunks do Minecraft) quando a tela chega perto da borda. Guarda `{v:2, fundo, lim, tiles, items, links}`:
`lim` são os pedaços gerados (`x0,y0,x1,y1`, podem ser negativos), `tiles` só os pedaços desenhados (`"cx,cy"` → WebP
transparente; PNG onde não tem), `items` são notas/textos/imagens/pings com `id` em pontos do mundo, `links` ligam dois `id`.
O formato de antes (`{cur, pages}`) vira áreas lado a lado na primeira vez que o quadro abre (página i em x = i × 2048, o título
num texto em cima, o branco do JPEG das páginas bem antigas vira transparente). A impressão põe o quadro inteiro numa folha.

O quadro da História (Comunidade) dá ao mestre as mesmas ferramentas do Quadro da ficha
(`scripts/comunidade/historia-ferramentas.js`): Laço (pega o traço inteiro), Link, Nota, Mão, borracha que apaga só o
pedaço, Desfazer/Refazer (só o que ele fez), Limpar tudo, cor livre, desenho do fundo, tela cheia, dois dedos e o quadro
que cresce (até x −4800…9600, y −4800…9200; o tamanho é de cada tela, não é guardado). Fica no servidor da sala, como
antes, em campos a mais: `nota` (texto), `liga` (ids ligados por uma linha), `n` (número da marca), `cortes` (onde o
traço recomeça em `pts`) e `des` no fundo. O servidor aceita `quadro~` com `itens` (várias de uma vez).

O quadro da História só anda depois de um clique (`qAcender`): apagado, a rodinha e o dedo por cima dele rolam a página, e o
clique que liga não desenha nem pega nada. Ferramenta e zoom também ligam; clicar fora ou Esc apaga; na tela cheia fica ligado.
Texto e nota abertos (`qEditarTexto`): clicar fora só fecha e guarda; Enter guarda, Ctrl+Enter e Shift+Enter descem uma linha
(no toque, o Enter desce); Esc fecha sem guardar.

Na Comunidade, o quadro da História tem texto, imagem e traço (do mestre) e `marca` (o alvo que o player põe); o
player só marca e usa o laser, que passa pela sala ao vivo (`{t:'laser'}`) e não fica guardado. O Dano do mestre
(`scripts/comunidade/ataque.js`) manda no ataque `local` ('corpo' ou 'cabeca'), `arm` (o campo "PB n" da armadura
do alvo, ou vazio pra ignorar) e `lesao`; quem aplica (o player ao aceitar, ou o mestre quando ele não se defende)
tira dano − PB (na cabeça, o que passa dobra), gasta 1 de PB quando o dano passa e escreve a lesão em LESÕES
CRÍTICAS. Se a armadura é de cabeça ou de corpo quem diz é `localDaArmadura(dados, n)` (`sistemas/cpr/ficha.js`): a marca
da pessoa (`LOCAL ARMADURA n` = 'cabeca' ou 'corpo', o crânio ao lado do PB; é um campo da ficha como os
outros) e, sem marca, o palpite pelo nome. A lista de lesões vem das tabelas das págs. 187/188 do PDF do mestre (2d6), lidas na hora. Em Ferramentas,
"Ver como player" troca as telas do mestre pelas de um player (`S.comoPlayer`); nada é gravado até ele voltar.

**No Firestore** (Comunidade), em resumo:

- `usuarios`, `perfis`, `pedidos` — conta e perfil público de cada pessoa.
- `chaves/{uid}` — contas com acesso de mestre (criado só no console do Firebase; ver `FIREBASE.md`).
- `convites/{código}` — código da sessão → sessão. O código fica só com o mestre
  (`data/users/{gm}/s-{sid}/convite/atual`) e na lista particular de quem digitou (`pedidos/{uid}`); a sessão e a cópia do
  pedido levam o `codigoId`, que muda a cada código novo. Sessão antiga passa pra esse formato ao renovar o código.
- `mestres/{gm}/sessoes/{sid}` — a sessão (só o mestre grava), com `membros`, `pedidos` e o conteúdo
  do mestre (NPCs, missões, locais…).
- `sessoes/{sid}/…` — o que a mesa escreve: `quadro` (História), `chat` (Chat da mesa: `{autor, texto, ts}`,
  até 1000 letras; a sala carrega só as últimas 100; com `salaUrl` configurado o chat passa pelo servidor da
  sala e esta coleção só é lida uma vez, pra levar as mensagens antigas pra lá), `aceites`, `conversas` (com NPCs), `fichas` (cópia da
  ficha de cada player, pro mestre ver/editar), `alertas`, `ataques`. Das versões antigas ficam só pra ler
  e apagar: `mural`, `comentarios` e `denuncias` (o mestre leva os recados pro quadro com "Pôr os recados
  antigos no quadro") e as Pistas — `pistas` do mestre, `rascunhos` (em `data/users/{gm}/s-{sid}/`) e
  `descobertas` da mesa —, que o mestre baixa num .txt e apaga com "Baixar as pistas antigas" (na História).
  A conta excluída apaga o que é dela em todas.
- `assets` — imagens enviadas; `data/users/{uid}` — marcações pequenas de cada pessoa.

**No servidor da sala** (`servidor/`, Cloudflare, uma sala por sessão com SQLite): o chat da mesa (últimas 2000
mensagens, com as reações: os 5 ícones de reação do artista, uma por pessoa), o quadro da História (até 1000 coisas e o fundo) e os documentos da mesa: cópia da ficha de cada player,
fichas e estado do mestre, alertas, ataques, o "ao vivo" (em qual ficha o mestre está, o campo do modo ajuda) e a
lista dos livros da mesa, e o conteúdo do mestre (cidade, lugares, NPCs, missões, reputação, missões aceitas). No
Firestore ficam contas, perfis, sessões, membros, pedidos, convites e as conversas com NPCs; o resto o site do mestre
apaga de lá depois que o servidor trouxe (`limpeza-firestore.js`). Os PDFs dos livros e as imagens ficam no servidor
de arquivos (`servidor/src/arquivos.js`;
no site, `scripts/comunidade/arquivos.js`): imagem nova tem id `i_<sha>`, a antiga (id do Firestore) vem por ele. O site conecta por WebSocket (`scripts/comunidade/sala-ao-vivo.js`) com o token do login já no pedido (sem ele a sala nem abre); o servidor
confere no Firestore se a pessoa está na mesa. `dados.js` escolhe pra onde cada coleção vai (`col()`, `dok()`,
`naSessao()`, `vivoGravar()`). `salaUrl` vazio no `firebase-config.js` = tudo no Firestore, nos caminhos de antes,
que com o servidor ligado só são lidos uma vez, pra levar pra lá. Nesses caminhos as regras do banco só deixam ler e
apagar (ninguém grava mais); nos testes, `site_antigo()` (`tests/sala_teste.py`) monta uma mesa de antes.

## Testes

```
pip install playwright pillow
npm run build
python3 tests/rodar.py            # todos os testes de ponta a ponta (ou: rodar.py combate ajuda)
python3 tests/visual.py base      # antes de mexer: guarda as telas
python3 tests/visual.py comparar  # depois de mexer: mostra o que mudou na tela
```

Os testes usam um Firebase falso (`tests/fake_firebase.js`) com as mesmas regras de acesso, então
mestre e players rodam em abas do mesmo navegador de teste. Os navegadores de teste já começam com o
Cyberpunk RED escolhido; pra testar a primeira visita, `b.new_context(primeira_visita=True)`.

No GitHub (`.github/workflows/site.yml`) os testes rodam nos rascunhos, divididos em 4 máquinas
(`rodar.py --parte 1/4`…). `tests/juntar.py` confere que cada teste rodou uma vez e dá o resultado no check
"Testes de ponta a ponta". Envio novo no mesmo rascunho cancela a rodada velha.
