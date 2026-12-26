// Testes do firestore.rules no emulador do Firestore (as regras de verdade, não a cópia em JS dos testes do site).
// Rodar: cd firebase && npm install && npm run teste   (precisa de Java 21 ou mais novo)
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

const EMAIL_DONO = 'matheus95533@gmail.com'; // o mesmo de donoDoSite() no firestore.rules
const CODIGO = 'ABCD-1234';
let env;

// pessoas: gm tem chaves/gm; p1 aprovado; p2 pendente; rem removido (mesmo com um código aceito); auto entrou pelo
// código na mesa de entrada direta; cancelou e velho têm pedido cancelado e código vencido; x não tem nada a ver
const conta = (uid, extra) => env.authenticatedContext(uid, extra).firestore();
const gm = () => conta('gm');
const p1 = () => conta('p1');
const p2 = () => conta('p2');
const rem = () => conta('rem');
const auto = () => conta('auto');
const x = () => conta('x');
const semChave = () => conta('semchave');
const dono = () => conta('dono', { email: EMAIL_DONO, email_verified: true });
const donoSemConfirmar = () => conta('dono2', { email: EMAIL_DONO, email_verified: false });
const anonimo = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-sketcher',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    const p = (caminho, dados) => setDoc(doc(db, caminho), dados);
    await p('chaves/gm', { ts: 1 });
    // s1: mesa de entrada direta (aprovação automática com código)
    await p('mestres/gm/sessoes/s1', { gm: 'gm', nome: 'Mesa 1', aprovacao: 'automatica', codigo: CODIGO, codigoExpira: null, codigosAceitos: ['VELH-1111', CODIGO] });
    await p('sessoes/s1', { gm: 'gm' });
    await p('mestres/gm/sessoes/s1/membros/p1', { estado: 'aprovado' });
    await p('mestres/gm/sessoes/s1/membros/p2', { estado: 'pendente' });
    await p('mestres/gm/sessoes/s1/membros/rem', { estado: 'removido' });
    await p('mestres/gm/sessoes/s1/pedidos/rem', { codigo: CODIGO });
    await p('mestres/gm/sessoes/s1/pedidos/auto', { codigo: CODIGO });
    await p('mestres/gm/sessoes/s1/pedidos/cancelou', { codigo: CODIGO, cancelado: true });
    await p('mestres/gm/sessoes/s1/pedidos/velho', { codigo: 'ZZZZ-9999' });
    await p('mestres/gm/sessoes/s1/pedidos/trocado', { codigo: 'VELH-1111' });
    await p('mestres/gm/sessoes/s1/npcs/n1', { nome: 'Rogue', oculto: false });
    await p('mestres/gm/sessoes/s1/npcs/traidor', { nome: 'Traidor', bio: 'segredo', oculto: true });
    await p('mestres/gm/sessoes/s1/locais/l1', { nome: 'Bar' });
    // s3: entrada direta com o código vencido
    await p('mestres/gm/sessoes/s3', { gm: 'gm', aprovacao: 'automatica', codigo: CODIGO, codigoExpira: Date.now() - 1000, codigosAceitos: [CODIGO] });
    // s4: formato novo (a sessão leva só o número do convite); s5: igual, com o código vencido
    await p('mestres/gm/sessoes/s4', { gm: 'gm', aprovacao: 'automatica', codigo: null, codigosAceitos: null, codigoId: 'n2', codigoExpira: Date.now() + 3600e3 });
    await p('sessoes/s4', { gm: 'gm' });
    await p('data/users/gm/s-s4/convite/atual', { codigo: 'NOVO-4444', codigoId: 'n2' });
    await p('convites/NOVO-4444', { gm: 'gm', sid: 's4', codigoId: 'n2' });
    await p('convites/VELH-4444', { gm: 'gm', sid: 's4', codigoId: 'n1' });
    await p('mestres/gm/sessoes/s4/membros/p1', { estado: 'aprovado' });
    await p('mestres/gm/sessoes/s4/membros/rem', { estado: 'removido' });
    await p('mestres/gm/sessoes/s4/pedidos/rem', { codigoId: 'n2' });
    await p('mestres/gm/sessoes/s4/pedidos/antes', { codigoId: 'n1' });
    await p('mestres/gm/sessoes/s4/locais/l1', { nome: 'Bar' });
    await p('mestres/gm/sessoes/s5', { gm: 'gm', aprovacao: 'automatica', codigoId: 'n2', codigoExpira: Date.now() - 1000 });
    await p('convites/VENC-5555', { gm: 'gm', sid: 's5', codigoId: 'n2' });
    await p('sessoes/s1/chat/c1', { autor: 'p1', texto: 'oi', ts: 1 });
    await p('sessoes/s1/chat/c2', { autor: 'gm', texto: 'bem-vindos', ts: 2 });
    await p('sessoes/s1/quadro/q1', { autor: 'p1', tipo: 'marca', x: 1 });
    await p('sessoes/s1/quadro/q2', { autor: 'gm', tipo: 'texto', x: 1, texto: 'Night City' });
    await p('sessoes/s1/mural/m1', { autor: 'p1', texto: 'recado' });
    await p('sessoes/s1/conversas/p1', { ts: 1 });
    await p('sessoes/s1/conversas/p1/msgs/a', { de: 'jogador', autor: 'p1', texto: 'oi' });
    await p('sessoes/s1/fichas/p1', { por: 'p1', nome: 'V' });
    await p('sessoes/s1/ataques/a1', { alvo: 'p1', estado: 'pendente', dano: 10 });
    await p('sessoes/s1/ataques/a2', { alvo: 'p2', estado: 'pendente', dano: 10 });
    // s2: mesa restrita e encerrada
    await p('mestres/gm/sessoes/s2', { gm: 'gm', aprovacao: 'manual', encerrada: true });
    await p('sessoes/s2', { gm: 'gm' });
    await p('mestres/gm/sessoes/s2/membros/p1', { estado: 'aprovado' });
    await p('mestres/gm/sessoes/s2/npcs/n1', { nome: 'Rogue' });
    await p('sessoes/s2/chat/c1', { autor: 'gm', texto: 'fim', ts: 1 });
    // d1: sessão do dono do site (sem documento em chaves)
    await p('mestres/dono/sessoes/d1', { gm: 'dono', aprovacao: 'manual' });
    await p('sessoes/d1', { gm: 'dono' });
    await p('assets/img1', { dono: 'p1', url: 'data:image/png;base64,AAAA', ts: 1 });
    await p('convites/WXYZ-0001', { gm: 'gm', sid: 's1' });
  });
});
after(async () => { if (env) await env.cleanup(); });

let n = 0;
const novo = (pre) => `${pre}${Date.now().toString(36)}${n++}`;

describe('sem login', () => {
  test('não lê nem grava nada', async () => {
    await assertFails(getDoc(doc(anonimo(), 'sessoes/s1')));
    await assertFails(getDoc(doc(anonimo(), 'perfis/p1')));
    await assertFails(getDocs(collection(anonimo(), 'sessoes/s1/chat')));
    await assertFails(setDoc(doc(anonimo(), 'usuarios/qualquer'), { nome: 'a' }));
  });
});

describe('contas e perfis', () => {
  test('cada um grava a própria conta, só com os campos permitidos', async () => {
    await assertSucceeds(setDoc(doc(x(), 'usuarios/x'), { nome: 'Xis', ts: 1, termos: '2026-12', termosTs: 1 }));
    await assertFails(setDoc(doc(x(), 'usuarios/p1'), { nome: 'Xis' }));
    await assertFails(setDoc(doc(x(), 'usuarios/x'), { nome: 'Xis', admin: true }));
    await assertFails(setDoc(doc(x(), 'usuarios/x'), { nome: 'a'.repeat(81) }));
  });
  test('perfil: lê um por vez, não lista; grava só o seu', async () => {
    await assertSucceeds(setDoc(doc(p1(), 'perfis/p1'), { apelido: 'Ana', bio: 'netrunner' }));
    await assertSucceeds(getDoc(doc(x(), 'perfis/p1')));
    await assertFails(getDocs(collection(x(), 'perfis')));
    await assertFails(setDoc(doc(x(), 'perfis/p1'), { apelido: 'hack' }));
    await assertFails(setDoc(doc(p1(), 'perfis/p1'), { apelido: 'Ana', bio: 'a'.repeat(2001) }));
  });
  test('imagens antigas: ninguém envia mais; quem entrou vê; apaga só a sua', async () => {
    await assertFails(setDoc(doc(p1(), 'assets/' + novo('i')), { dono: 'p1', url: 'data:image/png;base64,AAAA', ts: 1 }));
    await assertFails(updateDoc(doc(p1(), 'assets/img1'), { ts: 2 }));
    await assertSucceeds(getDoc(doc(x(), 'assets/img1')));
    await assertFails(deleteDoc(doc(x(), 'assets/img1')));
    await assertSucceeds(deleteDoc(doc(p1(), 'assets/img1')));
  });
});

describe('acesso de mestre', () => {
  test('ninguém se dá a chave de mestre pelo site', async () => {
    await assertFails(setDoc(doc(x(), 'chaves/x'), { ts: 1 }));
    await assertFails(setDoc(doc(gm(), 'chaves/gm'), { ts: 2 }));
    await assertSucceeds(getDoc(doc(gm(), 'chaves/gm')));
    await assertFails(getDoc(doc(x(), 'chaves/gm')));
  });
  test('mestre com chave cria sessão; sem chave, não', async () => {
    await assertSucceeds(setDoc(doc(gm(), 'mestres/gm/sessoes/nova'), { gm: 'gm', nome: 'Nova' }));
    await assertSucceeds(setDoc(doc(gm(), 'sessoes/nova'), { gm: 'gm' }));
    await assertFails(setDoc(doc(semChave(), 'mestres/semchave/sessoes/s9'), { gm: 'semchave' }));
    await assertFails(setDoc(doc(gm(), 'mestres/outro/sessoes/s9'), { gm: 'gm' }));
  });
  test('a marca da sessão só aponta pra uma sessão que existe e é do próprio mestre', async () => {
    await assertFails(setDoc(doc(gm(), 'sessoes/fantasma'), { gm: 'gm' }));
    await assertFails(setDoc(doc(gm(), 'sessoes/s1'), { gm: 'x' }));
    await assertFails(setDoc(doc(x(), 'sessoes/s1'), { gm: 'x' }));
    await assertSucceeds(getDoc(doc(gm(), 'sessoes/s1')));
  });
  test('o dono do site é mestre pelo e-mail confirmado, sem documento em chaves', async () => {
    await assertSucceeds(setDoc(doc(dono(), 'mestres/dono/sessoes/d2'), { gm: 'dono' }));
    await assertSucceeds(getDocs(collection(dono(), 'sessoes/d1/fichas'))); // só o mestre lista
  });
  test('o mesmo e-mail sem confirmar não é mestre', async () => {
    await assertFails(setDoc(doc(donoSemConfirmar(), 'mestres/dono2/sessoes/s9'), { gm: 'dono2' }));
  });
  test('convite: só mestre cria, no formato do código', async () => {
    await assertSucceeds(setDoc(doc(gm(), 'convites/' + 'QWER-' + String(1000 + n++)), { gm: 'gm', sid: 's1' }));
    await assertFails(setDoc(doc(gm(), 'convites/codigo-ruim'), { gm: 'gm', sid: 's1' }));
    await assertFails(setDoc(doc(semChave(), 'convites/ASDF-0001'), { gm: 'semchave', sid: 's1' }));
    await assertSucceeds(getDoc(doc(x(), 'convites/WXYZ-0001')));
    await assertFails(getDocs(collection(x(), 'convites')));
    await assertFails(deleteDoc(doc(x(), 'convites/WXYZ-0001')));
  });
  test('espaço particular do mestre: só o código de convite é gravado, com acesso de mestre', async () => {
    const convite = (db, uid, d, pasta = 's-s1') => setDoc(doc(db, `data/users/${uid}/${pasta}/convite/atual`), d);
    await assertSucceeds(convite(gm(), 'gm', { codigo: 'ABCD-1234', codigoId: 'n1', ts: 1 }));
    await assertSucceeds(convite(gm(), 'gm', { codigo: 'ABCD-5678', codigoId: 'n2', ts: 2 }));
    await assertFails(convite(gm(), 'gm', { codigo: 'ABCD-1234', codigoId: 'n1', ts: 1, lixo: 'x' }));
    await assertFails(convite(gm(), 'gm', { codigo: 'x'.repeat(21), codigoId: 'n1', ts: 1 }));
    await assertFails(convite(gm(), 'gm', { codigo: 'ABCD-1234', codigoId: 'n1', ts: 1 }, 'qualquer'));
    await assertFails(convite(semChave(), 'semchave', { codigo: 'ABCD-1234', codigoId: 'n1', ts: 1 }));
    await assertFails(convite(gm(), 'p1', { codigo: 'ABCD-1234', codigoId: 'n1', ts: 1 }));
    await assertFails(setDoc(doc(gm(), 'data/users/gm/s-s1/convite/outro'), { codigo: 'ABCD-1234' }));
    await assertFails(getDoc(doc(x(), 'data/users/gm/s-s1/convite/atual')));
    await assertSucceeds(deleteDoc(doc(gm(), 'data/users/gm/s-s1/convite/atual')));
  });
});

describe('quem entra na mesa', () => {
  test('o mestre administra os membros; o player não se aprova', async () => {
    await assertSucceeds(setDoc(doc(gm(), 'mestres/gm/sessoes/s1/membros/novo'), { estado: 'aprovado' }));
    await assertFails(setDoc(doc(p2(), 'mestres/gm/sessoes/s1/membros/p2'), { estado: 'aprovado' }));
    await assertFails(setDoc(doc(rem(), 'mestres/gm/sessoes/s1/membros/rem'), { estado: 'aprovado' }));
    await assertFails(deleteDoc(doc(rem(), 'mestres/gm/sessoes/s1/membros/rem')));
  });
  test('o player grava só o próprio pedido de entrada', async () => {
    await assertSucceeds(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { codigo: CODIGO }));
    await assertSucceeds(deleteDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x')));
    await assertFails(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/p2'), { codigo: CODIGO }));
  });
  test('conteúdo do mestre: o mestre, o aprovado e quem entrou pelo código leem', async () => {
    for (const db of [gm(), p1(), auto()]) await assertSucceeds(getDoc(doc(db, 'mestres/gm/sessoes/s1/npcs/n1')));
  });
  test('pedido de entrada: só com o código que vale agora; cancelar sempre pode', async () => {
    const ped = (sid, uid) => doc(conta(uid), `mestres/gm/sessoes/${sid}/pedidos/${uid}`);
    await assertFails(setDoc(ped('s1', 'y1'), { codigo: 'VELH-1111', ts: 1 }));
    await assertFails(setDoc(ped('s1', 'y1'), { codigo: 'ERRADO', ts: 1 }));
    await assertFails(setDoc(ped('s1', 'y1'), { ts: 1 }));
    await assertFails(setDoc(ped('s3', 'y1'), { codigo: CODIGO, ts: 1 }));
    await assertSucceeds(setDoc(ped('s1', 'trocado'), { codigo: 'VELH-1111', ts: 1, cancelado: true }));
    await assertFails(setDoc(ped('s1', 'trocado'), { codigo: 'VELH-1111', ts: 1, cancelado: false }));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'mestres/gm/sessoes/s1/pedidos/trocado'), { codigo: 'VELH-1111' }));
  });
  test('convite no formato novo: entra quem digitou o código que vale agora', async () => {
    const lista = (uid, codigo, sid = 's4') => setDoc(doc(conta(uid), 'pedidos/' + uid), { itens: { [sid]: { gm: 'gm', codigo, codigoId: 'n2', ts: 1 } }, ts: 1 });
    const ped = (uid, sid = 's4') => doc(conta(uid), `mestres/gm/sessoes/${sid}/pedidos/${uid}`);
    const abre = (uid) => getDoc(doc(conta(uid), 'mestres/gm/sessoes/s4/locais/l1'));
    // sem a lista particular, com o código trocado, com o de outra sessão ou com um texto qualquer: não
    await assertFails(setDoc(ped('z1'), { codigoId: 'n2', ts: 1 }));
    for (const c of ['VELH-4444', 'WXYZ-0001', 'ERRADO', 'NOVO-4444/x/y', null]) {
      await assertSucceeds(lista('z1', c));
      await assertFails(setDoc(ped('z1'), { codigoId: 'n2', ts: 1 }));
    }
    await assertFails(abre('z1'));
    // com o código certo: sim, desde que o pedido não leve o código nem outro número de convite
    await assertSucceeds(lista('z1', 'NOVO-4444'));
    await assertFails(setDoc(ped('z1'), { codigoId: 'n1', ts: 1 }));
    await assertFails(setDoc(ped('z1'), { codigoId: 'n2', codigo: 'NOVO-4444', ts: 1 }));
    await assertFails(setDoc(ped('z1'), { codigo: null, ts: 1 }));
    await assertSucceeds(setDoc(ped('z1'), { gm: 'gm', codigoId: 'n2', nome: 'Mesa 4', ts: 1 }));
    await assertSucceeds(abre('z1'));
    // cancelado sai, e pra voltar precisa do código de novo
    await assertSucceeds(setDoc(ped('z1'), { codigoId: 'n2', ts: 2, cancelado: true }));
    await assertFails(abre('z1'));
    await assertSucceeds(deleteDoc(doc(conta('z1'), 'pedidos/z1')));
    await assertFails(setDoc(ped('z1'), { codigoId: 'n2', ts: 3 }));
    // vencido não entra; pedido de um convite anterior não abre; quem o mestre registrou continua
    await assertSucceeds(lista('z2', 'VENC-5555', 's5'));
    await assertFails(setDoc(ped('z2', 's5'), { codigoId: 'n2', ts: 1 }));
    await assertFails(abre('antes'));
    await assertSucceeds(abre('p1'));
    await assertFails(abre('rem'));
  });
  test('sessão antiga: o pedido não leva número de convite', async () => {
    await assertFails(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { codigo: CODIGO, codigoId: 'n9', ts: 1 }));
  });
  test('o código guardado do mestre e a lista particular do player: só o dono lê', async () => {
    const c = await assertSucceeds(getDoc(doc(gm(), 'data/users/gm/s-s4/convite/atual')));
    if (c.data().codigo !== 'NOVO-4444') throw new Error('código do mestre');
    for (const db of [p1(), auto(), x()]) await assertFails(getDoc(doc(db, 'data/users/gm/s-s4/convite/atual')));
    await assertSucceeds(setDoc(doc(p1(), 'pedidos/p1'), { itens: { s4: { gm: 'gm', codigo: 'NOVO-4444' } }, ts: 1 }));
    for (const db of [gm(), x()]) await assertFails(getDoc(doc(db, 'pedidos/p1')));
  });
  test('NPC oculto: só o mestre lê; o player lista só os visíveis', async () => {
    const npcs = (db) => collection(db, 'mestres/gm/sessoes/s1/npcs');
    await assertFails(getDoc(doc(p1(), 'mestres/gm/sessoes/s1/npcs/traidor')));
    await assertFails(getDocs(npcs(p1())));
    await assertFails(getDocs(query(npcs(p1()), where('oculto', '==', true))));
    const r = await assertSucceeds(getDocs(query(npcs(p1()), where('oculto', '==', false))));
    if (r.docs.map((d) => d.id).join() !== 'n1') throw new Error('lista do player: ' + r.docs.map((d) => d.id));
    await assertSucceeds(getDoc(doc(gm(), 'mestres/gm/sessoes/s1/npcs/traidor')));
    await assertSucceeds(getDocs(npcs(gm())));
    await assertSucceeds(getDocs(collection(p1(), 'mestres/gm/sessoes/s1/locais')));
    await assertFails(getDocs(query(npcs(x()), where('oculto', '==', false))));
  });
  test('conteúdo do mestre: pendente, removido, pedido cancelado, código errado, código trocado e estranho não leem', async () => {
    for (const uid of ['p2', 'rem', 'cancelou', 'velho', 'trocado', 'x']) await assertFails(getDoc(doc(conta(uid), 'mestres/gm/sessoes/s1/npcs/n1')));
  });
  test('o player não escreve o conteúdo do mestre', async () => {
    await assertFails(setDoc(doc(p1(), 'mestres/gm/sessoes/s1/npcs/n2'), { nome: 'falso' }));
  });
  test('mesa encerrada: o player perde acesso, o mestre continua', async () => {
    await assertFails(getDoc(doc(p1(), 'mestres/gm/sessoes/s2/npcs/n1')));
    await assertFails(getDocs(collection(p1(), 'sessoes/s2/chat')));
    await assertSucceeds(getDoc(doc(gm(), 'mestres/gm/sessoes/s2/npcs/n1')));
  });
});

describe('dentro da sala', () => {
  // o que mudou pro servidor da sala (Cloudflare): no Firestore ninguém grava mais, nem o mestre
  test('lugares antigos: ninguém cria nem muda, nem o mestre nem quem é da mesa', async () => {
    const antigos = {
      'sessoes/s1/chat': { autor: 'AUTOR', texto: 'oi', ts: 3 },
      'sessoes/s1/quadro': { autor: 'AUTOR', tipo: 'marca', x: 5 },
      'sessoes/s1/alertas': { autor: 'AUTOR', texto: 'Ataque!' },
      'sessoes/s1/ataques': { alvo: 'p1', estado: 'pendente', dano: 10 },
      'mestres/gm/sessoes/s1/conteudo': { cidade: 'Night City' },
      'mestres/gm/sessoes/s1/locais': { nome: 'Bar' },
      'mestres/gm/sessoes/s1/npcs': { nome: 'Rogue', oculto: false },
      'mestres/gm/sessoes/s1/missoes': { titulo: 'Carga' },
      'mestres/gm/sessoes/s1/reputacao': { pontos: 1 },
      'mestres/gm/sessoes/s1/livros': { nome: 'Livro' },
      'mestres/gm/sessoes/s1/livrosPartes': { livro: 'l', i: 0, d: 'AAAA' },
      'mestres/gm/sessoes/s1/pistas': { titulo: 'x' },
    };
    for (const [col, dados] of Object.entries(antigos)) for (const uid of ['gm', 'p1', 'auto', 'x']) {
      await assertFails(addDoc(collection(conta(uid), col), dados.autor ? { ...dados, autor: uid } : dados));
    }
    for (const uid of ['p1', 'auto']) {
      await assertFails(setDoc(doc(conta(uid), 'sessoes/s1/fichas/' + uid), { por: uid, nome: 'V' }));
      await assertFails(setDoc(doc(conta(uid), 'sessoes/s1/aceites/m1_' + uid), { missao: 'm1', autor: uid, estado: 'aceita', ts: 1 }));
    }
    await assertFails(setDoc(doc(gm(), 'sessoes/s1/fichas/p1'), { por: 'gm', nome: 'V' }));
    await assertFails(updateDoc(doc(p1(), 'sessoes/s1/ataques/a1'), { estado: 'aceito', respTs: 1 }));
    for (const db of [gm(), p1()]) await assertFails(updateDoc(doc(db, 'sessoes/s1/quadro/q1'), { x: 9 }));
    await assertFails(updateDoc(doc(gm(), 'mestres/gm/sessoes/s1/npcs/n1'), { nome: 'outro' }));
    await assertFails(setDoc(doc(gm(), 'mestres/gm/sessoes/s1/pedidos/p2'), { codigo: CODIGO, ts: 1 }));
    for (const c of ['fichasMestre/f1', 'mestreEstado/ordem', 'rascunhos/r1']) await assertFails(setDoc(doc(gm(), 'data/users/gm/s-s1/' + c), { ts: 1 }));
  });
  // o servidor da sala traz a mesa antiga com o token de quem entra: a leitura tem que continuar igual
  test('lugares antigos: a mesa continua lendo (a sala traz a mesa antiga)', async () => {
    for (const db of [gm(), p1(), auto()]) for (const c of ['chat', 'quadro', 'alertas', 'aceites', 'mural']) await assertSucceeds(getDocs(collection(db, 'sessoes/s1/' + c)));
    for (const db of [gm(), p1()]) for (const c of ['conteudo', 'locais', 'missoes', 'reputacao', 'livros']) await assertSucceeds(getDocs(collection(db, 'mestres/gm/sessoes/s1/' + c)));
    for (const c of ['fichas', 'ataques', 'conversas']) await assertSucceeds(getDocs(collection(gm(), 'sessoes/s1/' + c)));
    for (const c of ['fichasMestre', 'mestreEstado', 'rascunhos']) await assertSucceeds(getDocs(collection(gm(), 'data/users/gm/s-s1/' + c)));
    await assertSucceeds(getDoc(doc(p1(), 'sessoes/s1/fichas/p1')));
    await assertFails(getDoc(doc(auto(), 'sessoes/s1/fichas/p1')));
    await assertFails(getDocs(collection(p1(), 'sessoes/s1/fichas')));
    await assertSucceeds(getDocs(query(collection(p1(), 'sessoes/s1/ataques'), where('alvo', '==', 'p1'))));
    for (const uid of ['p2', 'rem', 'x']) for (const c of ['chat', 'quadro']) await assertFails(getDocs(collection(conta(uid), 'sessoes/s1/' + c)));
  });
  // limpeza do mestre, tirar livro, excluir conta (do player e do mestre)
  test('lugares antigos: cada um apaga o que é seu; o mestre apaga tudo', async () => {
    const semear = (m) => env.withSecurityRulesDisabled(async (c) => { for (const [k, d] of Object.entries(m)) await setDoc(doc(c.firestore(), k), d); });
    const S = 'sessoes/s1/', M = 'mestres/gm/sessoes/s1/', P = 'data/users/gm/s-s1/';
    const doPlayer = { [S + 'chat/z1']: { autor: 'p1', texto: 'x', ts: 4 }, [S + 'quadro/z1']: { autor: 'p1', tipo: 'marca', x: 1 }, [S + 'aceites/z1_p1']: { missao: 'z1', autor: 'p1' }, [S + 'fichas/p1']: { por: 'p1', nome: 'V' } };
    await semear(doPlayer);
    for (const k of Object.keys(doPlayer)) { await assertFails(deleteDoc(doc(auto(), k))); await assertSucceeds(deleteDoc(doc(p1(), k))); }
    const resto = { ...doPlayer, [S + 'alertas/z1']: { autor: 'gm', texto: 'x' }, [S + 'ataques/z1']: { alvo: 'p1', estado: 'pendente' } };
    for (const c of ['conteudo', 'locais', 'npcs', 'missoes', 'reputacao', 'livros', 'livrosPartes', 'pistas', 'pedidos']) resto[M + c + '/z1'] = { nome: 'x' };
    for (const c of ['fichasMestre', 'mestreEstado', 'rascunhos']) resto[P + c + '/z1'] = { ts: 1 };
    await semear(resto);
    await assertFails(deleteDoc(doc(p1(), S + 'chat/c2')));
    await assertFails(deleteDoc(doc(p1(), S + 'quadro/q2')));
    for (const k of Object.keys(resto)) { if (!(k in doPlayer)) await assertFails(deleteDoc(doc(p1(), k))); await assertSucceeds(deleteDoc(doc(gm(), k))); }
    await semear({ [S + 'fichas/p1']: { por: 'p1', nome: 'V' } });
  });
  test('mural antigo: ninguém escreve mais', async () => {
    await assertSucceeds(getDocs(collection(p1(), 'sessoes/s1/mural')));
    await assertFails(addDoc(collection(p1(), 'sessoes/s1/mural'), { autor: 'p1', texto: 'novo' }));
    await assertFails(addDoc(collection(gm(), 'sessoes/s1/mural'), { autor: 'gm', texto: 'novo' }));
  });
  test('denúncias antigas: ninguém cria', async () => {
    await assertFails(setDoc(doc(p1(), 'sessoes/s1/denuncias/p1'), { motivo: 'x' }));
  });
  test('conversa com NPC: cada player só a sua; o mestre todas', async () => {
    await assertSucceeds(getDocs(collection(p1(), 'sessoes/s1/conversas/p1/msgs')));
    await assertFails(getDocs(collection(auto(), 'sessoes/s1/conversas/p1/msgs')));
    await assertFails(getDocs(collection(p1(), 'sessoes/s1/conversas')));
    await assertSucceeds(getDocs(collection(gm(), 'sessoes/s1/conversas')));
    await assertFails(addDoc(collection(p1(), 'sessoes/s1/conversas/p1/msgs'), { de: 'npc', autor: 'p1', texto: 'finjo ser NPC' }));
    await assertSucceeds(addDoc(collection(gm(), 'sessoes/s1/conversas/p1/msgs'), { de: 'npc', autor: 'gm', texto: 'resposta' }));
    await assertFails(getDocs(collection(rem(), 'sessoes/s1/conversas/rem/msgs')));
  });
});

// tetos de tamanho: o caso grande de verdade passa, o lixo não (o Firestore aceita até 1 MiB por documento)
describe('tetos de tamanho', () => {
  test('espaço particular: só o "já vi" de cada sessão, com números', async () => {
    await assertSucceeds(setDoc(doc(p1(), 'data/users/p1/visto-s1'), { historia: 1, npcs: 2, chat: 3, missoes: 4, perfil: 5, mural: 6, mapa: 7 }));
    await assertSucceeds(setDoc(doc(p1(), 'data/users/p1/visto-AbCdEf0123456789xyZW'), { chat: 9 }));
    await assertFails(setDoc(doc(p1(), 'data/users/p1/lixo'), { chat: 1 }));
    await assertFails(setDoc(doc(p1(), 'data/users/p1/visto-s1'), { chat: 'x'.repeat(5000) }));
    await assertFails(setDoc(doc(p1(), 'data/users/p1/visto-s1'), { chat: 1, lixo: 1 }));
    await assertFails(setDoc(doc(p1(), 'data/users/p2/visto-s1'), { chat: 1 }));
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'data/users/p1/salvo-ficha'), { a: 1 }));
    await assertSucceeds(deleteDoc(doc(p1(), 'data/users/p1/salvo-ficha')));
  });
  test('lista de pedidos do player: itens e ts, até 300 sessões', async () => {
    const itens = {}; for (let i = 0; i < 300; i++) itens['s' + i] = { gm: 'gm', codigo: CODIGO, nome: 'Mesa', ts: 1 };
    await assertSucceeds(setDoc(doc(p1(), 'pedidos/p1'), { itens, ts: 2 }));
    itens.s300 = { gm: 'gm' };
    await assertFails(setDoc(doc(p1(), 'pedidos/p1'), { itens, ts: 2 }));
    await assertFails(setDoc(doc(p1(), 'pedidos/p1'), { itens: {}, ts: 2, lixo: 'x' }));
  });
  test('pedido de entrada: só numa sessão que existe e só os campos do pedido', async () => {
    await assertSucceeds(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { gm: 'gm', codigo: CODIGO, nome: 'Mesa 1', ts: 1 }));
    await assertSucceeds(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { gm: 'gm', codigo: CODIGO, nome: 'Mesa 1', ts: 2, cancelado: true }));
    await assertFails(setDoc(doc(x(), 'mestres/gm/sessoes/fantasma/pedidos/x'), { gm: 'gm', codigo: CODIGO, ts: 1 }));
    await assertFails(setDoc(doc(x(), 'mestres/inventado/sessoes/s1/pedidos/x'), { gm: 'inventado', ts: 1 }));
    await assertFails(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { gm: 'gm', nome: 'x'.repeat(201), ts: 1 }));
    await assertFails(setDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x'), { gm: 'gm', ts: 1, lixo: 'x' }));
    await assertSucceeds(deleteDoc(doc(x(), 'mestres/gm/sessoes/s1/pedidos/x')));
  });
  test('conversa com NPC: mensagem de 1500 letras passa; maior ou com campo de fora não', async () => {
    await assertSucceeds(addDoc(collection(p1(), 'sessoes/s1/conversas/p1/msgs'), { npc: 'n1', de: 'jogador', autor: 'p1', texto: 'm'.repeat(1500), ts: 1 }));
    await assertSucceeds(setDoc(doc(p1(), 'sessoes/s1/conversas/p1'), { ultimoTs: 1, ultimoTexto: 'm'.repeat(140), ultimoNpc: 'n1', ultimoDe: 'jogador' }));
    await assertSucceeds(setDoc(doc(gm(), 'sessoes/s1/conversas/p1'), { ts: 1, ultimoTs: 2, ultimoTexto: 'oi', ultimoNpc: 'n1', ultimoDe: 'npc' }));
    await assertFails(addDoc(collection(p1(), 'sessoes/s1/conversas/p1/msgs'), { npc: 'n1', de: 'jogador', autor: 'p1', texto: 'm'.repeat(2001), ts: 1 }));
    await assertFails(addDoc(collection(p1(), 'sessoes/s1/conversas/p1/msgs'), { npc: 'n1', de: 'jogador', autor: 'p1', texto: 'oi', ts: 1, lixo: 'x' }));
    await assertFails(setDoc(doc(p1(), 'sessoes/s1/conversas/p1'), { ultimoTs: 1, ultimoTexto: 'oi', lixo: 'x'.repeat(1000) }));
    await assertFails(setDoc(doc(p1(), 'sessoes/s1/conversas/p1'), { ultimoTs: 1, ultimoTexto: 'm'.repeat(301) }));
  });
  test('conta e perfil: ts é número', async () => {
    await assertSucceeds(setDoc(doc(p1(), 'usuarios/p1'), { nome: 'Ana', ts: 1, termos: '2026-12', termosTs: 2 }));
    await assertFails(setDoc(doc(p1(), 'usuarios/p1'), { nome: 'Ana', ts: 'x'.repeat(5000) }));
    await assertFails(setDoc(doc(p1(), 'perfis/p1'), { apelido: 'A', ts: 'x'.repeat(5000) }));
  });
});
