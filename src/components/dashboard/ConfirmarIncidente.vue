<script setup>
  /**
   * Modal "Confirmar incidente" (AKA-114).
   *
   * Aberto a partir de um alerta da Auditoria (com `alertaId`) ou da tela
   * Incidentes (sem alerta). O administrador descreve o que aconteceu, os
   * dados afetados, as medidas e o contato, e escolhe quem avisar: todos os
   * usuários ativos ou usuários selecionados. Ao confirmar, o backend manda um
   * e-mail individual a cada titular (LGPD art. 48) e devolve o prazo de 3
   * dias úteis para comunicar a ANPD.
   */
  import { computed, onMounted, reactive, ref } from 'vue';
  import { CheckCircle2, ShieldAlert, X } from 'lucide-vue-next';
  import { listUsers } from '@/services/api.js';
  import { confirmarIncidente, formatarDataIso } from '@/services/incidentes.js';

  const props = defineProps({
    alertaId: { type: Number, default: null },
  });
  const emit = defineEmits(['fechar', 'confirmado']);

  const EXEMPLOS = {
    descricao:
      'Detectamos acesso indevido ao sistema AkaVision. A falha foi contida e está sendo investigada.',
    dados_afetados: 'Nome e e-mail cadastrados no AkaVision.',
    medidas:
      'Bloqueamos o acesso indevido, redefinimos as credenciais envolvidas e reforçamos o monitoramento.',
    recomendacoes:
      'Troque a sua senha no próximo acesso e desconfie de e-mails ou ligações que peçam a sua senha ou outros dados em nome da empresa.',
    contato: 'Encarregado de dados (DPO): privacidade@akaer.com.br',
  };

  const form = reactive({ ...EXEMPLOS, abrangencia: 'TODOS' });
  const usuarios = ref([]);
  const selecionados = ref([]);
  const busca = ref('');
  const carregandoUsuarios = ref(true);
  const revisando = ref(false);
  const enviando = ref(false);
  const erro = ref('');
  const resultado = ref(null);

  const ativos = computed(() => usuarios.value.filter((u) => u.ativo !== false));

  const filtrados = computed(() => {
    const termo = busca.value.trim().toLowerCase();
    if (!termo) return ativos.value;
    return ativos.value.filter((u) =>
      [u.name, u.email, u.id].some((v) =>
        String(v ?? '')
          .toLowerCase()
          .includes(termo)
      )
    );
  });

  const totalDestinatarios = computed(() =>
    form.abrangencia === 'TODOS' ? ativos.value.length : selecionados.value.length
  );

  const CAMPOS = [
    ['descricao', 'o que aconteceu'],
    ['dados_afetados', 'os dados afetados'],
    ['medidas', 'as medidas tomadas'],
    ['contato', 'o contato para dúvidas'],
  ];

  function validar() {
    for (const [campo, rotulo] of CAMPOS) {
      if (!String(form[campo] ?? '').trim()) return `Informe ${rotulo}.`;
    }
    if (form.abrangencia === 'SELECIONADOS' && !selecionados.value.length) {
      return 'Escolha pelo menos um usuário afetado.';
    }
    if (!totalDestinatarios.value) return 'Não há usuário ativo para avisar.';
    return '';
  }

  function revisar() {
    erro.value = validar();
    if (!erro.value) revisando.value = true;
  }

  async function confirmar() {
    if (enviando.value) return;
    enviando.value = true;
    erro.value = '';
    try {
      const corpo = {
        descricao: form.descricao,
        dados_afetados: form.dados_afetados,
        medidas: form.medidas,
        recomendacoes: form.recomendacoes,
        contato: form.contato,
        abrangencia: form.abrangencia,
      };
      if (props.alertaId) corpo.alerta_id = props.alertaId;
      if (form.abrangencia === 'SELECIONADOS') corpo.usuarios = [...selecionados.value];
      const data = await confirmarIncidente(corpo);
      resultado.value = data.incidente;
      emit('confirmado', data.incidente);
    } catch (e) {
      revisando.value = false;
      erro.value =
        e?.status === 409
          ? 'Este alerta já foi confirmado como incidente.'
          : e?.detail || e?.message || 'Não foi possível confirmar o incidente.';
    } finally {
      enviando.value = false;
    }
  }

  onMounted(async () => {
    try {
      const data = await listUsers();
      usuarios.value = data?.users ?? [];
    } catch {
      usuarios.value = [];
    } finally {
      carregandoUsuarios.value = false;
    }
  });
</script>

<template>
  <div class="incidente-overlay" @click.self="emit('fechar')">
    <section
      class="incidente-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incidente-titulo"
    >
      <header class="incidente-modal__topo">
        <h3 id="incidente-titulo">
          <ShieldAlert :size="18" aria-hidden="true" />
          {{ alertaId ? `Confirmar incidente do alerta #${alertaId}` : 'Registrar incidente' }}
        </h3>
        <button type="button" class="fechar" aria-label="Fechar" @click="emit('fechar')">
          <X :size="18" />
        </button>
      </header>

      <div v-if="resultado" class="incidente-feito" role="status">
        <CheckCircle2 :size="28" aria-hidden="true" />
        <p class="incidente-feito__total">
          {{ resultado.titulares_notificados }} titular(es) notificado(s) por e-mail.
        </p>
        <p class="incidente-feito__prazo">
          Comunicar a ANPD até <strong>{{ formatarDataIso(resultado.prazo_anpd) }}</strong> (3 dias
          úteis, Resolução CD/ANPD nº 15/2024), pelo formulário do gov.br.
        </p>
        <button type="button" class="btn btn--pri" @click="emit('fechar')">Fechar</button>
      </div>

      <form v-else class="incidente-form" novalidate @submit.prevent="revisar">
        <p class="incidente-form__ajuda">
          Confirme só se o alerta é um incidente real com dados pessoais. Cada titular escolhido
          recebe um e-mail individual com o texto abaixo. Os campos vêm com um exemplo: ajuste ao
          caso.
        </p>

        <label>
          O que aconteceu
          <textarea id="incidente-descricao" v-model="form.descricao" rows="3"></textarea>
        </label>
        <label>
          Dados afetados
          <textarea id="incidente-dados" v-model="form.dados_afetados" rows="2"></textarea>
        </label>
        <label>
          O que está sendo feito
          <textarea id="incidente-medidas" v-model="form.medidas" rows="2"></textarea>
        </label>
        <label>
          O que o titular pode fazer
          <textarea id="incidente-recomendacoes" v-model="form.recomendacoes" rows="2"></textarea>
        </label>
        <label>
          Contato para dúvidas
          <input id="incidente-contato" v-model="form.contato" type="text" maxlength="200" />
        </label>

        <fieldset class="abrangencia">
          <legend>Quem avisar</legend>
          <label class="opcao">
            <input v-model="form.abrangencia" type="radio" value="TODOS" />
            Todos os usuários ativos
          </label>
          <label class="opcao">
            <input v-model="form.abrangencia" type="radio" value="SELECIONADOS" />
            Usuários selecionados
          </label>
        </fieldset>

        <div v-if="form.abrangencia === 'SELECIONADOS'" class="selecao">
          <input
            id="incidente-busca"
            v-model="busca"
            type="search"
            placeholder="Buscar por nome, e-mail ou id"
            aria-label="Buscar usuário"
          />
          <p v-if="carregandoUsuarios" class="selecao__vazio">Carregando usuários…</p>
          <ul v-else class="selecao__lista">
            <li v-for="u in filtrados" :key="u.id">
              <label class="opcao">
                <input v-model="selecionados" type="checkbox" :value="u.id" />
                <span>{{ u.name }}</span>
                <small>{{ u.email }}</small>
              </label>
            </li>
            <li v-if="!filtrados.length" class="selecao__vazio">Nenhum usuário encontrado.</li>
          </ul>
        </div>

        <p v-if="erro" class="incidente-erro" role="alert">{{ erro }}</p>

        <div v-if="revisando" class="resumo" role="status">
          <p>
            <strong>{{ totalDestinatarios }}</strong>
            {{ totalDestinatarios === 1 ? 'pessoa vai' : 'pessoas vão' }} receber o e-mail. Esta
            ação não pode ser desfeita.
          </p>
          <div class="resumo__botoes">
            <button
              type="button"
              class="btn btn--sec"
              :disabled="enviando"
              @click="revisando = false"
            >
              Voltar
            </button>
            <button type="button" class="btn btn--perigo" :disabled="enviando" @click="confirmar">
              {{ enviando ? 'Enviando…' : 'Confirmar e notificar' }}
            </button>
          </div>
        </div>
        <div v-else class="incidente-form__botoes">
          <button type="button" class="btn btn--sec" @click="emit('fechar')">Cancelar</button>
          <button type="submit" class="btn btn--pri" :disabled="carregandoUsuarios">
            Revisar e confirmar
          </button>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
  .incidente-overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    padding: 1rem;
    background: rgba(15, 23, 42, 0.45);
  }
  .incidente-modal {
    width: min(640px, 100%);
    max-height: calc(100vh - 2rem);
    overflow-y: auto;
    background: #fff;
    border-radius: 14px;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
  }
  .incidente-modal__topo {
    position: sticky;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1rem 1.25rem;
    border-bottom: 1px solid #e2e8f0;
    background: #fff;
  }
  .incidente-modal__topo h3 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 1.05rem;
    color: #0f172a;
  }
  .incidente-modal__topo h3 svg {
    color: #b91c1c;
  }
  .fechar {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: #64748b;
    cursor: pointer;
  }
  .fechar:hover {
    background: #f1f5f9;
  }
  .incidente-form {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    padding: 1.1rem 1.25rem 1.25rem;
  }
  .incidente-form__ajuda {
    margin: 0;
    font-size: 0.84rem;
    color: #475569;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: #334155;
  }
  textarea,
  input[type='text'],
  input[type='search'] {
    padding: 0.5rem 0.65rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font: inherit;
    font-weight: 400;
    font-size: 0.88rem;
    color: #0f172a;
    resize: vertical;
  }
  textarea:focus,
  input:focus {
    outline: 2px solid #ede9fe;
    border-color: #7c3aed;
  }
  .abrangencia {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
    margin: 0;
    padding: 0.6rem 0.8rem;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
  }
  .abrangencia legend {
    padding: 0 0.3rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: #334155;
  }
  .opcao {
    flex-direction: row;
    align-items: center;
    gap: 0.45rem;
    font-weight: 500;
    cursor: pointer;
  }
  .selecao {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .selecao__lista {
    max-height: 180px;
    overflow-y: auto;
    margin: 0;
    padding: 0.4rem 0.6rem;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    list-style: none;
  }
  .selecao__lista li + li {
    margin-top: 0.35rem;
  }
  .selecao__lista small {
    color: #64748b;
    font-weight: 400;
  }
  .selecao__vazio {
    margin: 0;
    color: #64748b;
    font-size: 0.82rem;
  }
  .incidente-erro {
    margin: 0;
    color: #b91c1c;
    font-size: 0.85rem;
  }
  .resumo {
    padding: 0.8rem 1rem;
    border: 1px solid #fecaca;
    border-radius: 10px;
    background: #fef2f2;
    color: #7f1d1d;
  }
  .resumo p {
    margin: 0 0 0.7rem;
    font-size: 0.88rem;
  }
  .resumo__botoes,
  .incidente-form__botoes {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 40px;
    padding: 0.5rem 0.95rem;
    border: 1px solid transparent;
    border-radius: 8px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .btn--pri {
    background: #7c3aed;
    color: #fff;
  }
  .btn--sec {
    border-color: #cbd5e1;
    background: #fff;
    color: #334155;
  }
  .btn--perigo {
    background: #b91c1c;
    color: #fff;
  }
  .incidente-feito {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    padding: 1.75rem 1.5rem;
    text-align: center;
  }
  .incidente-feito svg {
    color: #047857;
  }
  .incidente-feito__total {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    color: #0f172a;
  }
  .incidente-feito__prazo {
    margin: 0 0 0.6rem;
    max-width: 46ch;
    font-size: 0.88rem;
    color: #475569;
  }
</style>
