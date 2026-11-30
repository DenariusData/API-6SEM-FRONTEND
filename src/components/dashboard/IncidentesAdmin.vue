<script setup>
  /**
   * Incidentes (administrador, AKA-114): incidentes de segurança confirmados,
   * com quantos titulares foram avisados e o prazo para comunicar a ANPD.
   * Também permite registrar um incidente sem alerta de origem.
   */
  import { onMounted, ref } from 'vue';
  import { AlertCircle, ShieldAlert, ShieldPlus } from 'lucide-vue-next';
  import ConfirmarIncidente from './ConfirmarIncidente.vue';
  import { formatarDataIso, listarIncidentes } from '@/services/incidentes.js';

  const incidentes = ref([]);
  const carregando = ref(true);
  const erro = ref('');
  const registrando = ref(false);

  const FORMATO = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const formatarDataHora = (iso) => (iso ? FORMATO.format(new Date(iso)) : '—');
  const abreviarId = (id) => (id ? `${String(id).slice(0, 8)}…` : '—');

  async function carregar() {
    carregando.value = true;
    erro.value = '';
    try {
      const data = await listarIncidentes();
      incidentes.value = data?.incidentes ?? [];
    } catch (e) {
      erro.value =
        e?.status === 403
          ? 'Apenas administradores podem ver os incidentes.'
          : e?.detail || e?.message || 'Não foi possível carregar os incidentes.';
    } finally {
      carregando.value = false;
    }
  }

  onMounted(carregar);
</script>

<template>
  <section class="incidentes">
    <header class="incidentes__topo">
      <div>
        <h2>Incidentes de segurança</h2>
        <p>
          Incidentes confirmados e os titulares avisados por e-mail. A comunicação à ANPD deve ser
          feita em até 3 dias úteis, pelo formulário do gov.br.
        </p>
      </div>
      <button type="button" class="btn btn--pri btn-registrar" @click="registrando = true">
        <ShieldPlus :size="16" aria-hidden="true" />
        Registrar incidente
      </button>
    </header>

    <p v-if="carregando" class="estado">Carregando incidentes…</p>
    <p v-else-if="erro" class="estado estado--erro" role="alert">
      <AlertCircle :size="16" aria-hidden="true" /> {{ erro }}
    </p>
    <div v-else-if="!incidentes.length" class="estado">
      <ShieldAlert :size="22" aria-hidden="true" />
      Nenhum incidente confirmado. Alertas de segurança aparecem na Auditoria, onde podem ser
      confirmados.
    </div>

    <div v-else class="tabela-wrap">
      <table class="tabela">
        <thead>
          <tr>
            <th>Confirmado em</th>
            <th>O que aconteceu</th>
            <th>Origem</th>
            <th class="num">Titulares avisados</th>
            <th>Prazo ANPD</th>
            <th>Confirmado por (id)</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="i in incidentes" :key="i.id">
            <td class="nowrap">{{ formatarDataHora(i.confirmado_em) }}</td>
            <td class="descricao">{{ i.descricao }}</td>
            <td class="nowrap">{{ i.alerta_id ? `Alerta #${i.alerta_id}` : 'Registro manual' }}</td>
            <td class="num">{{ i.titulares_notificados }}</td>
            <td class="nowrap">{{ formatarDataIso(i.prazo_anpd) }}</td>
            <td class="mono" :title="i.confirmado_por_id">{{ abreviarId(i.confirmado_por_id) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <ConfirmarIncidente v-if="registrando" @fechar="registrando = false" @confirmado="carregar" />
  </section>
</template>

<style scoped>
  .incidentes {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    color: #0f172a;
  }
  .incidentes__topo {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
  }
  .incidentes__topo h2 {
    margin: 0;
    font-size: 1.3rem;
  }
  .incidentes__topo p {
    margin: 0.25rem 0 0;
    max-width: 70ch;
    color: #64748b;
    font-size: 0.85rem;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 40px;
    padding: 0.5rem 0.95rem;
    border: 0;
    border-radius: 8px;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }
  .btn--pri {
    background: #7c3aed;
    color: #fff;
  }
  .estado {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    padding: 1.5rem;
    border: 1px dashed #cbd5e1;
    border-radius: 12px;
    color: #64748b;
    font-size: 0.88rem;
  }
  .estado--erro {
    border-style: solid;
    border-color: #fecaca;
    color: #b91c1c;
  }
  .tabela-wrap {
    overflow-x: auto;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    background: #fff;
  }
  .tabela {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  .tabela th,
  .tabela td {
    padding: 0.6rem 0.8rem;
    border-bottom: 1px solid #e2e8f0;
    text-align: left;
    vertical-align: top;
  }
  .tabela th {
    color: #64748b;
    font-size: 0.72rem;
    text-transform: uppercase;
  }
  .tabela tbody tr:last-child td {
    border-bottom: 0;
  }
  .num {
    text-align: right;
  }
  .nowrap {
    white-space: nowrap;
  }
  .descricao {
    min-width: 240px;
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.8rem;
  }
</style>
