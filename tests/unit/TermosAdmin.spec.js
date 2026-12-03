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

const montar = async (lista = [TERMO]) => {
  const fetchMock = vi.fn((url, opcoes = {}) => {
    if (url.endsWith('/api/termos/') && opcoes.method === 'POST') {
      const corpo = JSON.parse(opcoes.body);
      return Promise.resolve(json(201, { termo: { ...TERMO, ...corpo, id: 2 } }));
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

describe('TermosAdmin (validade, AKA-117)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('mostra a validade de cada termo na lista', async () => {
    const { wrapper } = await montar();
    expect(wrapper.find('tbody tr').text()).toContain('365 dias');
  });

  it('envia a validade em dias no cadastro (padrão 365)', async () => {
    const { wrapper, fetchMock } = await montar();
    expect(wrapper.find('#termo-validade').element.value).toBe('365');

    await wrapper.find('input[type="text"]').setValue('Termo de Uso');
    await wrapper.findAll('input[type="text"]')[1].setValue('3.0');
    await wrapper.find('textarea').setValue('Texto novo');
    await wrapper.find('#termo-validade').setValue('180');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const [, opcoes] = posts(fetchMock)[0];
    expect(JSON.parse(opcoes.body)).toMatchObject({ versao: '3.0', validade_dias: 180 });
    expect(wrapper.text()).toContain('cadastrado');
  });

  it('não envia validade fora de 1 a 3650 dias', async () => {
    const { wrapper, fetchMock } = await montar();
    await wrapper.find('#termo-validade').setValue('0');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(posts(fetchMock)).toHaveLength(0);
    expect(wrapper.find('[role="alert"]').text()).toContain('de 1 a 3650');
  });
});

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
const ANTIGA = { ...TERMO, id: 9, versao: '2.0', ativo: false };

const botaoEditar = (wrapper, titulo) =>
  wrapper.find(`button[aria-label="Editar a parte ${titulo}"]`);

describe('TermosAdmin (edição por parte)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('lista cada parte em vigor com o tipo e um botão Editar', async () => {
    const { wrapper } = await montar([TERMO, PRIVACIDADE, COMUNICACOES]);

    const linhas = wrapper.findAll('tbody tr');

    expect(linhas).toHaveLength(3);
    expect(linhas[0].text()).toContain('Termo de Uso');
    expect(linhas[1].text()).toContain('Aviso de Privacidade');
    expect(linhas[2].text()).toContain('Opcional');
    expect(botaoEditar(wrapper, 'Aviso de Privacidade').exists()).toBe(true);
  });

  it('Editar abre o formulário preenchido só com aquela parte e sugere a próxima versão', async () => {
    const { wrapper } = await montar([TERMO, PRIVACIDADE]);

    await botaoEditar(wrapper, 'Aviso de Privacidade').trigger('click');

    const [titulo, versao] = wrapper.findAll('input[type="text"]');
    expect(titulo.element.value).toBe('Aviso de Privacidade');
    expect(titulo.attributes('readonly')).toBeDefined();
    expect(versao.element.value).toBe('1.1');
    expect(wrapper.find('textarea').element.value).toBe('Tratamos nome e e-mail corporativo.');
    expect(wrapper.find('#termo-validade').element.value).toBe('180');
    expect(wrapper.text()).toContain('Editando a parte "Aviso de Privacidade"');
  });

  it('publica só a parte editada, com a nova versão e o obrigatório escolhido', async () => {
    const { wrapper, fetchMock } = await montar([TERMO, PRIVACIDADE]);
    await botaoEditar(wrapper, 'Aviso de Privacidade').trigger('click');

    await wrapper.find('textarea').setValue('Texto novo da privacidade');
    await wrapper.find('input[type="checkbox"]').setValue(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(posts(fetchMock)).toHaveLength(1);
    const [, opcoes] = posts(fetchMock)[0];
    expect(JSON.parse(opcoes.body)).toEqual({
      titulo: 'Aviso de Privacidade',
      versao: '1.1',
      texto: 'Texto novo da privacidade',
      obrigatorio: false,
      validade_dias: 180,
    });
    expect(wrapper.text()).toContain('Parte "Aviso de Privacidade" publicada na versão 1.1');
  });

  it('depois de publicar, o formulário volta a cadastrar parte nova', async () => {
    const { wrapper } = await montar([TERMO, PRIVACIDADE]);
    await botaoEditar(wrapper, 'Aviso de Privacidade').trigger('click');

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Nova parte');
    expect(wrapper.findAll('input[type="text"]')[0].element.value).toBe('');
    expect(wrapper.findAll('input[type="text"]')[0].attributes('readonly')).toBeUndefined();
  });

  it('não publica com a mesma versão da atual', async () => {
    const { wrapper, fetchMock } = await montar([TERMO]);
    await botaoEditar(wrapper, 'Termo de Uso').trigger('click');

    await wrapper.findAll('input[type="text"]')[1].setValue('2.1');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(posts(fetchMock)).toHaveLength(0);
    expect(wrapper.find('[role="alert"]').text()).toContain('versão diferente da atual (v2.1)');
  });

  it('Cancelar edição descarta as mudanças e volta para parte nova', async () => {
    const { wrapper, fetchMock } = await montar([TERMO]);
    await botaoEditar(wrapper, 'Termo de Uso').trigger('click');
    await wrapper.find('textarea').setValue('mudei de ideia');

    await wrapper.find('button.btn-sec').trigger('click');

    expect(wrapper.text()).toContain('Nova parte');
    expect(wrapper.find('textarea').element.value).toBe('');
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it('mostra as versões anteriores à parte, fora da lista em vigor', async () => {
    const { wrapper } = await montar([TERMO, ANTIGA]);

    expect(wrapper.findAll('tbody')[0].findAll('tr')).toHaveLength(1);
    const anteriores = wrapper.find('details.anteriores');
    expect(anteriores.text()).toContain('Versões anteriores (1)');
    expect(anteriores.text()).toContain('2.0');
    expect(anteriores.find('button').exists()).toBe(false);
  });

  it('parte nova usa título livre e já vem como obrigatória', async () => {
    const { wrapper, fetchMock } = await montar([TERMO]);

    await wrapper.findAll('input[type="text"]')[0].setValue('Compartilhamento de dados');
    await wrapper.findAll('input[type="text"]')[1].setValue('1.0');
    await wrapper.find('textarea').setValue('Compartilhamos com a AKAER.');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const [, opcoes] = posts(fetchMock)[0];
    expect(JSON.parse(opcoes.body)).toMatchObject({
      titulo: 'Compartilhamento de dados',
      versao: '1.0',
      obrigatorio: true,
    });
    expect(wrapper.text()).toContain('cadastrado');
  });
});
