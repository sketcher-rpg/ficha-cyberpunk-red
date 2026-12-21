import gzip, json, os
AQUI = os.path.dirname(os.path.abspath(__file__))
JS = open(os.path.join(AQUI, 'dump.js'), encoding='utf-8').read()
FOLHAS = json.load(open(os.environ['MARCADO'], encoding='utf-8'))
SAIDA = os.environ['SAIDA_DUMP']
os.makedirs(SAIDA, exist_ok=True)
PARES = json.load(open(os.environ['PARES'], encoding='utf-8')) if os.environ.get('PARES') else []
PJS = open(os.path.join(AQUI, 'pares.js'), encoding='utf-8').read()
async def dump(pg, nome):
    try:
        d = await pg.evaluate(JS, FOLHAS)
        d['pares'] = await pg.evaluate(PJS, PARES)
    except Exception as e:  # noqa: BLE001
        print('ERRO dump', nome, e, flush=True); return
    with gzip.open(os.path.join(SAIDA, nome + '.json.gz'), 'wt', encoding='utf-8') as f:
        json.dump(d, f, separators=(',', ':'))
    print(nome, 'pares diferentes', d['pares'], 'elems', len(d['elems']), 'regras', len(d['regras']), 'confere', d['confere'], 'outras', d['outras'], 'erros', len(d['erros']), d['erros'][:5], flush=True)
