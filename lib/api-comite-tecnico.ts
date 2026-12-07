// lib/api-comite-tecnico.ts — Avaliação técnica dos projetos finais pelo avaliador (BE-S6-10)
// e rubrica por fase (BE-S5-08).
//
// Contrato: docs/avaliacao-tecnica.md do backend.
// - Só o avaliador do Comitê Técnico com designação vigente, elegível e sem conflito vê o
//   projeto; fora disso as rotas respondem 404 (não revelam projetos alheios).
// - Salvar ou enviar exige: prazo do marco FINAL encerrado, submissão final válida, rubrica
//   PROJETO_FINAL publicada, quantidade configurada e distribuição completa (409 se faltar).
// - O rascunho substitui tudo o que estava salvo (não é PATCH) e aceita notas incompletas.
// - O envio exige nota em todos os critérios, parecer com texto e uma classificação; depois
//   dele a avaliação é imutável. A nota final é calculada no servidor.

import { request, type FaseRubrica } from "./api";
import { submissaoFinal } from "./api-submissao-final";
import type { CriterioRubricaIn, CriterioRubricaResp, RubricaRascunhoResp, RubricaResp } from "./api-avaliacao";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type EstadoRepositorio = "ACESSIVEL" | "INDISPONIVEL_RESTRITO" | "FALHA_TEMPORARIA";

export interface ArtefatosProjetoFinal {
  repositorio: {
    url: string;
    validado_em: string;
    estado_revalidacao: EstadoRepositorio | null;
    revalidado_em: string | null;
  };
  /** `url` já aponta para /comite-tecnico/projetos-finais/{id}/relatorio (download autenticado). */
  relatorio: { url: string; tipo: "application/pdf"; tamanho_bytes: number };
  versao_id: string;
  numero_versao: number;
  protocolo: string;
}

/** Proposta aprovada como o avaliador a vê (sem a equipe), com os artefatos finais. */
export interface ProjetoParaAvaliar {
  /** Id da proposta (submissao_id usado em todas as rotas). */
  id: string;
  hackathon_id: string;
  tema_id: string | null;
  titulo: string | null;
  descricao: string | null;
  ods: number[] | null;
  bases_dados: string | null;
  documento_url: string | null;
  enviado_em: string | null;
  submissao_final: ArtefatosProjetoFinal | null;
  pronto_para_avaliacao: boolean;
}

export type ClassificacaoProjetoFinal = "IDEIAS_INOVADORAS" | "PRODUTOS_STARTUPS" | "NAO_APROVADO";

export const CLASSIFICACOES: { valor: ClassificacaoProjetoFinal; rotulo: string; ajuda: string; cor: string }[] = [
  {
    valor: "IDEIAS_INOVADORAS",
    rotulo: "Ideias inovadoras",
    ajuda: "Proposta original, ainda em estágio de ideia ou protótipo.",
    cor: "border-violet-500/50 bg-violet-500/10 text-violet-800",
  },
  {
    valor: "PRODUTOS_STARTUPS",
    rotulo: "Produtos / startups",
    ajuda: "Solução madura, com potencial de virar produto.",
    cor: "border-emerald-500/50 bg-emerald-500/10 text-emerald-800",
  },
  {
    valor: "NAO_APROVADO",
    rotulo: "Não aprovado",
    ajuda: "O projeto não atende aos critérios mínimos.",
    cor: "border-red-500/50 bg-red-500/10 text-red-700",
  },
];

export const rotuloClassificacao = (c: ClassificacaoProjetoFinal | null | undefined) =>
  CLASSIFICACOES.find((x) => x.valor === c)?.rotulo ?? "—";

export interface NotaCriterioTecnica {
  criterio_id: string;
  /** Decimal em string, para não perder precisão. */
  nota: string;
}

export interface AvaliacaoTecnicaPayload {
  notas: NotaCriterioTecnica[];
  parecer: string | null;
  classificacao: ClassificacaoProjetoFinal | null;
}

export interface AvaliacaoTecnica extends AvaliacaoTecnicaPayload {
  id: string;
  versao_id: string;
  submissao_id: string;
  avaliador_id: string;
  rubrica_id: string;
  status: "RASCUNHO" | "ENVIADA";
  /** 0 a 10, calculada no envio; null no rascunho. */
  nota_final: string | null;
  atualizado_em: string;
  enviada_em: string | null;
}

export const LIMITE_PARECER = 10000;

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const base = "/comite-tecnico/projetos-finais";

export const comiteTecnicoApi = {
  projetos: () => request<ProjetoParaAvaliar[]>(base),
  projeto: (submissaoId: string) => request<ProjetoParaAvaliar>(`${base}/${enc(submissaoId)}`),
  /** 404 antes do primeiro salvamento (ou projeto não designado). */
  avaliacao: (submissaoId: string) => request<AvaliacaoTecnica>(`${base}/${enc(submissaoId)}/avaliacao`),
  /** Substitui o rascunho inteiro (campos omitidos são limpos). */
  salvarRascunho: (submissaoId: string, dados: AvaliacaoTecnicaPayload) =>
    request<AvaliacaoTecnica>(`${base}/${enc(submissaoId)}/avaliacao/rascunho`, { method: "PUT", body: dados }),
  /** Definitivo. Com `dados`, valida e envia esse conteúdo. */
  enviar: (submissaoId: string, dados: AvaliacaoTecnicaPayload) =>
    request<AvaliacaoTecnica>(`${base}/${enc(submissaoId)}/avaliacao/enviar`, { method: "POST", body: dados }),
  /** Download autenticado do PDF da versão que está sendo avaliada. */
  baixarRelatorio: (projeto: ProjetoParaAvaliar) =>
    projeto.submissao_final
      ? submissaoFinal.baixarRelatorio(
          projeto.submissao_final.relatorio.url,
          `relatorio-final-v${projeto.submissao_final.numero_versao}.pdf`
        )
      : Promise.reject(new Error("Projeto sem relatório.")),
};

/** Rubrica por fase. Sem `fase`, o back usa PROPOSTA (comportamento antigo). */
export const rubricaPorFase = {
  /** 404 quando a edição ainda não tem rubrica nesta fase. */
  rascunho: (hackathonId: string, fase: FaseRubrica) =>
    request<RubricaRascunhoResp>(`/hackathons/${enc(hackathonId)}/rubrica/rascunho`, { query: { fase } }),
  salvar: (hackathonId: string, fase: FaseRubrica, criterios: CriterioRubricaIn[]) =>
    request<RubricaRascunhoResp>(`/hackathons/${enc(hackathonId)}/rubrica`, {
      method: "PUT",
      body: { criterios },
      query: { fase },
    }),
  publicar: (hackathonId: string, fase: FaseRubrica) =>
    request<RubricaResp>(`/hackathons/${enc(hackathonId)}/rubrica/publicar`, { method: "POST", query: { fase } }),
  /** Pública; 404 antes da publicação. */
  publicada: (hackathonId: string, fase: FaseRubrica) =>
    request<RubricaResp>(`/hackathons/${enc(hackathonId)}/rubrica`, { query: { fase }, auth: false }),
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

const paraNumero = (s: string) => Number(s.trim().replace(",", "."));

/** Erro de uma nota digitada, ou null (vazia é válida no rascunho). */
export function erroNota(c: Pick<CriterioRubricaResp, "escala_min" | "escala_max">, valor: string): string | null {
  const v = valor.trim();
  if (!v) return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(v)) return "Use um número com até 2 casas (ex.: 7,5).";
  const n = paraNumero(v);
  if (n < c.escala_min || n > c.escala_max) return `A nota deve estar entre ${c.escala_min} e ${c.escala_max}.`;
  return null;
}

/**
 * Mesma fórmula do back (normaliza cada nota para 0 a 10, aplica o peso e arredonda o total
 * em 2 casas, meio para cima). Estimativa: o valor oficial vem no envio. Null se faltar nota.
 */
export function notaEstimada(
  criterios: Pick<CriterioRubricaResp, "id" | "peso" | "escala_min" | "escala_max">[],
  notas: Record<string, string>
): number | null {
  if (!criterios.length) return null;
  let total = 0;
  for (const c of criterios) {
    const bruto = (notas[c.id] ?? "").trim();
    if (!bruto || erroNota(c, bruto)) return null;
    total += ((10 * (paraNumero(bruto) - c.escala_min)) / (c.escala_max - c.escala_min)) * (Number(c.peso) / 100);
  }
  // + epsilon: evita que 7.345 vire 7.34 por erro de ponto flutuante.
  return Math.round((total + 1e-9) * 100) / 100;
}

/** Corpo do rascunho/envio: só notas preenchidas, na ordem da rubrica, com ponto decimal. */
export function montarPayload(
  criterios: Pick<CriterioRubricaResp, "id">[],
  notas: Record<string, string>,
  parecer: string,
  classificacao: ClassificacaoProjetoFinal | ""
): AvaliacaoTecnicaPayload {
  return {
    notas: criterios
      .filter((c) => (notas[c.id] ?? "").trim())
      .map((c) => ({ criterio_id: c.id, nota: notas[c.id].trim().replace(",", ".") })),
    parecer: parecer.trim() ? parecer : null,
    classificacao: classificacao || null,
  };
}

/** O que falta para o envio definitivo (mesmas exigências do back). Vazio = pode enviar. */
export function faltasParaEnviar(
  criterios: Pick<CriterioRubricaResp, "id" | "escala_min" | "escala_max">[],
  notas: Record<string, string>,
  parecer: string,
  classificacao: ClassificacaoProjetoFinal | ""
): string[] {
  const faltas: string[] = [];
  if (!criterios.length) faltas.push("a rubrica não tem critérios");
  if (criterios.some((c) => erroNota(c, notas[c.id] ?? ""))) faltas.push("há notas inválidas");
  const vazias = criterios.filter((c) => !(notas[c.id] ?? "").trim()).length;
  if (vazias) faltas.push(`${vazias === 1 ? "falta 1 nota" : `faltam ${vazias} notas`}`);
  if (!parecer.trim()) faltas.push("escreva o parecer");
  else if (parecer.length > LIMITE_PARECER) faltas.push(`o parecer passa de ${LIMITE_PARECER.toLocaleString("pt-BR")} caracteres`);
  if (!classificacao) faltas.push("escolha a classificação");
  return faltas;
}

/** Notas salvas → texto dos campos ("7.50" → "7.5"). */
export function notasParaCampos(notas: NotaCriterioTecnica[] | undefined): Record<string, string> {
  return Object.fromEntries((notas ?? []).map((n) => [n.criterio_id, String(Number(n.nota))]));
}

export type SituacaoAvaliacaoTecnica = "AGUARDANDO_SUBMISSAO" | "NAO_INICIADA" | "RASCUNHO" | "ENVIADA";

export function situacaoDoProjeto(
  projeto: Pick<ProjetoParaAvaliar, "pronto_para_avaliacao">,
  avaliacao: Pick<AvaliacaoTecnica, "status"> | null
): SituacaoAvaliacaoTecnica {
  if (avaliacao?.status === "ENVIADA") return "ENVIADA";
  if (avaliacao) return "RASCUNHO";
  return projeto.pronto_para_avaliacao ? "NAO_INICIADA" : "AGUARDANDO_SUBMISSAO";
}

/** Mensagem do back quando o prazo final de submissão ainda não passou (409). */
export const ehAntesDoPrazoFinal = (mensagem: string | undefined | null) =>
  !!mensagem && /após o prazo final de submissão/i.test(mensagem);
