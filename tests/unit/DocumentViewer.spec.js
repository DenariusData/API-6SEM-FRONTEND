import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import DocumentViewer from '@/components/DocumentViewer.vue';

const DOCUMENT_ID = '0b6f3c1e-1111-4222-8333-944455556666';
const RECTANGLES = [
  { x0: 0.1, y0: 0.2, x1: 0.5, y1: 0.25 },
  { x0: 0.1, y0: 0.26, x1: 0.4, y1: 0.31 },
];

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const image = () => new Response(new Blob(['png'], { type: 'image/png' }), { status: 200 });

// Cada rota responde o que o teste mandar; o resto usa a resposta padrão.
const mountViewer = async (props = {}, routes = {}) => {
  const answer = {
    open: () => json(200, { total_paginas: 3, titulo: 'Marking Guideline' }),
    page: () => image(),
    highlight: () => json(200, { rectangles: RECTANGLES }),
    ...routes,
  };
  const fetchMock = vi.fn((url) => {
    if (url.includes('/highlight/')) return Promise.resolve(answer.highlight(url));
    if (url.includes('/paginas/')) return Promise.resolve(answer.page(url));
    if (url.includes('/visualizar/')) return Promise.resolve(answer.open(url));
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);

  const wrapper = mount(DocumentViewer, { props: { documentId: DOCUMENT_ID, ...props } });
  await flushPromises();
  await flushPromises();
  return { wrapper, fetchMock };
};

const requestedUrls = (fetchMock, part) =>
  fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes(part));

describe('DocumentViewer', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:page'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens on the page of the excerpt', async () => {
    const { wrapper, fetchMock } = await mountViewer({ paginaInicial: 2 });

    expect(requestedUrls(fetchMock, '/paginas/2/')).not.toHaveLength(0);
    expect(wrapper.find('.page-input').element.value).toBe('2');
  });

  it('draws one mark per rectangle of the excerpt', async () => {
    const { wrapper, fetchMock } = await mountViewer({ paginaInicial: 2, excerptId: '42' });

    const marks = wrapper.findAll('[data-test="excerpt-mark"]');
    expect(marks).toHaveLength(2);
    expect(marks[0].attributes('style')).toContain('left: 10.00%');
    expect(marks[0].attributes('style')).toContain('top: 20.00%');
    expect(requestedUrls(fetchMock, '/highlight/')).toEqual([
      expect.stringContaining(`/api/documents/${DOCUMENT_ID}/paginas/2/highlight/?excerpt=42`),
    ]);
  });

  it('does not ask for a highlight without an excerpt', async () => {
    const { wrapper, fetchMock } = await mountViewer({ paginaInicial: 2 });

    expect(requestedUrls(fetchMock, '/highlight/')).toHaveLength(0);
    expect(wrapper.findAll('[data-test="excerpt-mark"]')).toHaveLength(0);
  });

  it('shows the page without marks when the highlight fails', async () => {
    const { wrapper } = await mountViewer(
      { excerptId: '42' },
      { highlight: () => json(500, { detail: 'Erro interno.' }) }
    );

    expect(wrapper.find('.page-image').attributes('src')).toBe('blob:page');
    expect(wrapper.findAll('[data-test="excerpt-mark"]')).toHaveLength(0);
  });

  it('clears the marks of the previous page when the page changes', async () => {
    const { wrapper, fetchMock } = await mountViewer(
      { paginaInicial: 1, excerptId: '42' },
      {
        highlight: (url) =>
          url.includes('/paginas/2/') ? json(500, {}) : json(200, { rectangles: RECTANGLES }),
      }
    );
    expect(wrapper.findAll('[data-test="excerpt-mark"]')).toHaveLength(2);

    await wrapper.find('.page-input').setValue('2');
    await wrapper.find('.page-input').trigger('keydown.enter');
    await flushPromises();

    expect(requestedUrls(fetchMock, '/highlight/')).toHaveLength(2);
    expect(wrapper.findAll('[data-test="excerpt-mark"]')).toHaveLength(0);
  });

  it('shows the restricted message when the API answers 403', async () => {
    const { wrapper, fetchMock } = await mountViewer(
      { excerptId: '42' },
      { open: () => json(403, { detail: 'Documento restrito, acesso não autorizado.' }) }
    );

    expect(wrapper.text()).toContain('Documento restrito, acesso não autorizado.');
    expect(wrapper.find('.page-image').exists()).toBe(false);
    expect(requestedUrls(fetchMock, '/highlight/')).toHaveLength(0);
  });
});
