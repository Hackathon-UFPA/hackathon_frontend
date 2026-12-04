// lib/api-painel-mentor.ts — Painel do mentor (BE-S6-04, RF41).
//
// Contrato: docs/painel-mentor.md do backend. Somente leitura, sempre do mentor logado.
// Só entram equipes com atribuição vigente, homologadas, com proposta aprovada e da
// organização do mentor. O progresso conta só os marcos PARCIAIS.

import { request, type FuncaoMembro } from "./api";
import type { CategoriaEquipe } from "./api-participante";
import { dataUtc, type TipoMarco } from "./api-mentoria";

export type SituacaoMarcoEquipe = "ENTREGUE" | "PENDENTE" | "NAO_ENTREGUE";

export interface ProgressoMarcos {
  total: number;
  entregues: number;
  /** Sem entrega, ainda dentro do prazo. */
  pendentes: number;
  /** Prazo vencido (ou edição encerrada) sem entrega. */
  nao_entregues: number;
}

export interface ResumoPainel extends ProgressoMarcos {
  equipes_com_nao_entregues: number;
}

export interface EquipeNoPainel {
  equipe_id: string;
  equipe_nome: string | null;
  categoria: CategoriaEquipe;
  hackathon_id: string;
  hackathon_nome: string | null;
  hackathon_status: string | null;
  atribuicao_id: string;
  atribuido_em: string;
  progresso: ProgressoMarcos;
  proximo_marco: { id: string; titulo: string; data_limite: string } | null;
}

export interface PainelMentor {
  total: number;
  limite: number;
  deslocamento: number;
  /** Soma de todas as equipes filtradas, não só as da página. */
  resumo: ResumoPainel;
  equipes: EquipeNoPainel[];
}

export interface DetalheEquipeNoPainel extends EquipeNoPainel {
  integrantes: { nome: string | null; funcao: FuncaoMembro | null }[];
  marcos: {
    id: string;
    titulo: string;
    descricao: string;
    data_limite: string;
    ordem: number;
    tipo: TipoMarco;
    situacao: SituacaoMarcoEquipe | null;
    entrega: { id: string; enviado_em: string; data_limite_no_envio: string; descricao: string; referencias: string[] } | null;
  }[];
}

export const painelMentor = {
  /** Até 100 equipes por página; o `resumo` sempre soma todas. */
  obter: (q: { hackathon_id?: string; equipe_id?: string; limite?: number; deslocamento?: number } = {}) =>
    request<PainelMentor>("/me/mentoria/painel", { query: { limite: 100, ...q } }),
  /** 404 = equipe fora do acompanhamento vigente (mesma resposta de inexistente). */
  equipe: (equipeId: string) => request<DetalheEquipeNoPainel>(`/me/mentoria/painel/equipes/${equipeId}`),
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

/** 0 a 100, inteiro. Sem marcos parciais = 0. */
export function percentualEntregue(p: ProgressoMarcos): number {
  return p.total ? Math.round((p.entregues / p.total) * 100) : 0;
}

/** Quem precisa de atenção primeiro: mais atrasos, depois o prazo mais próximo, depois o nome. */
export function ordenarPorAtencao<T extends { equipe_nome?: string | null }>(
  lista: T[],
  dados: (item: T) => EquipeNoPainel | undefined
): T[] {
  const prazo = (e?: EquipeNoPainel) =>
    e?.proximo_marco ? dataUtc(e.proximo_marco.data_limite).getTime() : Number.POSITIVE_INFINITY;
  return [...lista].sort((a, b) => {
    const da = dados(a);
    const db = dados(b);
    return (
      (db?.progresso.nao_entregues ?? 0) - (da?.progresso.nao_entregues ?? 0) ||
      prazo(da) - prazo(db) ||
      (a.equipe_nome ?? "").localeCompare(b.equipe_nome ?? "", "pt-BR")
    );
  });
}