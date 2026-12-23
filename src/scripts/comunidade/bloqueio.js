  // ===================== NAVEGADOR BLOQUEANDO O RECAPTCHA =====================
  // O banco só atende pedido com o sinal do App Check, e o sinal depende do reCAPTCHA. Bloqueador de anúncio ou
  // prevenção de rastreamento que barra o reCAPTCHA deixa a pessoa sem sinal: o banco recusa tudo, e as telas
  // pareciam vazias ("Nenhuma sessão ainda", "sem acesso de mestre"). Aqui elas dão lugar a um aviso.
  // window.__cmSinal (fb.js): 'ok', 'falta' (não veio) ou 'travado' (nem veio nem falhou, e o Firebase fica esperando).
  // 'falta' sozinho não basta: só avisa se o banco recusou mesmo (S.recusado, em sub()).
  function conferirBloqueio() {
    const sinal = window.__cmSinal;
    const b = !!S.me && ((sinal === 'falta' && !!S.recusado) || (sinal === 'travado' && navigator.onLine !== false));
    if (b === !!S.barrado) return;
    S.barrado = b;
    if (!b && S.lob.acessoFalhou) conferirAcessoMestre();
    if (S.aberto) montar();
  }
  addEventListener('cm-sinal', conferirBloqueio);
  // telas que dependem do banco (a entrada e as Fichas continuam abertas)
  const telaBarrada = () => !!S.barrado && (!!S.sess || !!S.lob.papel) && !S.lob.fichas && !S.lob.entrada;
  // o sinal só é pedido na abertura: tentar de novo é recarregar, voltando pro mesmo perfil
  const tentarDeNovo = () => { try { sessionStorage.setItem('cpr-com-poslogin', papelVisto() ? 'repete:' + papelVisto() : ''); } catch { /* ok */ } location.reload(); };
  function avisoBloqueio() {
    return [
      h('div', { class: 'cm-h' }, h('h2', { text: S.sess ? S.sess.nome || 'Sessão' : S.lob.papel === 'mestre' ? 'Mestre' : 'Player' }), S.sess ? null : btn('Trocar perfil', () => trocarPapel(null), 'cm-mini')),
      h('div', { class: 'cm-caixa cm-login cm-bloqueio', role: 'alert' }, h('div', { class: 'cm-faixa', text: 'Verificação bloqueada' }),
        h('div', { class: 'cm-txt', text: 'A Comunidade não abriu porque a verificação do Google (reCAPTCHA) não carregou. Quase sempre é o bloqueador de anúncios ou a proteção contra rastreamento do navegador.' }),
        h('div', { class: 'cm-txt', text: 'Desligue o bloqueador só neste site e tente de novo. Suas sessões continuam salvas, e a ficha funciona sem isso.' }),
        h('div', { class: 'cm-row' }, btn('Tentar de novo', tentarDeNovo, 'cm-pri'), btn('Abrir a ficha', fechar))),
    ];
  }

