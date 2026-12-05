import { describe, expect, it } from 'vitest';
import {
  VALIDADE_MAXIMA,
  clausulaVazia,
  clausulasEmVigor,
  documentoEmVigor,
  mudou,
  validarClausulas,
} from '@/utils/termos.js';

const clausula = (extra = {}) => ({
  titulo: 'Termo de Uso',
  texto: 'Texto do termo',
  obrigatorio: true,
  validade_dias: 365,
  ...extra,
});

describe('clausulaVazia', () => {
  it('já vem obrigatória e com a validade padrão', () => {
    expect(clausulaVazia()).toEqual({
      titulo: '',
      texto: '',
      obrigatorio: true,
      validade_dias: 365,
    });
  });
});

describe('clausulasEmVigor', () => {
  it('traz só as ativas, no formato que o servidor recebe', () => {
    const termos = [
      { id: 1, ativo: true, ...clausula(), versao: '2.1', hash_conteudo: 'x' },
      { id: 2, ativo: false, ...clausula({ titulo: 'Antiga' }) },
    ];

    expect(clausulasEmVigor(termos)).toEqual([clausula()]);
  });

  it('texto ausente vira vazio', () => {
    expect(clausulasEmVigor([{ id: 1, ativo: true, ...clausula(), texto: undefined }])).toEqual([
      clausula({ texto: '' }),
    ]);
  });
});

describe('documentoEmVigor', () => {
  const termos = [
    { id: 1, ativo: true },
    { id: 2, ativo: true },
    { id: 3, ativo: false },
  ];
  const doc = (id, ids) => ({ id, termos: ids.map((i) => ({ id: i })) });

  it('acha a versão que tem exatamente as cláusulas ativas', () => {
    const documentos = [doc(3, [1, 2, 3]), doc(2, [1, 2]), doc(1, [1])];

    expect(documentoEmVigor(documentos, termos).id).toBe(2);
  });

  it('não confunde uma versão mais nova com a em vigor', () => {
    const documentos = [doc(2, [1, 3]), doc(1, [1, 2])];

    expect(documentoEmVigor(documentos, termos).id).toBe(1);
  });

  it('devolve null sem cláusula ativa ou sem versão correspondente', () => {
    expect(documentoEmVigor([doc(1, [1])], [{ id: 1, ativo: false }])).toBeNull();
    expect(documentoEmVigor([], termos)).toBeNull();
    expect(documentoEmVigor([doc(1, [1])], termos)).toBeNull();
  });
});

describe('validarClausulas', () => {
  it('aceita um documento correto', () => {
    expect(validarClausulas([clausula(), clausula({ titulo: 'Privacidade' })])).toBe('');
  });

  it('recusa documento sem cláusula', () => {
    expect(validarClausulas([])).toContain('ao menos uma cláusula');
  });

  it('recusa título e texto em branco', () => {
    expect(validarClausulas([clausula({ titulo: '  ' })])).toContain('título de cada cláusula');
    expect(validarClausulas([clausula({ texto: ' ' })])).toContain(
      'texto da cláusula "Termo de Uso"'
    );
  });

  it('recusa validade fora de 1 a 3650 dias ou não inteira', () => {
    for (const validade of [0, VALIDADE_MAXIMA + 1, 1.5, '', 'abc']) {
      expect(validarClausulas([clausula({ validade_dias: validade })])).toContain('de 1 a 3650');
    }
    expect(validarClausulas([clausula({ validade_dias: 1 })])).toBe('');
    expect(validarClausulas([clausula({ validade_dias: VALIDADE_MAXIMA })])).toBe('');
  });

  it('recusa título repetido, sem diferenciar maiúsculas', () => {
    expect(validarClausulas([clausula(), clausula({ titulo: ' termo de uso ' })])).toContain(
      'duas cláusulas'
    );
  });
});

describe('mudou', () => {
  const base = [clausula(), clausula({ titulo: 'Privacidade', obrigatorio: false })];

  it('é falso quando nada mudou, mesmo com espaços sobrando e validade como texto', () => {
    const atuais = [
      clausula({ texto: ' Texto do termo ' }),
      clausula({ titulo: 'Privacidade', obrigatorio: false, validade_dias: '365' }),
    ];

    expect(mudou(base, atuais)).toBe(false);
  });

  it('é verdadeiro quando o texto, o flag ou a validade de uma cláusula mudou', () => {
    expect(mudou(base, [clausula({ texto: 'Outro' }), base[1]])).toBe(true);
    expect(mudou(base, [base[0], { ...base[1], obrigatorio: true }])).toBe(true);
    expect(mudou(base, [base[0], { ...base[1], validade_dias: 30 }])).toBe(true);
  });

  it('é verdadeiro quando entra, sai ou troca de título uma cláusula', () => {
    expect(mudou(base, [...base, clausula({ titulo: 'Cookies' })])).toBe(true);
    expect(mudou(base, [base[0]])).toBe(true);
    expect(mudou(base, [base[0], { ...base[1], titulo: 'Outra' }])).toBe(true);
  });
});
