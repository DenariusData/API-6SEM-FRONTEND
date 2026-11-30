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
  versao: '2.1',
  obrigatorio: true,
  validade_dias: 365,
  ativo: true,
  criado_em: '2026-11-23T12:00:00Z',
};

const montar = async () => {
  const fetchMock = vi.fn((url, opcoes = {}) => {
    if (url.endsWith('/api/termos/') && opcoes.method === 'POST') {
      const corpo = JSON.parse(opcoes.body);
      return Promise.resolve(json(201, { termo: { ...TERMO, ...corpo, id: 2 } }));
    }
    if (url.endsWith('/api/termos/')) return Promise.resolve(json(200, { termos: [TERMO] }));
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
