/* ================= Cyberpunk RED: a ficha é o desenho do PDF oficial =================
   Três páginas (ficha/paginas.html: o desenho de cada uma + uma camada pros campos) e os campos postos
   nas posições exatas do PDF a partir do FIELDMAP (ficha/campos.json): por página, cada campo
   preenchível — k = chave salva (data-f), t = tipo (t texto, n número, a texto longo, c caixa,
   atr/base calculados, img retrato), r = [x, y, largura, altura] em px. */
const FIELDMAP = {{> sistemas/cpr/ficha/campos.json}};

/* Armadura de cabeça ou de corpo: vale a marca da pessoa ("LOCAL ARMADURA n": 'cabeca' ou 'corpo', o crânio ao
   lado do PB); sem marca, o palpite pelo nome. Todo lugar que precisa saber (Dano, ficha rápida, Combate) pergunta aqui. */
const NOME_DE_CABECA = /cabe|capacete|elmo|head|helm/i;
function localDaArmadura(dados, n) {
  const d = dados || {}, marca = d[`LOCAL ARMADURA ${n}`], marcada = marca === 'cabeca' || marca === 'corpo';
  return { marcada, cabeca: marcada ? marca === 'cabeca' : NOME_DE_CABECA.test(String(d[`ARMADURA ${n}`] || '')) };
}
// o crânio que o artista fez pras reações do chat (src/icones/reacao-caveira.svg), com os traços mais grossos e sem as
// linhas de falha, que embolavam neste tamanho. As cores e o aceso/apagado são do ficha.css
const ICONE_CABECA = `{{> sistemas/cpr/ficha/cranio.svg}}`;
const armadurasNaTela = []; // por linha: { n, nome, pb, marca (o campo escondido que guarda), bt }
function montarMarcasDeCabeca(layer) {
  for (let n = 1; n <= 4; n++) {
    const campo = (k) => layer.querySelector(`input[data-f="${k} ${n}"]`), nome = campo('ARMADURA'), pb = campo('PB');
    const marca = el('input'); marca.type = 'hidden'; marca.dataset.f = `LOCAL ARMADURA ${n}`;
    const bt = el('button', 'arm-cab', ICONE_CABECA); bt.type = 'button';
    bt.setAttribute('aria-label', `Armadura ${n} é de cabeça`);
    const cx = pb.closest('.fx').style;
    bt.style.cssText = `left:${cx.left};top:${parseFloat(cx.top) - 2.5}px`;
    const linha = { n, nome, pb, marca, bt };
    const marcar = (v) => { marca.value = v; marca.dispatchEvent(new Event('input', { bubbles: true })); }; // salva como um campo digitado
    bt.addEventListener('click', () => { marcar(armaduraDaTela(linha).cabeca ? 'corpo' : 'cabeca'); pintarMarcasDeCabeca(); });
    nome.addEventListener('input', () => { if (!nome.value.trim() && marca.value) marcar(''); }); // apagou o nome: a próxima começa do palpite
    layer.append(marca, bt);
    armadurasNaTela.push(linha);
  }
}
const armaduraDaTela = ({ n, nome, marca }) => localDaArmadura({ [`ARMADURA ${n}`]: nome.value, [`LOCAL ARMADURA ${n}`]: marca.value }, n);
function pintarMarcasDeCabeca() {
  for (const a of armadurasNaTela) {
    const { cabeca } = armaduraDaTela(a);
    a.bt.hidden = !a.nome.value.trim() && !a.pb.value.trim();
    a.bt.setAttribute('aria-pressed', String(cabeca));
    a.bt.title = cabeca ? 'De cabeça. Toque pra marcar como de corpo' : 'De corpo. Toque pra marcar como de cabeça';
    a.pb.closest('.fx').classList.toggle('com-cab', !a.bt.hidden);
  }
}

function buildPdfPages() {
  for (const [pi, list] of Object.entries(FIELDMAP)) {
    const layer = $(`#layer-${pi}`);
    for (const d of list) {
      const [x, y, w, h] = d.r;
      const pos = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      if (d.t === 'img') {
        const box = el('div', 'portrait');
        box.id = 'portrait'; box.style.cssText = pos;
        box.setAttribute('role', 'button'); box.tabIndex = 0;
        box.setAttribute('aria-label', 'Enviar imagem do personagem');
        box.append(el('span', 'ph', 'Clique para enviar a imagem do personagem'));
        const img = el('img'); img.id = 'portrait-img'; img.alt = 'Imagem do personagem';
        // com um boneco no lugar da foto: trocar por outro, no canto do retrato (nucleo/retrato.js)
        const canto = el('div', 'boneco-canto'), troca = el('button');
        canto.style.cssText = pos; troca.id = 'boneco-trocar'; troca.type = 'button'; troca.hidden = true;
        troca.title = 'Trocar o boneco'; troca.setAttribute('aria-label', 'Trocar o boneco'); troca.append(icone('sortear'));
        canto.append(troca);
        box.append(img); layer.append(box, canto);
        continue;
      }
      if (d.t === 'atr' || d.t === 'base') {
        const s = el('span', `calc ${d.t}`);
        s.style.cssText = `${pos};font-size:${d.f}px`;
        if (d.t === 'atr') s.dataset.stat = d.s; else s.dataset.nvlf = d.nk;
        layer.append(s);
        continue;
      }
      const box = el('div', 'fx' + (d.c ? ' c' : '') + (d.t === 'c' ? ' chk' : ''));
      box.style.cssText = pos;
      box.dataset.label = d.lab || d.k;
      let inp;
      if (d.t === 'a') inp = el('textarea');
      else { inp = el('input'); inp.type = d.t === 'n' ? 'number' : d.t === 'c' ? 'checkbox' : 'text'; }
      inp.dataset.f = d.k;
      inp.setAttribute('aria-label', d.lab || d.k);
      if (d.pdf) inp.dataset.pdf = d.pdf;
      if (d.t !== 'c') inp.style.fontSize = `${d.f}px`;
      if (d.stat) { inp.dataset.stat = d.k; inp.min = 0; }
      if (d.nvl) { inp.dataset.nvl = ''; inp.dataset.atr = d.s; inp.min = 0; }
      box.append(inp);
      layer.append(box);
    }
  }
  montarMarcasDeCabeca(document.querySelector('[data-f="PB 1"]').closest('.pdflayer'));
}

/* ATR/BASE: o atributo de cada perícia e o total (nível + atributo) */
let baseCells = null;
function recalcCpr() {
  pintarMarcasDeCabeca();
  const stats = {};
  for (const s of document.querySelectorAll('input[data-stat]')) stats[s.dataset.stat] = parseInt(s.value, 10) || 0;
  // EMP: as perícias usam só o valor atual (o número grande), que cai com a Humanidade. As chaves salvas são
  // as de antes: "EMP TOTAL" guarda o atual (grande) e "EMP" guarda o máximo (o quadrado pequeno, "DE")
  const empAtual = document.querySelector('input[data-f="EMP TOTAL"]');
  if (empAtual) stats.EMP = parseInt(empAtual.value, 10) || 0;
  for (const c of document.querySelectorAll('.calc.atr')) c.textContent = stats[c.dataset.stat] || '';
  if (!baseCells) baseCells = Array.from(document.querySelectorAll('.calc.base'))
    .map(c => [c, document.querySelector(`input[data-f="${CSS.escape(c.dataset.nvlf)}"]`)]);
  for (const [c, n] of baseCells) {
    if (!n) continue;
    const total = (parseInt(n.value, 10) || 0) + (stats[n.dataset.atr] || 0);
    c.textContent = total || '';
  }
}

registrarFicha('cpr', {
  montar: buildPdfPages,
  recalcular: recalcCpr,
  gatilhoCalculo: 'input[data-stat], input[data-nvl], input[data-f="EMP TOTAL"], input[data-f^="ARMADURA "], input[data-f^="PB "]', // campos que mudam os valores calculados (e a marca de cabeça)
});
