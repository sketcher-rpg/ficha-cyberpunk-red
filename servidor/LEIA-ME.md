# Servidor da sala ao vivo (Cloudflare)

O que acontece **ao vivo** numa sessão passa por aqui, e não pelo Firestore. Hoje é o chat da mesa; quadro,
alertas, ordem de combate e o resto entram nas próximas etapas (ver `docs/PLANO.md`). O motivo é o limite do
plano grátis do Firestore: cada mensagem lida por cada pessoa conta como uma leitura (50 mil por dia). Aqui, uma
conexão aberta recebe tudo sem custo por leitura.

## Como funciona

- **Worker** (`src/index.js`): recebe a conexão em `wss://<endereço>/sala/<id da sessão>` e manda pra sala certa.
- **Durable Object `Sala`**: uma por sessão, com um banco SQLite próprio. Ela guarda as últimas 2000 mensagens e
  envia as 100 mais novas pra quem entra. Sem ninguém conectado, ela dorme e não gasta nada (hibernação).
- **Quem entra** manda `{ t:'oi', token }` com o token do login do Firebase. O servidor confere o token com as
  chaves públicas do Google (`src/token.js`). Depois lê no Firestore, com o próprio token da pessoa, se ela está
  liberada na mesa (`src/firestore.js`). A conta é a mesma das regras: mestre dono, aprovado ou entrada direta
  com código aceito. A conferência vale 15 minutos. Se o Firestore cair, vale a última conferência boa.
- **Chat antigo**: na primeira vez que uma sala abre aqui, as últimas 200 mensagens do Firestore são trazidas.
  Isso acontece uma vez só.
- **Excluir conta**: o site chama `POST /sala/<id>/apagar-meus`, que apaga o que a pessoa escreveu, ou
  `/apagar-sala` (o mestre dono apaga a sala inteira). As duas chamadas vão com o token no `Authorization`.
- A lógica da sala (`src/sala.js`) não depende da Cloudflare. Os testes do site usam ela pela ponte
  `tests/ponte_sala.mjs`.

Mensagens trocadas (JSON):

| quem manda | mensagem | resposta |
|---|---|---|
| site | `{t:'oi', token}` | `{t:'ok', uid, mestre, chat:[…]}` (ou `{t:'renovado'}` se já estava dentro) |
| site | `{t:'chat', texto, ref}` | `{t:'feito', ref, id}` pra quem mandou e `{t:'chat', msg}` pra todos |
| site | `{t:'chat-', id, ref}` | `{t:'feito', ref}` e `{t:'chat-', id}` pra todos (autor ou mestre) |
| site | `{"t":"ping"}` | `{"t":"pong"}` (respondido sem acordar a sala) |
| servidor | `{t:'erro', codigo, ref}` | `sem-permissao`, `sem-acesso`, `devagar`, `renovar`, `tente-depois`… |

Fechamentos: `4001` token ruim ou sem `oi` · `4003` sem acesso à mesa · `4004` sala apagada · `4503` Firestore
fora do ar (o site tenta de novo).

## Publicar

A Cloudflare publica sozinha a cada envio pro `main` (Workers Builds, ligado ao GitHub do `sketcher-rpg`). A
configuração fica no painel da Cloudflare, em Workers & Pages → `sketcher-sala` → Settings → Build: pasta raiz
`/servidor`, sem comando de build, publicação com `npx wrangler deploy`. Nenhum token fica no GitHub. O
andamento de cada publicação aparece em Deployments.

Endereço: `wss://sketcher-sala.matheus95533.workers.dev`. Ele fica em `salaUrl`, no
`src/publico/firebase-config.js`. Com `salaUrl` vazio, o site volta a usar o Firestore pro chat. Isso serve de
plano B se o servidor der problema.

Limites do plano grátis (por dia): 100 mil pedidos ao Worker/Durable Objects (mensagens de WebSocket contam
1 a cada 20), 5 milhões de linhas lidas e 100 mil linhas gravadas no SQLite, 5 GB guardados.

## Testar

`node --test servidor/teste/` (ou `python3 tests/teste_servidor.py`, que também roda no `tests/rodar.py`): lógica
da sala, token (chaves RSA geradas na hora), conferência de acesso (Firestore falso) e o Durable Object com
SQLite de verdade (`node:sqlite`). O site com o servidor: `python3 tests/teste_sala_ao_vivo.py`.
