import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import LanguageSelector from '@/components/dashboard/LanguageSelector.vue';

const montar = (props = {}) => mount(LanguageSelector, { props });
const botao = (wrapper, texto) => wrapper.findAll('button').find((b) => b.text() === texto);

describe('LanguageSelector (AKA-67)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mostra as três opções, com o automático primeiro', () => {
    const textos = montar()
      .findAll('button')
      .map((b) => b.text());

    expect(textos).toEqual(['Automático', 'Português', 'English']);
  });

  it.each([
    ['auto', 'Automático'],
    ['pt-BR', 'Português'],
    ['en', 'English'],
  ])('marca só a opção do valor %s', (valor, texto) => {
    const wrapper = montar({ modelValue: valor });

    const marcados = wrapper.findAll('button.selected').map((b) => b.text());
    expect(marcados).toEqual([texto]);
  });

  it.each([
    ['Automático', 'auto'],
    ['English', 'en'],
  ])('ao clicar em %s avisa o valor %s e guarda a escolha', async (texto, valor) => {
    const wrapper = montar({ modelValue: 'pt-BR' });

    await botao(wrapper, texto).trigger('click');

    expect(wrapper.emitted('update:modelValue')).toEqual([[valor]]);
    expect(wrapper.emitted('change')).toEqual([[valor]]);
    expect(localStorage.getItem('ai-language')).toBe(valor);
  });

  it('não avisa nada ao clicar na opção que já está marcada', async () => {
    const wrapper = montar({ modelValue: 'auto' });

    await botao(wrapper, 'Automático').trigger('click');

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(localStorage.getItem('ai-language')).toBeNull();
  });

  it('desabilitado, não troca de idioma', async () => {
    const wrapper = montar({ modelValue: 'pt-BR', disabled: true });

    await botao(wrapper, 'Automático').trigger('click');

    expect(wrapper.findAll('button').every((b) => b.attributes('disabled') !== undefined)).toBe(
      true
    );
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('mostra o rótulo recebido', () => {
    expect(montar({ languageLabel: 'Response language:' }).text()).toContain('Response language:');
  });
});
