# Plano de refatoração → Sketcher

Objetivo: transformar a Ficha Cyberpunk RED no **Sketcher**, uma plataforma de RPG com vários sistemas,
depois de organizar e corrigir o código. Cada etapa é testada (testes de ponta a ponta + comparação
visual) e publicada separadamente.

Decisões do Matheus (28/11/2026):
- O endereço muda pra `/sketcher` no fim (etapa 3).
- Sistemas agora: **Cyberpunk RED** e **Sistema livre** (ficha genérica). Outros virão depois — sem
  cartões "em breve" por enquanto, mas a estrutura fica pronta pra eles. (Dez/2026: o Sistema livre foi
  apagado; fica só o Cyberpunk RED até o próximo sistema.)
- Acesso de mestre vai virar um sistema de compra (por conta). A senha atual fica até lá; a arquitetura
  prepara "acesso de mestre" como permissão por conta. (Dez/2026: a senha saiu; a conta é liberada no console.)

## Diagnóstico (antes da etapa 1)

1. Código-fonte fora do repositório: só o site pronto ia pro GitHub; build, comu.js e testes existiam
   só no espaço de trabalho temporário.
2. Bug: duas funções `avatar` no mesmo escopo da Comunidade — a segunda (foto da conta) substituía a
   primeira, então NPCs, perfis e membros mostravam a foto de quem está logado.
3. Senha de mestre de 3 dígitos com hash público (descobre-se na hora) — será trocada pelo sistema de compra.
4. Remendos empilhados: `showPage` embrulhada 3 vezes; zoom com 2 versões (`applyScale` original +
   `nitidez.js`); 9 tratadores de Esc no documento; 83 nomes globais + 45 pontes `window.__`;
   layout de cartões do celular desligado mas ainda montado; seção "MAPA (antigo)" sem uso.
5. CSS acumulado por acréscimo: seletores repetidos (`:root` 7×), 218 `!important`, 39 z-index;
   modo escuro gerado copiando 666 regras porque as cores estão escritas direto.
6. Entulho no espaço de trabalho (~40 cópias de segurança e scripts abandonados).
7. Testes misturados com experimentos, sem comando único.
8. Tudo amarrado ao Cyberpunk RED (chaves `cpr-*`, ficha SVG fixa, combate com PV/SP, variável `--red`).

## Etapa 1 — código no repositório, sem mudança visível ✅

- [x] Site atual cortado em arquivos por área (`src/`), com o que é do CPR em `src/sistemas/cpr/`.
- [x] Build único em Node (`tools/build.mjs`), sem dependências; modo escuro portado (`tools/escuro.mjs`).
- [x] Prova: o site gerado saiu **idêntico, byte a byte**, ao que estava no ar.
- [x] 19 testes de ponta a ponta em `tests/` com um comando só (`tests/rodar.py`).
- [x] Comparação visual de 16 telas (claro, escuro, celular em pé e deitado).
- [x] GitHub confere a cada envio se o site da raiz bate com `src/`.

## Etapa 2 — limpeza e correções

- [x] Corrigir o `avatar` (NPCs mostrando a foto da conta) — com teste (`teste_avatar_npc.py`).
- [x] Remover código morto: cartões do celular em pé (montados a cada carregamento e escondidos) e a
      tela do mapa antigo (com o botão "Mover no mapa", que não fazia mais nada). −29 KB.
- [x] Tirar a limpeza da v67 (`limpeza-v67.js`, que apagava as cópias `data/users/{id}/salvo-*` ao entrar): saiu em 21/12/2026.
- [x] Troca de página por eventos (`sk:trocando-pagina` / `sk:pagina`) em vez de 4 embrulhos em `showPage` — com teste (`teste_troca_pagina.py`).
- [x] Um zoom só: `nucleo/zoom.js` (encaixe, zoom do navegador, `applyScale`); `nitidez.js` ficou só com as interações. Limite mínimo unificado em 20% (os botões do menu paravam em 30%).
- [x] Um controle de Esc (`nucleo/esc.js`): fecha só a camada de cima. Antes um Esc fechava, por exemplo, a janela de página salva e a gaveta do leitor juntas — com teste (`teste_tecla_esc.py`).
- [x] "Configuração" do menu ☰ estava só escondida por CSS: o menu da conta trocava a cor do site
      clicando nos botões escondidos dela (com um "clique de mentira" pra o painel não fechar), e no
      celular deitado o corpo da seção aparecia solto numa terceira coluna. A cor foi pra `nucleo/cores.js`,
      a seção saiu do HTML e o menu deitado ficou em duas colunas, com a posição das seções num lugar só.
- [x] Peças de tela reaproveitáveis no núcleo: moldura de folha (`criarMoldura()`) e cartão de escolha
      (`.sk-escolha`), usados pela Comunidade e pela escolha de RPG.
- [x] Padronizar nomes e cabeçalhos: todo arquivo de `src/` começa dizendo o que faz; peças do núcleo saíram
      das pastas de recurso (moldura, cartão de escolha, cor do site, retrato, neon) e o que é de um sistema foi
      pra `src/sistemas/<id>/`.
- [x] CSS: os `:root` que sobraram são variáveis de cada módulo (leitor, cor de destaque, seta, estilo do livro)
      e ficam onde estão. O modo escuro virou paleta própria por variáveis (dez/2026), sem copiar regras.
      Em 21/12/2026 os `!important` caíram pra 45, que ficam de propósito (impressão, `[hidden]`, estilo que o JS põe
      direto no elemento), e cada tela ganhou o seu CSS, com camadas e `@scope` (ver `ARQUITETURA.md`).

## Etapa 3 — Sketcher

Desenho (decidido na análise da etapa 2):

- **Sistema atual por carregamento.** O sistema (`cpr`, `livre`, …) é decidido antes de tudo carregar, por
  `#rpg=<id>` no endereço ou pela última escolha (`sk-sistema` no navegador), e fica em
  `<html data-sistema="…">`. Trocar de sistema recarrega a página: cada sistema começa limpo.
- **Registro de sistemas** (`src/scripts/nucleo/sistemas.js`): id, nome, descrição, quais páginas tem
  (ex.: o CPR usa as 3 páginas do PDF; o Sistema livre uma página só) e quais ferramentas da Comunidade
  valem (ex.: ataque com PV/armadura só no CPR). Cada sistema mora em `src/sistemas/<id>/`.
- **Dados por sistema.** `chaveLocal(nome)` dá a chave do navegador: o CPR continua com as chaves de sempre
  (`cpr-ficha-v1`, `cpr-notas-v2`, `cpr-quadro-v2`, `cpr-livros-v1`) — nenhum dado é migrado, então nada
  se perde —; os outros sistemas usam `sk-<id>-<nome>`. O backup leva o id do sistema.
- **Tela de escolha de RPG** (início do Sketcher): aparece na primeira visita e pelo "Trocar de RPG"
  (menu e menu da conta).
- **Sistema livre**: ficha em HTML (não é desenho de PDF) com seções e campos que o usuário cria
  (texto, número, texto longo, atributo, recurso atual/máximo). A estrutura vai num campo escondido
  `__layout` dentro dos próprios dados da ficha — assim salvar, backup, mandar pro mestre e o mestre
  abrir a ficha funcionam sem mudar nada disso. As páginas 2 e 3 (do PDF) somem; Anotações, História e
  Livros continuam.
- **Comunidade**: a sessão guarda `sistema` (sessões antigas = `cpr`; as regras do banco já aceitam o
  campo). Entrar numa sessão de outro sistema troca o sistema. Ferramentas que dependem das regras do CPR
  (ataque com PV/armadura, fichas de demonstração) só aparecem em sessões do CPR.
- **Acesso de mestre** como permissão por conta, pronto pro sistema de compra.

Passos:

- [x] 3a. Registro de sistemas (`nucleo/sistemas.js`, `cabeca/sistema.js`) + chaves por sistema + backup sabendo o sistema — com teste (`teste_sistemas.py`).
- [x] 3b. Tela de escolha de RPG (`nucleo/escolha-rpg.js`) + "Trocar de RPG" no menu ☰, no menu da conta e na entrada da Comunidade; nome Sketcher e o RPG aberto na barra, na aba e na entrada — com teste (`teste_escolha_rpg.py`) e 5 telas novas na comparação visual.
- [x] 3c. Ficha do Sistema livre (uso local): seções e campos que a pessoa monta (texto, número, texto
      longo, atributo, recurso atual/máximo, marcar), modelo inicial, editar / mover / apagar, salvar,
      backup, "Limpar ficha" mantendo o modelo, celular em pé e deitado, impressão. Antes, a ficha do CPR
      virou módulo do sistema (`src/sistemas/cpr/`) e o núcleo passou a montar "a ficha do sistema aberto".
      Livros por sistema: a estante do Sistema livre começa vazia (o mestre adiciona os PDFs) e o leitor
      ganhou o estado "nenhum livro ainda" — com teste (`teste_livre.py`) e 5 telas novas na comparação.
- [x] 3d. Comunidade com sistema na sessão: a sessão guarda o RPG (`sistema`; as antigas são do CPR), as listas e a
      busca mostram o RPG de sessões de outro, e entrar numa delas troca o Sketcher e continua a entrada depois de
      recarregar (`comunidade/sistema-sessao.js`); o convite leva `#rpg=` no link. Sistema livre nas sessões:
      ficha do player chegando no mestre com o modelo, mestre mexendo em valores e no modelo, modo ajuda
      apontando campo da ficha livre, aviso de "mestre sem ficha" em qualquer sistema (`.sk-ficha`). Ataque,
      fichas de demonstração e cidade de exemplo só no CPR (`recursos`). Acesso de mestre virou permissão da
      conta (`comunidade/acesso-mestre.js`; a senha é só o jeito de liberar hoje — ver `FIREBASE.md` pra compra).
      As listas de livros saem do registro (corrigiu a janela da página salva, que não listava PDFs adicionados)
      — com teste (`teste_livre_comunidade.py`).
- [x] 3e. Nome Sketcher no site e no app instalável (feito junto com a 3b); app do Windows 1.1 "Sketcher": instala
      por cima da 1.0, continua com os mesmos dados (mesma pasta) e abre o endereço novo ou o antigo, o que existir.
- [x] 3e (endereço). O repositório foi pra organização `sketcher-rpg` (site `sketcher-rpg.github.io/ficha-cyberpunk-red/`;
      renomear pra `sketcher` é opcional: o site usa endereços relativos e o app do Windows tenta os dois).
- 3e (endereço antigo). Descartado pelo Matheus em 21/12/2026: `matheusbarraso.github.io` era da fase de teste e não
      vai mais ser usado. O kit de redirecionamento ficou em `docs/endereco-antigo/`, sem uso.

## Depois da etapa 3 (dezembro de 2026)

- [x] Lançamento: Termos de Uso e Privacidade com aceite, excluir a conta, regras do banco revistas, acesso de
      mestre sem senha (documento `chaves/{uid}` criado no console), App Check preparado (ligado depois, ver 5d), site em vários
      arquivos (`site/`) com o service worker guardando cópia pra abrir sem internet.
- [x] Limpeza do que já tinha sido substituído: o mural (recados, reações, comentários e denúncias) virou a
      História — o mestre leva os recados antigos pro quadro com um botão e o banco não aceita mais escrita no
      mural; o mapa da cidade de exemplo vai direto pro quadro (e "Pôr o mapa antigo no quadro" some depois de
      usado); restos do modo antigo dentro do Claude (Colaborador, "conta do Claude", ramos sem Firebase);
      ícones de reação sem uso; tela sem internet do app do Windows apontando pro endereço velho (1.2.1).
- [x] Dezembro (fim): o mestre sem ficha própria escolhe na mesma tela a ficha de um jogador ou de um NPC/monstro
      (`pintarSemFicha` em `marca-canto.js`). **Sistema livre apagado** (código, testes e telas; com um RPG só,
      quem chega cai direto no Cyberpunk RED). **Pistas viraram o Chat da mesa** (`comunidade/chat.js`,
      coleção `sessoes/{sid}/chat`); as pistas antigas o mestre baixa num arquivo e apaga do banco. "Excluir
      minha conta" virou "Excluir conta".
- [ ] **Migração do tempo real pra fora do Firestore** (dezembro de 2026), pra aguentar centenas de pessoas no
      plano grátis. O que é ao vivo vai pro servidor da sala (`servidor/`, Cloudflare Durable Objects); PDFs e
      imagens pro R2; o resto do Firestore passa a ser lido uma vez por entrada.
  - [x] 1. Servidor da sala (login pelo token do Firebase + conferência de quem é da mesa) e o **chat** por ele.
        Chat antigo importado na primeira vez. No ar em `wss://sketcher-sala.matheus95533.workers.dev` (8/12).
  - [x] 2. Quadro (História): coisas e fundo no servidor, importados do Firestore na primeira vez.
  - [x] 3. Cópia das fichas dos players, fichas e estado do mestre (ordem, ocultas, mortas, favoritas), alertas,
        ataques e o "ao vivo" (em qual ficha o mestre está e o campo do modo ajuda, que antes regravavam o documento
        da sessão e faziam todo mundo reler).
  - [x] 4. Livros da mesa e imagens no servidor (Durable Objects `Arquivos`, sem cartão; o R2 pedia cartão), com o
        mesmo arquivo guardado uma vez. Livros antigos: o mestre leva ao abrir a sala; imagens antigas: na primeira vez.
  - [x] 5a. Conteúdo do mestre (cidade, lugares, NPCs, missões, reputação) e missões aceitas também no servidor
        (zero leitura do Firestore ao entrar, fora sessão, membros, conversas com NPCs e perfis).
  - [x] 5b. Limpeza: o site do mestre apaga do Firestore, uma vez por sessão, as cópias do que já está no servidor
        (chat, quadro, fichas, alertas, ataques, fichas e estado do mestre, livros). Aprovado pelo Matheus em 8/12.
  - [ ] 5c. Regras do Firestore recusando escrita no que mudou de lugar: escritas e testadas em 25/12 (só ler e apagar
        nos lugares antigos); falta o Matheus colar no console, depois de o site com a cidade de exemplo pelo servidor
        estar no ar. Apagar do Firestore o conteúdo do mestre (precisa de OK).
  - [x] 5d. App Check: no ar em 21/12/2026 com o reCAPTCHA Enterprise (o clássico foi descontinuado) e obrigatório no
        Firestore desde 22/12.
- [ ] Depois do lançamento: exigir os testes do GitHub pra juntar na `main` (decisão do Matheus em 21/12/2026).
