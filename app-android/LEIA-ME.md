# App do Sketcher (Android)

Um app pequeno que abre o site no motor do Chrome, em tela cheia (Trusted Web Activity). Login do Google,
foto do perfil e PDFs funcionam igual ao Chrome, e toda versão nova do site já aparece no app.

## Baixar
Página **Releases** do repositório → `Sketcher-Android-x.y.z.apk`. No celular, abra o arquivo; se o Android
pedir, permita instalar apps dessa fonte (o app não está na Play Store).

## Barra de endereço no topo
O Chrome só esconde a barra quando o domínio confirma que o app é dele, pelo arquivo
`https://sketcher-rpg.github.io/.well-known/assetlinks.json`. Esse arquivo vai no repositório
`sketcher-rpg.github.io` da conta `sketcher-rpg` (ver `docs/dominio-sketcher-rpg/`). Sem ele, o app funciona, só que com uma barrinha de endereço em cima.
A barra também aparece quando o app instalado foi assinado com outra chave (ex.: a 1.1.0, da chave antiga):
desinstale e instale a versão mais nova da página Releases.

## Chave de assinar
Toda versão sai assinada com a mesma chave (senão o Android não instala por cima). A chave **não fica no
repositório**: a ação App Android pega dos segredos `ANDROID_KEYSTORE` (o arquivo `.jks` em base64) e
`ANDROID_SENHA`, em Settings → Secrets and variables → Actions. Sem eles a ação não monta o APK.
(Dez/2026: segredos cadastrados; a 1.2.0 foi a primeira versão montada com eles.)
Guarde o `.jks` e a senha num lugar seguro fora do GitHub também: sem eles não dá pra publicar atualização,
e quem tem eles consegue assinar um APK como se fosse o Sketcher.

A chave de antes (até a versão 1.1.0) ficou pública no histórico do repositório e foi aposentada em
dezembro de 2026. A 1.2.0 usa a chave nova: quem tinha a versão antiga precisa desinstalar e instalar de novo.
Impressão digital (SHA-256) da chave atual, a mesma do `assetlinks.json`:
`1F:06:56:5C:AC:5A:4F:B7:FD:ED:4E:68:ED:F1:1E:08:7C:6B:78:6B:70:6A:EF:70:F3:B3:1D:75:A3:58:71:3C`

## Versão nova do app
Só quando mudar algo desta pasta: suba `versionCode` (+1) e `versionName` em `app/build.gradle` e envie.
