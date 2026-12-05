import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import TermosAdmin from '@/components/dashboard/TermosAdmin.vue';

const json = (status, corpo) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const TERMO = {
  id: 1,
  titulo: 'Termo de Uso',
  texto: 'Texto atual do termo de uso',
  versao: '2.1',
  obrigatorio: true,
  validade_dias: 365,
  ativo: true,
  criado_em: '2026-11-23T12:00:00Z',
};
const PRIVACIDADE = {
  id: 2,
  titulo: 'Aviso de Privacidade',
  texto: 'Tratamos nome e e-mail corporativo.',
  versao: '1.0',
  obrigatorio: true,
  validade_dias: 180,
  ativo: true,
  criado_em: '2026-11-23T12:00:00Z',
};
const COMUNICACOES = {
  id: 3,
  titulo: 'Comunicações por e-mail',
  texto: 'Aceito receber avisos.',
  versao: '1.0',
  obrigatorio: false,
  validade_dias: 365,
  ativo: true,
  criado_em: '2026-11-23T12:00:00Z',
};
const ANTIGA = { ...TERMO, id: 9, ativo: false };

const hash = (letra) => letra.repeat(64);
const DOCUMENTOS = [
  {
    id: 2,
    numero: 2,
    hash: hash('b'),
    vigente_desde: '2026-12-01T12:00:00Z',
    termos: [
      { id: 1, titulo: 'Termo de Uso', obrigatorio: true, hash: hash('c') },
      { id: 2, titulo: 'Aviso de Privacidade', obrigatorio: true, hash: hash('d') },
    ],
  },
  {
    id: 1,
    numero: 1,
    hash: hash('a'),
    vigente_desde: '2026-11-23T12:00:00Z',
    termos: [{ id: 9, titulo: 'Termo de Uso', obrigatorio: true, hash: hash('e') }],
  },
];

const montar = async ({ lista = [TERMO, PRIVACIDADE], documentos = DOCUMENTOS } = {}) => {
  const fetchMock = vi.fn((url, opcoes = {}) => {
    if (url.endsWith('/api/termos/documentos/') && opcoes.method === 'POST') {
      return Promise.resolve(json(201, { documento: { id: 3, numero: 3 } }));
    }
    if (url.endsWith('/api/termos/documentos/')) {
      return Promise.resolve(json(200, { documentos }));
    }
    if (url.endsWith('/api/termos/')) return Promise.resolve(json(200, { termos: lista }));
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  const wrapper = mount(TermosAdmin);
  await flushPromises();
  return { wrapper, fetchMock };
};

const posts = (fetchMock) => fetchMock.mock.calls.filter(([, opcoes]) => opcoes?.method === 'POST');
const botao = (wrapper, texto) => wrapper.findAll('button').find((b) => b.text().includes(texto));
const abrirEditor = async (wrapper) => {
  await botao(wrapper, 'Editar documento').trigger('click');
};
const enviar = async (wrapper) => {
  await wrapper.find('form').trigger('submit');
  await flushPromises();
};

describe('TermosAdmin (documento em vigor)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('lista as cláusulas em vigor com tipo e validade, sem versão nem botão Editar por cláusula', async () => {
    const { wrapper } = await montar({ lista: [TERMO, PRIVACIDADE, COMUNICACOES, ANTIGA] });

    const linhas = wrapper.findAll('table.tabela')[0].findAll('tbody tr');

    expect(linhas).toHaveLength(3);
    expect(linhas[0].text()).toContain('Termo de Uso');
    expect(linhas[0].text()).toContain('365 dias');
    expect(linhas[1].text()).toContain('180 dias');
    expect(linhas[2].text()).toContain('Opcional');
    expect(wrapper.find('tbody tr button').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('v2.1');
    expect(wrapper.text()).not.toContain('Versões anteriores');
  });

  it('mostra o número da versão do documento em vigor', async () => {
    const { wrapper } = await montar();

    expect(wrapper.find('caption').text()).toContain('versão 2');
  });

  it('o documento em vigor é o que tem as cláusulas ativas, mesmo que não seja o mais novo', async () => {
    const maisNovoDiferente = [
      {
        id: 3,
        numero: 3,
        hash: hash('f'),
        vigente_desde: '2026-12-02T12:00:00Z',
        termos: [{ id: 7 }],
      },
      ...DOCUMENTOS,
    ];
    const { wrapper } = await montar({ documentos: maisNovoDiferente });

    expect(wrapper.find('caption').text()).toContain('versão 2');
    const linhas = wrapper.find('details.documentos').findAll('tbody tr');
    expect(linhas[0].text()).not.toContain('em vigor');
    expect(linhas[1].text()).toContain('em vigor');
  });

  it('sem termos em vigor, avisa e oferece criar o documento', async () => {
    const { wrapper } = await montar({ lista: [], documentos: [] });

    expect(wrapper.text()).toContain('Ainda não há termos em vigor');
    expect(botao(wrapper, 'Criar documento')).toBeDefined();
  });

  it('erro ao carregar os termos aparece como alerta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json(500, { error: 'falhou' })))
    );
    const wrapper = mount(TermosAdmin);
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });
});

describe('TermosAdmin (editar o documento inteiro)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('Editar documento abre todas as cláusulas já preenchidas, sem campo de versão', async () => {
    const { wrapper } = await montar({ lista: [TERMO, PRIVACIDADE, COMUNICACOES] });

    await abrirEditor(wrapper);

    const clausulas = wrapper.findAll('fieldset.clausula');
    expect(clausulas).toHaveLength(3);
    expect(clausulas[1].find('input[type="text"]').element.value).toBe('Aviso de Privacidade');
    expect(clausulas[1].find('textarea').element.value).toBe('Tratamos nome e e-mail corporativo.');
    expect(clausulas[1].find('input[type="number"]').element.value).toBe('180');
    expect(clausulas[2].find('input[type="checkbox"]').element.checked).toBe(false);
    expect(wrapper.find('form').text()).not.toMatch(/versão\s*$/i);
    expect(wrapper.findAll('label').some((l) => l.text().startsWith('Versão'))).toBe(false);
  });

  it('o editor informa qual é a versão atual do documento', async () => {
    const { wrapper } = await montar();

    await abrirEditor(wrapper);

    expect(wrapper.find('form h3').text()).toContain('a atual é a versão 2');
  });

  it('publica o documento inteiro com a cláusula mudada e as demais iguais', async () => {
    const { wrapper, fetchMock } = await montar({ lista: [TERMO, PRIVACIDADE, COMUNICACOES] });
    await abrirEditor(wrapper);

    const clausulas = wrapper.findAll('fieldset.clausula');
    await clausulas[1].find('textarea').setValue('Texto novo da privacidade');
    await clausulas[2].find('input[type="checkbox"]').setValue(true);
    await enviar(wrapper);

    expect(posts(fetchMock)).toHaveLength(1);
    const [url, opcoes] = posts(fetchMock)[0];
    expect(url).toMatch(/\/api\/termos\/documentos\/$/);
    expect(JSON.parse(opcoes.body)).toEqual({
      clausulas: [
        {
          titulo: 'Termo de Uso',
          texto: 'Texto atual do termo de uso',
          obrigatorio: true,
          validade_dias: 365,
        },
        {
          titulo: 'Aviso de Privacidade',
          texto: 'Texto novo da privacidade',
          obrigatorio: true,
          validade_dias: 180,
        },
        {
          titulo: 'Comunicações por e-mail',
          texto: 'Aceito receber avisos.',
          obrigatorio: true,
          validade_dias: 365,
        },
      ],
    });
    expect(wrapper.text()).toContain('Documento publicado na versão 3');
    expect(wrapper.text()).toContain('respondem o documento inteiro de novo');
    expect(wrapper.find('form').exists()).toBe(false);
  });

  it('adiciona uma cláusula nova, obrigatória e com a validade padrão', async () => {
    const { wrapper, fetchMock } = await montar();
    await abrirEditor(wrapper);

    await botao(wrapper, 'Adicionar cláusula').trigger('click');
    const clausulas = wrapper.findAll('fieldset.clausula');
    expect(clausulas).toHaveLength(3);
    expect(clausulas[2].find('input[type="checkbox"]').element.checked).toBe(true);
    expect(clausulas[2].find('input[type="number"]').element.value).toBe('365');
    await clausulas[2].find('input[type="text"]').setValue('Compartilhamento de dados');
    await clausulas[2].find('textarea').setValue('Compartilhamos com a AKAER.');
    await enviar(wrapper);

    const { clausulas: enviadas } = JSON.parse(posts(fetchMock)[0][1].body);
    expect(enviadas).toHaveLength(3);
    expect(enviadas[2]).toEqual({
      titulo: 'Compartilhamento de dados',
      texto: 'Compartilhamos com a AKAER.',
      obrigatorio: true,
      validade_dias: 365,
    });
  });

  it('remove uma cláusula do documento', async () => {
    const { wrapper, fetchMock } = await montar({ lista: [TERMO, PRIVACIDADE, COMUNICACOES] });
    await abrirEditor(wrapper);

    await wrapper
      .find('button[aria-label="Remover a cláusula Aviso de Privacidade"]')
      .trigger('click');
    expect(wrapper.findAll('fieldset.clausula')).toHaveLength(2);
    await enviar(wrapper);

    const { clausulas } = JSON.parse(posts(fetchMock)[0][1].body);
    expect(clausulas.map((c) => c.titulo)).toEqual(['Termo de Uso', 'Comunicações por e-mail']);
  });

  it('não publica quando nenhuma cláusula mudou', async () => {
    const { wrapper, fetchMock } = await montar();
    await abrirEditor(wrapper);

    await enviar(wrapper);

    expect(posts(fetchMock)).toHaveLength(0);
    expect(wrapper.find('[role="alert"]').text()).toContain('Nenhuma cláusula mudou');
  });

  it('não publica documento sem cláusulas', async () => {
    const { wrapper, fetchMock } = await montar({ lista: [TERMO] });
    await abrirEditor(wrapper);
    await wrapper.find('button[aria-label="Remover a cláusula Termo de Uso"]').trigger('click');

    await enviar(wrapper);

    expect(posts(fetchMock)).toHaveLength(0);
    expect(wrapper.find('[role="alert"]').text()).toContain('ao menos uma cláusula');
  });

  it('não envia validade fora de 1 a 3650 dias', async () => {
    const { wrapper, fetchMock } = await montar();
    await abrirEditor(wrapper);

    await wrapper.find('input[type="number"]').setValue('0');
    await enviar(wrapper);

    expect(posts(fetchMock)).toHaveLength(0);
    expect(wrapper.find('[role="alert"]').text()).toContain('de 1 a 3650');
  });

  it('não envia título nem texto em branco, nem título repetido', async () => {
    const { wrapper, fetchMock } = await montar();
    await abrirEditor(wrapper);

    const clausulas = wrapper.findAll('fieldset.clausula');
    await clausulas[0].find('textarea').setValue('   ');
    await enviar(wrapper);
    expect(wrapper.find('[role="alert"]').text()).toContain('texto da cláusula');

    await clausulas[0].find('textarea').setValue('Texto');
    await clausulas[1].find('input[type="text"]').setValue('termo de uso');
    await enviar(wrapper);
    expect(wrapper.find('[role="alert"]').text()).toContain('duas cláusulas');

    await clausulas[1].find('input[type="text"]').setValue('');
    await enviar(wrapper);
    expect(wrapper.find('[role="alert"]').text()).toContain('título de cada cláusula');
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it('mostra o erro do servidor e mantém o formulário aberto', async () => {
    const { wrapper, fetchMock } = await montar();
    fetchMock.mockImplementation((url, opcoes = {}) =>
      opcoes.method === 'POST'
        ? Promise.resolve(json(400, { detail: 'O documento pode ter até 30 cláusulas.' }))
        : Promise.resolve(json(200, { termos: [TERMO, PRIVACIDADE], documentos: DOCUMENTOS }))
    );
    await abrirEditor(wrapper);
    await wrapper.find('textarea').setValue('Mudou');

    await enviar(wrapper);

    expect(wrapper.find('[role="alert"]').text()).toContain('até 30 cláusulas');
    expect(wrapper.find('form').exists()).toBe(true);
  });

  it('Cancelar fecha o editor sem enviar nada', async () => {
    const { wrapper, fetchMock } = await montar();
    await abrirEditor(wrapper);
    await wrapper.find('textarea').setValue('mudei de ideia');

    await wrapper.find('button.cancelar').trigger('click');

    expect(wrapper.find('form').exists()).toBe(false);
    expect(posts(fetchMock)).toHaveLength(0);
    await abrirEditor(wrapper);
    expect(wrapper.find('textarea').element.value).toBe('Texto atual do termo de uso');
  });

  it('sem termos em vigor, Criar documento abre o editor com uma cláusula em branco', async () => {
    const { wrapper, fetchMock } = await montar({ lista: [], documentos: [] });

    await botao(wrapper, 'Criar documento').trigger('click');

    const clausulas = wrapper.findAll('fieldset.clausula');
    expect(clausulas).toHaveLength(1);
    expect(clausulas[0].find('input[type="text"]').element.value).toBe('');
    await clausulas[0].find('input[type="text"]').setValue('Termo de Uso');
    await clausulas[0].find('textarea').setValue('Texto');
    await enviar(wrapper);
    expect(posts(fetchMock)).toHaveLength(1);
  });

  it('recarrega os termos e as versões depois de publicar', async () => {
    const { wrapper, fetchMock } = await montar();
    const chamadas = (fim) =>
      fetchMock.mock.calls.filter(([url, o]) => url.endsWith(fim) && o?.method !== 'POST').length;
    expect(chamadas('/api/termos/documentos/')).toBe(1);
    await abrirEditor(wrapper);
    await wrapper.find('textarea').setValue('Mudou');

    await enviar(wrapper);

    expect(chamadas('/api/termos/documentos/')).toBe(2);
    expect(chamadas('/api/termos/')).toBe(2);
  });
});

describe('TermosAdmin (versões do documento, AKA-120)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('lista cada versão do documento com número, hash, data e as cláusulas', async () => {
    const { wrapper } = await montar();
    const secao = wrapper.find('details.documentos');
    expect(secao.find('summary').text()).toContain('Versões do documento (2)');

    const linhas = secao.findAll('tbody tr');
    expect(linhas).toHaveLength(2);
    expect(linhas[0].text()).toContain('2');
    expect(linhas[0].text()).toContain('em vigor');
    expect(linhas[0].text()).toContain('Termo de Uso');
    expect(linhas[0].text()).toContain('Aviso de Privacidade');
    expect(linhas[0].find('code').attributes('title')).toBe(hash('b'));
    expect(linhas[0].find('code').text()).toBe(`${'b'.repeat(12)}…`);
    expect(linhas[1].text()).not.toContain('em vigor');
    expect(secao.text()).not.toMatch(/v\d/);
  });

  it('sem versões não mostra a seção', async () => {
    const { wrapper } = await montar({ documentos: [] });
    expect(wrapper.find('details.documentos').exists()).toBe(false);
  });

  it('erro ao carregar as versões não esconde o resto da tela', async () => {
    const fetchMock = vi.fn((url) =>
      url.endsWith('/api/termos/documentos/')
        ? Promise.resolve(json(500, { error: 'falhou' }))
        : Promise.resolve(json(200, { termos: [TERMO] }))
    );
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = mount(TermosAdmin);
    await flushPromises();

    expect(wrapper.find('details.documentos .erro').exists()).toBe(true);
    expect(botao(wrapper, 'Editar documento')).toBeDefined();
  });
});
