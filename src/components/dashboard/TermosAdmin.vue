<script setup>
  /**
   * Termos (administrador, AKA-109): cada parte do termo (Termo de Uso, Aviso de
   * Privacidade, Compartilhamento...) é editada sozinha.
   * Editar uma parte abre o formulário já preenchido e publica uma nova versão
   * só dela: as outras continuam valendo, e só quem ainda não aceitou a parte
   * nova volta a responder. Cada parte tem o seu "obrigatório ou opcional".
   * Parte nova = título que ainda não existe.
   * Validade (AKA-117): por quantos dias o aceite vale; depois o usuário
   * precisa aceitar de novo.
   */
  import { computed, onMounted, reactive, ref } from 'vue';
  import { FilePlus2, Pencil } from 'lucide-vue-next';
  import { cadastrarTermo, listarDocumentosTermos, listarTermos } from '../../services/api.js';
  import { proximaVersao, separarPartes } from '../../utils/termos.js';

  const termos = ref([]);
  const VALIDADE_PADRAO = 365;
  const VALIDADE_MAXIMA = 3650;
  const vazio = () => ({
    titulo: '',
    versao: '',
    texto: '',
    obrigatorio: true,
    validade_dias: VALIDADE_PADRAO,
  });
  const form = reactive(vazio());
  const editando = ref(null);
  const formulario = ref(null);
  const erro = ref('');
  const sucesso = ref('');
  const salvando = ref(false);

  const partes = computed(() => separarPartes(termos.value));

  // AKA-120: cada conjunto de termos em vigor é uma versão do documento, com
  // hash próprio. É a ela que cada resposta do usuário aponta.
  const documentos = ref([]);
  const erroDocumentos = ref('');
  const carregarDocumentos = async () => {
    try {
      const data = await listarDocumentosTermos();
      documentos.value = data?.documentos ?? [];
      erroDocumentos.value = '';
    } catch (e) {
      erroDocumentos.value = e?.message || 'Não foi possível carregar as versões do documento.';
    }
  };
  const hashCurto = (hash) => (hash ? `${hash.slice(0, 12)}…` : '');
  const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR');

  const carregar = async () => {
    try {
      const data = await listarTermos();
      termos.value = data?.termos ?? [];
    } catch (e) {
      erro.value = e?.message || 'Não foi possível carregar os termos.';
    }
  };

  const editar = (termo) => {
    editando.value = termo;
    erro.value = '';
    sucesso.value = '';
    Object.assign(form, {
      titulo: termo.titulo,
      versao: proximaVersao(termo.versao),
      texto: termo.texto ?? '',
      obrigatorio: termo.obrigatorio,
      validade_dias: termo.validade_dias,
    });
    formulario.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const cancelar = () => {
    editando.value = null;
    erro.value = '';
    Object.assign(form, vazio());
  };

  const salvar = async () => {
    erro.value = '';
    sucesso.value = '';
    const validade = Number(form.validade_dias);
    if (!Number.isInteger(validade) || validade < 1 || validade > VALIDADE_MAXIMA) {
      erro.value = `Informe a validade em dias (de 1 a ${VALIDADE_MAXIMA}).`;
      return;
    }
    if (editando.value && form.versao.trim() === editando.value.versao) {
      erro.value = `Informe uma versão diferente da atual (v${editando.value.versao}).`;
      return;
    }
    const edicao = !!editando.value;
    salvando.value = true;
    try {
      const data = await cadastrarTermo({ ...form, validade_dias: validade });
      sucesso.value = edicao
        ? `Parte "${data.termo.titulo}" publicada na versão ${data.termo.versao}. Isso gera uma nova versão do documento: todos os usuários respondem o documento inteiro de novo.`
        : `Termo "${data.termo.titulo}" v${data.termo.versao} cadastrado.`;
      editando.value = null;
      Object.assign(form, vazio());
      await Promise.all([carregar(), carregarDocumentos()]);
    } catch (e) {
      erro.value = e?.message || 'Não foi possível cadastrar o termo.';
    } finally {
      salvando.value = false;
    }
  };

  onMounted(() => Promise.all([carregar(), carregarDocumentos()]));
</script>

<template>
  <section class="termos-admin">
    <header>
      <h2>Termos</h2>
      <p>
        Os termos formam um documento, como uma folha de papel: ao publicar uma nova versão de
        qualquer parte, o documento passa a ser outro e todos os usuários respondem o documento
        inteiro de novo. Cada parte tem o seu obrigatório ou opcional. Depois da validade, o aceite
        vence e o usuário aceita de novo.
      </p>
    </header>

    <table class="tabela">
      <caption>
        Partes em vigor
      </caption>
      <thead>
        <tr>
          <th>Parte</th>
          <th>Versão</th>
          <th>Tipo</th>
          <th>Validade</th>
          <th>Publicada em</th>
          <th><span class="sr-only">Ações</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="t in partes.vigentes" :key="t.id">
          <td>
            <strong>{{ t.titulo }}</strong>
            <span v-if="t.texto" class="previa">{{ t.texto }}</span>
          </td>
          <td>{{ t.versao }}</td>
          <td>
            <span :class="['tag', t.obrigatorio ? 'tag--obrig' : 'tag--opc']">
              {{ t.obrigatorio ? 'Obrigatório' : 'Opcional' }}
            </span>
          </td>
          <td>{{ t.validade_dias }} dias</td>
          <td>{{ new Date(t.criado_em).toLocaleDateString('pt-BR') }}</td>
          <td>
            <button
              type="button"
              class="btn-editar"
              :aria-label="`Editar a parte ${t.titulo}`"
              @click="editar(t)"
            >
              <Pencil :size="14" aria-hidden="true" />
              Editar
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <form ref="formulario" class="cartao" novalidate @submit.prevent="salvar">
      <h3 v-if="editando" class="titulo-form">
        Editando a parte "{{ editando.titulo }}" (versão atual {{ editando.versao }})
      </h3>
      <h3 v-else class="titulo-form">Nova parte</h3>
      <p v-if="editando" class="dica">
        Só esta parte ganha uma nova versão e volta para o aceite. As outras continuam valendo.
      </p>
      <p v-if="sucesso" class="ok" role="status">{{ sucesso }}</p>
      <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
      <div class="linha">
        <label>
          Título
          <input
            v-model="form.titulo"
            type="text"
            maxlength="150"
            placeholder="ex.: Compartilhamento de dados"
            :readonly="!!editando"
            required
          />
        </label>
        <label class="versao">
          Versão
          <input v-model="form.versao" type="text" maxlength="20" placeholder="ex.: 2.2" required />
        </label>
        <label class="versao">
          Validade (dias)
          <input
            id="termo-validade"
            v-model.number="form.validade_dias"
            type="number"
            min="1"
            :max="VALIDADE_MAXIMA"
            step="1"
            required
          />
        </label>
      </div>
      <label>
        Texto
        <textarea v-model="form.texto" rows="6" required></textarea>
      </label>
      <label class="check">
        <input v-model="form.obrigatorio" type="checkbox" />
        Obrigatório (sem aceitar, o usuário não acessa o sistema)
      </label>
      <div class="acoes">
        <button type="submit" class="btn" :disabled="salvando">
          <FilePlus2 :size="15" aria-hidden="true" />
          {{
            salvando ? 'Salvando…' : editando ? 'Publicar nova versão da parte' : 'Cadastrar termo'
          }}
        </button>
        <button v-if="editando" type="button" class="btn-sec" @click="cancelar">
          Cancelar edição
        </button>
      </div>
    </form>

    <details v-if="partes.anteriores.length" class="anteriores">
      <summary>Versões anteriores ({{ partes.anteriores.length }})</summary>
      <table class="tabela">
        <thead>
          <tr>
            <th>Parte</th>
            <th>Versão</th>
            <th>Tipo</th>
            <th>Validade</th>
            <th>Cadastrada em</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in partes.anteriores" :key="t.id">
            <td>{{ t.titulo }}</td>
            <td>{{ t.versao }}</td>
            <td>{{ t.obrigatorio ? 'Obrigatório' : 'Opcional' }}</td>
            <td>{{ t.validade_dias }} dias</td>
            <td>{{ new Date(t.criado_em).toLocaleDateString('pt-BR') }}</td>
          </tr>
        </tbody>
      </table>
    </details>

    <details v-if="documentos.length || erroDocumentos" class="anteriores documentos">
      <summary>Versões do documento ({{ documentos.length }})</summary>
      <p class="nota">
        Cada conjunto de termos em vigor é uma versão do documento, com hash próprio. A resposta de
        cada usuário aponta para a versão que ele viu; nenhuma versão pode ser alterada nem apagada.
      </p>
      <p v-if="erroDocumentos" class="erro">{{ erroDocumentos }}</p>
      <table v-else class="tabela">
        <thead>
          <tr>
            <th>Versão</th>
            <th>Vigente desde</th>
            <th>Hash</th>
            <th>Termos</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(d, i) in documentos" :key="d.id">
            <td>
              #{{ d.id }}
              <span v-if="i === 0" class="em-vigor">em vigor</span>
            </td>
            <td>{{ dataHora(d.vigente_desde) }}</td>
            <td>
              <code :title="d.hash">{{ hashCurto(d.hash) }}</code>
            </td>
            <td>
              <ul class="termos-doc">
                <li v-for="t in d.termos" :key="t.id">
                  {{ t.titulo }} v{{ t.versao }}
                  <small>({{ t.obrigatorio ? 'obrigatório' : 'opcional' }})</small>
                </li>
              </ul>
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </section>
</template>

<style scoped>
  .documentos .nota {
    margin: 0.5rem 0;
    color: #64748b;
    font-size: 0.8rem;
  }
  .documentos code {
    font-size: 0.78rem;
  }
  .em-vigor {
    margin-left: 0.35rem;
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    background: #dcfce7;
    color: #166534;
    font-size: 0.7rem;
    font-weight: 600;
  }
  .termos-doc {
    margin: 0;
    padding-left: 1rem;
  }
  .termos-admin header h2 {
    margin: 0;
    font-size: 1.3rem;
    color: #0f172a;
  }
  .termos-admin header p {
    margin: 0.25rem 0 1rem;
    color: #64748b;
    font-size: 0.85rem;
  }
  .cartao {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.25rem;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    max-width: 720px;
  }
  .linha {
    display: flex;
    gap: 0.75rem;
  }
  .linha label {
    flex: 1;
  }
  .linha .versao {
    flex: 0 0 140px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: #334155;
  }
  label.check {
    flex-direction: row;
    align-items: center;
    gap: 0.5rem;
  }
  input[type='text'],
  textarea {
    padding: 0.5rem 0.65rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font: inherit;
  }
  .btn {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.9rem;
    border: none;
    border-radius: 8px;
    background: #7c3aed;
    color: #fff;
    font-weight: 600;
    cursor: pointer;
  }
  .btn:disabled {
    opacity: 0.6;
  }
  .ok {
    margin: 0;
    color: #047857;
  }
  .erro {
    margin: 0;
    color: #b91c1c;
  }
  .tabela {
    margin: 0 0 1.25rem;
    width: 100%;
    max-width: 900px;
    border-collapse: collapse;
    background: #fff;
    font-size: 0.85rem;
  }
  .tabela th,
  .tabela td {
    padding: 0.55rem 0.75rem;
    border-bottom: 1px solid #e2e8f0;
    text-align: left;
  }
  .tabela th {
    color: #64748b;
    font-size: 0.75rem;
    text-transform: uppercase;
  }
  .tabela caption {
    padding: 0 0 0.5rem;
    text-align: left;
    font-weight: 700;
    color: #0f172a;
  }
  .previa {
    display: block;
    max-width: 380px;
    margin-top: 0.15rem;
    overflow: hidden;
    color: #64748b;
    font-size: 0.78rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tag {
    display: inline-block;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 600;
  }
  .tag--obrig {
    background: #ede9fe;
    color: #5b21b6;
  }
  .tag--opc {
    background: #e2e8f0;
    color: #334155;
  }
  .btn-editar {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.3rem 0.65rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #fff;
    color: #334155;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-editar:hover {
    border-color: #7c3aed;
    color: #7c3aed;
  }
  .titulo-form {
    margin: 0;
    font-size: 1rem;
    color: #0f172a;
  }
  .dica {
    margin: 0;
    color: #64748b;
    font-size: 0.82rem;
  }
  .acoes {
    display: flex;
    gap: 0.6rem;
  }
  .btn-sec {
    padding: 0.5rem 0.9rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #fff;
    color: #334155;
    font-weight: 600;
    cursor: pointer;
  }
  input[readonly] {
    background: #f1f5f9;
    color: #475569;
  }
  .anteriores {
    margin-top: 1.25rem;
    max-width: 900px;
    font-size: 0.85rem;
  }
  .anteriores summary {
    cursor: pointer;
    font-weight: 600;
    color: #475569;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
