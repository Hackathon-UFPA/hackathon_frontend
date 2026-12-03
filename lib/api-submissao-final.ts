// lib/api-submissao-final.ts — Submissão final da mentoria (BE-S6-07, RF44, RF45).
//
// Contrato: docs/submissao-final.md do backend. O envio não é JSON: o PDF vai como corpo binário
// (Content-Type: application/pdf) e o repositório na query. Por isso há um fetch próprio aqui,
// com o mesmo tratamento de erro e de sessão do `request` de lib/api.ts.

import { API_URL, ApiError, clearSession, getToken, request } from "./api";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export interface SubmissaoFinal {
  /** Identificador da entrega do marco FINAL. */
  id: string;
  /** Proposta científica aprovada (a mesma usada na avaliação técnica). */
  submissao_id: string;
  marco_id: string;
  equipe_id: string;
  hackathon_id: string;
  enviado_por: string;
  enviado_em: string;
  data_limite_no_envio: string;
  repositorio: { url: string; validado_em: string };
  /** `url` é um caminho da API: o download exige o token. */
  relatorio: { url: string; tipo: "application/pdf"; tamanho_bytes: number };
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

/* ───────────────────────────── Requisições ───────────────────────────── */

/** Mensagens para respostas sem `detail` (ex.: limite de corpo de um proxy, que responde HTML). */
const PADRAO: Record<number, string> = {
  413: "O PDF passa do limite de 10 MB.",
  415: "Envie o relatório em PDF.",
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
  if (Array.isArray(detail)) {
    // 422 de validação do FastAPI (aqui, só o repositorio_url da query)
    const item = detail[0] as { msg?: string } | undefined;
    const msg = item?.msg?.replace(/^Value error, /, "");
    return new ApiError(res.status, msg || "Confira o endereço do repositório.", { repositorio_url: msg ?? "" });
  }
  const message = typeof detail === "string" ? detail : PADRAO[res.status] ?? "Erro inesperado. Tente novamente.";
  return new ApiError(res.status, message);
}

function cabecalhos(extras: Record<string, string> = {}): Record<string, string> {
  const token = getToken();
  return token ? { ...extras, Authorization: `Bearer ${token}` } : extras;
}

export const submissaoFinal = {
  /** 404 quando a equipe ainda não enviou. */
  obter: (equipeId: string) => request<SubmissaoFinal>(`/equipes/${equipeId}/mentoria/submissao-final`),

  /** Só o líder técnico (ou DEV). Um envio por equipe: um segundo POST responde 409. */
  async enviar(equipeId: string, repositorioUrl: string, relatorio: File): Promise<SubmissaoFinal> {
    const qs = new URLSearchParams({ repositorio_url: repositorioUrl });
    let res: Response;
    try {
      res = await fetch(`${API_URL}/equipes/${equipeId}/mentoria/submissao-final?${qs}`, {
        method: "POST",
        headers: cabecalhos({ Accept: "application/json", "Content-Type": "application/pdf" }),
        body: relatorio,
      });
    } catch {
      throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
    }
    if (!res.ok) throw await falha(res);
    return (await res.json()) as SubmissaoFinal;
  },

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
