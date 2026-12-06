// lib/api-feedbacks.ts — Feedbacks do mentor e histórico da mentoria (BE-S6-03, RF40, RF42).
//
// Contrato: docs/feedbacks-mentoria.md do backend. Feedbacks são imutáveis: corrigir é enviar
// um novo com `corrige_id` (cada feedback pode ser corrigido uma vez). Fora do escopo, as rotas
// respondem 404 (não 403), para não confirmar que a equipe existe.

import { request } from "./api";
import type { Entrega } from "./api-mentoria";

export type StatusAcompanhamento = "NO_RITMO" | "ATENCAO" | "EM_RISCO" | "CONCLUIDO";

/** Lista provisória do back; rótulo e cor de cada status. */
export const STATUS_ACOMPANHAMENTO: Record<StatusAcompanhamento, { rotulo: string; cor: string }> = {
  NO_RITMO: { rotulo: "No ritmo", cor: "bg-emerald-100 text-emerald-800" },
  ATENCAO: { rotulo: "Atenção", cor: "bg-amber-100 text-amber-800" },
  EM_RISCO: { rotulo: "Em risco", cor: "bg-red-100 text-red-800" },
  CONCLUIDO: { rotulo: "Concluído", cor: "bg-violet-100 text-violet-800" },
};

export const LIMITE_TEXTO_FEEDBACK = 5000;

export interface Feedback {
  id: string;
  equipe_id: string;
  hackathon_id: string;
  marco_id: string | null;
  entrega_id: string | null;
  /** O back não expõe o id do autor, só o nome. */
  autor_nome: string | null;
  status_acompanhamento: StatusAcompanhamento;
  texto: string;
  criado_em: string;
  /** Feedback que este substitui. */
  corrige_id: string | null;
  /** Feedback que corrigiu este, se houver. */
  corrigido_por_id: string | null;
}

export interface NovoFeedback {
  texto: string;
  status_acompanhamento: StatusAcompanhamento;
  marco_id?: string | null;
  entrega_id?: string | null;
  corrige_id?: string | null;
}

export type ItemHistorico =
  | { tipo: "FEEDBACK"; ocorrido_em: string; feedback: Feedback }
  | { tipo: "ENTREGA"; ocorrido_em: string; entrega: Entrega };

const base = (equipeId: string) => `/equipes/${equipeId}/mentoria`;

export const feedbacksMentoria = {
  /** Do mais recente ao mais antigo. */
  listar: (equipeId: string) => request<Feedback[]>(`${base(equipeId)}/feedbacks`, { query: { limite: 100 } }),
  /** Entregas parciais e feedbacks juntos, do mais recente ao mais antigo (sem a submissão final). */
  historico: (equipeId: string) =>
    request<ItemHistorico[]>(`${base(equipeId)}/historico`, { query: { limite: 100 } }),
  /**
   * Só o mentor vigente (ou DEV). Com a mesma `chave` e o mesmo conteúdo, o back devolve o
   * feedback já criado (200) em vez de duplicar.
   */
  criar: (equipeId: string, dados: NovoFeedback, chave?: string) =>
    request<Feedback>(`${base(equipeId)}/feedbacks`, {
      method: "POST",
      body: dados,
      headers: chave ? { "Idempotency-Key": chave } : undefined,
    }),
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

/** Erro do texto, ou null se válido (o back apara as pontas e exige de 1 a 5.000 caracteres). */
export function erroTexto(texto: string): string | null {
  const t = texto.trim();
  if (!t) return "Escreva o feedback.";
  if (t.length > LIMITE_TEXTO_FEEDBACK) return `O feedback pode ter até ${LIMITE_TEXTO_FEEDBACK.toLocaleString("pt-BR")} caracteres.`;
  return null;
}

function instante(iso: string): number {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).getTime();
}

export interface FeedbackExibido {
  /** Versão mais recente (não corrigida). */
  atual: Feedback;
  /** Versões que ela substituiu, da mais recente para a mais antiga. */
  anteriores: Feedback[];
}

/**
 * Agrupa cada cadeia de correções numa entrada só: mostra a versão final e guarda as
 * anteriores. Ordena pela data da versão final, mais recente primeiro.
 */
export function organizarFeedbacks(lista: Feedback[]): FeedbackExibido[] {
  const porId = new Map(lista.map((f) => [f.id, f]));
  const finais = lista.filter((f) => !f.corrigido_por_id || !porId.has(f.corrigido_por_id));
  return finais
    .map((atual) => {
      const anteriores: Feedback[] = [];
      const vistos = new Set([atual.id]);
      let passo = atual.corrige_id ? porId.get(atual.corrige_id) : undefined;
      while (passo && !vistos.has(passo.id)) {
        anteriores.push(passo);
        vistos.add(passo.id);
        passo = passo.corrige_id ? porId.get(passo.corrige_id) : undefined;
      }
      return { atual, anteriores };
    })
    .sort((a, b) => instante(b.atual.criado_em) - instante(a.atual.criado_em));
}

/** Status do feedback vigente mais recente (o que o mentor diz da equipe hoje). */
export function situacaoAtual(lista: Feedback[]): StatusAcompanhamento | null {
  return organizarFeedbacks(lista)[0]?.atual.status_acompanhamento ?? null;
}

/** Atualiza a lista local depois de criar: põe o novo no topo e marca o original como corrigido. */
export function incluirFeedback(lista: Feedback[], novo: Feedback): Feedback[] {
  const sem = lista.filter((f) => f.id !== novo.id); // repetição idempotente devolve o mesmo id
  return [
    novo,
    ...sem.map((f) => (novo.corrige_id && f.id === novo.corrige_id ? { ...f, corrigido_por_id: novo.id } : f)),
  ];
}