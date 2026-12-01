/**
 * utils/termos.js
 *
 * Apoio da tela de Termos do administrador: cada parte (Termo de Uso, Aviso de
 * Privacidade, Compartilhamento...) é editada sozinha e ganha uma nova versão.
 */

/**
 * Sugere a próxima versão de uma parte: soma 1 ao último número da versão
 * atual ("2.1" vira "2.2", "1.9" vira "1.10", "v3" vira "v4"). Sem número no
 * fim, devolve vazio para o administrador digitar.
 */
export const proximaVersao = (versao) => {
  const achado = /^(.*?)(\d+)$/.exec(String(versao ?? '').trim());
  if (!achado) return '';
  return `${achado[1]}${Number(achado[2]) + 1}`;
};

/** Separa as partes em vigor das versões anteriores (a lista vem de uma vez). */
export const separarPartes = (termos) => ({
  vigentes: termos.filter((t) => t.ativo),
  anteriores: termos.filter((t) => !t.ativo),
});
