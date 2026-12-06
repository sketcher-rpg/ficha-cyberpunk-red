# Sketcher — instruções pro Claude

Projeto do Matheus: **Sketcher**, plataforma de RPG no navegador (começou como Ficha Cyberpunk RED).
Sistemas hoje: **Cyberpunk RED** (ficha igual ao PDF oficial) e **Sistema livre** (ficha que a pessoa monta).
Site: https://sketcher-rpg.github.io/ficha-cyberpunk-red/ — GitHub Pages servindo a raiz do `main`.
Comunidade (sessões, mesa, perfis) usa Firebase / Firestore (projeto `ficha-cpr`).

## Regras de trabalho
- Responda sempre em **português do Brasil**, direto e sem enrolação.
- O `index.html` da raiz é **gerado**: nunca edite ele. Edite `src/` e rode `node tools/build.mjs`
  (`--conferir` confere se a raiz está em dia). Commit junto o `src/` e a raiz gerada.
- Antes de enviar: `python3 tests/rodar.py` (todos têm que passar) e `python3 tests/visual.py comparar`
  (telas iguais à base; só atualize a base com `tests/visual.py base` quando a mudança de tela for de propósito).
- `main` publica direto no site: envie só o que passou nos testes. Commits como
  `MatheusBarraso <MatheusBarraso@users.noreply.github.com>`.
- **Mínimo no banco**: a ficha e os dados do player ficam no navegador; só vai pro Firestore o que a sessão precisa.
- Não mude visual que não foi pedido; preserve a identidade (linhas vermelhas, faixas pretas, cantos cortados).
- Nada de senha ou credencial digitada por você: o Matheus entra nas contas. A senha do mestre só existe
  como hash nas regras do Firestore. PDFs de livros com direitos autorais nunca vão pro repositório.
- Regras do Firestore (`firebase/firestore.rules`) são publicadas à mão pelo Matheus no console do Firebase:
  avise quando uma mudança exigir publicar.

## Onde está cada coisa
- `docs/ARQUITETURA.md` — pastas, build, como as partes conversam, sistemas de RPG, dados. **Leia antes de mexer.**
- `docs/PLANO.md` — histórico da refatoração e o que falta.
- `docs/FIREBASE.md` — configuração do Firebase, acesso de mestre (e como entra a compra no futuro).
- `src/paginas/` — o HTML de cada página (barra, menu, anotações, história, livros…); o build junta num `index.html` só.
- `src/sistemas/<id>/` — o que é de cada RPG; `src/scripts/nucleo/` — plataforma; `src/scripts/comunidade/` — sessões.
- `app/` — app do Windows (Electron, montado pela ação App Windows); `app-android/` — app do Android
  (Trusted Web Activity, ação App Android; a chave de assinar está em `app-android/chave/`, por escolha do Matheus).

## Pendências
- Repositório agora é `sketcher-rpg/ficha-cyberpunk-red` (site `sketcher-rpg.github.io/ficha-cyberpunk-red/`).
  App Android em tela cheia: criar o repositório `sketcher-rpg.github.io` com `docs/dominio-sketcher-rpg/`
  (passo a passo no LEIA-ME de lá). Renomear pra `sketcher` depois é opcional (os apps já aceitam `/sketcher/`).
- Tirar `src/scripts/comunidade/limpeza-v67.js` no fim de dezembro de 2026.
- CSS: diminuir os `!important` e fazer o modo escuro por variáveis (etapa própria, com a comparação visual).
- Leituras do Firestore: guardar cópia local do banco (cache persistente no `fb.js`) e carregar só o recente
  ao entrar na sala — o plano grátis tem 50 mil leituras por dia.
