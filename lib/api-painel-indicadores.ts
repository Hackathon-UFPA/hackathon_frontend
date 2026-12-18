// lib/api-painel-indicadores.ts — Painel de indicadores do organizador (BE-S7-04, RF58/RF59).
// Contrato: app/schemas/painel_admin.py, app/views/painel_admin.py e
// docs/painel-administrativo.md do backend. Rotas somente de leitura, sob
// /admin/hackathons/{hackathon_id}/painel: Organizador da organização dona da
// edição (e DEV); edição de outra organização responde 403 e filtro inválido,
// 422. O painel não devolve e-mails, integrantes, notas nem pareceres — só
// contagens e a identificação de equipes, propostas e avaliadores.
// O núcleo HTTP continua em ./api (`request`).

import {
  request,
  type FaseRubrica,
  type PapelUsuario,
  type SituacaoEquipe,
  type StatusHackathon,
  type StatusProposta,
} from "./api";
import type { CategoriaEquipe } from "./api-participante";

/* ───────────────────────────── Valores calculados no painel ───────────────────────────── */
// Espelham as classes de app/schemas/painel_admin.py: são calculados na
// consulta e não existem como enum do banco.

export type PropostaDaEquipe = "SEM_PROPOSTA" | "RASCUNHO" | "ENVIADA";

export type ResultadoDaProposta = "APROVADA" | "REPROVADA" | "SEM_RESULTADO";

export type AndamentoAvaliacao = "SEM_AVALIADORES" | "EM_ANDAMENTO" | "CONCLUIDA";

export type SituacaoAvaliacaoPainel = "PENDENTE" | "RASCUNHO" | "ENVIADA";

/* ───────────────────────────── Rótulos ───────────────────────────── */

// Rótulo da situação da equipe: definido em lib/api-comunicados.ts (dono do
// segmento por situação) e reaproveitado aqui, sem duplicar o mapa.
export { ROTULO_SITUACAO_EQUIPE } from "./api-comunicados";

export const ROTULO_PROPOSTA_DA_EQUIPE: Record<PropostaDaEquipe, string> = {
  SEM_PROPOSTA: "Sem proposta",
  RASCUNHO: "Rascunho",
  ENVIADA: "Enviada",
};

export const ROTULO_RESULTADO_PROPOSTA: Record<ResultadoDaProposta, string> = {
  APROVADA: "Aprovada",
  REPROVADA: "Reprovada",
  SEM_RESULTADO: "Sem resultado",
};

// ROTULO_ANDAMENTO (lib/api-exportacoes.ts) cobre só EM_ANDAMENTO/CONCLUIDA
// como filtro de exportação; o painel precisa também de SEM_AVALIADORES.
export const ROTULO_ANDAMENTO_AVALIACAO: Record<AndamentoAvaliacao, string> = {
  SEM_AVALIADORES: "Sem avaliadores",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
};

export const ROTULO_SITUACAO_AVALIACAO_PAINEL: Record<SituacaoAvaliacaoPainel, string> = {
  PENDENTE: "Pendente",
  RASCUNHO: "Rascunho",
  ENVIADA: "Enviada",
};

export const ROTULO_STATUS_PROPOSTA: Record<StatusProposta, string> = {
  RASCUNHO: "Rascunho",
  ENVIADA: "Enviada",
};

/** Ordem de exibição das situações da equipe (a do ciclo de vida). */
export const SITUACOES_EQUIPE: SituacaoEquipe[] = [
  "EM_FORMACAO",
  "AGUARDANDO_HOMOLOGACAO",
  "HOMOLOGADA",
  "NAO_HOMOLOGADA",
];

export const CATEGORIAS_EQUIPE: CategoriaEquipe[] = ["ESTUDANTES", "PROFISSIONAIS", "MISTA"];

/**
 * Perfis que o backend inclui em `equipe_interna` (organização dona da
 * edição; Participante e DEV ficam fora). Chave ausente vale 0.
 */
export const PAPEIS_EQUIPE_INTERNA: PapelUsuario[] = [
  "ORGANIZADOR",
  "COMITE_CIENTIFICO",
  "COMITE_TECNICO",
  "MENTOR",
];

/* ───────────────────────────── Resumo (GET /painel) ───────────────────────────── */

export interface EdicaoNoPainel {
  id: string;
  nome: string | null;
  status: StatusHackathon | null;
}

export interface ContasDoPerfil {
  ativas: number;
  desativadas: number;
}

export interface UsuariosNoPainel {
  /** Pessoas que integram alguma equipe da edição. */
  participantes: number;
  /** Participantes cuja conta aguarda a aprovação do comprovante (RN25). */
  participantes_com_conta_pendente: number;
  /** Contas da organização por perfil, sem Participante nem DEV; chave ausente vale 0. */
  equipe_interna: Partial<Record<PapelUsuario, ContasDoPerfil>>;
}

export interface EquipesNoPainel {
  total: number;
  /** Todos os valores do enum vêm, com zero quando não há equipe. */
  por_situacao: Record<SituacaoEquipe, number>;
  por_categoria: Record<CategoriaEquipe, number>;
}

export interface ContagemDePropostas {
  rascunhos: number;
  enviadas: number;
  total: number;
}

export interface TemaNoPainel extends ContagemDePropostas {
  tema_id: string;
  titulo: string;
  ativo: boolean;
}

export interface PropostasNoPainel extends ContagemDePropostas {
  /** Todos os temas da edição, mesmo sem proposta, do mais ao menos escolhido. */
  por_tema: TemaNoPainel[];
  sem_tema: ContagemDePropostas;
}

export interface AvaliacoesDaFase {
  /** Avaliadores designados, uma linha por avaliador. */
  designacoes: number;
  /** Designações sem avaliação iniciada. */
  pendentes: number;
  rascunhos: number;
  enviadas: number;
}

export interface AvaliacoesNoPainel {
  /** Fase PROPOSTA, Comitê Científico. */
  cientifica: AvaliacoesDaFase;
  /** Fase PROJETO_FINAL, Comitê Técnico; só as designações vigentes. */
  tecnica: AvaliacoesDaFase;
}

export interface SubmissoesFinaisNoPainel {
  /** Equipes com ao menos uma versão da submissão final. */
  enviadas: number;
  /** Submissões cuja versão já foi fixada para a avaliação técnica. */
  fixadas_para_avaliacao: number;
}

export interface ResultadoCientificoNoPainel {
  homologado_em: string;
  total_propostas: number;
  total_aprovadas: number;
}

export interface ResultadoFinalNoPainel {
  homologado_em: string;
  total_projetos: number;
  total_classificados: number;
  total_nao_aprovados: number;
}

export interface ResultadosNoPainel {
  /** Nulo enquanto o resultado das propostas não foi homologado. */
  cientifico: ResultadoCientificoNoPainel | null;
  /** Nulo enquanto o resultado final não foi homologado. */
  final: ResultadoFinalNoPainel | null;
  /** Finalistas selecionados para a apresentação. */
  finalistas: number;
}

export interface PendenciasNoPainel {
  comprovantes_pendentes: number;
  equipes_aguardando_homologacao: number;
  propostas_sem_avaliadores: number;
  /** Designações da fase PROPOSTA sem avaliação enviada (pendentes + rascunhos). */
  avaliacoes_cientificas_nao_enviadas: number;
  /** Designações da fase PROJETO_FINAL sem avaliação enviada (pendentes + rascunhos). */
  avaliacoes_tecnicas_nao_enviadas: number;
  /** Propostas aprovadas cuja equipe ainda não enviou a submissão final. */
  projetos_finais_sem_submissao: number;
  solicitacoes_dados_abertas: number;
}

export interface PainelAdminResponse {
  edicao: EdicaoNoPainel;
  /** Início da leitura, em UTC. */
  gerado_em: string;
  usuarios: UsuariosNoPainel;
  equipes: EquipesNoPainel;
  propostas: PropostasNoPainel;
  avaliacoes: AvaliacoesNoPainel;
  submissoes_finais: SubmissoesFinaisNoPainel;
  resultados: ResultadosNoPainel;
  pendencias: PendenciasNoPainel;
}

/* ───────────────────────────── Listas filtráveis ───────────────────────────── */

export interface PaginaDoPainel<T> {
  /** Registros que atendem aos filtros, antes da paginação. */
  total: number;
  limite: number;
  deslocamento: number;
  itens: T[];
}

export interface EquipeNaLista {
  equipe_id: string;
  nome: string | null;
  categoria: CategoriaEquipe;
  situacao: SituacaoEquipe;
  integrantes: number;
  proposta: PropostaDaEquipe;
  tema_id: string | null;
  tema_titulo: string | null;
  inscricao_concluida_em: string | null;
  homologada_em: string | null;
  criado_em: string | null;
}

export interface PropostaNaLista {
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  status: StatusProposta;
  tema_id: string | null;
  tema_titulo: string | null;
  enviado_em: string | null;
  atualizado_em: string | null;
  avaliadores_designados: number;
  avaliacoes_enviadas: number;
  /** Nulo na proposta sem avaliador que ainda é rascunho. */
  avaliacao: AndamentoAvaliacao | null;
  /** Só a decisão homologada; a nota e os pareceres não saem aqui. */
  resultado: ResultadoDaProposta;
}

export interface AvaliacaoNaLista {
  fase: FaseRubrica;
  designacao_id: string;
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  avaliador_id: string;
  avaliador_nome: string | null;
  situacao: SituacaoAvaliacaoPainel;
  atribuido_em: string | null;
  /** Última alteração da avaliação, se iniciada. */
  atualizado_em: string | null;
}

/** Filtros combináveis (E lógico); `busca` tem no máximo 100 caracteres. */
export interface FiltroEquipesPainel {
  situacao?: SituacaoEquipe;
  categoria?: CategoriaEquipe;
  proposta?: PropostaDaEquipe;
  tema_id?: string;
  busca?: string;
  /** 1 a 100 (padrão 50). */
  limite?: number;
  deslocamento?: number;
}

export interface FiltroPropostasPainel {
  status?: StatusProposta;
  tema_id?: string;
  resultado?: ResultadoDaProposta;
  avaliacao?: AndamentoAvaliacao;
  busca?: string;
  /** 1 a 100 (padrão 50). */
  limite?: number;
  deslocamento?: number;
}

export interface FiltroAvaliacoesPainel {
  fase?: FaseRubrica;
  situacao?: SituacaoAvaliacaoPainel;
  avaliador_id?: string;
  /** 1 a 100 (padrão 50). */
  limite?: number;
  deslocamento?: number;
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const base = (hackathonId: string) =>
  `/admin/hackathons/${encodeURIComponent(hackathonId)}/painel`;

export const painelAdmin = {
  /** Indicadores da edição, consultados no banco a cada chamada (sem cache). */
  indicadores: (hackathonId: string) => request<PainelAdminResponse>(base(hackathonId)),

  /** Equipes em ordem alfabética; `total` conta as que atendem aos filtros. */
  equipes: (hackathonId: string, filtro: FiltroEquipesPainel = {}) =>
    request<PaginaDoPainel<EquipeNaLista>>(`${base(hackathonId)}/equipes`, {
      query: { ...filtro },
    }),

  /** Propostas em ordem alfabética da equipe, com andamento e decisão homologada. */
  propostas: (hackathonId: string, filtro: FiltroPropostasPainel = {}) =>
    request<PaginaDoPainel<PropostaNaLista>>(`${base(hackathonId)}/propostas`, {
      query: { ...filtro },
    }),

  /** Uma linha por avaliador designado, nas duas fases (fase, equipe, avaliador). */
  avaliacoes: (hackathonId: string, filtro: FiltroAvaliacoesPainel = {}) =>
    request<PaginaDoPainel<AvaliacaoNaLista>>(`${base(hackathonId)}/avaliacoes`, {
      query: { ...filtro },
    }),
};
