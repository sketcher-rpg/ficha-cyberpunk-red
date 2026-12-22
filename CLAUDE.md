# Sketcher — instruções pro Claude

Projeto do Matheus: **Sketcher**, plataforma de RPG no navegador (começou como Ficha Cyberpunk RED).
Sistemas hoje: **Cyberpunk RED** (ficha igual ao PDF oficial). O Sistema livre foi apagado em dez/2026; outros virão.
Site: https://sketcher-rpg.github.io/ficha-cyberpunk-red/ — GitHub Pages, montado pela ação Publicar a partir da `main`.
Comunidade (sessões, mesa, perfis) usa Firebase / Firestore (projeto `ficha-cpr`).

## Regras de trabalho
- Responda sempre em **português do Brasil**, direto e sem enrolação.
- O site é **gerado** e não fica no repositório: edite `src/` e faça commit só dele. `node tools/build.mjs` monta em
  `montado/` (fora do git); `--conferir` confere se monta e se o CSS está preso à tela. Quem publica é a ação
  Publicar, quando algo entra na `main`. O JS e o CSS saem sem comentários e sem espaços (esbuild): rode `npm ci` uma vez,
  senão monta igual, só mais pesado.
- **Publicar só com o "pode publicar" do Matheus**, até mudança pequena: a `main` vai pro site e pro servidor da sala na
  hora. Trabalhe num ramo com PR de rascunho e mostre o resultado antes de pedir.
- **Testes só no GitHub**: a ação Site roda a bateria em todo PR. Não rode `tests/rodar.py` nem `tests/visual.py`
  localmente (os comandos em `docs/ARQUITETURA.md` são só referência); volte com o resultado do GitHub.
- **Mudança só de posição, layout ou cor numa tela**: mostre prints de antes e depois, sempre da tela inteira, nunca um
  recorte. Não precisa esperar a bateria inteira.
- **Prints**: `tools/prints.sh <ramo> <roteiro.py> <pasta>` pede à ação Prints e baixa o antes e depois lado a lado.
  O roteiro fica fora do repositório (como escrever: `tests/prints.py`). Não crie ramo nem workflow só pra prints.
- **Mudança de lógica** (salvamento, login…) **ou em algo usado por várias telas**: a bateria inteira tem que passar no
  GitHub antes de pedir pra publicar.
- Commits como `MatheusBarraso <MatheusBarraso@users.noreply.github.com>`.
- **Mínimo no banco**: a ficha e os dados do player ficam no navegador; só vai pro Firestore o que a sessão precisa.
- Não mude visual que não foi pedido; preserve a identidade (linhas vermelhas, faixas pretas, cantos cortados).
- Nada de senha ou credencial digitada por você: o Matheus entra nas contas. Acesso de mestre não tem senha:
  é o documento `chaves/{uid}`, criado só no console (docs/FIREBASE.md). Chave de assinar o app e qualquer
  segredo nunca vão pro repositório (ficam nos segredos do GitHub). PDFs com direitos autorais também não.
- Regras do Firestore (`firebase/firestore.rules`) são publicadas à mão pelo Matheus no console do Firebase:
  avise quando uma mudança exigir publicar. Mudou as regras: `cd firebase && npm install && npm run teste`
  (emulador, precisa de Java; é a exceção: a ação Site ainda não roda esses) e ponha um caso novo em
  `firebase/teste/regras.test.mjs`.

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
- Endereço antigo `matheusbarraso.github.io`: o Matheus largou em 21/12/2026. Não criar o repositório nem o redirecionamento.
- CSS: os 45 `!important` que sobraram ficam de propósito (impressão, `[hidden]`, estilo que o JS põe no elemento).
- Leituras do Firestore: o que é da mesa já vem do servidor da sala; falta carregar só as mensagens recentes nas
  conversas com NPCs, que continuam no Firestore.
- Exigir os testes do GitHub pra juntar na `main`: só depois do lançamento (decisão do Matheus em 21/12/2026).
- Antes de cobrar qualquer coisa: a política da R. Talsorian exige que o Sistema Cyberpunk RED seja grátis.
- Termos/Privacidade: mudança relevante → subir TERMOS_VERSAO (scripts/nucleo/termos.js) e a versão nas páginas.
