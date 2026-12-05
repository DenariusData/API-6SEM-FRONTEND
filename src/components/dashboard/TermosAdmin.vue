<script setup>
  /**
   * Termos (administrador, AKA-109): os termos formam um documento e só o
   * documento tem versão (1, 2, 3...). Não se edita uma cláusula sozinha:
   * "Editar documento" abre todas as cláusulas já preenchidas, o administrador
   * altera, adiciona ou remove o que precisar e publica o documento inteiro
   * como uma versão nova, que todos os usuários respondem de novo.
   * Cada cláusula tem o seu aceite e o seu "obrigatório ou opcional".
   * Validade (AKA-117): por quantos dias o aceite vale; depois o usuário
   * precisa aceitar de novo.
   */
  import { computed, nextTick, onMounted, ref } from 'vue';
  import { FilePlus2, Pencil, Plus, Trash2 } from 'lucide-vue-next';
  import {
    listarDocumentosTermos,
    listarTermos,
    publicarDocumentoTermos,
  } from '../../services/api.js';
  import {
    VALIDADE_MAXIMA,
    clausulaVazia,
    clausulasEmVigor,
    documentoEmVigor,
    mudou,
    validarClausulas,
  } from '../../utils/termos.js';

  const termos = ref([]);
  const erro = ref('');
  const sucesso = ref('');
  const salvando = ref(false);

  // Formulário do documento inteiro; null enquanto não está editando.
  const form = ref(null);
  const formulario = ref(null);
  let proximaChave = 0;
  const comChave = (clausula) => ({ ...clausula, chave: ++proximaChave });

  const vigentes = computed(() => termos.value.filter((t) => t.ativo));
  const emVigor = computed(() => clausulasEmVigor(termos.value));

  // Cada conjunto de cláusulas em vigor é uma versão do documento, com hash
  // próprio (AKA-120). É a ela que cada resposta do usuário aponta.
  const documentos = ref([]);
  const erroDocumentos = ref('');
  const documentoAtual = computed(() => documentoEmVigor(documentos.value, termos.value));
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

  const editar = async () => {
    erro.value = '';
    sucesso.value = '';
    const atuais = emVigor.value.map(comChave);
    form.value = atuais.length ? atuais : [comChave(clausulaVazia())];
    await nextTick();
    formulario.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const adicionar = () => {
    form.value.push(comChave(clausulaVazia()));
  };

  const remover = (indice) => {
    form.value.splice(indice, 1);
  };

  const cancelar = () => {
    form.value = null;
    erro.value = '';
  };

  const publicar = async () => {
    erro.value = '';
    sucesso.value = '';
    const clausulas = form.value.map((c) => ({
      titulo: c.titulo.trim(),
      texto: c.texto.trim(),
      obrigatorio: c.obrigatorio,
      validade_dias: Number(c.validade_dias),
    }));
    const problema = validarClausulas(form.value);
    if (problema) {
      erro.value = problema;
      return;
    }
    if (!mudou(emVigor.value, clausulas)) {
      erro.value = 'Nenhuma cláusula mudou: não há versão nova do documento a publicar.';
      return;
    }
    salvando.value = true;
    try {
      const data = await publicarDocumentoTermos(clausulas);
      sucesso.value = `Documento publicado na versão ${data.documento.numero}. Todos os usuários respondem o documento inteiro de novo.`;
      form.value = null;
      await carregar();
      await carregarDocumentos();
    } catch (e) {
      erro.value = e?.message || 'Não foi possível publicar o documento.';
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
        Os termos formam um documento, como uma folha de papel, e só o documento tem versão. Para
        mudar qualquer cláusula, edite o documento e publique uma nova versão: todos os usuários
        respondem o documento inteiro de novo. Cada cláusula tem o seu aceite e o seu obrigatório ou
        opcional. Depois da validade, o aceite vence e o usuário aceita de novo.
      </p>
    </header>

    <p v-if="sucesso" class="ok" role="status">{{ sucesso }}</p>
    <p v-if="erro && !form" class="erro" role="alert">{{ erro }}</p>

    <table v-if="vigentes.length" class="tabela">
      <caption>
        Documento em vigor<template v-if="documentoAtual">
          · versão {{ documentoAtual.numero }}</template
        >
      </caption>
      <thead>
        <tr>
          <th>Cláusula</th>
          <th>Tipo</th>
          <th>Validade</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="t in vigentes" :key="t.id">
          <td>
            <strong>{{ t.titulo }}</strong>
            <span v-if="t.texto" class="previa">{{ t.texto }}</span>
          </td>
          <td>
            <span :class="['tag', t.obrigatorio ? 'tag--obrig' : 'tag--opc']">
              {{ t.obrigatorio ? 'Obrigatório' : 'Opcional' }}
            </span>
          </td>
          <td>{{ t.validade_dias }} dias</td>
        </tr>
      </tbody>
    </table>
    <p v-else-if="!erro" class="vazio">Ainda não há termos em vigor.</p>

    <button v-if="!form" type="button" class="btn" @click="editar">
      <Pencil :size="15" aria-hidden="true" />
      {{ vigentes.length ? 'Editar documento (nova versão)' : 'Criar documento' }}
    </button>

    <form v-if="form" ref="formulario" class="cartao" novalidate @submit.prevent="publicar">
      <h3 class="titulo-form">
        Nova versão do documento<template v-if="documentoAtual">
          (a atual é a versão {{ documentoAtual.numero }})</template
        >
      </h3>
      <p class="dica">
        Altere, adicione ou remova cláusulas. Ao publicar, o documento inteiro ganha uma nova versão
        e todos os usuários o respondem de novo. As cláusulas que você não mexer continuam iguais.
      </p>
      <p v-if="erro" class="erro" role="alert">{{ erro }}</p>

      <fieldset v-for="(c, i) in form" :key="c.chave" class="clausula">
        <legend>Cláusula {{ i + 1 }}</legend>
        <div class="linha">
          <label>
            Título
            <input
              v-model="c.titulo"
              type="text"
              maxlength="150"
              placeholder="ex.: Compartilhamento de dados"
              required
            />
          </label>
          <label class="validade">
            Validade (dias)
            <input
              v-model.number="c.validade_dias"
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
          <textarea v-model="c.texto" rows="5" required></textarea>
        </label>
        <label class="check">
          <input v-model="c.obrigatorio" type="checkbox" />
          Obrigatório (sem aceitar, o usuário não acessa o sistema)
        </label>
        <button
          type="button"
          class="btn-sec remover"
          :aria-label="`Remover a cláusula ${c.titulo || i + 1}`"
          @click="remover(i)"
        >
          <Trash2 :size="14" aria-hidden="true" />
          Remover cláusula
        </button>
      </fieldset>

      <button type="button" class="btn-sec adicionar" @click="adicionar">
        <Plus :size="14" aria-hidden="true" />
        Adicionar cláusula
      </button>

      <div class="acoes">
        <button type="submit" class="btn" :disabled="salvando">
          <FilePlus2 :size="15" aria-hidden="true" />
          {{ salvando ? 'Publicando…' : 'Publicar nova versão do documento' }}
        </button>
        <button type="button" class="btn-sec cancelar" @click="cancelar">Cancelar</button>
      </div>
    </form>

    <details v-if="documentos.length || erroDocumentos" class="anteriores documentos">
      <summary>Versões do documento ({{ documentos.length }})</summary>
      <p class="nota">
        Cada versão do documento tem hash próprio. A resposta de cada usuário aponta para a versão
        que ele viu; nenhuma versão pode ser alterada nem apagada.
      </p>
      <p v-if="erroDocumentos" class="erro">{{ erroDocumentos }}</p>
      <table v-else class="tabela">
        <thead>
          <tr>
            <th>Versão</th>
            <th>Vigente desde</th>
            <th>Hash</th>
            <th>Cláusulas</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in documentos" :key="d.id">
            <td>
              {{ d.numero }}
              <span v-if="documentoAtual && d.id === documentoAtual.id" class="em-vigor"
                >em vigor</span
              >
            </td>
            <td>{{ dataHora(d.vigente_desde) }}</td>
            <td>
              <code :title="d.hash">{{ hashCurto(d.hash) }}</code>
            </td>
            <td>
              <ul class="termos-doc">
                <li v-for="t in d.termos" :key="t.id">
                  {{ t.titulo }}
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
  .linha .validade {
    flex: 0 0 160px;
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
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.5rem 0.9rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #fff;
    color: #334155;
    font-weight: 600;
    cursor: pointer;
  }
  .clausula {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    margin: 0;
    padding: 0.9rem;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
  }
  .clausula legend {
    padding: 0 0.4rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: #475569;
  }
  .clausula .remover {
    align-self: flex-start;
  }
  input[type='number'] {
    padding: 0.5rem 0.65rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font: inherit;
  }
  .vazio {
    margin: 0 0 1rem;
    color: #64748b;
    font-size: 0.85rem;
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
