// lib/api-submissao-final.ts — Submissão final da mentoria (BE-S6-07 e BE-S6-08, RF44 a RF46).
//
// Contrato: docs/submissao-final.md do backend. O envio não é JSON: o PDF vai como corpo binário
// (Content-Type: application/pdf) e o repositório na query. Por isso há um fetch próprio aqui,
// com o mesmo tratamento de erro e de sessão do `request` de lib/api.ts.
//
// BE-S6-08: até o prazo final (e antes de a avaliação técnica começar) o líder pode reenviar.
// Cada envio aceito vira uma versão imutável; a última é a vigente.

import { API_URL, ApiError, clearSession, getToken, request } from "./api";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type EstadoRepositorio = "ACESSIVEL" | "INDISPONIVEL_RESTRITO" | "FALHA_TEMPORARIA";

export interface SubmissaoFinal {
  /** Identificador da entrega do marco FINAL (estável entre versões). */
  id: string;
  /** Proposta científica aprovada (a mesma usada na avaliação técnica). */
  submissao_id: string;
  marco_id: string;
  equipe_id: string;
  hackathon_id: string;
  /** Autor, horário e prazo DESTA versão. */
  enviado_por: string;
  enviado_em: string;
  data_limite_no_envio: string;
  repositorio: {
    url: string;
    validado_em: string;
    /** Última verificação sob demanda (nulo se nunca houve). */
    estado_revalidacao?: EstadoRepositorio | null;
    revalidado_em?: string | null;
  };
  /** `url` é um caminho da API para esta versão exata: o download exige o token. */
  relatorio: { url: string; tipo: "application/pdf"; tamanho_bytes: number };
  versao_id: string;
  numero_versao: number;
  protocolo: string;
}

export interface VerificacaoRepositorio {
  versao_id: string;
  verificado_em: string;
  estado: EstadoRepositorio;
}

/* ───────────────────────────── Regras do cliente (espelham o backend) ───────────────────────────── */

/** Limite do backend: 10 MiB (10.485.760 bytes). */
export const LIMITE_RELATORIO_BYTES = 10 * 1024 * 1024;

const LINK_GITHUB = /^https:\/\/github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})\/?$/i;

/**
 * Mesma normalização de `normalizar_repositorio` no backend: aceita barra final e ".git".
 * Devolve a URL canônica ou o erro em texto. A existência e a visibilidade pública do
 * repositório só o servidor confere (consulta ao GitHub no envio).
 */
export function lerRepositorio(texto: string): { url: string | null; erro: string | null } {
  const valor = texto.trim();
  if (!valor) return { url: null, erro: null };
  const m = LINK_GITHUB.exec(valor);
  if (m) {
    const repo = m[2].replace(/\.git$/, ""); // como o backend: só ".git" minúsculo
    if (repo && repo !== "." && repo !== "..") return { url: `https://github.com/${m[1]}/${repo}`, erro: null };
  }
  return { url: null, erro: "Use o endereço do repositório no formato https://github.com/dono/repositorio." };
}

/** Confere tipo, tamanho e assinatura "%PDF-" antes de enviar 10 MB para o servidor recusar. */
export async function conferirPdf(arquivo: File): Promise<string | null> {
  const nomePdf = /\.pdf$/i.test(arquivo.name);
  if (!nomePdf && arquivo.type !== "application/pdf") return "Escolha um arquivo PDF.";
  if (arquivo.size === 0) return "O arquivo está vazio.";
  if (arquivo.size > LIMITE_RELATORIO_BYTES) {
    return `O PDF tem ${formatarTamanho(arquivo.size)}. O limite é 10 MB.`;
  }
  try {
    // A especificação admite bytes antes da assinatura; os leitores procuram no primeiro 1 KB.
    const inicio = new Uint8Array(await arquivo.slice(0, 1024).arrayBuffer());
    if (!String.fromCharCode(...inicio).includes("%PDF-")) return "Este arquivo não é um PDF válido.";
  } catch {
    return "Não foi possível ler o arquivo. Escolha-o de novo.";
  }
  return null;
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Texto e cor da última verificação do repositório (null = nunca verificado depois do envio). */
export function estadoRepositorio(
  estado: EstadoRepositorio | null | undefined
): { texto: string; tom: "ok" | "alerta" | "neutro" } | null {
  if (!estado) return null;
  if (estado === "ACESSIVEL") return { texto: "Repositório público e acessível", tom: "ok" };
  if (estado === "INDISPONIVEL_RESTRITO") return { texto: "Repositório indisponível ou privado", tom: "alerta" };
  return { texto: "Não foi possível consultar o GitHub", tom: "neutro" };
}

/**
 * Chave de idempotência (1 a 128 caracteres). Repetir a MESMA chave com o mesmo conteúdo
 * devolve a versão já aceita, sem duplicar; troque a chave quando o conteúdo mudar.
 */
export function novaChaveEnvio(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ───────────────────────────── Requisições ───────────────────────────── */

/** Mensagens para respostas sem `detail` (ex.: limite de corpo de um proxy, que responde HTML). */
const PADRAO: Record<number, string> = {
  413: "O PDF passa do limite de 10 MB.",
  415: "Envie o relatório em PDF.",
  429: "Aguarde um minuto antes de tentar de novo.",
  503: "Não foi possível validar o repositório no GitHub agora. Tente de novo em instantes.",
};

async function falha(res: Response): Promise<ApiError> {
  let detail: unknown = null;
  try {
    detail = ((await res.json()) as { detail?: unknown } | null)?.detail;
  } catch {
    /* corpo vazio ou não-JSON */
  }
  if (res.status === 401) {
    clearSession();
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }
  const retry = Number(res.headers.get("Retry-After"));
  const retryAfter = Number.isFinite(retry) && retry > 0 ? retry : undefined;
  if (Array.isArray(detail)) {
    // 422 de validação do FastAPI (aqui, só o repositorio_url da query)
    const item = detail[0] as { msg?: string } | undefined;
    const msg = item?.msg?.replace(/^Value error, /, "");
    return new ApiError(res.status, msg || "Confira o endereço do repositório.", { repositorio_url: msg ?? "" });
  }
  const message = typeof detail === "string" ? detail : PADRAO[res.status] ?? "Erro inesperado. Tente novamente.";
  return new ApiError(res.status, message, {}, retryAfter);
}

function cabecalhos(extras: Record<string, string> = {}): Record<string, string> {
  const token = getToken();
  return token ? { ...extras, Authorization: `Bearer ${token}` } : extras;
}

const base = (equipeId: string) => `/equipes/${equipeId}/mentoria/submissao-final`;

export const submissaoFinal = {
  /** Versão vigente. 404 quando a equipe ainda não enviou. */
  obter: (equipeId: string) => request<SubmissaoFinal>(base(equipeId)),

  /**
   * Primeiro envio (`reenvio: false`) ou nova versão (`reenvio: true`). Só o líder técnico (ou DEV).
   * 409: primeiro envio duplicado, reenvio sem envio anterior, prazo encerrado, avaliação
   * iniciada ou chave reutilizada com outro conteúdo.
   */
  async enviar(
    equipeId: string,
    repositorioUrl: string,
    relatorio: File,
    opcoes: { reenvio?: boolean; chave?: string } = {}
  ): Promise<SubmissaoFinal> {
    const qs = new URLSearchParams({ repositorio_url: repositorioUrl });
    const extras: Record<string, string> = { Accept: "application/json", "Content-Type": "application/pdf" };
    if (opcoes.chave) extras["Idempotency-Key"] = opcoes.chave;
    let res: Response;
    try {
      res = await fetch(`${API_URL}${base(equipeId)}${opcoes.reenvio ? "/reenviar" : ""}?${qs}`, {
        method: "POST",
        headers: cabecalhos(extras),
        body: relatorio,
      });
    } catch {
      throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
    }
    if (!res.ok) throw await falha(res);
    return (await res.json()) as SubmissaoFinal;
  },

  /** Histórico, da versão mais recente para a mais antiga (sem carregar PDFs). */
  versoes: (equipeId: string) => request<SubmissaoFinal[]>(`${base(equipeId)}/versoes`, { query: { limite: 100 } }),

  /** Verificação sob demanda no GitHub. 429 (com Retry-After) se pedida antes de 60 s. */
  revalidar: (equipeId: string, versaoId: string) =>
    request<VerificacaoRepositorio>(`${base(equipeId)}/versoes/${versaoId}/revalidar-repositorio`, {
      method: "POST",
    }),

  /** Baixa o PDF com o token (o link da API não abre direto no navegador). */
  async baixarRelatorio(caminho: string, nomeArquivo = "relatorio-final.pdf"): Promise<void> {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${caminho}`, { headers: cabecalhos() });
    } catch {
      throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
    }
    if (!res.ok) throw await falha(res);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Alguns navegadores ainda leem o blob logo depois do clique.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};