// lib/api-publicacao-resultados.ts — Publicação de vencedores e resultados finais (BE-S7-03).
//
// Rotas reais do backend (app/views/publicacao_resultado.py):
// - GET  /admin/hackathons/{id}/publicacao-resultados          (Organizador/DEV: pendências e prévia)
// - POST /admin/hackathons/{id}/publicacao-resultados/publicar (Organizador/DEV: publica; sem corpo)
// - GET  /publico/hackathons/{id}/resultados                    (público, sem login)
//
// Regras do backend que as telas precisam respeitar:
// - publicar exige resultado final homologado, finalistas selecionados, premiação
//   aprovada e edição divulgada e não cancelada; pendências respondem 409;
// - a publicação grava um retrato único e imutável: repetir o POST devolve a
//   publicação existente;
// - antes da publicação, a rota pública responde publicado=false e trilhas vazia:
//   nada dos vencedores é exposto;
// - o retrato não traz integrantes, notas nem pareceres; a posição só entra se o
//   organizador autorizou divulgar posições na homologação;
// - o link de apresentações online não é divulgado ao público (local vem nulo).

import { request } from "./api";
import type { FormatoApresentacao } from "./api-finalistas";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export interface PremioPublico {
  nome: string;
  descricao: string | null;
  /** Decimal serializado como string (ex.: "5000.00"). */
  valor: string | null;
}

export interface ProjetoPublicado {
  submissao_id: string;
  equipe: string | null;
  titulo: string | null;
  tema: string | null;
  /** Só quando o organizador autorizou divulgar posições na homologação. */
  posicao: number | null;
}

export interface VencedorPublico extends ProjetoPublicado {
  premio: PremioPublico;
}

export interface FinalistaPublico extends ProjetoPublicado {
  apresentacao_em: string;
  formato: FormatoApresentacao;
  /** Local presencial; nulo em ONLINE e HIBRIDO (o link não é divulgado). */
  local: string | null;
}

export interface TrilhaPublicada {
  codigo: string;
  titulo: string;
  vencedores: VencedorPublico[];
  finalistas: FinalistaPublico[];
}

export interface ConteudoPublicacao {
  posicoes_divulgadas: boolean;
  trilhas: TrilhaPublicada[];
}

export type CodigoPendenciaPublicacao =
  | "EDICAO_EM_RASCUNHO"
  | "HACKATHON_CANCELADO"
  | "RESULTADO_FINAL_NAO_HOMOLOGADO"
  | "FINALISTAS_NAO_SELECIONADOS"
  | "PREMIACAO_NAO_APROVADA";

export interface PendenciaPublicacao {
  codigo: CodigoPendenciaPublicacao;
  mensagem: string;
}

export interface PublicacaoAdmin {
  hackathon_id: string;
  publicado: boolean;
  publicado_em: string | null;
  publicado_por: string | null;
  pode_publicar: boolean;
  pendencias: PendenciaPublicacao[];
  total_vencedores: number;
  total_finalistas: number;
  /** Retrato oficial depois da publicação; prévia exata antes, só sem pendências. */
  conteudo: ConteudoPublicacao | null;
}

export interface ResultadosPublicos {
  hackathon_id: string;
  hackathon_nome: string;
  publicado: boolean;
  publicado_em: string | null;
  posicoes_divulgadas: boolean;
  trilhas: TrilhaPublicada[];
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;

export const publicacaoResultadosAdmin = {
  consultar: (hackathonId: string) =>
    request<PublicacaoAdmin>(`/admin/hackathons/${enc(hackathonId)}/publicacao-resultados`),
  publicar: (hackathonId: string) =>
    request<PublicacaoAdmin>(`/admin/hackathons/${enc(hackathonId)}/publicacao-resultados/publicar`, {
      method: "POST",
    }),
};

export const resultadosPublicos = {
  obter: (hackathonId: string) =>
    request<ResultadosPublicos>(`/publico/hackathons/${enc(hackathonId)}/resultados`, { auth: false }),
};

/* ───────────────────────────── Formatadores ───────────────────────────── */

/** "5000.00" -> "R$ 5.000,00"; nulo/inválido -> null. */
export function formatarValorPremio(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  return numero.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
