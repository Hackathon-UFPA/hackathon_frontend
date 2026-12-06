// lib/api-avaliacao-tecnica.ts — Designação dos projetos finais ao Comitê Técnico (BE-S6-09).
//
// Contrato: docs/avaliacao-tecnica.md do backend. Rotas só do Organizador (e DEV) da edição.
// - Projeto final = proposta APROVADA na homologação do resultado científico. O id usado em
//   todas as rotas é o `submissao_id` da proposta, não o da submissão final.
// - Antes da homologação científica, listar e distribuir respondem 409.
// - A quantidade (2 ou 3) trava depois da primeira avaliação técnica (inclusive rascunho).
// - Edição FINALIZADA/CANCELADA ou resultado final homologado: tudo que altera responde 409.
// - Não existe rota que liste os avaliadores elegíveis: usamos GET /admin/usuarios
//   (papel COMITE_TECNICO) e aplicamos o mesmo filtro do back (ativo, conta ATIVA, organização).

import { request, type HackathonResponse, type StatusHackathon, type Usuario } from "./api";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

/** GET /admin/hackathons já devolve este campo; o tipo base do front ainda não o declara. */
export type EdicaoTecnica = HackathonResponse & { avaliadores_por_projeto_final?: number | null };

export type QuantidadeAvaliadores = 2 | 3;
export const QUANTIDADES: QuantidadeAvaliadores[] = [2, 3];

export interface ConfiguracaoTecnica {
  hackathon_id: string;
  avaliadores_por_projeto_final: number | null;
}

export interface DistribuicaoTecnica {
  hackathon_id: string;
  avaliadores_por_projeto_final: number;
  /** Projetos que receberam novas designações. */
  projetos_distribuidos: number;
  designacoes_criadas: number;
  /** Projetos que já tinham avaliadores suficientes. */
  projetos_ja_completos: number;
}

export interface AvaliadorDesignadoTecnico {
  /** Id do usuário avaliador. */
  id: string;
  /** Id da designação (usado na substituição excepcional). */
  designacao_id: string;
  nome: string | null;
  email: string;
  atribuido_em: string | null;
}

export interface ProjetoFinalAdmin {
  /** Id da proposta científica aprovada. */
  submissao_id: string;
  equipe_id: string;
  titulo: string | null;
  avaliadores: AvaliadorDesignadoTecnico[];
  /** A equipe já tem submissão final validada (repositório + relatório). */
  pronto_para_avaliacao: boolean;
}

export interface ConflitoTecnico {
  id: string;
  hackathon_id: string;
  equipe_id: string;
  avaliador_id: string;
  motivo: string;
  registrado_por: string;
  registrado_em: string | null;
}

export const LIMITE_MOTIVO = 2000;

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const adminEdicao = (hackathonId: string) => `/admin/hackathons/${enc(hackathonId)}/avaliacao-tecnica`;

export const avaliacaoTecnicaAdmin = {
  /** PATCH: 2, 3 ou null (limpa). O campo é obrigatório no corpo. */
  configurar: (hackathonId: string, quantidade: QuantidadeAvaliadores | null) =>
    request<ConfiguracaoTecnica>(`${adminEdicao(hackathonId)}/configuracao`, {
      method: "PATCH",
      body: { avaliadores_por_projeto_final: quantidade },
    }),

  /** Completa cada projeto até N. Falta de avaliador para qualquer projeto: 409 e nada é gravado. */
  distribuir: (hackathonId: string) =>
    request<DistribuicaoTecnica>(`${adminEdicao(hackathonId)}/distribuir`, { method: "POST" }),

  /** Projetos aprovados com os avaliadores vigentes. 409 antes da homologação científica. */
  designacoes: (hackathonId: string) => request<ProjetoFinalAdmin[]>(`${adminEdicao(hackathonId)}/designacoes`),

  /** Troca os avaliadores: exatamente N ids distintos. 409 se o projeto já tem avaliação iniciada. */
  redistribuir: (submissaoId: string, avaliadorIds: string[]) =>
    request<ProjetoFinalAdmin>(`/admin/projetos-finais/${enc(submissaoId)}/avaliadores`, {
      method: "PUT",
      body: { avaliador_ids: avaliadorIds },
    }),

  /** Só para designação vigente que perdeu a elegibilidade e não tem avaliação enviada. */
  substituir: (submissaoId: string, designacaoId: string, substitutoId: string, motivo: string) =>
    request<ProjetoFinalAdmin>(
      `/admin/projetos-finais/${enc(submissaoId)}/designacoes/${enc(designacaoId)}/substituir`,
      { method: "POST", body: { substituto_id: substitutoId, motivo: motivo.trim() } }
    ),

  conflitos: (hackathonId: string) => request<ConflitoTecnico[]>(`${adminEdicao(hackathonId)}/conflitos`),

  registrarConflito: (hackathonId: string, dados: { equipe_id: string; avaliador_id: string; motivo: string }) =>
    request<ConflitoTecnico>(`${adminEdicao(hackathonId)}/conflitos`, {
      method: "POST",
      body: { ...dados, motivo: dados.motivo.trim() },
    }),

  /** Todo o Comitê Técnico que quem pede pode gerenciar (páginas de 100). */
  async comiteTecnico(): Promise<Usuario[]> {
    const todos: Usuario[] = [];
    for (let deslocamento = 0; deslocamento < 5000; deslocamento += 100) {
      const pagina = await request<Usuario[]>("/admin/usuarios", {
        query: { papel: "COMITE_TECNICO", limite: 100, deslocamento },
      });
      todos.push(...pagina);
      if (pagina.length < 100) break;
    }
    return todos;
  },
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

const ENCERRADOS: StatusHackathon[] = ["FINALIZADO", "CANCELADO"];

/** Edição finalizada ou cancelada: o back recusa qualquer alteração (409). */
export function edicaoEncerrada(edicao: Pick<HackathonResponse, "status"> | null | undefined): boolean {
  return !!edicao?.status && ENCERRADOS.includes(edicao.status);
}

/** Mesmo filtro do back (RF47): Comitê Técnico, ativo, conta ATIVA e da organização da edição. */
export function elegiveis(usuarios: Usuario[], organizacaoId: string | null | undefined): Usuario[] {
  const org = organizacaoId ?? null;
  return usuarios
    .filter(
      (u) => u.papel === "COMITE_TECNICO" && u.ativo && u.situacao_conta === "ATIVA" && (u.organizacao_id ?? null) === org
    )
    .sort((a, b) => rotuloPessoa(a).localeCompare(rotuloPessoa(b), "pt-BR"));
}

export function rotuloPessoa(p: { nome?: string | null; email: string }): string {
  return p.nome?.trim() ? `${p.nome.trim()} (${p.email})` : p.email;
}

/** Quantos projetos cada avaliador tem na edição (a distribuição prioriza quem tem menos). */
export function cargaPorAvaliador(projetos: ProjetoFinalAdmin[]): Map<string, number> {
  const carga = new Map<string, number>();
  for (const p of projetos) for (const a of p.avaliadores) carga.set(a.id, (carga.get(a.id) ?? 0) + 1);
  return carga;
}

/** Conflitos declarados agrupados por equipe: equipe_id → ids de avaliadores impedidos. */
export function conflitosPorEquipe(conflitos: ConflitoTecnico[]): Map<string, Set<string>> {
  const mapa = new Map<string, Set<string>>();
  for (const c of conflitos) {
    const s = mapa.get(c.equipe_id) ?? new Set<string>();
    s.add(c.avaliador_id);
    mapa.set(c.equipe_id, s);
  }
  return mapa;
}

export type SituacaoDesignacao = "OK" | "INELEGIVEL" | "CONFLITO";

/**
 * Situação de um avaliador designado, até onde o front consegue ver: conta/perfil/organização
 * (lista de elegíveis) e conflito declarado. Integrante ou mentor da equipe o back também
 * barra, mas isso não aparece nas listas da gestão.
 */
export function situacaoDesignacao(
  avaliadorId: string,
  equipeId: string,
  elegiveisIds: Set<string>,
  conflitos: Map<string, Set<string>>
): SituacaoDesignacao {
  if (conflitos.get(equipeId)?.has(avaliadorId)) return "CONFLITO";
  if (!elegiveisIds.has(avaliadorId)) return "INELEGIVEL";
  return "OK";
}

/** Validação local da troca de avaliadores (o back devolve 422/409 nos mesmos casos). */
export function erroRedistribuicao(ids: string[], n: number, impedidos: Set<string> | undefined): string | null {
  const escolhidos = ids.filter(Boolean);
  if (escolhidos.length !== n) return `Escolha ${n} avaliadores.`;
  if (new Set(escolhidos).size !== escolhidos.length) return "Não repita o mesmo avaliador.";
  if (escolhidos.some((id) => impedidos?.has(id))) return "Há avaliador com conflito de interesse declarado com esta equipe.";
  return null;
}

/** Erro do motivo (o back apara as pontas e exige de 1 a 2.000 caracteres). */
export function erroMotivo(motivo: string): string | null {
  const t = motivo.trim();
  if (!t) return "Informe o motivo.";
  if (t.length > LIMITE_MOTIVO) return `O motivo pode ter até ${LIMITE_MOTIVO.toLocaleString("pt-BR")} caracteres.`;
  return null;
}

export interface ResumoProjetos {
  total: number;
  semAvaliador: number;
  incompletos: number;
  completos: number;
  prontos: number;
}

export function resumoProjetos(projetos: ProjetoFinalAdmin[], n: number | null | undefined): ResumoProjetos {
  const completos = n ? projetos.filter((p) => p.avaliadores.length >= n).length : 0;
  return {
    total: projetos.length,
    semAvaliador: projetos.filter((p) => p.avaliadores.length === 0).length,
    incompletos: n ? projetos.length - completos : 0,
    completos,
    prontos: projetos.filter((p) => p.pronto_para_avaliacao).length,
  };
}

const UUID_GLOBAL = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Troca os ids que o back põe nas mensagens (projeto, avaliador) por nomes legíveis. */
export function legivel(mensagem: string, nomes: Map<string, string>): string {
  return mensagem.replace(UUID_GLOBAL, (id) => nomes.get(id.toLowerCase()) ?? nomes.get(id) ?? id);
}