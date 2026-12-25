/* ================= aviso de que parou de salvar (memória do navegador cheia) =================
   A ficha, as anotações, o quadro e as marcações dos livros dividem uns 5 MB do navegador. Quando uma gravação falha, a
   faixa aparece embaixo da barra e fica até tudo voltar a salvar, com o botão de baixar a cópia de segurança do que está
   na tela. Quem grava só conta o que houve: avisoCheio(oque, erro, repetir) quando falhou, avisoCheio(oque, null) quando
   salvou. Assim que uma gravação volta a caber, as outras que tinham falhado são repetidas (repetir). */
const avisoCheio = (() => {
  const falhas = new Map(); // o que não está salvando -> { cheio, repetir }
  let faixa = null, baixada = '';
  const memoriaCheia = (e) => e === true || !!e && (/quota/i.test(e.name || '') || e.code === 22);

  // o arquivo sai da tela, não do navegador: lá só tem o que coube
  function baixar() {
    const resto = [...falhas.keys()].some((k) => k !== 'a ficha guardada');
    try {
      if (falhas.has('a ficha guardada') && comGuardada()) { const f = collect(); baixarArquivo(nomeArquivo(SISTEMA.id, f, 'ficha'), backupSoFicha(f)); }
      if (resto) { const b = montarBackup(); baixarArquivo(nomeArquivo(SISTEMA.id, b.ficha), b); }
      baixada = 'Cópia baixada às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { console.error(e); baixada = 'A cópia não baixou'; }
    pintar();
  }
  function montar() {
    faixa = el('div', 'av-cheio', '<b class="av-cheio-tit"></b><span class="av-cheio-txt"></span><button type="button"></button>');
    faixa.setAttribute('role', 'alert');
    faixa.querySelector('button').addEventListener('click', baixar);
    $('.toolbar').after(faixa);
    addEventListener('resize', encostar);
  }
  const encostar = () => faixa.style.setProperty('--av-topo', $('.toolbar').offsetHeight + 'px');
  const por = (s, t) => { const e = faixa.querySelector(s); if (e.textContent !== t) e.textContent = t; }; // igual não troca: o leitor de tela repetiria
  function pintar() {
    if (!falhas.size) { baixada = ''; if (faixa) faixa.hidden = true; return; }
    if (!faixa) montar();
    const nomes = [...falhas.keys()], lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
    const varios = nomes.length > 1 || nomes[0].startsWith('as ');
    por('b', `${lista[0].toUpperCase()}${lista.slice(1)} não ${varios ? 'estão' : 'está'} salvando`);
    por('span', baixada.startsWith('Cópia') ? `${baixada}. O que você mudar depois não entra nela.`
      : baixada ? `${baixada}. Tente de novo antes de fechar o Sketcher.`
      : [...falhas.values()].some((f) => f.cheio) ? 'A memória deste navegador encheu. Baixe a cópia e depois apague fotos das Anotações ou do quadro.'
      : 'Este navegador não deixou guardar. Baixe a cópia antes de fechar o Sketcher.');
    por('button', baixada ? 'Baixar de novo' : 'Baixar cópia');
    faixa.hidden = false;
    encostar();
  }
  return (oque, erro, repetir) => {
    if (erro) falhas.set(oque, { cheio: memoriaCheia(erro), repetir });
    else {
      falhas.delete(oque);
      for (const f of [...falhas.values()]) if (f.repetir) f.repetir();
    }
    pintar();
  };
})();
window.avisoCheio = avisoCheio;
