# Repositório `sketcher-rpg.github.io`

O app do Android só abre em tela cheia (sem a barra de endereço do Chrome) quando o domínio
`sketcher-rpg.github.io` prova que o app é dele. A prova é o arquivo
`https://sketcher-rpg.github.io/.well-known/assetlinks.json`, e esse endereço (a raiz do domínio)
só existe com um repositório chamado exatamente `sketcher-rpg.github.io` na conta `sketcher-rpg`.

1. Na conta `sketcher-rpg`, crie o repositório público `sketcher-rpg.github.io`.
2. Envie para ele os arquivos desta pasta: `index.html`, `_config.yml` e `.well-known/assetlinks.json`.
   (`_config.yml` faz o GitHub Pages publicar a pasta `.well-known`, que começa com ponto.)
3. Em Settings → Pages: Deploy from a branch, `main`, pasta `/ (root)`.
4. Confira em https://sketcher-rpg.github.io/.well-known/assetlinks.json e, no celular,
   desinstale e instale o app de novo (o Android só confere o domínio ao instalar).

O `index.html` manda quem abrir `sketcher-rpg.github.io` para o Sketcher.
