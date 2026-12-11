// lib/api-finalistas.ts — Seleção de finalistas e agenda das apresentações (BE-S7-01).
//
// Rotas reais do backend (app/views/finalistas.py):
// - GET  /admin/hackathons/{id}/finalistas   (Organizador/DEV: seleção gravada ou vazia)
// - POST /admin/hackathons/{id}/finalistas   (Organizador/DEV: seleciona e avisa as equipes)
// - GET  /equipes/{id}/finalista             (integrantes da equipe/DEV)
//
// Regras do backend que a tela precisa respeitar:
// - exige o resultado final homologado; edição cancelada responde 409;
// - a seleção é única e definitiva: não existe rota para editar ou desfazer;
// - cada trilha classificada precisa ter uma configuração, e os finalistas são exatamente
//   as N primeiras posições do ranking oficial da trilha (N = quantidade);
// - cada finalista precisa de data/hora futura (com fuso), local ou link e formato;
// - ONLINE e HÍBRIDO exigem link https (até 2048 caracteres, sem espaços, sem usuário/senha);
// - repetir exatamente o mesmo pedido devolve a seleção existente; outro conteúdo dá 409.

import { request } from "./api";
import type { ProjetoResultadoFinal } from "./api-resultado-final";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type FormatoApresentacao = "PRESENCIAL" | "ONLINE" | "HIBRIDO";

export interface ApresentacaoFinalistaCreate {
  submissao_id: string;
  /** ISO com fuso (ex.: "2026-12-20T17:00:00.000Z"). */
  apresentacao_em: string;
  local_ou_link: string;
  formato: FormatoApresentacao;
}

export interface TrilhaFinalistasCreate {
  codigo: string;
  quantidade: number;
  apresentacoes: ApresentacaoFinalistaCreate[];
}

export interface SelecaoFinalistasCreate {
  trilhas: TrilhaFinalistasCreate[];
}

export interface Finalista {
  finalista_id: string;
  resultado_final_id: string;
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  trilha_codigo: string;
  posicao: number;
  estado: "SELECIONADO";
  apresentacao_em: string;
  local_ou_link: string;
  formato: FormatoApresentacao;
}

export interface TrilhaFinalistas {
  codigo: string;
  titulo: string;
  quantidade: number;
  finalistas: Finalista[];
}

export interface SelecaoFinalistas {
  hackathon_id: string;
  homologacao_id: string | null;
  /** Null enquanto a seleção não foi feita. */
  selecao_id: string | null;
  estado: "CONCLUIDA" | null;
  decidido_por: string | null;
  decidido_em: string | null;
  total_notificacoes: number | null;
  trilhas: TrilhaFinalistas[];
}

export interface FinalistaEquipe {
  equipe_id: string;
  hackathon_id: string;
  selecao_concluida: boolean;
  selecionada: boolean;
  finalista_id: string | null;
  submissao_id: string | null;
  titulo: string | null;
  trilha_codigo: string | null;
  trilha_titulo: string | null;
  /** Só quando o Organizador autorizou divulgar posições no resultado final. */
  posicao: number | null;
  apresentacao_em: string | null;
  local_ou_link: string | null;
  formato: FormatoApresentacao | null;
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;

export const finalistasAdmin = {
  consultar: (hackathonId: string) =>
    request<SelecaoFinalistas>(`/admin/hackathons/${enc(hackathonId)}/finalistas`),
  selecionar: (hackathonId: string, dados: SelecaoFinalistasCreate) =>
    request<SelecaoFinalistas>(`/admin/hackathons/${enc(hackathonId)}/finalistas`, {
      method: "POST",
      body: dados,
    }),
};

export const finalistaEquipe = {
  obter: (equipeId: string) => request<FinalistaEquipe>(`/equipes/${enc(equipeId)}/finalista`),
};

/* ───────────────────────────── Regras puras ───────────────────────────── */

export const ROTULO_FORMATO_APRESENTACAO: Record<FormatoApresentacao, string> = {
  PRESENCIAL: "Presencial",
  ONLINE: "Online",
  HIBRIDO: "Híbrido",
};

export const FORMATOS_APRESENTACAO: FormatoApresentacao[] = ["PRESENCIAL", "ONLINE", "HIBRIDO"];

export interface TrilhaClassificada {
  codigo: string;
  titulo: string;
  /** Classificados da trilha em ordem de posição (1, 2, 3...). */
  projetos: ProjetoResultadoFinal[];
}

/** Trilhas do resultado final homologado, cada uma com os classificados em ordem de posição. */
export function trilhasClassificadas(projetos: ProjetoResultadoFinal[]): TrilhaClassificada[] {
  const trilhas: TrilhaClassificada[] = [];
  const porCodigo = new Map<string, TrilhaClassificada>();
  for (const p of projetos) {
    if (p.situacao !== "CLASSIFICADO" || !p.trilha_codigo) continue;
    let trilha = porCodigo.get(p.trilha_codigo);
    if (!trilha) {
      trilha = { codigo: p.trilha_codigo, titulo: p.trilha_titulo ?? p.trilha_codigo, projetos: [] };
      porCodigo.set(p.trilha_codigo, trilha);
      trilhas.push(trilha);
    }
    trilha.projetos.push(p);
  }
  for (const t of trilhas) t.projetos.sort((a, b) => (a.posicao ?? 0) - (b.posicao ?? 0));
  return trilhas.sort((a, b) => a.codigo.localeCompare(b.codigo));
}

/** O formato exige link https? */
export const exigeLink = (formato: FormatoApresentacao) => formato === "ONLINE" || formato === "HIBRIDO";

/** Mesma política do backend (validations/links.py). Devolve a mensagem de erro ou null. */
export function erroLinkHttps(valor: string): string | null {
  const v = valor.trim();
  if (!v || v.length > 2048) return "O link deve ter até 2048 caracteres.";
  for (const c of v) {
    const codigo = c.charCodeAt(0);
    if (/\s/.test(c) || codigo < 32 || codigo === 127) return "O link não pode ter espaços.";
  }
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return "Link inválido.";
  }
  if (url.protocol !== "https:" || !url.hostname) return "O link deve começar com https://.";
  if (url.username || url.password) return "O link não pode conter usuário e senha.";
  return null;
}

/** É um endereço https (para mostrar como link clicável)? */
export const ehLinkHttps = (valor: string | null | undefined) => !!valor && erroLinkHttps(valor) === null;

/** Valor de <input type="datetime-local"> (hora do navegador) -> ISO em UTC, ou null. */
export function localParaIso(valor: string): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export interface AgendaForm {
  data: string;
  local: string;
  formato: FormatoApresentacao;
}

export const agendaVazia = (): AgendaForm => ({ data: "", local: "", formato: "PRESENCIAL" });

/** Erro de uma agenda (ou null). `agora` é parâmetro para facilitar o teste. */
export function erroAgenda(agenda: AgendaForm, agora: Date = new Date()): string | null {
  const iso = localParaIso(agenda.data);
  if (!iso) return "Informe a data e o horário.";
  if (new Date(iso).getTime() <= agora.getTime()) return "A data precisa ser futura.";
  if (!agenda.local.trim()) return exigeLink(agenda.formato) ? "Informe o link." : "Informe o local.";
  if (agenda.local.trim().length > 2048) return "Use no máximo 2048 caracteres.";
  if (exigeLink(agenda.formato)) return erroLinkHttps(agenda.local);
  return null;
}

/**
 * Monta o corpo do POST: para cada trilha, os N primeiros classificados (N = quantidade)
 * com a agenda de cada um. `agendas` é indexado por submissao_id.
 */
export function montarPedido(
  trilhas: TrilhaClassificada[],
  quantidades: Record<string, number>,
  agendas: Record<string, AgendaForm>
): SelecaoFinalistasCreate {
  return {
    trilhas: trilhas.map((t) => {
      const quantidade = quantidades[t.codigo] ?? 1;
      return {
        codigo: t.codigo,
        quantidade,
        apresentacoes: t.projetos.slice(0, quantidade).map((p) => {
          const a = agendas[p.submissao_id] ?? agendaVazia();
          return {
            submissao_id: p.submissao_id,
            apresentacao_em: localParaIso(a.data) ?? "",
            local_ou_link: a.local.trim(),
            formato: a.formato,
          };
        }),
      };
    }),
  };
}

/** Mensagem de erro sem a menção à rota da API. */
export function mensagemFinalistas(mensagem: string): string {
  return mensagem.replace(/;\s*consulte os finalistas da edição\.?$/i, ".");
}
