// lib/api-nota-final.ts — Pesos, ranking por trilha e visibilidade da nota final (BE-S6-11).
//
// Contrato: docs/nota-final.md do backend.
// - Pesos por comitê em porcentagem (0 a 100, até 2 casas), somando exatamente 100. Sem padrão.
//   Só mudam ANTES da abertura da avaliação: com qualquer avaliação criada (científica ou
//   técnica, inclusive rascunho), com o resultado homologado ou com a edição FINALIZADA/
//   CANCELADA, mudar responde 409 (`travados = true`). Reenviar os mesmos valores responde 200.
// - Ranking: só para o Organizador. Posições ficam nulas enquanto houver pendência.
// - Liberar a nota para as equipes exige pesos e nenhuma pendência (409). Ocultar vale sempre.
// - Equipe: GET /equipes/{id}/nota-final responde 200 com `visivel = false` até a liberação.
// Decimais chegam como string ("7.80").

import { request } from "./api";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export interface PesosNotaFinal {
  hackathon_id: string;
  peso_comite_cientifico: string | null;
  peso_comite_tecnico: string | null;
  /** Depois da abertura da avaliação: os pesos não mudam mais. */
  travados: boolean;
}

export type CodigoPendencia =
  | "PESOS_NAO_CONFIGURADOS"
  | "RESULTADO_NAO_HOMOLOGADO"
  | "AVALIACAO_TECNICA_PENDENTE"
  | "CLASSIFICACAO_TECNICA_PENDENTE";

export interface PendenciaNotaFinal {
  codigo: CodigoPendencia;
  mensagem: string;
  submissao_id: string | null;
}

export interface ComposicaoNotaFinal {
  nota_cientifica: string;
  peso_cientifico: string;
  /** Null enquanto houver avaliação técnica pendente. */
  nota_tecnica: string | null;
  peso_tecnico: string;
  avaliacoes_tecnicas: number;
  /** Null enquanto a avaliação ou a classificação técnica estiver pendente. */
  nota_final: string | null;
}

export interface ProjetoRanking {
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  tema_id: string | null;
  tema_titulo: string | null;
  /** Null enquanto a edição tiver pendências. */
  posicao: number | null;
  composicao: ComposicaoNotaFinal;
}

export interface TrilhaRanking {
  codigo: string;
  titulo: string;
  projetos: ProjetoRanking[];
}

export interface Ranking {
  hackathon_id: string;
  peso_comite_cientifico: string | null;
  peso_comite_tecnico: string | null;
  homologado: boolean;
  pode_liberar_para_equipes: boolean;
  visivel_para_equipes: boolean;
  pendencias: PendenciaNotaFinal[];
  trilhas: TrilhaRanking[];
  projetos_pendentes: ProjetoRanking[];
  projetos_nao_aprovados: ProjetoRanking[];
}

export interface NotaFinalEquipe {
  equipe_id: string;
  hackathon_id: string;
  visivel: boolean;
  submissao_id: string | null;
  titulo: string | null;
  composicao: ComposicaoNotaFinal | null;
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const admin = (hackathonId: string) => `/admin/hackathons/${enc(hackathonId)}`;

export const notaFinalAdmin = {
  pesos: (hackathonId: string) => request<PesosNotaFinal>(`${admin(hackathonId)}/nota-final/pesos`),
  /** Valores em string com ponto decimal ("40", "60.5"), como o back espera. */
  definirPesos: (hackathonId: string, cientifico: string, tecnico: string) =>
    request<PesosNotaFinal>(`${admin(hackathonId)}/nota-final/pesos`, {
      method: "PUT",
      body: { peso_comite_cientifico: cientifico, peso_comite_tecnico: tecnico },
    }),
  ranking: (hackathonId: string) => request<Ranking>(`${admin(hackathonId)}/ranking`),
  visibilidade: (hackathonId: string, visivel: boolean) =>
    request<{ hackathon_id: string; visivel_para_equipes: boolean }>(`${admin(hackathonId)}/nota-final/visibilidade`, {
      method: "PUT",
      body: { visivel_para_equipes: visivel },
    }),
};

export const notaFinalEquipe = {
  obter: (equipeId: string) => request<NotaFinalEquipe>(`/equipes/${enc(equipeId)}/nota-final`),
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

/** "40,5" → "40.5"; null se não for número com até 2 casas. */
export function normalizarPeso(valor: string): string | null {
  const v = valor.trim().replace(",", ".");
  return /^\d{1,3}(\.\d{1,2})?$/.test(v) ? v : null;
}

/** Centésimos inteiros, para somar sem erro de ponto flutuante. */
const centesimos = (v: string) => Math.round(Number(v) * 100);

/** Mesmas regras do back: 0 a 100, até 2 casas, soma exatamente 100. Null = válido. */
export function erroPesos(cientifico: string, tecnico: string): string | null {
  const c = normalizarPeso(cientifico);
  const t = normalizarPeso(tecnico);
  if (!c || !t) return "Use números de 0 a 100, com até 2 casas decimais.";
  if (centesimos(c) > 10000 || centesimos(t) > 10000) return "Cada peso vai de 0 a 100.";
  if (centesimos(c) + centesimos(t) !== 10000) return "Os dois pesos precisam somar exatamente 100.";
  return null;
}

/** Ao digitar um peso, o outro vira o complemento (100 − valor), se o valor for válido. */
export function complemento(valor: string): string | null {
  const v = normalizarPeso(valor);
  if (!v || centesimos(v) > 10000) return null;
  const resto = 10000 - centesimos(v);
  return (resto / 100).toString().replace(".", ",");
}

/** "40.00" → "40". Mantém casas quando existem ("33.50" → "33,5"). */
export function pesoParaCampo(valor: string | null | undefined): string {
  return valor == null ? "" : String(Number(valor)).replace(".", ",");
}

export const ROTULO_PENDENCIA: Record<CodigoPendencia, string> = {
  PESOS_NAO_CONFIGURADOS: "Pesos da nota final não configurados",
  RESULTADO_NAO_HOMOLOGADO: "Resultado científico ainda não homologado",
  AVALIACAO_TECNICA_PENDENTE: "Avaliação técnica pendente",
  CLASSIFICACAO_TECNICA_PENDENTE: "Classificação técnica sem maioria entre os avaliadores",
};

/** Agrupa as pendências por código, na ordem do fluxo da edição. */
export function agruparPendencias(pendencias: PendenciaNotaFinal[]): { codigo: CodigoPendencia; itens: PendenciaNotaFinal[] }[] {
  const ordem: CodigoPendencia[] = [
    "PESOS_NAO_CONFIGURADOS",
    "RESULTADO_NAO_HOMOLOGADO",
    "AVALIACAO_TECNICA_PENDENTE",
    "CLASSIFICACAO_TECNICA_PENDENTE",
  ];
  return ordem
    .map((codigo) => ({ codigo, itens: pendencias.filter((p) => p.codigo === codigo) }))
    .filter((g) => g.itens.length > 0);
}

/** Projeto por submissao_id, em qualquer lista do ranking (para dar nome às pendências). */
export function projetosPorId(r: Ranking): Map<string, ProjetoRanking> {
  const todos = [...r.trilhas.flatMap((t) => t.projetos), ...r.projetos_pendentes, ...r.projetos_nao_aprovados];
  return new Map(todos.map((p) => [p.submissao_id, p]));
}

/** Por que ainda não dá para liberar (null = pode). */
export function motivoParaNaoLiberar(r: Pick<Ranking, "pode_liberar_para_equipes" | "pendencias">): string | null {
  if (r.pode_liberar_para_equipes) return null;
  const n = r.pendencias.length;
  return `Resolva ${n === 1 ? "a pendência" : `as ${n} pendências`} abaixo para liberar a nota às equipes.`;
}

/** Mensagem do 409 de liberação, sem a menção à rota da API. */
export function mensagemLiberacao(mensagem: string): string {
  return mensagem.replace(/:\s*consulte GET .*$/i, ".");
}

/** Nota com 2 casas fixas ("7.8" → "7,80"); "—" quando não há nota. */
export function formatarNota(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v);
}
