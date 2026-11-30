/**
 * services/incidentes.js
 *
 * Incidentes de segurança (AKA-114, backend AKA-113). Só ADMINISTRADOR.
 *
 * O administrador recebe o alerta (AKA-78), analisa na Auditoria e, se houve
 * incidente com dados pessoais, confirma: o backend grava o incidente e manda
 * um e-mail individual a cada titular afetado.
 */

import { apiFetch } from './api.js';

/** @returns {Promise<{ incidentes: Array }>} do mais recente para o mais antigo */
export function listarIncidentes() {
  return apiFetch('/api/incidentes/');
}

/**
 * @param {{ alerta_id?: number, descricao: string, dados_afetados: string,
 *   medidas: string, recomendacoes?: string, contato: string,
 *   abrangencia: 'TODOS'|'SELECIONADOS', usuarios?: string[] }} dados
 * @returns {Promise<{ incidente: object }>}
 */
export function confirmarIncidente(dados) {
  return apiFetch('/api/incidentes/', { method: 'POST', body: dados });
}

/** Id do alerta a partir do id da linha da auditoria ("auditoria-123" → 123). */
export function idDoAlerta(linhaId) {
  const [origem, numero] = String(linhaId ?? '').split('-');
  const id = Number(numero);
  return origem === 'auditoria' && Number.isInteger(id) ? id : null;
}

/** "2026-12-01" → "01/12/2026", sem passar por fuso horário. */
export function formatarDataIso(iso) {
  const [ano, mes, dia] = String(iso ?? '').split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : '';
}
