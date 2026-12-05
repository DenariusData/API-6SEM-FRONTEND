/**
 * utils/termos.js
 *
 * Apoio da tela de Termos do administrador. Só o documento tem versão: editar
 * é publicar o documento inteiro de novo, com todas as cláusulas.
 */

export const VALIDADE_PADRAO = 365;
export const VALIDADE_MAXIMA = 3650;

/** Cláusula em branco: já vem obrigatória e com a validade padrão. */
export const clausulaVazia = () => ({
  titulo: '',
  texto: '',
  obrigatorio: true,
  validade_dias: VALIDADE_PADRAO,
});

/** As cláusulas em vigor, no formato que o formulário edita e o servidor recebe. */
export const clausulasEmVigor = (termos) =>
  termos
    .filter((t) => t.ativo)
    .map((t) => ({
      titulo: t.titulo,
      texto: t.texto ?? '',
      obrigatorio: t.obrigatorio,
      validade_dias: t.validade_dias,
    }));

/**
 * A versão do documento em vigor: a que tem exatamente as cláusulas ativas.
 * Devolve null enquanto a lista não chegou ou não há cláusula em vigor.
 */
export const documentoEmVigor = (documentos, termos) => {
  const ids = new Set(termos.filter((t) => t.ativo).map((t) => t.id));
  if (ids.size === 0) return null;
  return (
    documentos.find((d) => d.termos.length === ids.size && d.termos.every((t) => ids.has(t.id))) ??
    null
  );
};

const chave = (titulo) => titulo.trim().toLocaleLowerCase('pt-BR');

/** Devolve a mensagem do primeiro problema do formulário, ou '' se está tudo certo. */
export const validarClausulas = (clausulas) => {
  if (clausulas.length === 0) return 'O documento precisa ter ao menos uma cláusula.';
  const vistos = new Set();
  for (const c of clausulas) {
    const titulo = c.titulo.trim();
    if (!titulo) return 'Informe o título de cada cláusula.';
    if (!c.texto.trim()) return `Informe o texto da cláusula "${titulo}".`;
    const validade = Number(c.validade_dias);
    if (!Number.isInteger(validade) || validade < 1 || validade > VALIDADE_MAXIMA) {
      return `Informe a validade em dias (de 1 a ${VALIDADE_MAXIMA}) da cláusula "${titulo}".`;
    }
    if (vistos.has(chave(titulo))) return `Há duas cláusulas com o título "${titulo}".`;
    vistos.add(chave(titulo));
  }
  return '';
};

/** O formulário difere do que está em vigor (cláusula nova, removida ou alterada)? */
export const mudou = (emVigor, atuais) => {
  if (emVigor.length !== atuais.length) return true;
  const antes = new Map(emVigor.map((c) => [chave(c.titulo), c]));
  return atuais.some((c) => {
    const antiga = antes.get(chave(c.titulo));
    return (
      !antiga ||
      antiga.texto.trim() !== c.texto.trim() ||
      antiga.obrigatorio !== c.obrigatorio ||
      antiga.validade_dias !== Number(c.validade_dias)
    );
  });
};
