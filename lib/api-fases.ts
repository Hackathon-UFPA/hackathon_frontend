import { request, type StatusHackathon } from "./api";
import { ROTULO_SITUACAO_FASE } from "./api-conteudo";

/**
 * Fases do edital (BE-S7-05, RF59).
 * Contrato: `app/schemas/fase.py`, `app/views/fases.py`, `app/const/fases.py`
 * e `docs/fases-do-edital.md` do backend.
 * Rotas em `/admin/hackathons/{id}/fases` (Organizador da organização dona da
 * edição e DEV; edição de outra organização responde 403).
 * O status da edição só muda pelas transições: o `PATCH` da edição não muda
 * mais `status` nem o fim de uma fase que já começou (409 apontando para cá).
 * As regras de transição são provisórias (validação do Squad 1).
 */

/** Fases com prazo próprio no edital (`app/const/enums.py`). */
export type FaseDoEdital = "INSCRICOES" | "HOMOLOGACAO" | "PROPOSTAS";

export const ROTULO_FASE_EDITAL: Record<FaseDoEdital, string> = {
  INSCRICOES: "Inscrições",
  HOMOLOGACAO: "Homologação das equipes",
  PROPOSTAS: "Envio de propostas",
};

/** Situação calculada pelas datas na consulta (`app/schemas/fase.py`). */
export type SituacaoDaFase = "SEM_PRAZO" | "NAO_INICIADA" | "EM_ANDAMENTO" | "ENCERRADA";

export const ROTULO_SITUACAO_DA_FASE: Record<SituacaoDaFase, string> = {
  ...ROTULO_SITUACAO_FASE,
  SEM_PRAZO: "Sem prazo",
};

export const COR_SITUACAO_DA_FASE: Record<SituacaoDaFase, string> = {
  SEM_PRAZO: "bg-gray-100 text-gray-600",
  NAO_INICIADA: "bg-sky-100 text-sky-800",
  EM_ANDAMENTO: "bg-emerald-100 text-emerald-800",
  ENCERRADA: "bg-gray-200 text-gray-700",
};

/** Tipo de cada registro do histórico (`app/const/enums.py`). */
export type TipoMudancaDeFase = "TRANSICAO" | "REABERTURA" | "PRORROGACAO";

export const ROTULO_TIPO_MUDANCA: Record<TipoMudancaDeFase, string> = {
  TRANSICAO: "Mudança de status",
  REABERTURA: "Reabertura das inscrições",
  PRORROGACAO: "Prorrogação",
};

/** Justificativa: 10 a 1.000 caracteres, sem espaços nas pontas (`app/const/fases.py`). */
export const JUSTIFICATIVA_MIN = 10;
export const JUSTIFICATIVA_MAX = 1000;

export interface FaseNoEdital {
  fase: FaseDoEdital;
  /** UTC sem fuso; nulo quando a data não foi definida. */
  inicio: string | null;
  fim: string | null;
  situacao: SituacaoDaFase;
  /** Verdadeiro quando a rota de prorrogação aceita esta fase agora. */
  prorrogavel: boolean;
}

export interface TransicaoPermitida {
  status_destino: StatusHackathon;
  tipo: TipoMudancaDeFase;
  exige_justificativa: boolean;
  exige_novo_fim_inscricoes: boolean;
}

export interface FasesDaEdicao {
  hackathon_id: string;
  /** Nulo em edições antigas sem status gravado. */
  status: StatusHackathon | null;
  /** Depois dele, as datas do edital e a reabertura das inscrições ficam travadas. */
  resultado_cientifico_homologado: boolean;
  fases: FaseNoEdital[];
  /** Mudanças de status aceitas agora, na rota de transições. */
  transicoes: TransicaoPermitida[];
}

export interface MudancaDeFase {
  id: string;
  tipo: TipoMudancaDeFase;
  usuario_id: string;
  usuario_nome: string | null;
  status_anterior: StatusHackathon;
  status_novo: StatusHackathon;
  fase: FaseDoEdital | null;
  fim_anterior: string | null;
  fim_novo: string | null;
  justificativa: string | null;
  /** UTC do servidor. */
  criada_em: string;
}

export interface HistoricoDeFases {
  total: number;
  limite: number;
  deslocamento: number;
  itens: MudancaDeFase[];
}

export interface TransicaoCreate {
  status_destino: StatusHackathon;
  /** Obrigatória na reabertura das inscrições; opcional nas demais. */
  justificativa?: string;
  /** Só na reabertura: novo fim das inscrições, no futuro, com fuso (ISO). */
  novo_fim_inscricoes?: string;
}

export interface ProrrogacaoCreate {
  /** Novo fim da fase, depois do atual e no futuro, com fuso (ISO). */
  novo_fim: string;
  justificativa: string;
}

/** Fluxo de status, um passo por vez (`app/const/fases.py`). */
export const ORDEM_STATUS: StatusHackathon[] = [
  "RASCUNHO",
  "INSCRICOES",
  "INSCRICOES_ENCERRADAS",
  "ATIVO",
  "EM_AVALIACAO",
  "FINALIZADO",
];

export const STATUS_FINAIS: StatusHackathon[] = ["FINALIZADO", "CANCELADO"];

/** Em que status cada fase aceita prorrogação (`app/const/fases.py`). */
const STATUS_QUE_ACEITAM_PRORROGACAO: Record<FaseDoEdital, StatusHackathon[]> = {
  INSCRICOES: ["INSCRICOES"],
  HOMOLOGACAO: ["INSCRICOES", "INSCRICOES_ENCERRADAS"],
  PROPOSTAS: ["INSCRICOES", "INSCRICOES_ENCERRADAS", "ATIVO"],
};

/**
 * Por que a fase não aceita prorrogação agora, para a tela explicar em vez de
 * só esconder o botão. Devolve `null` quando a prorrogação é aceita
 * (`prorrogavel` do backend é a autoridade; isto só traduz o motivo).
 */
export function motivoNaoProrrogavel(fase: FaseNoEdital, dados: FasesDaEdicao): string | null {
  if (fase.prorrogavel) return null;
  if (dados.status !== null && STATUS_FINAIS.includes(dados.status)) {
    return "A edição está terminada: nenhuma fase aceita prorrogação.";
  }
  if (dados.resultado_cientifico_homologado) {
    return "O resultado científico já foi homologado: as datas do edital ficam travadas.";
  }
  if (fase.fim === null) {
    return "A fase não tem prazo de fim definido. Defina o prazo na edição da edição; a prorrogação só estende um fim que já existe.";
  }
  if (dados.status === null) {
    return "A edição está sem status. Defina o status inicial editando a edição para liberar as fases.";
  }
  if (fase.fase === "INSCRICOES" && dados.status === "INSCRICOES_ENCERRADAS") {
    return "As inscrições já encerraram: para voltar a aceitar inscrições, use a reabertura nas mudanças de status.";
  }
  const aceitos = STATUS_QUE_ACEITAM_PRORROGACAO[fase.fase];
  return `Esta fase só aceita prorrogação com a edição em ${aceitos
    .map((s) => s.toLowerCase().replace(/_/g, " "))
    .join(" ou ")}.`;
}

/** Justificativa válida no formato do backend: 10 a 1.000 caracteres após o trim. */
export function justificativaValida(texto: string): boolean {
  const limpo = texto.trim();
  return limpo.length >= JUSTIFICATIVA_MIN && limpo.length <= JUSTIFICATIVA_MAX;
}

const base = (hackathonId: string) => `/admin/hackathons/${hackathonId}/fases`;

export const fasesAdmin = {
  /** Status, situação de cada fase e mudanças de status permitidas agora. */
  consultar: (hackathonId: string) => request<FasesDaEdicao>(base(hackathonId)),

  /** Transições, reaberturas e prorrogações, da mais recente para a mais antiga. */
  historico: (
    hackathonId: string,
    { limite = 20, deslocamento = 0 }: { limite?: number; deslocamento?: number } = {},
  ) =>
    request<HistoricoDeFases>(`${base(hackathonId)}/historico`, {
      query: { limite, deslocamento },
    }),

  /**
   * Muda o status da edição ou reabre as inscrições. Responde a situação
   * atualizada das fases. 409 fora do fluxo; 422 sem justificativa ou com
   * novo prazo inválido na reabertura.
   */
  transicionar: (hackathonId: string, dados: TransicaoCreate) =>
    request<FasesDaEdicao>(`${base(hackathonId)}/transicoes`, { method: "POST", body: dados }),

  /**
   * Estende o fim de uma fase, com justificativa obrigatória. Responde a
   * situação atualizada das fases. 409 quando a fase não aceita prorrogação
   * agora; 422 quando o novo fim não estende, está no passado ou sem fuso.
   */
  prorrogar: (hackathonId: string, fase: FaseDoEdital, dados: ProrrogacaoCreate) =>
    request<FasesDaEdicao>(`${base(hackathonId)}/${fase}/prorrogacoes`, {
      method: "POST",
      body: dados,
    }),
};
