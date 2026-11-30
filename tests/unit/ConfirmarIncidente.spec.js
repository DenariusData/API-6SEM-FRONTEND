import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ConfirmarIncidente from '@/components/dashboard/ConfirmarIncidente.vue';
import IncidentesAdmin from '@/components/dashboard/IncidentesAdmin.vue';
import LogAuditoria from '@/components/dashboard/LogAuditoria.vue';

const json = (status, corpo) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const USUARIOS = [
  { id: 'id-ana', name: 'Ana Admin', email: 'ana@akaer.com.br', ativo: true },
  { id: 'id-edu', name: 'Edu Engenharia', email: 'edu@akaer.com.br', ativo: true },
  { id: 'id-ex', name: 'Inativo', email: 'x@akaer.com.br', ativo: false },
];

const INCIDENTE = {
  id: 7,
  alerta_id: 12,
  descricao: 'Acesso indevido',
  titulares_notificados: 2,
  confirmado_por_id: '0f8e2c1a-1111-4aaa-8bbb-000000000001',
  confirmado_em: '2026-11-30T13:00:00+00:00',
  prazo_anpd: '2026-12-03',
};

let respostaPost;
const stubFetch = ({ incidentes = [] } = {}) => {
  const fetchMock = vi.fn((url, opcoes = {}) => {
    if (url.endsWith('/api/auth/users/')) return Promise.resolve(json(200, { users: USUARIOS }));
    if (url.endsWith('/api/incidentes/') && opcoes.method === 'POST') {
      return Promise.resolve(respostaPost(JSON.parse(opcoes.body)));
    }
    if (url.endsWith('/api/incidentes/')) return Promise.resolve(json(200, { incidentes }));
    if (url.includes('/api/auditoria/logs/')) {
      return Promise.resolve(
        json(200, {
          count: 1,
          page: 1,
          page_size: 20,
          total_pages: 1,
          acoes: [],
          results: [
            {
              id: 'auditoria-12',
              criado_em: '2026-11-30T12:00:00+00:00',
              usuario_id: null,
              usuario_rotulo: 'Sistema',
              acao: 'ALERTA_SEGURANCA',
              acao_rotulo: 'Alerta de segurança',
              entidade: 'USUARIO',
              entidade_rotulo: 'Usuário',
              registro_id: null,
            },
          ],
        })
      );
    }
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const posts = (fetchMock) =>
  fetchMock.mock.calls
    .filter(([url, opcoes]) => url.endsWith('/api/incidentes/') && opcoes?.method === 'POST')
    .map(([, opcoes]) => JSON.parse(opcoes.body));

describe('ConfirmarIncidente (AKA-114)', () => {
  beforeEach(() => {
    localStorage.setItem('akaer_token', 'jwt-de-teste');
    respostaPost = (corpo) =>
      json(201, {
        incidente: { ...INCIDENTE, alerta_id: corpo.alerta_id ?? null, titulares_notificados: 2 },
      });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('vem com textos de exemplo e mostra o resumo antes de enviar', async () => {
    const fetchMock = stubFetch();
    const wrapper = mount(ConfirmarIncidente, { props: { alertaId: 12 } });
    await flushPromises();

    expect(wrapper.find('#incidente-descricao').element.value).not.toBe('');
    await wrapper.find('form').trigger('submit');

    // Todos os ativos: Ana e Edu (o inativo não conta).
    expect(wrapper.find('.resumo').text()).toContain('2 pessoas vão receber o e-mail');
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it('confirma o alerta e mostra os notificados e o prazo da ANPD', async () => {
    const fetchMock = stubFetch();
    const wrapper = mount(ConfirmarIncidente, { props: { alertaId: 12 } });
    await flushPromises();

    await wrapper.find('form').trigger('submit');
    await wrapper.find('.btn--perigo').trigger('click');
    await flushPromises();

    expect(posts(fetchMock)[0]).toMatchObject({ alerta_id: 12, abrangencia: 'TODOS' });
    expect(posts(fetchMock)[0]).not.toHaveProperty('usuarios');
    expect(wrapper.text()).toContain('2 titular(es) notificado(s)');
    expect(wrapper.text()).toContain('Comunicar a ANPD até 03/12/2026');
    expect(wrapper.emitted('confirmado')[0][0].id).toBe(7);
  });

  it('com usuários selecionados envia só os escolhidos', async () => {
    const fetchMock = stubFetch();
    const wrapper = mount(ConfirmarIncidente);
    await flushPromises();

    await wrapper.find('input[value="SELECIONADOS"]').setValue(true);
    expect(wrapper.findAll('.selecao__lista input[type="checkbox"]')).toHaveLength(2);
    await wrapper.find('#incidente-busca').setValue('edu');
    const caixas = wrapper.findAll('.selecao__lista input[type="checkbox"]');
    expect(caixas).toHaveLength(1);
    await caixas[0].setValue(true);

    await wrapper.find('form').trigger('submit');
    expect(wrapper.find('.resumo').text()).toContain('1 pessoa vai receber o e-mail');
    await wrapper.find('.btn--perigo').trigger('click');
    await flushPromises();

    expect(posts(fetchMock)[0]).toMatchObject({
      abrangencia: 'SELECIONADOS',
      usuarios: ['id-edu'],
    });
    expect(posts(fetchMock)[0]).not.toHaveProperty('alerta_id');
  });

  it('não deixa revisar sem usuário escolhido nem com campo vazio', async () => {
    stubFetch();
    const wrapper = mount(ConfirmarIncidente);
    await flushPromises();

    await wrapper.find('input[value="SELECIONADOS"]').setValue(true);
    await wrapper.find('form').trigger('submit');
    expect(wrapper.find('[role="alert"]').text()).toContain('pelo menos um usuário');

    await wrapper.find('input[value="TODOS"]').setValue(true);
    await wrapper.find('#incidente-medidas').setValue('   ');
    await wrapper.find('form').trigger('submit');
    expect(wrapper.find('[role="alert"]').text()).toContain('as medidas tomadas');
    expect(wrapper.find('.resumo').exists()).toBe(false);
  });

  it('avisa quando o alerta já foi confirmado (409)', async () => {
    stubFetch();
    respostaPost = () => json(409, { detail: 'Este alerta já foi confirmado como incidente.' });
    const wrapper = mount(ConfirmarIncidente, { props: { alertaId: 12 } });
    await flushPromises();

    await wrapper.find('form').trigger('submit');
    await wrapper.find('.btn--perigo').trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').text()).toContain('já foi confirmado');
    expect(wrapper.emitted('confirmado')).toBeUndefined();
  });
});

describe('Confirmar incidente na Auditoria (AKA-114)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('alerta sem incidente tem o botão que abre o modal com o id do alerta', async () => {
    stubFetch();
    const wrapper = mount(LogAuditoria);
    await flushPromises();

    await wrapper.find('.btn-incidente').trigger('click');
    await flushPromises();

    expect(wrapper.findComponent(ConfirmarIncidente).props('alertaId')).toBe(12);
  });

  it('alerta já confirmado mostra a etiqueta em vez do botão', async () => {
    stubFetch({ incidentes: [INCIDENTE] });
    const wrapper = mount(LogAuditoria);
    await flushPromises();

    expect(wrapper.find('.btn-incidente').exists()).toBe(false);
    expect(wrapper.find('.etiqueta--incidente').text()).toBe('Incidente confirmado');
  });
});

describe('IncidentesAdmin (AKA-114)', () => {
  beforeEach(() => localStorage.setItem('akaer_token', 'jwt-de-teste'));
  afterEach(() => vi.unstubAllGlobals());

  it('lista os incidentes com titulares avisados e prazo da ANPD', async () => {
    stubFetch({ incidentes: [INCIDENTE] });
    const wrapper = mount(IncidentesAdmin);
    await flushPromises();

    const linha = wrapper.find('tbody tr').text();
    expect(linha).toContain('Acesso indevido');
    expect(linha).toContain('Alerta #12');
    expect(linha).toContain('03/12/2026');
    expect(linha).toContain('0f8e2c1a…');
  });

  it('registra incidente sem alerta pelo botão', async () => {
    stubFetch();
    const wrapper = mount(IncidentesAdmin);
    await flushPromises();
    expect(wrapper.text()).toContain('Nenhum incidente confirmado');

    await wrapper.find('.btn-registrar').trigger('click');
    await flushPromises();

    expect(wrapper.findComponent(ConfirmarIncidente).props('alertaId')).toBeNull();
  });
});
