import gzip, json, os
AQUI = os.path.dirname(os.path.abspath(__file__))
JS = open(os.path.join(AQUI, 'dump.js'), encoding='utf-8').read()
FOLHAS = json.load(open(os.environ['MARCADO'], encoding='utf-8'))
SAIDA = os.environ['SAIDA_DUMP']
os.makedirs(SAIDA, exist_ok=True)
async def dump(pg, nome):
    try:
        d = await pg.evaluate(JS, FOLHAS)
    except Exception as e:  # noqa: BLE001
        print('ERRO dump', nome, e, flush=True); return
    with gzip.open(os.path.join(SAIDA, nome + '.json.gz'), 'wt', encoding='utf-8') as f:
        json.dump(d, f, separators=(',', ':'))
    print(nome, 'elems', len(d['elems']), 'regras', len(d['regras']), 'confere', d['confere'], 'outras', d['outras'], 'erros', len(d['erros']), d['erros'][:5], flush=True)
