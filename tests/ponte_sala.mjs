// Ponte dos testes: o servidor da sala (a mesma lógica de servidor/src/sala.js) rodando em memória, falando por
// linhas JSON na entrada/saída padrão com o teste em Python, que liga as conexões WebSocket do navegador aqui.
// Token "fake:<uid>" (o do Firebase falso); quem estiver em "bloquear" fica sem acesso.
//   entra: {op:'abrir',c,sid} {op:'msg',c,dado} {op:'fechar',c} {op:'importar',sid,chat,quadro,docs}
//          {op:'quem',c,mestre} (o teste diz se quem vai entrar é o mestre da sessão) {op:'bloquear',uid}
//   sai:   {c,envia} {c,fecha,motivo}
import { createInterface } from 'node:readline';
import { SalaLogica } from '../servidor/src/sala.js';

const salas = new Map(), conexoes = new Map(), bloqueados = new Set();
const sala = (sid) => { if (!salas.has(sid)) salas.set(sid, new SalaLogica()); return salas.get(sid); };
const sai = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const envia = (c, obj) => sai({ c, envia: JSON.stringify(obj) });

createInterface({ input: process.stdin }).on('line', (linha) => {
  let e; try { e = JSON.parse(linha); } catch { return; }
  if (e.op === 'abrir') conexoes.set(e.c, { sid: e.sid, uid: null, mestre: false });
  else if (e.op === 'fechar') conexoes.delete(e.c);
  else if (e.op === 'bloquear') bloqueados.add(e.uid);
  else if (e.op === 'importar') {
    const s = sala(e.sid);
    s.importar(e.chat); s.importarQuadro(e.quadro || {});
    if (e.docs && !s.docsImportados()) s.importarDocs(e.docs);
  } else if (e.op === 'quem') { const cx = conexoes.get(e.c); if (cx) cx.ehMestre = !!e.mestre; }
  else if (e.op === 'msg') {
    const cx = conexoes.get(e.c); if (!cx) return;
    if (e.dado === '{"t":"ping"}') return sai({ c: e.c, envia: '{"t":"pong"}' });
    let d; try { d = JSON.parse(e.dado); } catch { return envia(e.c, { t: 'erro', codigo: 'formato' }); }
    const s = sala(cx.sid);
    if (d.t === 'oi') {
      const uid = typeof d.token === 'string' && d.token.startsWith('fake:') ? d.token.slice(5) : null;
      if (!uid) return sai({ c: e.c, fecha: 4001, motivo: 'token' });
      if (bloqueados.has(uid)) { envia(e.c, { t: 'erro', codigo: 'sem-acesso' }); return sai({ c: e.c, fecha: 4003, motivo: 'sem-acesso' }); }
      const novo = !cx.uid;
      cx.uid = uid; cx.mestre = cx.ehMestre !== undefined ? cx.ehMestre : uid === 'gm';
      if (!novo) return envia(e.c, { t: 'renovado' });
      for (const x of s.entrar(cx)) envia(e.c, x);
      return;
    }
    if (!cx.uid) return sai({ c: e.c, fecha: 4001, motivo: 'sem-oi' });
    const r = s.mensagem(cx, d);
    r.este.forEach((x) => envia(e.c, x));
    for (const [c, o] of conexoes) {
      if (o.sid !== cx.sid || !o.uid) continue;
      r.todos.forEach((x) => envia(c, x));
      (r.alguns || []).forEach((x) => { if (x.pode(o)) envia(c, x.msg); });
    }
  }
});
