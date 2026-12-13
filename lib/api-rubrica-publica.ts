// lib/api-rubrica-publica.ts — Rubrica publicada da edição (RF17).
//
// A chamada HTTP reaproveita `rubricaPorFase.publicada`
// (lib/api-comite-tecnico.ts), que já consulta a rota pública do backend:
// - GET /hackathons/{id}/rubrica?fase=PROPOSTA|PROJETO_FINAL
//
// A rota não exige login e responde 404 enquanto a rubrica da fase não foi
// publicada. Depois da publicação, critérios, pesos e escalas não mudam (RN09).
// Este arquivo só adapta a resposta para a tela pública e concentra os
// rótulos e formatadores dela.

import { ApiError, type FaseRubrica } from "./api";
import { rubricaPorFase } from "./api-comite-tecnico";

export interface CriterioRubricaPublico {
  id: string;
  nome: string;
  descricao: string;
  /** Decimal do backend, serializado como string (ex.: "30.00"). */
  peso: string;
  escala_min: number;
  escala_max: number;
  ordem: number;
}

export interface RubricaPublica {
  id: string;
  hackathon_id: string;
  fase: FaseRubrica;
  publicada: boolean;
  publicada_em: string | null;
  /** Decimal do backend, serializado como string (ex.: "100.00"). */
  soma_pesos: string;
  criterios: CriterioRubricaPublico[];
}

export const FASES_RUBRICA: FaseRubrica[] = ["PROPOSTA", "PROJETO_FINAL"];

export const ROTULO_FASE_RUBRICA: Record<FaseRubrica, string> = {
  PROPOSTA: "Avaliação das propostas",
  PROJETO_FINAL: "Avaliação dos projetos finais",
};

export const DESCRICAO_FASE_RUBRICA: Record<FaseRubrica, string> = {
  PROPOSTA:
    "Critérios usados na avaliação científica das propostas enviadas pelas equipes.",
  PROJETO_FINAL:
    "Critérios usados na avaliação dos projetos finais desenvolvidos pelas equipes classificadas.",
};

export const rubricaPublica = {
  /** Rubrica publicada da fase; 404 quando ainda não foi publicada. */
  obter: async (hackathonId: string, fase: FaseRubrica): Promise<RubricaPublica> => {
    const rubrica = await rubricaPorFase.publicada(hackathonId, fase);
    return {
      id: rubrica.id,
      hackathon_id: rubrica.hackathon_id,
      // O tipo compartilhado ainda não declara `fase`; a rota responde a fase pedida.
      fase,
      publicada: rubrica.publicada,
      publicada_em: rubrica.publicada_em ?? null,
      soma_pesos: rubrica.soma_pesos,
      criterios: rubrica.criterios.map((criterio) => ({ ...criterio })),
    };
  },
};

/** 404 nesta rota significa apenas que a rubrica da fase ainda não foi publicada. */
export const rubricaNaoPublicada = (erro: unknown) =>
  erro instanceof ApiError && erro.status === 404;

/** Critérios na ordem cadastrada pela organização. */
export function criteriosOrdenados(rubrica: RubricaPublica): CriterioRubricaPublico[] {
  return [...rubrica.criterios].sort((a, b) => a.ordem - b.ordem);
}

/** Peso decimal ("30.00") como percentual legível ("30%"). */
export function formatarPeso(peso: string): string {
  const valor = Number(peso);
  if (!Number.isFinite(valor)) return `${peso}%`;
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(valor)}%`;
}

/** Largura segura da barra de peso, entre 0 e 100. */
export function larguraDoPeso(peso: string): number {
  const valor = Number(peso);
  if (!Number.isFinite(valor)) return 0;
  return Math.min(100, Math.max(0, valor));
}
