"""TEMPORÁRIO: acha quem alarga o corpo da Comunidade na página Fichas (esconde um filho por vez)."""
import asyncio, json, os, sys
sys.argv = ['x', 'ok']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright  # noqa
FICHA = {'NOME': 'Red', 'PAPEL': 'Netrunner', 'NIVEL': '4'}
ACHAR = """() => {
  const nome = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).join('.') : '');
  const corpo = document.querySelector('#comu .cm-body');
  const out = ['corpo ' + corpo.clientWidth + ' / ' + corpo.scrollWidth];
  let no = corpo;
  for (let n = 0; n < 12; n++) {
    let achou = null;
    for (const f of no.children) {
      const antes = f.style.display; f.style.display = 'none';
      const sw = corpo.scrollWidth; f.style.display = antes;
      if (sw <= corpo.clientWidth + 1) { achou = f; break; }
    }
    if (!achou) { out.push('nenhum filho sozinho de ' + nome(no)); break; }
    const cs = getComputedStyle(achou), r = achou.getBoundingClientRect();
    const pa = getComputedStyle(achou, '::after'), pb = getComputedStyle(achou, '::before');
    out.push(nome(achou) + ' rect ' + Math.round(r.left) + '-' + Math.round(r.right) + ' sw ' + achou.scrollWidth + ' pos ' + cs.position + ' ov ' + cs.overflow
      + ' | after ' + pa.content + ' ' + pa.position + ' w=' + pa.width + ' l=' + pa.left + ' r=' + pa.right + ' tf=' + pa.transform
      + ' | before ' + pb.content + ' ' + pb.position + ' w=' + pb.width + ' l=' + pb.left + ' r=' + pb.right + ' tf=' + pb.transform);
    no = achou;
  }
  return out;
}"""
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        await ctx.add_init_script("try{localStorage.setItem('cpr-ficha-v1',%r)}catch(e){}" % json.dumps(FICHA))
        pg = await ctx.new_page()
        await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(1500)
        await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(800)
        for l in await pg.evaluate(ACHAR): print(l)
        await b.close()
asyncio.run(main())
