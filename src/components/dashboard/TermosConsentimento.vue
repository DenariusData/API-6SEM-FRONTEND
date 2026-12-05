<script setup>
  /**
   * Meus termos (AKA-109): os termos em vigor e a resposta do usuário.
   * Opcionais podem ser aceitos ou revogados a qualquer momento; cada mudança
   * grava uma nova resposta no servidor.
   * Validade (AKA-117): cada resposta vale até uma data; vencida, o termo
   * precisa ser respondido de novo.
   * Visualizar termos: um único botão abre o texto de todos os termos juntos,
   * só para leitura, sem mudar nenhuma resposta.
   */
  import { nextTick, onMounted, ref } from 'vue';
  import { Eye, FileCheck2, X } from 'lucide-vue-next';
  import { meusTermos, responderTermos } from '../../services/api.js';

  const termos = ref([]);
  const erro = ref('');
  const salvando = ref(null);
  const lendo = ref(false);
  const botaoFechar = ref(null);
  let botaoDeOrigem = null;

  const formatarData = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

  // Aceite em vigor: aceitou e a resposta ainda não venceu.
  const emVigor = (termo) => termo.aceito === true && !termo.vencido;

  const carregar = async () => {
    erro.value = '';
    try {
      const data = await meusTermos();
      termos.value = data?.termos ?? [];
    } catch (e) {
      erro.value = e?.message || 'Não foi possível carregar os termos.';
    }
  };

  const alterar = async (termo, aceito) => {
    salvando.value = termo.id;
    erro.value = '';
    try {
      await responderTermos([{ termo_id: termo.id, aceito }]);
      await carregar();
    } catch (e) {
      erro.value = e?.message || 'Não foi possível salvar a sua escolha.';
    } finally {
      salvando.value = null;
    }
  };

  // Abre todos os termos juntos, só para leitura. Guarda o botão que abriu, para
  // devolver o foco a ele ao fechar (quem usa o teclado volta ao ponto onde estava).
  const visualizar = async (evento) => {
    botaoDeOrigem = evento?.currentTarget ?? null;
    lendo.value = true;
    await nextTick();
    botaoFechar.value?.focus();
  };

  const fechar = () => {
    lendo.value = false;
    botaoDeOrigem?.focus();
    botaoDeOrigem = null;
  };

  onMounted(carregar);
</script>

<template>
  <section class="termos">
    <div class="termos__topo">
      <h3><FileCheck2 :size="16" aria-hidden="true" /> Termos e consentimentos</h3>
      <button v-if="termos.length" type="button" class="btn btn--sec" @click="visualizar($event)">
        <Eye :size="13" aria-hidden="true" /> Visualizar termos
      </button>
    </div>
    <p v-if="erro" class="termos__erro" role="alert">{{ erro }}</p>
    <ul class="termos__lista">
      <li v-for="termo in termos" :key="termo.id" class="termos__item">
        <div>
          <strong>{{ termo.titulo }}</strong>
          <span class="termos__versao">v{{ termo.versao }}</span>
          <span class="termos__situacao">
            <template v-if="termo.vencido">
              <span class="termos__vencido">Venceu em {{ formatarData(termo.valido_ate) }}</span>
            </template>
            <template v-else-if="termo.aceito === true">
              Aceito em {{ formatarData(termo.respondido_em) }} · válido até
              {{ formatarData(termo.valido_ate) }}
            </template>
            <template v-else-if="termo.aceito === false">Não aceito</template>
            <template v-else>Sem resposta</template>
            · {{ termo.obrigatorio ? 'Obrigatório' : 'Opcional' }}
          </span>
        </div>
        <button
          v-if="!termo.obrigatorio"
          type="button"
          :class="['btn', emVigor(termo) ? 'btn--sec' : 'btn--pri']"
          :disabled="salvando === termo.id"
          @click="alterar(termo, !emVigor(termo))"
        >
          {{ emVigor(termo) ? 'Revogar' : termo.vencido ? 'Renovar' : 'Aceitar' }}
        </button>
      </li>
    </ul>

    <div
      v-if="lendo"
      class="termos__fundo"
      data-testid="termo-fundo"
      @click.self="fechar"
      @keydown.esc="fechar"
    >
      <div
        class="termos__janela"
        role="dialog"
        aria-modal="true"
        aria-label="Termos e consentimentos"
      >
        <header class="termos__janela-topo">
          <h4>Termos e consentimentos</h4>
          <button
            ref="botaoFechar"
            type="button"
            class="termos__fechar"
            aria-label="Fechar"
            @click="fechar"
          >
            <X :size="16" aria-hidden="true" />
          </button>
        </header>
        <div class="termos__leitura">
          <article v-for="termo in termos" :key="termo.id" class="termos__documento">
            <h5>
              {{ termo.titulo }}
              <span class="termos__versao">v{{ termo.versao }}</span>
              <span class="termos__versao"
                >· {{ termo.obrigatorio ? 'Obrigatório' : 'Opcional' }}</span
              >
            </h5>
            <p class="termos__texto">{{ termo.texto }}</p>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
  .termos {
    margin-top: 1.5rem;
    padding: 1.25rem;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    background: #fff;
    max-width: 480px;
  }
  .termos__topo {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }
  .termos h3 {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    font-size: 1rem;
    color: #1e293b;
  }
  .termos__lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .termos__item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.85rem;
  }
  .termos__versao {
    margin-left: 0.35rem;
    color: #64748b;
    font-size: 0.75rem;
  }
  .termos__situacao {
    display: block;
    color: #64748b;
    font-size: 0.78rem;
  }
  .termos__vencido {
    color: #b45309;
    font-weight: 600;
  }
  .termos__erro {
    color: #b91c1c;
    font-size: 0.85rem;
  }
  .termos__fundo {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    background: rgba(15, 23, 42, 0.55);
  }
  .termos__janela {
    width: 100%;
    max-width: 640px;
    max-height: 80vh;
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.3);
  }
  .termos__janela-topo {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 1rem 1.25rem 0.75rem;
    border-bottom: 1px solid #e2e8f0;
  }
  .termos__janela-topo h4 {
    margin: 0;
    font-size: 1rem;
    color: #1e293b;
  }
  .termos__fechar {
    display: flex;
    padding: 0.25rem;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #475569;
    cursor: pointer;
  }
  .termos__fechar:hover {
    background: #f1f5f9;
  }
  .termos__leitura {
    overflow-y: auto;
    padding: 0.25rem 1.25rem 1.25rem;
  }
  .termos__documento {
    padding-top: 1rem;
  }
  .termos__documento + .termos__documento {
    margin-top: 1rem;
    border-top: 1px solid #e2e8f0;
  }
  .termos__documento h5 {
    margin: 0 0 0.4rem;
    font-size: 0.92rem;
    color: #1e293b;
  }
  .termos__texto {
    margin: 0;
    white-space: pre-line;
    font-size: 0.88rem;
    line-height: 1.6;
    color: #334155;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.35rem 0.75rem;
    border-radius: 8px;
    border: 1px solid transparent;
    font-weight: 600;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .btn--pri {
    background: #7c3aed;
    color: #fff;
  }
  .btn--sec {
    background: #fff;
    border-color: #cbd5e1;
    color: #334155;
  }
</style>
