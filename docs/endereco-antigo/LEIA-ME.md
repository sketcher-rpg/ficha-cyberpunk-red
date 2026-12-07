# Endereço antigo (`matheusbarraso.github.io`) → Sketcher

O Sketcher saiu da conta `MatheusBarraso` e foi pra organização `sketcher-rpg`. O endereço antigo
(`matheusbarraso.github.io/ficha-cyberpunk-red/`) hoje dá erro 404, e o GitHub não redireciona sozinho.
Isso pega quem tem o link antigo guardado, convites antigos e os apps instalados antes da versão 1.2.

Tem um problema a mais: o navegador guarda as fichas **por endereço**. Quem usava o endereço antigo tem as
fichas, anotações e quadros salvos lá, e o endereço novo começa vazio pra essa pessoa.

Estes arquivos resolvem os dois. Eles vão num repositório **separado**, o site de usuário
`matheusbarraso.github.io` (na conta pessoal `MatheusBarraso`):

| Arquivo | O que faz |
|---|---|
| `mudou.js` | Sem nada salvo no navegador: vai direto pro endereço novo, mantendo o `#…` do convite. Com fichas salvas: mostra "O Sketcher mudou de endereço" com um botão **Baixar backup** por RPG e o botão **Ir pro Sketcher**. |
| `index.html` | `matheusbarraso.github.io/` usa o `mudou.js` |
| `ficha-cyberpunk-red/index.html` | o endereço antigo usa o `mudou.js` |
| `404.html` | qualquer outra página antiga (`/sketcher/…` etc.) também |

O backup é o mesmo arquivo do menu → **Ficha → Salvar backup completo**: no endereço novo, a pessoa abre o
menu → **Ficha → Carregar backup**. Os PDFs dos Livros não vão no backup (ficam no aparelho; é só adicionar
de novo).

## Passo a passo (feito pelo Matheus no GitHub)
1. Na conta pessoal `MatheusBarraso`: **+ → New repository** → nome exatamente `matheusbarraso.github.io`
   → Public → Create.
2. **uploading an existing file** → envie `index.html`, `404.html`, `mudou.js` e a pasta
   `ficha-cyberpunk-red` → Commit.
3. **Settings → Pages** → Source **Deploy from a branch** → **main** / **(root)** → Save.
4. Em 1–2 minutos, abra `https://matheusbarraso.github.io/ficha-cyberpunk-red/` num navegador que usava o
   endereço antigo: aparece o aviso com o backup (ou vai direto pro Sketcher, se não tiver nada salvo).

O Firebase não precisa de nada: a página antiga não faz login.
