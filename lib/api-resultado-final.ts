// lib/api-resultado-final.ts — Homologação e divulgação do resultado final (BE-S6-12).
//
// Contrato: docs/resultado-final.md do backend. Rotas reais:
// - GET  /admin/hackathons/{id}/resultado-final            (Organizador/DEV: prévia ou retrato)
// - POST /admin/hackathons/{id}/resultado-final/homologar  (Organizador/DEV)
// - GET  /equipes/{id}/resultado-final                     (integrantes da equipe/DEV)
// - GET  /hackathons/{id}/resultado-final                  (público, sem login)
// Decimais chegam como string ("7.80").

import { request } from "./api";
import type { ClassificacaoProjetoFinal } from "./api-comite-tecnico";
import type { ComposicaoNotaFinal } from "./api-nota-final";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type SituacaoResultadoFinal = "CLASSIFICADO" | "NAO_APROVADO";

export type CodigoPendenciaResultadoFinal =
  | "PESOS_NAO_CONFIGURADOS"
  | "RESULTADO_NAO_HOMOLOGADO"
  | "AVALIACAO_TECNICA_PENDENTE"
  | "CLASSIFICACAO_TECNICA_PENDENTE"
  | "SEM_PROJETOS"
  | "HACKATHON_CANCELADO";

export interface PendenciaResultadoFinal {
  codigo: CodigoPendenciaResultadoFinal;
  mensagem: string;
  submissao_id: string | null;
}

export interface ProjetoResultadoFinal {
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  tema_titulo: string | null;
  /** Null enquanto a avaliação ou a classificação técnica estiver pendente. */
  situacao: SituacaoResultadoFinal | null;
  trilha_codigo: string | null;
  trilha_titulo: string | null;
  /** Só para CLASSIFICADO. */
  posicao: number | null;
  composicao: ComposicaoNotaFinal;
}

export interface ResultadoFinalAdmin {
  hackathon_id: string;
  homologado: boolean;
  homologado_em: string | null;
  homologado_por: string | null;
  homologado_por_nome: string | null;
  /** Decisão gravada na homologação; null antes dela. */
  divulgar_posicoes: boolean | null;
  pode_homologar: boolean;
  pendencias: PendenciaResultadoFinal[];
  peso_comite_cientifico: string | null;
  peso_comite_tecnico: string | null;
  total_projetos: number;
  total_classificados: number;
  total_nao_aprovados: number;
  total_notificacoes: number | null;
  projetos: ProjetoResultadoFinal[];
}

export interface ParecerTecnico {
  parecer: string;
  classificacao: ClassificacaoProjetoFinal;
}

export interface ResultadoFinalEquipe {
  equipe_id: string;
  hackathon_id: string;
  divulgado: boolean;
  divulgado_em: string | null;
  submissao_id: string | null;
  titulo: string | null;
  situacao: SituacaoResultadoFinal | null;
  trilha_codigo: string | null;
  trilha_titulo: string | null;
  /** Só quando o Organizador autorizou divulgar posições. */
  posicao: number | null;
  composicao: ComposicaoNotaFinal | null;
  pareceres: ParecerTecnico[];
}

export interface ProjetoClassificadoPublico {
  submissao_id: string;
  equipe: string | null;
  titulo: string | null;
  tema: string | null;
  /** Só quando o Organizador autorizou divulgar posições. */
  posicao: number | null;
}

export interface TrilhaPublica {
  codigo: string;
  titulo: string;
  projetos: ProjetoClassificadoPublico[];
}

export interface ResultadoFinalPublico {
  hackathon_id: string;
  hackathon_nome: string | null;
  divulgado: boolean;
  divulgado_em: string | null;
  posicoes_divulgadas: boolean;
  trilhas: TrilhaPublica[];
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;

export const resultadoFinalAdmin = {
  consultar: (hackathonId: string) =>
    request<ResultadoFinalAdmin>(`/admin/hackathons/${enc(hackathonId)}/resultado-final`),
  homologar: (hackathonId: string, divulgarPosicoes: boolean) =>
    request<ResultadoFinalAdmin>(`/admin/hackathons/${enc(hackathonId)}/resultado-final/homologar`, {
      method: "POST",
      body: { divulgar_posicoes: divulgarPosicoes },
    }),
};

export const resultadoFinalEquipe = {
  obter: (equipeId: string) => request<ResultadoFinalEquipe>(`/equipes/${enc(equipeId)}/resultado-final`),
};

export const resultadoFinalPublico = {
  obter: (hackathonId: string) =>
    request<ResultadoFinalPublico>(`/hackathons/${enc(hackathonId)}/resultado-final`, { auth: false }),
};

/* ───────────────────────────── Regras puras ───────────────────────────── */

export const ROTULO_SITUACAO_RESULTADO_FINAL: Record<SituacaoResultadoFinal, string> = {
  CLASSIFICADO: "Classificado",
  NAO_APROVADO: "Não aprovado",
};

export const ROTULO_PENDENCIA_RESULTADO_FINAL: Record<CodigoPendenciaResultadoFinal, string> = {
  PESOS_NAO_CONFIGURADOS: "Pesos da nota final não configurados",
  RESULTADO_NAO_HOMOLOGADO: "Resultado científico ainda não homologado",
  AVALIACAO_TECNICA_PENDENTE: "Avaliação técnica pendente",
  CLASSIFICACAO_TECNICA_PENDENTE: "Classificação técnica sem maioria entre os avaliadores",
  SEM_PROJETOS: "Nenhum projeto aprovado na fase científica",
  HACKATHON_CANCELADO: "Hackathon cancelado",
};

/** Agrupa as pendências por código, na ordem do fluxo da edição. */
export function agruparPendenciasResultadoFinal(
  pendencias: PendenciaResultadoFinal[]
): { codigo: CodigoPendenciaResultadoFinal; itens: PendenciaResultadoFinal[] }[] {
  const ordem: CodigoPendenciaResultadoFinal[] = [
    "PESOS_NAO_CONFIGURADOS",
    "RESULTADO_NAO_HOMOLOGADO",
    "AVALIACAO_TECNICA_PENDENTE",
    "CLASSIFICACAO_TECNICA_PENDENTE",
    "SEM_PROJETOS",
    "HACKATHON_CANCELADO",
  ];
  return ordem
    .map((codigo) => ({ codigo, itens: pendencias.filter((p) => p.codigo === codigo) }))
    .filter((g) => g.itens.length > 0);
}

export interface GrupoProjetosResultadoFinal {
  chave: string;
  titulo: string;
  projetos: ProjetoResultadoFinal[];
}

/**
 * Classificados agrupados por trilha (na ordem em que a API devolve), depois os não
 * aprovados e, por fim, os que ainda aguardam avaliação/classificação técnica.
 */
export function agruparProjetosResultadoFinal(projetos: ProjetoResultadoFinal[]): GrupoProjetosResultadoFinal[] {
  const grupos: GrupoProjetosResultadoFinal[] = [];
  const porTrilha = new Map<string, GrupoProjetosResultadoFinal>();

  for (const projeto of projetos) {
    if (projeto.situacao !== "CLASSIFICADO") continue;
    const chave = projeto.trilha_codigo ?? projeto.trilha_titulo ?? "classificados";
    let grupo = porTrilha.get(chave);
    if (!grupo) {
      grupo = { chave, titulo: projeto.trilha_titulo ?? "Classificados", projetos: [] };
      porTrilha.set(chave, grupo);
      grupos.push(grupo);
    }
    grupo.projetos.push(projeto);
  }

  const naoAprovados = projetos.filter((p) => p.situacao === "NAO_APROVADO");
  if (naoAprovados.length > 0) {
    grupos.push({ chave: "nao-aprovados", titulo: "Não aprovados", projetos: naoAprovados });
  }

  const pendentes = projetos.filter((p) => p.situacao === null);
  if (pendentes.length > 0) {
    grupos.push({
      chave: "pendentes",
      titulo: "Aguardando avaliação ou classificação técnica",
      projetos: pendentes,
    });
  }

  return grupos;
}

/** Mensagem de erro da homologação, sem a menção à rota da API. */
export function mensagemHomologacao(mensagem: string): string {
  return mensagem.replace(/:\s*consulte GET .*$/i, ".");
}
