import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { http, HttpResponse } from 'msw';
import TermsView from '@/components/TermsView.vue';
import TermosConsentimento from '@/components/dashboard/TermosConsentimento.vue';
import { API, server } from './server';

const PENDENTES = [
  { id: 1, titulo: 'Termo de Uso', texto: 'Texto 1', versao: '2.1', obrigatorio: true },
  { id: 2, titulo: 'Aviso de Privacidade', texto: 'Texto 2', versao: '1.0', obrigatorio: true },
  { id: 3, titulo: 'Comunicações por e-mail', texto: 'Texto 3', versao: '1.0', obrigatorio: false },
];

describe('Tela de termos (AKA-109)', () => {
  beforeEach(() => {
    localStorage.setItem('akaer_token', 'jwt-de-teste');
  });

  it('só libera o aceite com todos os obrigatórios marcados e grava as respostas', async () => {
    let enviado;
    server.use(
      http.get(`${API}/auth/termos-pendentes/`, () => HttpResponse.json({ termos: PENDENTES })),
      http.post(`${API}/auth/termos/aceite/`, async ({ request }) => {
        enviado = await request.json();
        return HttpResponse.json({ pendentes: [], termos_pendentes: false });
      })
    );

    const wrapper = mount(TermsView);
    await flushPromises();
    const caixas = wrapper.findAll('input[type="checkbox"]');
    expect(caixas).toHaveLength(3);
    expect(wrapper.find('.btn-accept').attributes('disabled')).toBeDefined();

    await caixas[0].setValue(true);
    await caixas[1].setValue(true);
    expect(wrapper.find('.btn-accept').attributes('disabled')).toBeUndefined();

    await wrapper.find('.btn-accept').trigger('click');
    await flushPromises();

    expect(enviado.respostas).toEqual([
      { termo_id: 1, aceito: true },
      { termo_id: 2, aceito: true },
      { termo_id: 3, aceito: false },
    ]);
    expect(wrapper.emitted('accept')).toHaveLength(1);
  });

  it('sem termo pendente, segue direto', async () => {
    server.use(http.get(`${API}/auth/termos-pendentes/`, () => HttpResponse.json({ termos: [] })));

    const wrapper = mount(TermsView);
    await flushPromises();

    expect(wrapper.emitted('accept')).toHaveLength(1);
  });

  it('recusar volta para o login', async () => {
    server.use(
      http.get(`${API}/auth/termos-pendentes/`, () => HttpResponse.json({ termos: PENDENTES }))
    );

    const wrapper = mount(TermsView);
    await flushPromises();
    await wrapper.find('.btn-decline').trigger('click');

    expect(wrapper.emitted('decline')).toHaveLength(1);
  });
});

describe('Termos em Meus dados (AKA-109)', () => {
  it('revoga um termo opcional aceito', async () => {
    let aceito = true;
    let enviado;
    server.use(
      http.get(`${API}/auth/termos/`, () =>
        HttpResponse.json({
          termos: [
            { ...PENDENTES[0], aceito: true, respondido_em: '2026-11-23T12:00:00Z' },
            { ...PENDENTES[2], aceito, respondido_em: '2026-11-23T12:00:00Z' },
          ],
        })
      ),
      http.post(`${API}/auth/termos/aceite/`, async ({ request }) => {
        enviado = await request.json();
        aceito = false;
        return HttpResponse.json({ pendentes: [], termos_pendentes: false });
      })
    );

    const wrapper = mount(TermosConsentimento);
    await flushPromises();
    const acoes = wrapper.findAll('button').filter((b) => !b.text().includes('Visualizar'));
    expect(acoes).toHaveLength(1); // só o opcional tem Aceitar/Revogar
    expect(acoes[0].text()).toBe('Revogar');

    await acoes[0].trigger('click');
    await flushPromises();

    expect(enviado.respostas).toEqual([{ termo_id: 3, aceito: false }]);
    await vi.waitFor(() =>
      expect(
        wrapper
          .findAll('button')
          .filter((b) => !b.text().includes('Visualizar'))
          .at(0)
          .text()
      ).toBe('Aceitar')
    );
  });
});

describe('Visualizar termos em Meus dados', () => {
  const ACEITOS = [
    {
      ...PENDENTES[0],
      texto: 'Primeira linha do termo.\nSegunda linha do termo.',
      aceito: true,
      respondido_em: '2026-11-23T12:00:00Z',
      valido_ate: '2027-11-23T12:00:00Z',
    },
    { ...PENDENTES[1], aceito: true, respondido_em: '2026-11-23T12:00:00Z' },
    { ...PENDENTES[2], aceito: false, respondido_em: '2026-11-23T12:00:00Z' },
  ];

  const montar = async (termos = ACEITOS) => {
    let posts = 0;
    server.use(
      http.get(`${API}/auth/termos/`, () => HttpResponse.json({ termos })),
      http.post(`${API}/auth/termos/aceite/`, () => {
        posts += 1;
        return HttpResponse.json({ pendentes: [], termos_pendentes: false });
      })
    );
    const wrapper = mount(TermosConsentimento, { attachTo: document.body });
    await flushPromises();
    return { wrapper, posts: () => posts };
  };

  const botaoVisualizar = (wrapper) =>
    wrapper.findAll('button').filter((b) => b.text().includes('Visualizar'));

  it('tem um único botão Visualizar termos, e nenhum botão de visualizar em cada termo', async () => {
    const { wrapper } = await montar();

    const botoes = botaoVisualizar(wrapper);
    expect(botoes).toHaveLength(1);
    expect(botoes[0].text()).toBe('Visualizar termos');
    expect(wrapper.findAll('.termos__item button[aria-label^="Visualizar"]')).toHaveLength(0);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('abre todos os termos juntos, cada um com título, versão e texto completo', async () => {
    const { wrapper } = await montar();

    await botaoVisualizar(wrapper)[0].trigger('click');

    const janela = wrapper.find('[role="dialog"]');
    const documentos = janela.findAll('.termos__documento');
    expect(documentos).toHaveLength(3);
    expect(documentos[0].text()).toContain('Termo de Uso');
    expect(documentos[0].text()).toContain('v2.1');
    expect(documentos[0].text()).toContain('Primeira linha do termo.');
    expect(documentos[0].text()).toContain('Segunda linha do termo.');
    expect(documentos[1].text()).toContain('Aviso de Privacidade');
    expect(documentos[1].text()).toContain('Texto 2');
    expect(documentos[2].text()).toContain('Comunicações por e-mail');
    expect(documentos[2].text()).toContain('Texto 3');
    expect(janela.find('input, textarea').exists()).toBe(false);
    wrapper.unmount();
  });

  it('indica se cada termo é obrigatório ou opcional', async () => {
    const { wrapper } = await montar();

    await botaoVisualizar(wrapper)[0].trigger('click');

    const documentos = wrapper.findAll('.termos__documento');
    expect(documentos[0].text()).toContain('Obrigatório');
    expect(documentos[2].text()).toContain('Opcional');
    wrapper.unmount();
  });

  it('sem termos, não mostra o botão', async () => {
    const { wrapper } = await montar([]);

    expect(botaoVisualizar(wrapper)).toHaveLength(0);
    wrapper.unmount();
  });

  it('abrir e ler os termos não grava resposta nem muda a situação deles', async () => {
    const { wrapper, posts } = await montar();
    const antes = wrapper.find('.termos__lista').text();

    await botaoVisualizar(wrapper)[0].trigger('click');
    await wrapper.find('button[aria-label="Fechar"]').trigger('click');
    await flushPromises();

    expect(posts()).toBe(0);
    expect(wrapper.find('.termos__lista').text()).toBe(antes);
    wrapper.unmount();
  });

  it('fecha pelo botão Fechar e devolve o foco ao botão que abriu', async () => {
    const { wrapper } = await montar();
    const botao = botaoVisualizar(wrapper)[0];

    await botao.trigger('click');
    await wrapper.find('button[aria-label="Fechar"]').trigger('click');

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(document.activeElement).toBe(botao.element);
    wrapper.unmount();
  });

  it('fecha com a tecla Esc', async () => {
    const { wrapper } = await montar();

    await botaoVisualizar(wrapper)[0].trigger('click');
    await wrapper.find('[data-testid="termo-fundo"]').trigger('keydown', { key: 'Escape' });

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('fecha ao clicar fora da janela, mas não ao clicar no texto', async () => {
    const { wrapper } = await montar();

    await botaoVisualizar(wrapper)[0].trigger('click');
    await wrapper.find('.termos__texto').trigger('click');
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);

    await wrapper.find('[data-testid="termo-fundo"]').trigger('click');
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('o foco vai para o botão Fechar quando a janela abre', async () => {
    const { wrapper } = await montar();

    await botaoVisualizar(wrapper)[0].trigger('click');

    expect(document.activeElement).toBe(wrapper.find('button[aria-label="Fechar"]').element);
    wrapper.unmount();
  });
});

describe('Validade do consentimento (AKA-117)', () => {
  beforeEach(() => {
    localStorage.setItem('akaer_token', 'jwt-de-teste');
  });

  it('avisa na tela de termos que o aceite anterior venceu', async () => {
    server.use(
      http.get(`${API}/auth/termos-pendentes/`, () =>
        HttpResponse.json({
          termos: [
            {
              ...PENDENTES[0],
              vencido: true,
              respondido_em: '2025-11-20T12:00:00Z',
              valido_ate: '2026-11-20T12:00:00Z',
            },
            PENDENTES[1],
          ],
        })
      )
    );

    const wrapper = mount(TermsView);
    await flushPromises();

    const avisos = wrapper.findAll('.termo-vencido');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].text()).toContain('Seu aceite venceu em 20/11/2026');
  });

  it('Meus dados mostra até quando vale e permite renovar o opcional vencido', async () => {
    let enviado;
    server.use(
      http.get(`${API}/auth/termos/`, () =>
        HttpResponse.json({
          termos: [
            {
              ...PENDENTES[0],
              aceito: true,
              vencido: false,
              respondido_em: '2026-11-23T12:00:00Z',
              valido_ate: '2027-11-23T12:00:00Z',
            },
            {
              ...PENDENTES[2],
              aceito: true,
              vencido: true,
              respondido_em: '2025-10-01T12:00:00Z',
              valido_ate: '2026-10-01T12:00:00Z',
            },
          ],
        })
      ),
      http.post(`${API}/auth/termos/aceite/`, async ({ request }) => {
        enviado = await request.json();
        return HttpResponse.json({ pendentes: [], termos_pendentes: false });
      })
    );

    const wrapper = mount(TermosConsentimento);
    await flushPromises();
    const itens = wrapper.findAll('.termos__item');

    expect(itens[0].text()).toContain('válido até 23/11/2027');
    expect(itens[1].text()).toContain('Venceu em 01/10/2026');
    const botao = itens[1].findAll('button').find((b) => !b.text().includes('Visualizar'));
    expect(botao.text()).toBe('Renovar');

    await botao.trigger('click');
    await flushPromises();

    expect(enviado.respostas).toEqual([{ termo_id: 3, aceito: true }]);
  });
});
