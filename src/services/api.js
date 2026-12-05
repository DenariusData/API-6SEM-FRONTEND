/**
 * services/api.js
 *
 * Configuração centralizada do cliente HTTP e catálogo de chamadas de API.
 * - Ponto único de configuração (VITE_API_BASE_URL, cabeçalhos e token Bearer).
 * - Tratamento centralizado de erros e redirecionamento de 401 para a tela de login.
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);
const TOKEN_STORAGE_KEY = 'akaer_token';

/**
 * Classe customizada de erro de API para facilitar a inspeção de status e detalhe.
 * `field` vem do backend quando o erro é de um campo específico
 * (ex.: DadosInvalidos do upload devolve { detail, field }).
 */
export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.detail = data?.detail || message;
    this.field = data?.field || data?.campo || null;
  }
}

/**
 * Utilitários para gestão do token de autenticação
 */
export const getToken = () => localStorage.getItem(TOKEN_STORAGE_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_STORAGE_KEY, token);
export const removeToken = () => localStorage.removeItem(TOKEN_STORAGE_KEY);

/**
 * Dispara evento global de sessão expirada para redirecionamento ao login em ponto único.
 */
export const notifySessionExpired = () => {
  removeToken();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('session-expired'));
  }
};

/**
 * Cliente HTTP central com URL base, injeção de token e tratamento padrão de erros.
 *
 * @param {string} endpoint - Caminho da rota (ex: '/api/auth/login/')
 * @param {object} options - Opções do fetch (method, headers, body, skipAuthRedirect, etc.)
 */
export async function apiFetch(endpoint, options = {}) {
  const { method = 'GET', headers = {}, body, skipAuthRedirect = false, ...restOptions } = options;

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const requestHeaders = { ...headers };

  // Injeta o token se presente no localStorage
  const token = getToken();
  if (token && !requestHeaders.Authorization && !requestHeaders.authorization) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let finalBody = body;

  // Se o body for um objeto comum (não FormData nem string), serializa em JSON
  if (body !== undefined && body !== null) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      // Deixa o navegador definir o Content-Type multipart/form-data com o boundary correto
      delete requestHeaders['Content-Type'];
    } else if (typeof body === 'object' && !(body instanceof Blob)) {
      requestHeaders['Content-Type'] = requestHeaders['Content-Type'] || 'application/json';
      finalBody = JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: finalBody,
      ...restOptions,
    });
  } catch {
    // Falha de conexão/rede (servidor offline, timeout, etc.)
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      0,
      null
    );
  }

  // Interceptação central de 401 (Sessão Expirada ou Não Autorizado)
  if (response.status === 401 && !skipAuthRedirect) {
    notifySessionExpired();
  }

  // Parsing do corpo da resposta
  let data;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => null);
    try {
      data = JSON.parse(text);
    } catch {
      data = text ? { detail: text } : null;
    }
  }

  // AKA-109: termo obrigatório novo durante a sessão. Avisa o App para mostrar
  // a tela de termos de novo.
  if (
    response.status === 403 &&
    data?.codigo === 'TERMOS_PENDENTES' &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(new CustomEvent('termos-pendentes'));
  }

  if (!response.ok) {
    const message = data?.detail || `Erro HTTP ${response.status}`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

/**
 * GET autenticado que devolve a Response já validada (status 2xx).
 * Base de apiFetchBlob e apiFetchArquivo; erros seguem o padrão do apiFetch.
 */
async function fetchBinario(endpoint, options = {}) {
  const { headers = {}, skipAuthRedirect = false, ...restOptions } = options;

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const requestHeaders = { ...headers };
  const token = getToken();
  if (token && !requestHeaders.Authorization && !requestHeaders.authorization) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, { method: 'GET', headers: requestHeaders, ...restOptions });
  } catch (err) {
    // Cancelamento proposital (AbortController) é repassado para quem chamou ignorar
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      0,
      null
    );
  }

  if (response.status === 401 && !skipAuthRedirect) {
    notifySessionExpired();
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const erro = new ApiError(
      data?.detail || `Erro HTTP ${response.status}`,
      response.status,
      data
    );
    // 429: quantos segundos esperar antes de tentar de novo (cabeçalho Retry-After)
    const retryAfter = Number(response.headers.get('Retry-After'));
    if (Number.isFinite(retryAfter) && retryAfter > 0) erro.retryAfter = retryAfter;
    throw erro;
  }

  return response;
}

/**
 * GET autenticado que devolve o corpo como Blob (ex.: páginas do visualizador AKA-61).
 * Erros seguem o mesmo padrão do apiFetch (ApiError com status e detail).
 *
 * @param {string} endpoint - Caminho da rota
 * @param {object} options - Opções do fetch (signal, skipAuthRedirect, etc.)
 * @returns {Promise<Blob>}
 */
export async function apiFetchBlob(endpoint, options = {}) {
  const response = await fetchBinario(endpoint, options);
  return response.blob();
}

/**
 * Nome do arquivo no cabeçalho Content-Disposition (attachment; filename="x.pdf").
 * @param {string|null} cabecalho
 * @returns {string|null}
 */
export function nomeDoArquivo(cabecalho) {
  if (!cabecalho) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecalho);
  if (utf8) return decodeURIComponent(utf8[1].trim());
  const simples = /filename="?([^";]+)"?/i.exec(cabecalho);
  return simples ? simples[1].trim() : null;
}

/**
 * GET autenticado de um arquivo para download: devolve o Blob e o nome
 * informado pelo servidor (null se o cabeçalho não vier).
 *
 * @returns {Promise<{ blob: Blob, nome: string|null }>}
 */
export async function apiFetchArquivo(endpoint, options = {}) {
  const response = await fetchBinario(endpoint, options);
  return {
    blob: await response.blob(),
    nome: nomeDoArquivo(response.headers.get('Content-Disposition')),
  };
}

/**
 * Atalho para GET.
 */
export function apiGet(endpoint, options = {}) {
  return apiFetch(endpoint, { ...options, method: 'GET' });
}

/**
 * =========================================================
 * Funções de Serviço Específicas
 * =========================================================
 */

// Autenticação e Usuários
export async function login(email, password) {
  // skipAuthRedirect: true evita que credenciais incorretas (401) disparem loop de sessão expirada
  return apiFetch('/api/auth/login/', {
    method: 'POST',
    body: { email, password },
    skipAuthRedirect: true,
  });
}

// Meus dados (AKA-56 / backend AKA-57): nome e e-mail do próprio usuário.
// A identidade vem do token; papel e demais campos não são editáveis aqui.
export const meusDados = () => apiFetch('/api/auth/me/');

/** PATCH só com o que mudou: { nome?, email? }. Trocar o e-mail só cria um e-mail pendente. */
export const atualizarMeusDados = (campos) =>
  apiFetch('/api/auth/me/', { method: 'PATCH', body: campos });

export const reenviarConfirmacaoEmail = () =>
  apiFetch('/api/auth/reenviar-confirmacao/', { method: 'POST' });

/**
 * Página /confirmar-email: o token do link é a credencial (o backend não pede
 * login), e um 401 aqui não deve derrubar a sessão de quem estiver logado.
 */
export const confirmarEmail = (token) =>
  apiFetch('/api/auth/confirmar-email/', {
    method: 'POST',
    body: { token },
    skipAuthRedirect: true,
  });

/** Termos ativos que o usuário ainda não respondeu (AKA-109). */
export async function termosPendentes() {
  return apiFetch('/api/auth/termos-pendentes/');
}

/** Grava as respostas aos termos: [{ termo_id, aceito }] (AKA-109). */
export async function responderTermos(respostas) {
  return apiFetch('/api/auth/termos/aceite/', { method: 'POST', body: { respostas } });
}

/** Termos ativos com a resposta do usuário, para Meus dados (AKA-109). */
export async function meusTermos() {
  return apiFetch('/api/auth/termos/');
}

/** Todos os termos, vigentes e antigos (só administrador, AKA-109). */
export async function listarTermos() {
  return apiFetch('/api/termos/');
}

/**
 * Versões do documento de termos, da mais nova: número, hash, data de
 * vigência e as cláusulas de cada uma (só administrador, AKA-120).
 */
export async function listarDocumentosTermos() {
  return apiFetch('/api/termos/documentos/');
}

/**
 * Publica uma nova versão do documento inteiro (só administrador, AKA-109).
 * `clausulas` é a lista completa: [{ titulo, texto, obrigatorio, validade_dias }].
 */
export async function publicarDocumentoTermos(clausulas) {
  return apiFetch('/api/termos/documentos/', { method: 'POST', body: { clausulas } });
}

/**
 * Versões do documento que o usuário já respondeu, da mais recente, com o
 * texto de cada cláusula e a resposta dele. Só leitura (AKA-109).
 */
export async function historicoTermos() {
  return apiFetch('/api/auth/termos/historico/');
}

/** Lista os usuários (só administrador). */
export async function listUsers() {
  return apiFetch('/api/auth/users/');
}

/** Exclui fisicamente a conta de outro usuário (só administrador, AKA-110). */
export async function deleteUser(usuarioId) {
  return apiFetch(`/api/auth/users/${encodeURIComponent(usuarioId)}/`, { method: 'DELETE' });
}

/** O titular exclui a própria conta, confirmando com a senha (AKA-110). */
export async function excluirMinhaConta(senha) {
  return apiFetch('/api/auth/me/', { method: 'DELETE', body: { senha } });
}

export async function createUser(userData) {
  return apiFetch('/api/auth/users/', {
    method: 'POST',
    body: userData,
  });
}

/**
 * Exportação dos dados pessoais do próprio usuário (AKA-75, LGPD art. 18).
 * O backend identifica o usuário pelo token; não há parâmetro de id.
 *
 * @param {'json'|'pdf'} formato
 * @returns {Promise<{ blob: Blob, nome: string|null }>}
 */
export function exportarMeusDados(formato) {
  return apiFetchArquivo(`/api/auth/me/exportar/?formato=${encodeURIComponent(formato)}`);
}

// Documentos (Validação e Gestão AKA-94 / AKA-34)
export async function uploadDocument(formData) {
  return apiFetch('/api/documents/upload/', {
    method: 'POST',
    body: formData,
  });
}

// Tipo sugerido pelo classificador para o PDF escolhido (não grava nada).
// Devolve { sugestao: { tipo_documento: {id, nome} | null, confianca, probabilidades } }
// ou { sugestao: null, motivo } quando não há sugestão.
export async function sugerirTipoDocumento(arquivo) {
  const formData = new FormData();
  formData.append('arquivo', arquivo);
  return apiFetch('/api/documents/sugerir-tipo/', {
    method: 'POST',
    body: formData,
  });
}

// Opções do formulário de upload (S2-32)
export const listarTiposDocumento = () => apiGet('/api/tipos-documento/');
export const listarAreas = () => apiGet('/api/areas/'); // traz categorias e subcategorias aninhadas
export const listarNiveisSigilo = () => apiGet('/api/niveis-sigilo/');
// ?area= filtra pelos responsáveis da área principal escolhida no formulário
export const listarResponsaveis = (area) =>
  apiGet(area ? `/api/responsaveis/?area=${encodeURIComponent(area)}` : '/api/responsaveis/');
export const listarIdiomas = () => apiGet('/api/idiomas/');

export {
  listarPendentes,
  listarMeus,
  detalhe,
  aprovar,
  devolver,
  reenviar,
  visualizar,
  buscarPagina,
} from './documentos.js';
import * as documentosService from './documentos.js';

// Perguntas e Assistente de IA RAG (AKA-96)
export async function askQuestion(pergunta, idioma) {
  return apiFetch('/api/perguntas/', {
    method: 'POST',
    body: {
      pergunta,
      idioma,
    },
  });
}

export default {
  apiFetch,
  apiFetchBlob,
  apiFetchArquivo,
  apiGet,
  getToken,
  setToken,
  removeToken,
  notifySessionExpired,
  login,
  meusDados,
  atualizarMeusDados,
  reenviarConfirmacaoEmail,
  confirmarEmail,
  createUser,
  exportarMeusDados,
  uploadDocument,
  listarTiposDocumento,
  listarAreas,
  listarNiveisSigilo,
  listarResponsaveis,
  listarIdiomas,
  askQuestion,
  ...documentosService,
};
