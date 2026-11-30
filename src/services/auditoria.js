/**
 * services/auditoria.js
 *
 * Consulta do log de auditoria (AKA-81, RF29). Só ADMINISTRADOR: para os
 * outros papéis o backend responde 403.
 *
 * - listarLogsAuditoria: página do log com os filtros (id do usuário, de/até, ação)
 * - exportarLogsAuditoriaCsv: o resultado filtrado inteiro em CSV
 *
 * A auditoria mostra só o id do usuário (AKA-116): o filtro recebe o uuid e a
 * tela não busca nomes na Gestão de Usuários.
 */

import { apiFetch, apiFetchArquivo } from './api.js';

/** Query string só com os filtros preenchidos. */
export function consultaDosFiltros({ usuario, de, ate, acao } = {}, page) {
  const params = new URLSearchParams();
  Object.entries({ usuario, de, ate, acao, page }).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') params.append(chave, valor);
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * @returns {Promise<{count, page, page_size, total_pages, results, acoes}>}
 */
export function listarLogsAuditoria(filtros, page = 1) {
  return apiFetch(`/api/auditoria/logs/${consultaDosFiltros(filtros, page)}`);
}

/** @returns {Promise<{ blob: Blob, nome: string|null }>} */
export function exportarLogsAuditoriaCsv(filtros) {
  return apiFetchArquivo(`/api/auditoria/logs/exportar/${consultaDosFiltros(filtros)}`);
}
