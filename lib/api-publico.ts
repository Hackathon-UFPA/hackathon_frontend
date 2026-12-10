// lib/api-publico.ts — páginas públicas da edição, sem login (Módulo A).
//
// Contrato (OpenAPI do backend):
//   GET /hackathons/{id}/rubrica?fase=PROPOSTA|PROJETO_FINAL  (RF17) — 404 enquanto não publicada
//   GET /hackathons/{id}/resultado-final                       (BE-S6-12) — `divulgado=false` antes da homologação

import { ApiError, request, type CriterioRubrica, type FaseRubrica, type HackathonResponse } from "./api";

export interface RubricaPublica {
  id: string;
  hackathon_id: string;
  fase: FaseRubrica;
  publicada: boolean;
  publicada_em?: string | null;
  /** Decimal em texto (ex.: "100.00"). */
  soma_pesos: string;
  criterios: CriterioRubrica[];
}

export interface ProjetoClassificadoPublico {
  submissao_id: string;
  equipe: string | null;
  titulo: string | null;
  tema: string | null;
  /** Só vem quando o Organizador autorizou divulgar a classificação. */
  posicao: number | null;
}

export interface TrilhaPublica {
  codigo: string;
  titulo: string;
  projetos: ProjetoClassificadoPublico[];
}

export interface ResultadoFinalPublico {
  hackathon_id: string;
  hackathon_nome?: string | null;
  divulgado: boolean;
  divulgado_em?: string | null;
  posicoes_divulgadas?: boolean;
  trilhas: TrilhaPublica[];
}

export const ROTULO_FASE_RUBRICA: Record<FaseRubrica, string> = {
  PROPOSTA: "Proposta",
  PROJETO_FINAL: "Projeto final",
};

const id = (v: string) => encodeURIComponent(v);
const naoEncontrado = (e: unknown) => e instanceof ApiError && e.status === 404;

export const paginaPublica = {
  /** Dados básicos da edição, sem enviar token (página pública não deve cair no login). */
  edicao: (hackathonId: string) => request<HackathonResponse>(`/hackathons/${id(hackathonId)}`, { auth: false }),

  /** null enquanto a rubrica da fase não foi publicada (a API responde 404). */
  async rubrica(hackathonId: string, fase: FaseRubrica = "PROPOSTA"): Promise<RubricaPublica | null> {
    try {
      return await request<RubricaPublica>(`/hackathons/${id(hackathonId)}/rubrica`, { auth: false, query: { fase } });
    } catch (e) {
      if (naoEncontrado(e)) return null;
      throw e;
    }
  },

  /** Nunca traz notas nem pareceres. Antes da homologação: `divulgado=false` e nenhuma trilha. */
  resultadoFinal: (hackathonId: string) =>
    request<ResultadoFinalPublico>(`/hackathons/${id(hackathonId)}/resultado-final`, { auth: false }),
};

/** "12,5" a partir de "12.50". */
export function formatarPeso(peso: string | number): string {
  const n = Number(peso);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : String(peso);
}
