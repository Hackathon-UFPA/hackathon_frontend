// lib/api-premiacao.ts — Premiação por trilha (BE-S7-02).
//
// Rotas reais do backend (app/views/premiacao.py), todas do Organizador/DEV:
// - GET    /admin/hackathons/{id}/premiacao                    (catálogo, vencedores e estado)
// - GET    /admin/hackathons/{id}/premiacao/historico          (auditoria cronológica)
// - POST   /admin/hackathons/{id}/premios                      (cadastra prêmio na trilha)
// - PATCH  /admin/hackathons/{id}/premios/{premio_id}          (nome, descrição ou valor)
// - DELETE /admin/hackathons/{id}/premios/{premio_id}          (remove do catálogo)
// - PUT    /admin/hackathons/{id}/premios/{premio_id}/atribuicao    (atribui a um finalista)
// - DELETE /admin/hackathons/{id}/premios/{premio_id}/atribuicao    (remove a atribuição)
// - POST   /admin/hackathons/{id}/premiacao/aprovar            (aprova a decisão; bloqueia alterações)
//
// Regras do backend que a tela precisa respeitar:
// - trilhas premiáveis: IDEIAS_INOVADORAS e PRODUTOS_STARTUPS;
// - não há dois prêmios com o mesmo nome na mesma trilha e edição (409);
// - a atribuição é a um finalista (finalista_id da seleção BE-S7-01);
// - depois da aprovação, cadastro, alteração, remoção e atribuição são bloqueados (409);
// - nada da premiação é divulgado às equipes ou ao público neste card: a divulgação
//   acontece na publicação de vencedores (BE-S7-03).

import { request } from "./api";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type EstadoPremiacao = "EM_ELABORACAO" | "APROVADA";

export interface PremioCreate {
  trilha_codigo: string;
  nome: string;
  descricao?: string | null;
  /** Decimal com até 2 casas; enviado como string para não perder precisão. */
  valor?: string | null;
}

export interface PremioUpdate {
  nome?: string;
  descricao?: string | null;
  valor?: string | null;
}

export interface VencedorPremio {
  atribuicao_id: string;
  finalista_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  submissao_id: string;
  titulo: string | null;
  posicao: number;
  atribuido_por: string;
  atribuido_em: string;
}

export interface Premio {
  premio_id: string;
  hackathon_id: string;
  trilha_codigo: string;
  nome: string;
  descricao: string | null;
  /** Decimal serializado como string (ex.: "5000.00"). */
  valor: string | null;
  criado_por: string;
  criado_em: string;
  atualizado_em: string;
  vencedor: VencedorPremio | null;
}

export interface Premiacao {
  hackathon_id: string;
  estado: EstadoPremiacao;
  selecao_finalistas_concluida: boolean;
  decidido_por: string | null;
  decidido_em: string | null;
  observacao: string | null;
  total_premios: number;
  total_atribuicoes: number;
  premios: Premio[];
}

export type TipoEventoPremiacao =
  | "PREMIO_CRIADO"
  | "PREMIO_ATUALIZADO"
  | "PREMIO_REMOVIDO"
  | "PREMIO_ATRIBUIDO"
  | "ATRIBUICAO_REMOVIDA"
  | "PREMIACAO_APROVADA";

export interface EventoPremiacao {
  evento_id: string;
  tipo: TipoEventoPremiacao;
  premio_id: string | null;
  usuario_id: string;
  ocorrido_em: string;
  dados: Record<string, unknown>;
}

export interface HistoricoPremiacao {
  hackathon_id: string;
  eventos: EventoPremiacao[];
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const base = (hackathonId: string) => `/admin/hackathons/${enc(hackathonId)}`;

export const premiacaoAdmin = {
  consultar: (hackathonId: string) => request<Premiacao>(`${base(hackathonId)}/premiacao`),
  historico: (hackathonId: string) =>
    request<HistoricoPremiacao>(`${base(hackathonId)}/premiacao/historico`),
  criarPremio: (hackathonId: string, dados: PremioCreate) =>
    request<Premio>(`${base(hackathonId)}/premios`, { method: "POST", body: dados }),
  atualizarPremio: (hackathonId: string, premioId: string, dados: PremioUpdate) =>
    request<Premio>(`${base(hackathonId)}/premios/${enc(premioId)}`, { method: "PATCH", body: dados }),
  removerPremio: (hackathonId: string, premioId: string) =>
    request<void>(`${base(hackathonId)}/premios/${enc(premioId)}`, { method: "DELETE" }),
  atribuir: (hackathonId: string, premioId: string, finalistaId: string) =>
    request<Premio>(`${base(hackathonId)}/premios/${enc(premioId)}/atribuicao`, {
      method: "PUT",
      body: { finalista_id: finalistaId },
    }),
  removerAtribuicao: (hackathonId: string, premioId: string) =>
    request<void>(`${base(hackathonId)}/premios/${enc(premioId)}/atribuicao`, { method: "DELETE" }),
  aprovar: (hackathonId: string, observacao?: string | null) =>
    request<Premiacao>(`${base(hackathonId)}/premiacao/aprovar`, {
      method: "POST",
      body: { observacao: observacao?.trim() ? observacao.trim() : null },
    }),
};

/* ───────────────────────────── Rótulos e validações ───────────────────────────── */

export const ROTULO_ESTADO_PREMIACAO: Record<EstadoPremiacao, string> = {
  EM_ELABORACAO: "Em elaboração",
  APROVADA: "Aprovada",
};

export const ROTULO_EVENTO_PREMIACAO: Record<TipoEventoPremiacao, string> = {
  PREMIO_CRIADO: "Prêmio criado",
  PREMIO_ATUALIZADO: "Prêmio atualizado",
  PREMIO_REMOVIDO: "Prêmio removido",
  PREMIO_ATRIBUIDO: "Prêmio atribuído",
  ATRIBUICAO_REMOVIDA: "Atribuição removida",
  PREMIACAO_APROVADA: "Premiação aprovada",
};

/** Trilhas premiáveis do backend, com o título usado na seleção de finalistas. */
export const TRILHAS_COM_PREMIO: { codigo: string; titulo: string }[] = [
  { codigo: "IDEIAS_INOVADORAS", titulo: "Ideias Inovadoras" },
  { codigo: "PRODUTOS_STARTUPS", titulo: "Produtos e Startups" },
];

export function tituloTrilhaPremiavel(codigo: string, titulosConhecidos?: Map<string, string>): string {
  return titulosConhecidos?.get(codigo) ?? TRILHAS_COM_PREMIO.find((t) => t.codigo === codigo)?.titulo ?? codigo;
}

/** "5000.00" -> "R$ 5.000,00"; nulo/inválido -> null. Usado também na publicação de vencedores. */
export function formatarValorPremio(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  return numero.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Valor digitado ("5.000,00", "5000.00" ou "5000") -> string decimal para a API,
 * ou null se vazio. Devolve "invalido" quando não é um número >= 0 com até 2 casas.
 */
export function valorParaApi(texto: string): string | null | "invalido" {
  const limpo = texto.trim().replace(/\s/g, "");
  if (!limpo) return null;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) return "invalido";
  return Number(normalizado).toFixed(2);
}
