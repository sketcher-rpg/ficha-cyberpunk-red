# Sketcher — versão GitHub + Firebase

Este repositório é o site inteiro: ficha, anotações, história, leitor de livros e Comunidade (Mestre/Player).
Ele fica de graça no **GitHub Pages**, e a Comunidade guarda os dados no **Firebase** (também grátis).
Qualquer pessoa entra com a **conta Google** ou com **e-mail e senha** e escolhe ser Mestre ou Player.

São uns 15 minutos, uma vez só. Siga na ordem.

---

## O que tem aqui

| Arquivo | Pra quê |
|---|---|
| `src/` | o site; o GitHub monta o `index.html` a partir daqui na hora de publicar |
| `src/publico/firebase-config.js` | **você cola aqui** a configuração do seu Firebase (passo 4) |
| `firestore.rules` | regras de segurança: **você cola no Firebase** (passo 3) |
| `teste/`, `firebase.json`, `package.json` | testes das regras no emulador do Firestore (não vão pro Firebase) |
| `src/publico/fb.js` | liga a Comunidade ao Firebase (não precisa mexer) |
| `src/publico/livros_local.js` | leitor de livros: o mestre carrega os PDFs e compartilha com a mesa (não precisa mexer) |
| `src/publico/lib/` | leitor de PDF (pdf.js) |
| `src/publico/exemplo/` | imagens da cidade de exemplo |

---

## Passo 1 — Criar o projeto no Firebase

1. Abra **console.firebase.google.com** e entre com a sua conta Google.
2. **Criar um projeto** → dê um nome (ex.: `ficha-cpr`) → pode desligar o Google Analytics → **Criar projeto**.

O plano que já vem (Spark) é gratuito e não pede cartão.

## Passo 2 — Ligar o login com Google

1. No menu da esquerda: **Criação → Authentication** → **Vamos começar**.
2. Aba **Método de login** → **Google** → ligue **Ativar** → escolha seu e-mail de suporte → **Salvar**.
3. Ainda em **Método de login** → **Adicionar novo provedor** → **E-mail/senha** → ligue só a primeira chave
   (**E-mail/senha**; deixe "Link do e-mail (login sem senha)" desligado) → **Salvar**.
   É o "Criar conta" e o "Já tem uma conta? Entrar" da tela inicial. Sem isso, quem tenta vê
   "A conta por e-mail ainda não foi ligada no Sketcher".
4. (Opcional) Aba **Modelos** → o e-mail de **Redefinição de senha** já sai em português (o site pede `pt-BR`);
   dá pra trocar o nome de quem envia pra "Sketcher" e o texto, se quiser.

## Passo 3 — Criar o banco de dados e colar as regras

1. Menu da esquerda: **Criação → Firestore Database** → **Criar banco de dados**.
2. Local: **southamerica-east1 (São Paulo)** → **Avançar**.
3. Escolha **Iniciar no modo de produção** → **Criar**.
4. Quando abrir, vá na aba **Regras**, **apague tudo** que estiver lá, abra o arquivo `firestore.rules` desta pasta, copie tudo e cole → **Publicar**.

> As regras é que garantem a segurança: só o mestre administra a própria sessão, quem não entrou na sessão não lê nada dela, e ninguém escreve no nome de outra pessoa. Sem elas a Comunidade não funciona.

## Passo 4 — Pegar a configuração e colar no `src/publico/firebase-config.js`

1. Clique na engrenagem ⚙️ ao lado de **Visão geral do projeto** → **Configurações do projeto**.
2. Lá embaixo, em **Seus apps**, clique no ícone **`</>`** (Web).
3. Dê um apelido (ex.: `ficha`) → **não** marque Firebase Hosting → **Registrar app**.
4. Vai aparecer um código com `const firebaseConfig = { apiKey: "...", authDomain: "...", ... }`.
5. Abra o `src/publico/firebase-config.js` (Bloco de Notas serve) e troque cada `COLE_AQUI` pelo valor correspondente. Fica assim:

```js
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSy...",
  authDomain: "ficha-cpr.firebaseapp.com",
  projectId: "ficha-cpr",
  storageBucket: "ficha-cpr.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
```

Esses valores **não são senha** (eles aparecem pra qualquer um que abrir o site, é normal). Quem protege os dados são as regras do passo 3.

## Passo 5 — Publicar no GitHub Pages

1. Entre em **github.com** (crie a conta se não tiver).
2. Canto de cima → **+** → **New repository**.
   - Nome: `sketcher` (ou o que quiser)
   - Deixe **Public** → **Create repository**.
3. Na página do repositório: **uploading an existing file**.
4. Arraste **todo o conteúdo deste repositório** (inclusive a pasta `.github`) → **Commit changes**.
5. No repositório: **Settings → Pages** → em **Source**, escolha **GitHub Actions**.
6. Aba **Actions** → **Publicar** → **Run workflow** (depois disso, cada mudança na `main` publica sozinha).
7. Espere 1–2 minutos e recarregue essa tela: aparece o link, tipo
   `https://SEU-USUARIO.github.io/sketcher/`

## Passo 6 — Autorizar o endereço do site no Firebase

Sem isso o botão “Entrar com Google” dá erro.

1. Firebase → **Authentication** → aba **Configurações** → **Domínios autorizados** → **Adicionar domínio**.
2. Digite só `SEU-USUARIO.github.io` (sem `https://` e sem o resto) → **Adicionar**.

## Pronto 🎲

Abra o link do passo 5:

- **Mestre**: escolhe *Mestre* → **Entrar com Google** → **＋ Nova sessão** → copia o código (tipo `ABCD-2345`) e manda pros jogadores.
- **Player**: abre o mesmo link → *Player* → **Entrar com Google** → digita o código → **Solicitar entrada** (ou entra direto, se o mestre escolheu “Entra direto com o código”).

Cada pessoa usa a própria conta Google, de qualquer computador ou celular.

---

## Livros

Os PDFs dos livros **não vão pro GitHub**: o repositório é público e os livros têm direitos autorais.
Cada pessoa pode adicionar os próprios PDFs (ficam só no aparelho dela). Só o **mestre** manda livro pra
sessão; os players veem e baixam os que o mestre compartilhou.

**Mestre:** Livros → 📖 (menu do leitor) → **＋ Adicionar PDF**, depois **Enviar pra mesa** (precisa estar dentro da sala da sessão).
**Player:** entra na sessão e abre Livros. O livro da mesa baixa sozinho na primeira vez e fica guardado no aparelho.

- O *Livro de Regras* e o *The Jacket* (CEMK) e o *Livro Básico* do Cyberpunk RED são reconhecidos sozinhos, e as páginas marcadas na ficha continuam funcionando.
- Qualquer outro PDF também pode ser adicionado (pelo mestre ou pelo player, só no próprio aparelho).
- Só quem está na sessão consegue baixar. O PDF compartilhado fica no servidor da sala (Cloudflare, `servidor/`), que confere a mesa antes de entregar; o mesmo livro enviado por vários mestres fica guardado uma vez só. Sem o servidor (`salaUrl` vazio), fica em pedaços no Firestore, com as regras do banco.
- **Tirar da mesa** para de compartilhar. **Tirar** / **Apagar cópia** remove o livro do aparelho (as marcações continuam).

## Mestre

- Pra entrar como **Mestre** a conta precisa de **acesso de mestre**: é o documento `chaves/{uid}`, e é ele que
  o servidor confere (`mestreOk()` nas regras). **Ninguém cria esse documento pelo site** (a regra é
  `allow write: if false`); não existe senha. Pra liberar uma conta:
  1. A pessoa entra como Mestre no site e copia o **código da conta** que aparece na tela "Acesso de mestre"
     (é o UID dela; também aparece em Authentication → Usuários, coluna "UID do usuário").
  2. No console do Firebase: Firestore Database → Dados → coleção `chaves` → **Adicionar documento**.
     ID do documento = o código da conta; um campo `ts` (number) com qualquer valor. Salvar.
  3. A pessoa clica em "Já liberaram: conferir de novo".
  Pra tirar o acesso, apague o documento. O console não passa pelas regras, por isso ele pode criar.
  - **Quando vier a compra**: quem cria `chaves/{uid}` passa a ser o servidor da compra (uma Cloud Function com
    acesso de administrador, que também não passa pelas regras), depois do pagamento confirmado. Aí é trocar a
    tela "Acesso de mestre" (`src/scripts/comunidade/acesso-mestre.js`) pelo botão de comprar. O resto do site
    já confere só se o documento existe.
- A conta do responsável (**matheus95533@gmail.com**, e-mail confirmado do login) é mestre sempre, mesmo sem
  `chaves/{uid}`: `donoDoSite()` nas regras, `donoDoToken()` no servidor da sala e a mesma conta no site.
- O mestre não tem ficha própria. Na sala da sessão tem a aba **Ferramentas**, com a ficha de cada player da mesa: dá pra abrir e mexer em tudo, e a mudança chega na ficha do player na hora.
- A ficha do player é enviada pra sessão automaticamente quando ele está numa sessão (só ele e o mestre conseguem ler).
- Cada sessão é de um RPG (o campo `sistema` da sessão; as antigas são do Cyberpunk RED). Entrar numa sessão de
  outro RPG troca o Sketcher pra ele. O convite leva o RPG no link (`#rpg=…`).

## Proteção contra bots (App Check)

Sem isso, qualquer script que pegue a configuração do site consegue ler e gravar como se fosse o site
(dentro das regras, mas gastando a sua cota). O App Check faz o Firebase só atender pedidos que vêm do site.
1. Em https://www.google.com/recaptcha/admin crie um site **reCAPTCHA v3** com os domínios
   `sketcher-rpg.github.io` e `localhost`. Guarde a **chave do site** e a **chave secreta**.
2. No console do Firebase: **App Check** → Apps → o app web → **reCAPTCHA** → cole a chave **secreta** → Salvar.
3. Em `src/publico/firebase-config.js`, cole a chave **do site** em `appCheckSiteKey` (ela não é segredo) e publique.
4. Espere um dia vendo as métricas do App Check (pedidos "verificados"). Se quase tudo estiver verificado,
   em App Check → APIs → **Cloud Firestore** → **Aplicar** (enforce). A partir daí, pedido de fora é recusado.
O app do Windows e o do Android abrem o próprio site, então continuam funcionando.

## Google Drive (salvar e carregar fichas)

A página **Fichas** (entrada da Comunidade, 03), o menu ☰ → Ficha e a ficha rápida do mestre salvam a ficha no Google
Drive da própria pessoa e carregam de lá. O navegador fala direto com o Google: nada passa pelo Sketcher. A permissão
é a `drive.file` (o site só vê a pasta **Sketcher** que ele cria e os arquivos que a pessoa escolhe na janela do Drive),
que o Google não exige verificação pesada. Código: `src/scripts/nucleo/drive.js`. Tudo no console do Google Cloud,
projeto **ficha-cpr** (o mesmo do Firebase):

1. **Ligar as duas APIs.** APIs e serviços → Biblioteca → procure **Google Drive API** → Ativar. Depois **Google Picker API** → Ativar.
2. **Liberar a chave do site pra janela do Drive.** APIs e serviços → Credenciais → em Chaves de API, abra a
   **Browser key (auto created by Firebase)**. Se em "Restrições de API" ela estiver em "Restringir chave", marque
   também a **Google Picker API** e salve. (Se estiver em "Não restringir", não precisa mexer.)
3. **Cliente OAuth.** Ainda em Credenciais, em IDs do cliente OAuth 2.0, abra o **Web client (auto created by Google Service)**
   (o mesmo do login com Google). Em **Origens JavaScript autorizadas**, confira que estão `https://sketcher-rpg.github.io`
   (e o domínio próprio, quando tiver) e salve. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`).
4. **Tela de consentimento.** Google Auth Platform → Acesso a dados → Adicionar ou remover escopos → marque
   `.../auth/drive.file` ("Ver, editar, criar e excluir apenas os arquivos do Google Drive que você usa com este app") → Atualizar → Salvar.
5. Cole o ID do cliente em `driveClientId` no `src/publico/firebase-config.js` (não é segredo) e publique.

Sem o `driveClientId`, os botões do Drive aparecem mas avisam que ele ainda não foi ligado. O formato do arquivo é o do
backup (`app: 'cpr-ficha'`); a ficha rápida salva só a ficha (`ficha`, sem anotações). Carregar sempre limpa o HTML das
anotações, aceita só imagens de dentro do arquivo, pergunta antes de trocar a ficha deste aparelho e grava tudo ou nada.

## Cota de leituras

O plano grátis tem 50 mil leituras por dia. O site guarda uma **cópia local do banco** no navegador
(IndexedDB, `persistentLocalCache` no `fb.js`): recarregar a página não relê tudo do servidor. Ao sair da conta
a cópia é apagada. Os perfis só são lidos de quem aparece pra você (a regra não deixa listar todos).
Vale criar um **alerta de orçamento** em console.cloud.google.com → Faturamento, se um dia passar pro plano pago.

## A ficha

A ficha, anotações e história continuam salvas **no navegador de cada aparelho**, como antes.
Pra levar pra outro aparelho use o backup (exportar/importar) do menu.

## Atualizar o site depois

No repositório do GitHub: **Add file → Upload files** → arraste os arquivos novos → **Commit changes**.
Se mudar o `firestore.rules`, rode antes os testes das regras no emulador (`cd firebase && npm install && npm run teste`,
precisa de Java 11 ou mais novo; todos têm que passar) e depois cole de novo no Firebase (passo 3, aba Regras → Publicar).
Confira que o console ficou com o mesmo número de linhas do arquivo.
**Cuidado** pra não subir de novo um `firebase-config.js` com `COLE_AQUI`.

## Se algo der errado

| Mensagem | O que fazer |
|---|---|
| “A Comunidade ainda não foi configurada neste site” | o `firebase-config.js` no GitHub ainda está com `COLE_AQUI` (passo 4) |
| “Este endereço ainda não foi autorizado no Firebase” | faça o passo 6 |
| “O servidor recusou: você não tem permissão” | as regras não foram publicadas (passo 3) ou foram coladas pela metade |
| A janela do Google não abre | o navegador bloqueou o pop-up: permita pop-ups pro site e tente de novo |
| “A conta por e-mail ainda não foi ligada no Sketcher” | ligue o provedor **E-mail/senha** (passo 2, item 3) |
| O link de senha nova não chega | olhe o spam; em Authentication → Modelos dá pra conferir o remetente |
| Mudei algo e o site não mudou | espere 1–2 min e recarregue com Ctrl+F5 |

O plano gratuito do Firebase tem um limite diário de leituras e gravações que sobra pra uma mesa de RPG.
Dá pra acompanhar em **Firestore Database → Uso**.
