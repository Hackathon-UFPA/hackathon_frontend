import { API_URL, ApiError, clearSession, getToken, request } from "./api";
import type { FaseRubrica, SituacaoEquipe } from "./api";
import type { CategoriaEquipe, TipoIntegrante } from "./api-participante";
import type { SituacaoResultadoFinal } from "./api-resultado-final";

/**
 * Exportação em CSV (BE-S7-08, RF63).
 * Contrato: `app/schemas/exportacao.py` e `docs/exportacao-csv.md` do backend.
 * Só Organizador da organização dona da edição e DEV exportam; o conjunto de
 * inscritos é o único com dados pessoais de contato.
 */

export type ConjuntoExportacao =
  | "INSCRITOS"
  | "AVALIACOES"
  | "RESULTADOS_CIENTIFICOS"
  | "RESULTADOS_FINAIS";

export const ROTULO_CONJUNTO: Record<ConjuntoExportacao, string> = {
  INSCRITOS: "Inscritos",
  AVALIACOES: "Avaliações",
  RESULTADOS_CIENTIFICOS: "Resultados científicos",
  RESULTADOS_FINAIS: "Resultados finais",
};

export interface ExportacaoDisponivel {
  conjunto: ConjuntoExportacao;
  descricao: string;
  /** Rota do arquivo, a partir de `/admin/hackathons/{id}`. */
  caminho: string;
  /** Cabeçalho do CSV, na ordem em que as colunas saem. */
  colunas: string[];
  /** Parâmetros de consulta aceitos pela rota. */
  filtros: string[];
}

export interface CatalogoDeExportacoes {
  itens: ExportacaoDisponivel[];
}

export interface ExportacaoRegistrada {
  id: string;
  conjunto: ConjuntoExportacao;
  /** Só os filtros pedidos, sem os dados exportados. */
  filtros: Record<string, unknown>;
  usuario_id: string;
  usuario_nome: string | null;
  iniciada_em: string;
  concluida_em: string | null;
  /** Linhas de dados, sem o cabeçalho. */
  total_linhas: number | null;
  /** `false` é a exportação que não terminou (erro ou desconexão no meio). */
  concluida: boolean;
}

export interface HistoricoDeExportacoes {
  total: number;
  limite: number;
  deslocamento: number;
  itens: ExportacaoRegistrada[];
}

export type AndamentoDasAvaliacoes = "EM_ANDAMENTO" | "CONCLUIDA";

export const ROTULO_ANDAMENTO: Record<AndamentoDasAvaliacoes, string> = {
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
};

export interface FiltrosInscritos {
  situacao_equipe?: SituacaoEquipe;
  categoria?: CategoriaEquipe;
  tipo_integrante?: TipoIntegrante;
}

export interface FiltrosAvaliacoes {
  fase?: FaseRubrica;
  andamento?: AndamentoDasAvaliacoes;
}

export interface FiltrosResultadosCientificos {
  aprovada?: boolean;
}

export interface FiltrosResultadosFinais {
  situacao?: SituacaoResultadoFinal;
  trilha_codigo?: string;
}

const base = (hackathonId: string) => `/admin/hackathons/${hackathonId}/exportacoes`;

function cabecalhos(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function falha(res: Response): Promise<ApiError> {
  let mensagem = `Erro ${res.status}`;
  try {
    const dados = (await res.json()) as { detail?: string };
    if (dados.detail) mensagem = dados.detail;
  } catch {
    // mantém a mensagem padrão
  }
  if (res.status === 401) clearSession();
  return new ApiError(res.status, mensagem);
}

/** Nome do arquivo do `Content-Disposition` (`<conjunto>-<id>-<data>.csv`). */
function nomeDoArquivo(res: Response, conjunto: ConjuntoExportacao): string {
  const disposicao = res.headers.get("Content-Disposition") ?? "";
  const achado = disposicao.match(/filename="?([^";]+)"?/);
  return achado ? achado[1] : `${conjunto.toLowerCase()}.csv`;
}

export const exportacoesAdmin = {
  catalogo: (hackathonId: string) => request<CatalogoDeExportacoes>(base(hackathonId)),

  historico: (
    hackathonId: string,
    query: { conjunto?: ConjuntoExportacao; limite?: number; deslocamento?: number } = {},
  ) => request<HistoricoDeExportacoes>(`${base(hackathonId)}/historico`, { query }),

  /**
   * Baixa o CSV do conjunto com os filtros informados (o download exige o token).
   * Devolve o id do registro da exportação (`X-Exportacao-Id`).
   */
  async baixar(
    hackathonId: string,
    item: ExportacaoDisponivel,
    filtros: Record<string, string | boolean | undefined>,
  ): Promise<string | null> {
    const query = new URLSearchParams();
    for (const [chave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== "") query.set(chave, String(valor));
    }
    const qs = query.toString();
    let res: Response;
    try {
      res = await fetch(`${API_URL}/admin/hackathons/${hackathonId}/${item.caminho}${qs ? `?${qs}` : ""}`, {
        headers: cabecalhos(),
      });
    } catch {
      throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
    }
    if (!res.ok) throw await falha(res);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeDoArquivo(res, item.conjunto);
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Alguns navegadores ainda leem o blob logo depois do clique.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return res.headers.get("X-Exportacao-Id");
  },
};
