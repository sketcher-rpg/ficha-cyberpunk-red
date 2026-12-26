# Servidor da sala ao vivo (Cloudflare)

O que acontece **ao vivo** numa sessão passa por aqui, e não pelo Firestore: o chat da mesa, o quadro da História e
os "documentos" da mesa (cópia da ficha de cada player, fichas e estado do mestre, alertas, ataques, o "ao vivo":
em qual ficha o mestre está e o campo que ele aponta no modo ajuda, a lista dos livros e o conteúdo do mestre:
cidade, lugares, NPCs, missões, reputação e as missões aceitas). Ver `docs/PLANO.md`. O motivo é o limite do
plano grátis do Firestore: cada mensagem lida por cada pessoa conta como uma leitura (50 mil por dia). Aqui, uma
conexão aberta recebe tudo sem custo por leitura.

## Como funciona

- **Worker** (`src/index.js`): recebe a conexão em `wss://<endereço>/sala/<id da sessão>` e manda pra sala certa.
- **A porta** (`podeAbrir` em `src/index.js`): antes de acordar a sala, o Worker confere a origem (tem que ser o site),
  o limite de conexões por minuto (60 por endereço de internet, 20 por conta: `[[ratelimits]]` no `wrangler.toml`) e o
  token do login, que vem em `Sec-WebSocket-Protocol: sketcher, login.<token>`. Recusou: 403, 429 ou 401, e nenhum
  Durable Object é usado. A página aberta antes dessa mudança conecta sem o token: ela entra até `ENTRADA_ANTIGA_ATE`
  (cada conexão conta 3 no limite do endereço). Depois da data dá pra apagar essa exceção e o `semLogin` do site.
  Pedido recusado ainda conta nos 100 mil por dia do Worker: barrar antes dele só com um domínio próprio na Cloudflare
  (regra de limite do WAF, que não vale em `workers.dev`) ou no plano pago, que não tem esse teto.
- **Durable Object `Sala`**: uma por sessão, com um banco SQLite próprio. Ela guarda as últimas 2000 mensagens
  (envia as 100 mais novas pra quem entra) e o quadro inteiro: até 1000 coisas, mais o fundo escolhido pelo
  mestre. O quadro vai pra quem entra em pedaços de até 400 KB. Também guarda os documentos da mesa (tabela
  `docs`), cada um com a regra de quem lê e quem grava (`COLS` em `src/sala.js`, igual ao `firestore.rules`):
  a ficha de um player só ele e o mestre veem, as fichas e o estado do mestre só o mestre, o ataque só o mestre e
  o atacado (que só pode aceitar ou contestar o que está pendente), os alertas todos (só o mestre manda; ficam os
  20 últimos), e o NPC oculto só o mestre recebe (ao ocultar, quem via recebe como apagado). Sem ninguém conectado, ela dorme e não gasta nada (hibernação).
- **Quem entra** manda `{ t:'oi', token }` com o token do login do Firebase. O servidor confere o token com as
  chaves públicas do Google (`src/token.js`). Depois lê no Firestore, com o próprio token da pessoa, se ela está
  liberada na mesa (`src/firestore.js`). A conta é a mesma das regras: mestre dono, aprovado ou entrada direta
  com o código de agora (`pedidoVale`: o código trocado não abre mais, e o pedido tem que ter sido gravado, na hora
  do Google, antes de o código vencer). A conferência vale 15 minutos. Se o Firestore cair, vale a última conferência boa.
- **O que ficou no Firestore**: na primeira vez que uma sala abre aqui, vêm as últimas 200 mensagens do chat e o
  quadro (as coisas e o fundo). Os documentos vêm quando o mestre entra (com o token dele, que lê tudo); um player
  que chega antes traz só a cópia da ficha dele. O conteúdo do mestre (que a mesa toda lê) vem com quem entrar
  primeiro, menos os NPCs: esses só com o token do mestre, porque o player não lê os ocultos (`npcsFaltam`). Só entra o que ainda não existe aqui. Cada parte, uma vez só. O "ok" diz o que já veio (`importados`):
  depois disso o site do mestre apaga as cópias antigas do Firestore (`scripts/comunidade/limpeza-firestore.js`).
- **Excluir conta**: o site chama `POST /sala/<id>/apagar-meus`, que apaga o que a pessoa escreveu, ou
  `/apagar-sala` (o mestre dono apaga a sala inteira). As duas chamadas vão com o token no `Authorization`.
- A lógica da sala (`src/sala.js`) não depende da Cloudflare. Os testes do site usam ela pela ponte
  `tests/ponte_sala.mjs`.

Mensagens trocadas (JSON):

| quem manda | mensagem | resposta |
|---|---|---|
| site | `{t:'oi', token}` | `{t:'ok', uid, mestre, chat:[…], quadroConf}`, o quadro em `{t:'quadro', itens, fim}` e os documentos que a pessoa pode ler em `{t:'docs', itens:[{c, id, d}], fim}` (ou `{t:'renovado'}` se já estava dentro) |
| site | `{t:'chat', texto, ref}` | `{t:'feito', ref, id}` pra quem mandou e `{t:'chat', msg}` pra todos |
| site | `{t:'chat-', id, ref}` | `{t:'feito', ref}` e `{t:'chat-', id}` pra todos (autor ou mestre) |
| site | `{t:'reagir', id, r, ref}` | `{t:'feito', ref}` e `{t:'chat~', id, reac}` pra todos; `r` é curtir, risada, choque, fogo ou caveira, uma por pessoa (a mesma de novo, ou `r` vazio, tira); `reac` = `{ uid: r }`, guardado na coluna `reac` do chat |
| site | `{t:'quadro+', itens:[…], ref}` (ou `item`) | `{t:'feito', ref, ids}` e `{t:'quadro+', item}` pra todos, um por coisa (texto, imagem e traço só o mestre; o player só põe `marca`) |
| site | `{t:'quadro~', id, campos, ref}` | `{t:'quadro~', id, campos}` pra todos (autor ou mestre; só posição, tamanho, texto, cor) |
| site | `{t:'quadro-', ids:[…], ref}` (ou `id`) | `{t:'quadro-', id}` pra todos, um por coisa (autor ou mestre) |
| site | `{t:'quadro-conf', conf:{fundo, grade}, ref}` | `{t:'quadro-conf', conf}` pra todos (só o mestre) |
| site | `{t:'laser', k, pts:[x, y, …], fim}` | `{t:'laser', uid, k, pts, fim}` pra todos, sem guardar nada (até 120 pontos por mensagem; conta própria de 70 a cada 10 s, o que passa é jogado fora) |
| site | `{t:'doc', op, c, id, d, novo, ref}` (op: `set`, `merge`, `update`, `delete`) | `{t:'feito', ref}` e `{t:'doc', c, id, d}` (`d: null` = apagado) só pra quem pode ler |
| site (mestre) | `{t:'expulsar', uid, ref}` | depois de gravar `removido` ou `recusado` no Firestore: a conferência guardada da pessoa sai, as conexões dela recebem `{t:'erro', codigo:'sem-acesso'}` e fecham com `4003`, e o mestre recebe `{t:'feito', ref, fechadas}` |
| site | `{"t":"ping"}` | `{"t":"pong"}` (respondido sem acordar a sala) |
| servidor | `{t:'erro', codigo, ref}` | `sem-permissao`, `sem-acesso`, `devagar`, `renovar`, `tente-depois`, `cheio` (quadro com 1000 coisas), `formato`… |

No quadro e nos documentos, o site cria o id de cada coisa nova e já mostra na tela; se o servidor recusar, a tela
volta atrás. No site, `sala-ao-vivo.js` abre uma conexão por sessão (a da sala aberta e, pro player, as das outras
sessões dele: a ficha vai pra todas e alertas e ataques chegam de todas) e imita o jeito do Firestore pros
documentos (`doc().onSnapshot/set/update/delete`, `where/orderBy/limit/add`). `dados.js` escolhe: com o servidor
ligado, `col('fichas')`, `dok('ataques', id)`… vão pra ele.

Conexão que fica mais de 65 minutos sem mandar token novo (o site renova a cada 40) para de receber a sala: ganha
`{t:'erro', codigo:'renovar'}` e fecha com `4001`; o site reconecta e o acesso é conferido de novo. Assim quem saiu
da mesa sem o servidor saber (removido pelo console, site mexido) não fica ouvindo pra sempre.

Conexão que não manda o `oi` em 30 segundos fecha com `4001` (o alarme do Durable Object faz a faxina, e a sala pode
dormir enquanto isso). Ela não conta no limite de 300 da sala: cabem 50 esperando, e a mais velha dá lugar pra nova.

Fechamentos: `4001` token ruim, sem `oi` ou sem renovar · `4003` sem acesso à mesa · `4004` sala apagada · `4503` Firestore
fora do ar (o site tenta de novo).

## Arquivos (livros da mesa e imagens)

Ficam em 16 Durable Objects `Arquivos` (`src/arquivos.js`), escolhidos pelo primeiro caractere do id, cada um com o
seu SQLite (tabelas `arquivos`, `pedacos` de 1 MB e `donos`). Sem cartão: tudo dentro do plano grátis (até 5 GB na
conta, 1 GB por objeto).

- **id** = SHA-256 da lista dos SHA-256 dos pedaços. O mesmo PDF enviado por outro mestre não sobe de novo, e um
  envio que parou continua de onde estava. Cada pedaço é conferido quando chega: ninguém põe outro conteúdo no id
  de um arquivo.
- **Envio**: `POST /arquivo/<id>/inicio` (com `{hashes, tamanho, tipo}`) responde os pedaços que faltam; depois um
  `POST /arquivo/<id>/<i>` por pedaço. Livro (`application/pdf`): só o mestre da sessão (`?sala=&livro=`), e o dono
  fica `uid:sessão:livro`. Imagem: dentro da sala (`?sala=`), só quem é da mesa (mestre, aprovado ou entrada
  direta), até 4 MB, dono é o uid. Fora da sala (a foto do perfil), só até 512 KB, dono `uid:perfil`, e cada conta
  guarda as 3 últimas (a mais antiga solta). O primeiro pedaço tem que começar como imagem do tipo dito (JPEG, PNG,
  GIF, WebP, AVIF); senão o envio sai e a resposta é 415. Cada conta envia até 100 imagens novas e 40 MB por dia
  (UTC); imagem que já existe ou envio retomado não conta. Passou disso, 429. A conta do dia e a lista das fotos
  ficam num `Arquivos` à parte, `contas-<1º caractere do uid>` (tabela `contas`).
- **Limite dos livros**: cada mestre guarda até 1 GB de livros (`LIVROS_POR_MESTRE`), somando as sessões dele; o mesmo
  PDF em duas sessões conta uma vez, e o envio que começou já conta inteiro. Passou, o `inicio` responde 507
  (`{erro:'espaco', usado, limite}`). Quem já passava não perde nada, só não envia livro novo.
  `GET /espaco-livros` devolve `{usado, limite}` de quem pediu (a barra da Estante).
- **Livro**: `GET /arquivo/<id>/bloco/<b>?sala=` devolve 8 MB por vez (cabeçalho `X-Blocos`), só pra quem é da mesa
  e se a lista de livros da sessão (`livros` nos documentos da sala) tem aquele arquivo.
- **Imagem**: `GET /img/<sha>` (o site usa o id `i_<sha>`). As antigas do Firestore (`assets/{id}`) vêm por
  `GET /img/legado/<id>`: na primeira vez o servidor lê do Firestore com o token de quem pediu e guarda.
- **Apagar**: `DELETE /arquivo/<id>?sala=&livro=` (o mestre tirou o livro) tira um dono; sem dono, o arquivo sai.
  `POST /apagar-arquivos` (excluir conta) tira a pessoa de dona de tudo. Envio que parou no meio sai depois de um dia.
- Os livros antigos (em `livrosPartes` no Firestore) o site do mestre leva pro servidor sozinho quando ele abre a
  sala. Os pedaços antigos continuam no Firestore até serem apagados de propósito.

## Publicar

A Cloudflare publica sozinha a cada envio pro `main` (Workers Builds, ligado ao GitHub do `sketcher-rpg`). A
configuração fica no painel da Cloudflare, em Workers & Pages → `sketcher-sala` → Settings → Build: pasta raiz
`/servidor`, sem comando de build, publicação com `npx wrangler deploy`. Nenhum token fica no GitHub. O
andamento de cada publicação aparece em Deployments.

Antes de publicar, o `npx wrangler deploy` roda os testes do servidor (`[build]` no `wrangler.toml`). Se um falhar, a
publicação para e o servidor continua na versão de antes: o erro aparece no check "Workers Builds: sketcher-sala" da
`main`. Pra tentar de novo sem mudar nada, "Retry build" no painel. Os testes do site e os das regras não seguram essa
publicação: eles só rodam no rascunho.

Endereço: `wss://sketcher-sala.matheus95533.workers.dev`. Ele fica em `salaUrl`, no
`src/publico/firebase-config.js`. Com `salaUrl` vazio, o site volta a usar o Firestore, mas
as regras do banco não aceitam mais gravação nos lugares antigos: pra isso servir de plano B, é preciso antes voltar
no console as regras de antes da etapa 5c.

Limites do plano grátis (por dia): 100 mil pedidos ao Worker/Durable Objects (mensagens de WebSocket contam
1 a cada 20), 5 milhões de linhas lidas e 100 mil linhas gravadas no SQLite, 5 GB guardados na conta (1 GB por
Durable Object). Baixar um livro de 27 MB são 4 pedidos (blocos de 8 MB) mais a conferência da mesa.

## Testar

`node --test servidor/teste/*.test.mjs` (na raiz do repositório; ou `python3 tests/teste_servidor.py`, que também
roda no `tests/rodar.py`): lógica
da sala, token (chaves RSA geradas na hora), conferência de acesso (Firestore falso) e o Durable Object com
SQLite de verdade (`node:sqlite`). O site com o servidor: `python3 tests/teste_sala_ao_vivo.py`.
As regras do Firestore (que o servidor usa pra conferir quem é da mesa) têm testes próprios no emulador: ver
`firebase/teste/`. No GitHub, a ação Regras e servidor (`.github/workflows/regras-e-servidor.yml`) roda em todo rascunho
esses testes e a publicação de mentira do servidor (`wrangler deploy --dry-run`).
