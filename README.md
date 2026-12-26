# Sketcher

Plataforma de RPG no navegador: você escolhe o RPG e tem a ficha, as anotações, a história, os livros e as
sessões com o mestre daquele sistema. Hoje: **Cyberpunk RED** (a ficha oficial, igual ao PDF); outros sistemas
entram depois. Começou como a Ficha Cyberpunk RED.

- Site: https://sketcher-rpg.github.io/ficha-cyberpunk-red/ (o endereço antigo, `matheusbarraso.github.io`, volta
  a funcionar e devolve as fichas de quem usava ele com o kit de [`docs/endereco-antigo/`](docs/endereco-antigo/LEIA-ME.md))
- App do Windows: página **Releases** deste repositório (pasta [`app/`](app/))
- App do Android: `Sketcher-Android-x.y.z.apk` na página **Releases** (pasta [`app-android/`](app-android/)); ou abra o site no Chrome → ⋮ → **Instalar app**

## Antes de mexer

O site é **gerado** e não fica no repositório. O código fica em [`src/`](src/); quando algo entra na `main`, a ação
[Publicar](.github/workflows/publicar.yml) monta e põe no ar. Pra montar no seu computador (sai em `montado/`):

```
npm ci             # uma vez: o esbuild, que tira comentários e espaços do código
npm run build      # gera o site em montado/
npm run conferir   # confere se o site monta e se o CSS de cada tela está preso a ela
```

Testes (precisa de `pip install playwright pillow` e um Chrome):

```
npm run testes     # testes de ponta a ponta
npm run visual     # compara as telas com a base (tests/visual.py base pra criar a base)
```

Como o projeto está organizado (e como acrescentar um RPG): [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).
Configuração do Firebase: [`docs/FIREBASE.md`](docs/FIREBASE.md). Histórico da refatoração: [`docs/PLANO.md`](docs/PLANO.md).
