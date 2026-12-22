// ⚙️ CONFIGURAÇÃO DO FIREBASE (projeto ficha-cpr)
// Esses valores não são senha: o que protege os dados são as regras do arquivo firestore.rules.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCzXk9gg5zN_4LUFlqNfizpDroLCqYqNig",
  authDomain: "ficha-cpr.firebaseapp.com",
  projectId: "ficha-cpr",
  storageBucket: "ficha-cpr.firebasestorage.app",
  messagingSenderId: "885815130735",
  appId: "1:885815130735:web:cdd38909c111487df1eb9a",
  // App Check (proteção contra bots): a "chave do site" do reCAPTCHA (pública, não é segredo), ver docs/FIREBASE.md. Vazio = desligado.
  appCheckSiteKey: "6LeYS00uAAAAAK-5Q1Ukk7N-url2WkXONbs8y5ep",
  // servidor da sala ao vivo (pasta servidor/, Cloudflare): chat da mesa sem gastar leitura do banco. Vazio = Firestore.
  salaUrl: "wss://sketcher-sala.matheus95533.workers.dev",
  // Google Drive (salvar e carregar fichas): o ID do cliente OAuth "Aplicativo da Web" (público, não é segredo), ver
  // docs/FIREBASE.md. Vazio = os botões do Drive avisam que ele ainda não foi ligado. A chave da janela do Drive é a apiKey
  // acima (precisa da Google Picker API liberada); dá pra usar outra em driveApiKey.
  driveClientId: "885815130735-7ao2p6flo3rm94chvc0iru4biehaq52e.apps.googleusercontent.com"
};
