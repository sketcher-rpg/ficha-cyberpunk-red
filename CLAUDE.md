# Sketcher — instruções pro Claude

Projeto do Matheus: **Sketcher**, plataforma de RPG no navegador (começou como Ficha Cyberpunk RED).
Sistemas hoje: **Cyberpunk RED** (ficha igual ao PDF oficial). O Sistema livre foi apagado em dez/2026; outros virão.
Site: https://sketcher-rpg.github.io/ficha-cyberpunk-red/ — GitHub Pages servindo a raiz do `main`.
Comunidade (sessões, mesa, perfis) usa Firebase / Firestore (projeto `ficha-cpr`).

## Regras de trabalho
- Responda sempre em **português do Brasil**, direto e sem enrolação.
- O `index.html` e a pasta `site/` da raiz são **gerados**: nunca edite eles. Edite `src/` e rode `node tools/build.mjs`
  (`--conferir` confere se a raiz está em dia). Commit junto o `src/` e a raiz gerada (inclusive arquivos apagados de `site/`).
- **Mudança simples** (cor, texto, tamanho, trocar um nome, um ajuste pequeno de visual): edite, rode
  `node tools/build.mjs` e publique. Sem testes, sem prints, sem abrir telas pra conferir: o Matheus olha e avisa.
- **Mudança grande** (funcionalidade nova, servidor, dados, regras do banco): antes de enviar, `python3 tests/rodar.py`
  (todos têm que passar) e `python3 tests/visual.py comparar` (telas iguais à base; só atualize a base com
  `tests/visual.py base` quando a mudança de tela for de propósito).
- `main` publica direto no site. Commits como
  `MatheusBarraso <MatheusBarraso@users.noreply.github.com>`.
- **Mínimo no banco**: a ficha e os dados do player ficam no navegador; só vai pro Firestore o que a sessão precisa.
- Não mude visual que não foi pedido; preserve a identidade (linhas vermelhas, faixas pretas, cantos cortados).
- Nada de senha ou credencial digitada por você: o Matheus entra nas contas. Acesso de mestre não tem senha:
  é o documento `chaves/{uid}`, criado só no console (docs/FIREBASE.md). Chave de assinar o app e qualquer
  segredo nunca vão pro repositório (ficam nos segredos do GitHub). PDFs com direitos autorais também não.
- Regras do Firestore (`firebase/firestore.rules`) são publicadas à mão pelo Matheus no console do Firebase:
  avise quando uma mudança exigir publicar. Mudou as regras: `cd firebase && npm install && npm run teste`
  (emulador, precisa de Java) e ponha um caso novo em `firebase/teste/regras.test.mjs`.

## Onde está cada coisa
- `docs/ARQUITETURA.md` — pastas, build, como as partes conversam, sistemas de RPG, dados. **Leia antes de mexer.**
- `docs/PLANO.md` — histórico da refatoração e o que falta.
- `docs/FIREBASE.md` — configuração do Firebase, acesso de mestre (e como entra a compra no futuro).
- `src/paginas/` — o HTML de cada página (barra, menu, anotações, história, livros…); o build junta num `index.html` só.
- `src/sistemas/<id>/` — o que é de cada RPG; `src/scripts/nucleo/` — plataforma; `src/scripts/comunidade/` — sessões.
- `servidor/` — servidor da sala ao vivo (Cloudflare): tudo da mesa (chat, quadro, fichas, combate, conteúdo do mestre,
  livros e imagens); no Firestore ficam contas, perfis, sessões e membros. O que falta em `docs/PLANO.md`. Publica sozinho pelo GitHub; `salaUrl` no `firebase-config.js` liga o site nele.
- `app/` — app do Windows (Electron, montado pela ação App Windows); `app-android/` — app do Android
  (Trusted Web Activity, ação App Android; a chave de assinar fica só nos segredos do GitHub, ver `app-android/LEIA-ME.md`).

## Pendências
- Repositório agora é `sketcher-rpg/ficha-cyberpunk-red` (site `sketcher-rpg.github.io/ficha-cyberpunk-red/`).
  O repositório `sketcher-rpg.github.io` (assetlinks do app Android) já existe. Renomear pra `sketcher` é opcional.
- Endereço antigo `matheusbarraso.github.io` dá 404 e as fichas de quem usava ele ficaram lá: kit pronto em
  `docs/endereco-antigo/` (redireciona e oferece o backup); falta criar o repositório na conta pessoal do Matheus.
- Tirar `src/scripts/comunidade/limpeza-v67.js` no fim de dezembro de 2026.
- CSS: diminuir os `!important` e fazer o modo escuro por variáveis (etapa própria, com a comparação visual).
- Leituras do Firestore: a cópia local já existe (fb.js); falta carregar só o recente ao entrar na sala.
- Antes de cobrar qualquer coisa: a política da R. Talsorian exige que o Sistema Cyberpunk RED seja grátis.
- Termos/Privacidade: mudança relevante → subir TERMOS_VERSAO (scripts/nucleo/termos.js) e a versão nas páginas.
