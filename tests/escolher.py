"""Escolhe que testes uma mudança precisa rodar, pelos arquivos que ela mexe.

    python3 tests/escolher.py HEAD^1 HEAD               a diferença entre duas versões (é assim que o GitHub usa)
    python3 tests/escolher.py --arquivos a/b.js c.css   só mostra o que rodaria pra esses arquivos

Na dúvida roda tudo: arquivo que não está em nenhuma regra daqui (Comunidade, núcleo, montagem, login, salvamento, os
próprios testes, pasta nova…) pede a bateria inteira. Uma mudança em várias áreas roda a soma dos testes delas.
Teste novo que ninguém pôs numa lista daqui roda sempre que o site muda.

As listas das áreas vieram de medir, com a bateria inteira, que funções de cada arquivo cada teste usa, e que testes
quebram com o CSS da área vazio (dez/2026). Área que passou a aparecer em outra tela: ponha aqui o teste dessa tela.
"""
import fnmatch
import glob
import json
import os
import subprocess
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
TODOS = sorted(os.path.basename(t)[6:-3] for t in glob.glob(os.path.join(AQUI, 'teste_*.py')))

# não entra em nenhum teste daqui: só confere se o site monta
SEM_TESTE = [
    '*.md', 'docs/*', 'app/*', 'app-android/*',
    'firebase/*',  # as regras têm teste próprio (npm run teste, em firebase/); aqui quem faz o papel delas é o fake_firebase.js
    '.github/workflows/app-*.yml', '.github/workflows/publicar.yml', '.github/workflows/prints.yml',
    'tools/prints.sh', 'tools/inicio/*', 'tests/prints.py', 'tests/prints_comunidade.py', 'tests/visual.py',
]

# rodam em qualquer mudança do site: abrem e passam por todas as telas (abrir, salvar, trocar de página, zoom, voltar, Esc, tema)
SEMPRE = '''arrasto_direito basico emp_atual sistemas tamanho_botoes tecla_esc tema_sistema troca_pagina voltar
    zoom_300 zoom_celular zoom_mouse'''.split()

# área: (arquivos dela, testes além dos de SEMPRE)
AREAS = {
    'Termos e Privacidade': (['src/publico/termos.html', 'src/publico/privacidade.html', 'src/publico/legal.css'], 'termos'),
    'Anotações': (['src/scripts/anotacoes/*', 'src/estilos/anotacoes/*'], '''
        anotacoes_terminal anotacoes_txt bloqueador conta conta_fichas ferramentas fichas_drive fichas_marcar glitch historia
        historia_mestre sala_ao_vivo sala_fichas sala_vazamentos sessao_nova'''),
    'Quadro da ficha': (['src/scripts/historia/*', 'src/estilos/historia/*'], '''
        anotacoes_txt bloqueador chat conta conta_email conta_fichas criacao_livro criacao_opcoes criacao_rapida demonstracao
        escolha_rpg ficha_rapida fichas_drive fichas_manuais fichas_marcar historia historia_mestre
        leitor_cubos livros_papel lobby quadro sala_fichas'''),
    'Livros': (['src/scripts/livros/*', 'src/estilos/livros/*'], '''
        anotacoes_terminal anotacoes_txt arte_entrada bloqueador combate conta conta_fichas criacao_livro criacao_passagem
        criacao_rapida estrela ferramentas ficha_rapida fichas_drive fichas_manuais fichas_marcar geradores historia_mestre
        leitor_cubos livro_girar livro_mesa livro_puxador livro_rolagem_rapida livros_conhecidos livros_grupos livros_papel
        lobby marca_canto menu_quebra modo_ajuda_celular netrun ordem_abrir quadro sala_arquivos sala_celular sala_fichas
        sala_limpeza'''),
    # criacao/dados.js fica de fora (roda tudo): é onde a criação é guardada e lida, e a sala também usa
    'Criação rápida': ([f'src/scripts/criacao/{x}.js' for x in ('editor', 'guia', 'hud', 'passagem', 'pdf', 'sorteio')]
                       + ['src/estilos/criacao/*'], '''
        combate conta criacao_livro criacao_mesa criacao_opcoes criacao_passagem criacao_rapida fichas_manuais
        geradores meia_armadura quadro'''),
    # só o visual: cada regra é presa à Comunidade (o build confere), mais o botão da conta na barra das outras telas.
    # O código da Comunidade (src/scripts/comunidade) roda tudo
    'Visual da Comunidade': (['src/estilos/comunidade/*'], '''
        chat combate comunidade conta conta_barra conta_fichas conta_visor cor_destaque demonstracao ferramentas ficha_morta
        ficha_rapida fichas_drive fichas_marcar geradores glitch historia historia_mestre livros_papel lobby marca_canto
        meia_armadura modo_ajuda modo_ajuda_celular netrun perfil sala_ao_vivo sala_celular sala_fichas sessao_nova'''),
    'Geradores (leitura do livro)': (['src/scripts/geradores/*'], 'geradores netrun'),
}
# o servidor da sala só entra nos testes que ligam a ponte dele (tests/sala_teste.py) e no teste próprio
SERVIDOR = ['servidor/*']

# só vão na bateria inteira ou na área que chama por eles
SO_NA_BATERIA = '''avatar_npc chat combate comunidade conta conta_barra conta_email conta_fichas conta_visor cor_destaque
    demonstracao escolha_rpg estrela ferramentas ficha_dois_aparelhos ficha_morta ficha_rapida fichas_drive fichas_manuais
    fichas_marcar firebase_sob_demanda fontes arte_entrada bloqueador glitch historia historia_mestre lobby marca_canto
    meia_armadura menu_dobra menu_quebra modo_ajuda modo_ajuda_celular ordem_abrir perfil religar sala_ao_vivo sala_arquivos
    sala_celular sala_fichas sala_limpeza sala_vazamentos servidor sessao_nova termos'''.split()

LISTADOS = set(SEMPRE) | set(SO_NA_BATERIA) | {t for _, ts in AREAS.values() for t in ts.split()}
SEM_LISTA = [t for t in TODOS if t not in LISTADOS]


def casa(arquivo, padroes):
    return any(fnmatch.fnmatchcase(arquivo, p) for p in padroes)


def usam_servidor():
    fontes = {t: open(os.path.join(AQUI, f'teste_{t}.py'), encoding='utf-8').read() for t in TODOS}
    return {t for t, s in fontes.items() if 'sala_teste' in s or 'ponte_sala' in s} | {'servidor'}


def escolher(arquivos):
    """(testes, motivo de cada arquivo). testes = TODOS quando precisa da bateria inteira."""
    if not arquivos:
        return TODOS, ['nenhum arquivo na diferença: roda tudo']
    testes, tudo, site, porques = set(), False, False, []
    for a in arquivos:
        area = next((n for n, (ps, _) in AREAS.items() if casa(a, ps)), None)
        # .md dentro de src/ não é documentação do repositório: cai na regra de baixo
        if casa(a, SEM_TESTE) and not a.startswith('src/'):
            porques.append(f'{a}: não entra nos testes')
        elif a.startswith('servidor/teste/'):
            testes.add('servidor')
            porques.append(f'{a}: teste do servidor')
        elif casa(a, SERVIDOR):
            testes |= usam_servidor()
            porques.append(f'{a}: servidor da sala')
        elif area:
            testes |= set(AREAS[area][1].split())
            site = True
            porques.append(f'{a}: {area}')
        else:
            tudo = True
            porques.append(f'{a}: roda tudo')
    if tudo:
        return TODOS, porques
    if site:
        testes |= set(SEMPRE) | set(SEM_LISTA)
    return sorted(testes), porques


def maquinas(testes):
    """Quantas máquinas valem a pena: uma pra cada 5 testes, de 1 a 4."""
    return min(4, max(1, -(-len(testes) // 5)))


if __name__ == '__main__':
    fantasmas = sorted(LISTADOS - set(TODOS))
    if fantasmas:
        sys.exit('FALHOU: tests/escolher.py fala de testes que não existem (mudaram de nome?): ' + ', '.join(fantasmas))
    if sys.argv[1:2] == ['--arquivos']:
        arquivos = sys.argv[2:]
    elif sys.argv[1:] == ['--tudo']:
        arquivos = []
    else:
        # sem juntar "mudou de lugar" num arquivo só: aparecem o lugar velho e o novo
        r = subprocess.run(['git', '-c', 'core.quotepath=off', 'diff', '--name-only', '--no-renames', '-z', *sys.argv[1:3]],
                           cwd=os.path.dirname(AQUI), capture_output=True, text=True)
        if r.returncode != 0 or len(sys.argv) < 3:
            print('não deu pra ver a diferença: roda tudo\n' + r.stderr)
            arquivos = []
        else:
            arquivos = [a for a in r.stdout.split('\0') if a]
    testes, porques = escolher(arquivos)
    linhas = [f'{len(testes)} de {len(TODOS)} testes', *porques[:200]]
    if testes and testes != TODOS:
        linhas.append('Rodam: ' + ' '.join(testes))
    print('\n'.join(linhas))
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f"testes={'tudo' if testes == TODOS else ','.join(testes) or 'nenhum'}\n")
            f.write(f'partes={json.dumps(list(range(1, maquinas(testes) + 1)))}\n')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write(f'**{linhas[0]}**\n\n```\n' + '\n'.join(linhas[1:]) + '\n```\n')
