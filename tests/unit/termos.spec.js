import { describe, expect, it } from 'vitest';
import { proximaVersao, separarPartes } from '@/utils/termos.js';

describe('proximaVersao', () => {
  it('soma 1 ao último número da versão', () => {
    expect(proximaVersao('2.1')).toBe('2.2');
    expect(proximaVersao('1.0')).toBe('1.1');
    expect(proximaVersao('3')).toBe('4');
  });

  it('não corta dezenas: 1.9 vira 1.10', () => {
    expect(proximaVersao('1.9')).toBe('1.10');
  });

  it('mantém o prefixo da versão', () => {
    expect(proximaVersao('v3')).toBe('v4');
  });

  it('devolve vazio quando a versão não termina em número', () => {
    expect(proximaVersao('beta')).toBe('');
    expect(proximaVersao('')).toBe('');
    expect(proximaVersao(undefined)).toBe('');
  });
});

describe('separarPartes', () => {
  it('põe em vigor de um lado e versões anteriores do outro', () => {
    const termos = [
      { id: 1, ativo: true },
      { id: 2, ativo: false },
      { id: 3, ativo: true },
    ];

    const { vigentes, anteriores } = separarPartes(termos);

    expect(vigentes.map((t) => t.id)).toEqual([1, 3]);
    expect(anteriores.map((t) => t.id)).toEqual([2]);
  });
});
