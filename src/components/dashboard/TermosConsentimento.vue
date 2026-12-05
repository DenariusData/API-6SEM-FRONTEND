<script setup>
  /**
   * Meus termos (AKA-109): os termos em vigor e a resposta do usuário.
   * Opcionais podem ser aceitos ou revogados a qualquer momento; cada mudança
   * grava uma nova resposta no servidor.
   * Validade (AKA-117): cada resposta vale até uma data; vencida, o termo
   * precisa ser respondido de novo.
   * Visualizar termos: um único botão abre o texto de todos os termos juntos,
   * só para leitura, sem mudar nenhuma resposta.
   * Histórico: só o documento tem versão. O usuário vê todas as versões do
   * documento que já respondeu, não só a vigente: cada uma com o texto que ele
   * viu e o que respondeu em cada cláusula. As anteriores são só leitura.
   */
  import { nextTick, onMounted, ref } from 'vue';
  import { Eye, FileCheck2, History, X } from 'lucide-vue-next';
  import { historicoTermos, meusTermos, responderTermos } from '../../services/api.js';

  const termos = ref([]);
  const erro = ref('');
  const salvando = ref(null);
  // Janela aberta: '' (nenhuma), 'termos' (todos os termos em vigor) ou 'historico'.
  const janela = ref('');
  const botaoFechar = ref(null);
  let botaoDeOrigem = null;

  const historico = ref([]);
  const carregandoHistorico = ref(false);
  const erroHistorico = ref('');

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

  // Abre uma janela só para leitura. Guarda o botão que abriu, para devolver o
  // foco a ele ao fechar (quem usa o teclado volta ao ponto onde estava).
  const abrir = async (nome, evento) => {
    botaoDeOrigem = evento?.currentTarget ?? null;
    janela.value = nome;
    await nextTick();
    botaoFechar.value?.focus();
  };

  const visualizar = (evento) => abrir('termos', evento);

  const verHistorico = async (evento) => {
    const abertura = abrir('historico', evento);
    carregandoHistorico.value = true;
    erroHistorico.value = '';
    try {
      const data = await historicoTermos();
      historico.value = data?.documentos ?? [];
    } catch (e) {
      erroHistorico.value = e?.message || 'Não foi possível carregar o histórico.';
    } finally {
      carregandoHistorico.value = false;
    }
    await abertura;
  };

  const fechar = () => {
    janela.value = '';
    botaoDeOrigem?.focus();
    botaoDeOrigem = null;
  };

  const rotuloResposta = (clausula) => {
    if (clausula.aceito === null) return 'Sem resposta';
    const resposta = clausula.aceito ? 'Aceito' : 'Não aceito';
    return `${resposta} em ${formatarData(clausula.respondido_em)}`;
  };

  onMounted(carregar);
</script>

<template>
  <section class="termos">
    <div class="termos__topo">
      <h3><FileCheck2 :size="16" aria-hidden="true" /> Termos e consentimentos</h3>
      <div class="termos__botoes">
        <button v-if="termos.length" type="button" class="btn btn--sec" @click="visualizar($event)">
          <Eye :size="13" aria-hidden="true" /> Visualizar termos
        </button>
        <button type="button" class="btn btn--sec" @click="verHistorico($event)">
          <History :size="13" aria-hidden="true" /> Histórico de aceites
        </button>
      </div>
    </div>
    <p v-if="erro" class="termos__erro" role="alert">{{ erro }}</p>
    <ul class="termos__lista">
      <li v-for="termo in termos" :key="termo.id" class="termos__item">
        <div>
          <strong>{{ termo.titulo }}</strong>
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
      v-if="janela === 'termos'"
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
              <span class="termos__versao"
                >· {{ termo.obrigatorio ? 'Obrigatório' : 'Opcional' }}</span
              >
            </h5>
            <p class="termos__texto">{{ termo.texto }}</p>
          </article>
        </div>
      </div>
    </div>

    <div
      v-if="janela === 'historico'"
      class="termos__fundo"
      data-testid="historico-fundo"
      @click.self="fechar"
      @keydown.esc="fechar"
    >
      <div
        class="termos__janela"
        role="dialog"
        aria-modal="true"
        aria-label="Histórico de aceites dos termos"
      >
        <header class="termos__janela-topo">
          <h4>Histórico de aceites</h4>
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
          <p v-if="carregandoHistorico" class="termos__aviso">Carregando o histórico…</p>
          <p v-else-if="erroHistorico" class="termos__erro" role="alert">{{ erroHistorico }}</p>
          <p v-else-if="!historico.length" class="termos__aviso">
            Você ainda não respondeu nenhuma versão dos termos.
          </p>
          <details
            v-for="(versao, i) in historico"
            :key="versao.documento?.id ?? 'antigas'"
            class="termos__versao-doc"
            :open="i === 0"
          >
            <summary>
              <strong>
                {{
                  versao.documento
                    ? `Versão ${versao.documento.numero}`
                    : 'Respostas anteriores ao controle de versões'
                }}
              </strong>
              <span class="termos__tag" :class="{ 'termos__tag--vigente': versao.vigente }">
                {{ versao.vigente ? 'Em vigor' : 'Anterior · somente leitura' }}
              </span>
              <span class="termos__situacao">
                Respondida em {{ formatarData(versao.respondido_em) }}
              </span>
            </summary>
            <article
              v-for="clausula in versao.clausulas"
              :key="clausula.termo_id"
              class="termos__documento"
            >
              <h5>
                {{ clausula.titulo }}
                <span class="termos__versao"
                  >· {{ clausula.obrigatorio ? 'Obrigatório' : 'Opcional' }}</span
                >
              </h5>
              <p class="termos__resposta">{{ rotuloResposta(clausula) }}</p>
              <p class="termos__texto">{{ clausula.texto }}</p>
            </article>
          </details>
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
  .termos__botoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.4rem;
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
  .termos__aviso {
    margin: 1rem 0 0;
    color: #64748b;
    font-size: 0.88rem;
  }
  .termos__versao-doc {
    margin-top: 0.75rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
  }
  .termos__versao-doc summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    font-size: 0.9rem;
    color: #1e293b;
  }
  .termos__tag {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: #e2e8f0;
    color: #334155;
    font-size: 0.7rem;
    font-weight: 600;
  }
  .termos__tag--vigente {
    background: #dcfce7;
    color: #166534;
  }
  .termos__resposta {
    margin: 0 0 0.4rem;
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 600;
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
