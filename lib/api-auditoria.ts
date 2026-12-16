import { request, type PapelUsuario } from "./api";

/**
 * Trilha de auditoria dos fluxos críticos (BE-S7-10, RNF18).
 * Contrato: `app/schemas/auditoria.py` e `app/views/auditoria.py` do backend.
 * Só leitura: não há rota para alterar ou apagar eventos. Organizador vê os
 * eventos da própria organização; DEV, os de todas.
 */

export type FluxoAuditoria =
  | "EQUIPE"
  | "PROPOSTA"
  | "AVALIACAO"
  | "RESULTADO"
  | "FASE"
  | "MENTORIA"
  | "PREMIACAO"
  | "EXPORTACAO"
  | "PAINEL"
  | "COMUNICACAO"
  | "USUARIO";

export const ROTULO_FLUXO: Record<FluxoAuditoria, string> = {
  EQUIPE: "Equipes",
  PROPOSTA: "Propostas",
  AVALIACAO: "Avaliações",
  RESULTADO: "Resultados",
  FASE: "Fases da edição",
  MENTORIA: "Mentoria",
  PREMIACAO: "Premiação",
  EXPORTACAO: "Exportações",
  PAINEL: "Painel",
  COMUNICACAO: "Comunicação",
  USUARIO: "Usuários",
};

export type ReferenciaAuditoria =
  | "EQUIPE"
  | "PROPOSTA"
  | "AVALIACAO"
  | "EDICAO"
  | "FASE_CRONOGRAMA"
  | "RESULTADO"
  | "MENTOR"
  | "PREMIO"
  | "EXPORTACAO"
  | "COMUNICADO"
  | "USUARIO";

export const ROTULO_REFERENCIA: Record<ReferenciaAuditoria, string> = {
  EQUIPE: "Equipe",
  PROPOSTA: "Proposta",
  AVALIACAO: "Avaliação",
  EDICAO: "Edição",
  FASE_CRONOGRAMA: "Fase do cronograma",
  RESULTADO: "Resultado",
  MENTOR: "Mentor",
  PREMIO: "Prêmio",
  EXPORTACAO: "Exportação",
  COMUNICADO: "Comunicado",
  USUARIO: "Usuário",
};

/** Ações conhecidas da trilha (`app/const/auditoria.py`); ação nova cai no rótulo genérico. */
export const ACOES_AUDITORIA = [
  "EQUIPE_CRIADA",
  "EQUIPE_ALTERADA",
  "COMPOSICAO_ALTERADA",
  "MEMBRO_ADICIONADO",
  "MEMBRO_ALTERADO",
  "MEMBRO_REMOVIDO",
  "INSCRICAO_CONCLUIDA",
  "EQUIPE_HOMOLOGADA",
  "HOMOLOGACAO_REVERTIDA",
  "PROPOSTA_ENVIADA",
  "PROPOSTA_REENVIADA",
  "SUBMISSAO_FINAL_ENVIADA",
  "AVALIADORES_DISTRIBUIDOS",
  "AVALIADORES_REDISTRIBUIDOS",
  "AVALIADOR_SUBSTITUIDO",
  "CONFLITO_REGISTRADO",
  "AVALIACAO_ENVIADA",
  "PESOS_ALTERADOS",
  "VISIBILIDADE_DA_NOTA_ALTERADA",
  "RESULTADO_CIENTIFICO_HOMOLOGADO",
  "RESULTADO_FINAL_HOMOLOGADO",
  "FINALISTAS_SELECIONADOS",
  "RESULTADOS_PUBLICADOS",
  "EDICAO_CRIADA",
  "EDICAO_ALTERADA",
  "STATUS_DA_EDICAO_ALTERADO",
  "INSCRICOES_REABERTAS",
  "FASE_PRORROGADA",
  "EDICAO_EXCLUIDA",
  "FASE_CRIADA",
  "FASE_ALTERADA",
  "FASE_EXCLUIDA",
  "TREINAMENTO_CONCLUIDO",
  "MENTOR_CADASTRADO",
  "MENTOR_ALTERADO",
  "MENTOR_ATIVADO",
  "MENTOR_REATIVADO",
  "MENTOR_DESATIVADO",
  "MENTOR_ATRIBUIDO",
  "MENTOR_SUBSTITUIDO",
  "MENTORIA_ENCERRADA",
  "PREMIO_CRIADO",
  "PREMIO_ATUALIZADO",
  "PREMIO_REMOVIDO",
  "PREMIO_ATRIBUIDO",
  "ATRIBUICAO_REMOVIDA",
  "PREMIACAO_APROVADA",
  "EXPORTACAO_INICIADA",
  "PAINEL_CONSULTADO",
  "COMUNICADO_CRIADO",
  "COMUNICADO_AGENDADO",
  "COMUNICADO_PUBLICADO",
  "COMUNICADO_CANCELADO",
  "COMUNICADO_DESTINATARIOS_CONSULTADOS",
  "USUARIO_CADASTRADO",
  "USUARIO_ALTERADO",
  "USUARIO_DESATIVADO",
  "USUARIO_REATIVADO",
] as const;

/** "RESULTADO_FINAL_HOMOLOGADO" → "Resultado final homologado". */
export function rotuloAcao(acao: string): string {
  const texto = acao.replace(/_/g, " ").toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export interface EventoAuditoria {
  id: string;
  ocorrido_em: string;
  fluxo: FluxoAuditoria;
  acao: string;
  /** Nulo no que não pertence a uma edição, como a conta de um mentor. */
  hackathon_id: string | null;
  /** Quem fez. Nulo quando foi a própria plataforma. */
  ator_id: string | null;
  /** Nome atual; nulo se a conta foi excluída. */
  ator_nome: string | null;
  /** Perfil no momento da ação. */
  ator_papel: PapelUsuario | null;
  referencia_tipo: string;
  referencia_id: string;
  /** Valores anteriores dos campos que mudaram. */
  antes: Record<string, unknown> | null;
  /** Valores novos, ou os dados do que foi criado. */
  depois: Record<string, unknown> | null;
}

export interface TrilhaDeAuditoria {
  total: number;
  limite: number;
  deslocamento: number;
  itens: EventoAuditoria[];
}

export interface FiltrosAuditoria {
  hackathon_id?: string;
  fluxo?: FluxoAuditoria;
  acao?: string;
  ator_id?: string;
  referencia_tipo?: ReferenciaAuditoria;
  referencia_id?: string;
  /** A partir de, inclusive (ISO; sem fuso vale como UTC no backend). */
  de?: string;
  /** Até, inclusive. */
  ate?: string;
  limite?: number;
  deslocamento?: number;
}

export const auditoriaAdmin = {
  consultar: (filtros: FiltrosAuditoria = {}) =>
    request<TrilhaDeAuditoria>("/admin/auditoria", { query: { ...filtros } }),
};
