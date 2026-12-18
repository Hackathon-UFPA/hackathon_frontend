import { API_URL, ApiError, clearSession, getToken, request } from "./api";

/**
 * Lembretes de prazo (BE-S7-06, RF60/RF61).
 * Contrato: `app/schemas/lembretes.py`, `app/views/lembretes.py` e
 * `docs/lembretes-de-prazo.md` do backend.
 * Os avisos são só in-app (tipo PRAZO): não há e-mail de lembrete nesta
 * entrega. O agendador roda a cada 60 s; o disparo manual roda a mesma
 * rodada, só para a edição, e é idempotente (repetir dá `enviados = 0`).
 * Só rodadas com candidatos ou falhas são gravadas: rodada vazia não
 * aparece no histórico.
 */

export type OrigemExecucao = "AGENDADOR" | "MANUAL";

export const ROTULO_ORIGEM: Record<OrigemExecucao, string> = {
  AGENDADOR: "Agendador",
  MANUAL: "Disparo manual",
};

export interface ExecucaoLembrete {
  id: string;
  hackathon_id: string;
  /** `AGENDADOR` ou `MANUAL` (o schema tipa como texto). */
  origem: string;
  /** Instante que a rodada usou como "agora" (UTC). */
  referencia_agora: string;
  iniciada_em: string;
  concluida_em: string;
  /** Pessoas com pendência que ainda não tinham o aviso. */
  candidatos: number;
  /** Avisos criados nesta rodada. */
  enviados: number;
  falhas: number;
  /** Classe do primeiro erro, sem detalhes nem destinatário. */
  erro: string | null;
}

export interface HistoricoDeExecucoes {
  total: number;
  limite: number;
  deslocamento: number;
  itens: ExecucaoLembrete[];
}

export interface RodadaLembrete {
  candidatos: number;
  enviados: number;
  falhas: number;
}

const base = (hackathonId: string) => `/admin/hackathons/${hackathonId}/lembretes`;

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

export const lembretesAdmin = {
  /**
   * Rodadas da edição, da mais recente à mais antiga. O total vem no
   * cabeçalho `X-Total-Count`, por isso a chamada usa `fetch` direto,
   * como o download das exportações.
   */
  async execucoes(
    hackathonId: string,
    { limite = 20, deslocamento = 0 }: { limite?: number; deslocamento?: number } = {},
  ): Promise<HistoricoDeExecucoes> {
    const query = new URLSearchParams({ limite: String(limite), deslocamento: String(deslocamento) });
    let res: Response;
    try {
      res = await fetch(`${API_URL}${base(hackathonId)}/execucoes?${query.toString()}`, {
        headers: { Accept: "application/json", ...cabecalhos() },
      });
    } catch {
      throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
    }
    if (!res.ok) throw await falha(res);
    const itens = (await res.json()) as ExecucaoLembrete[];
    const total = Number(res.headers.get("X-Total-Count") ?? itens.length);
    return { total, limite, deslocamento, itens };
  },

  /**
   * Roda uma rodada agora, só para esta edição. Idempotente: repetir não
   * duplica avisos. Responde 409 se já houver uma rodada em andamento.
   */
  executar: (hackathonId: string) =>
    request<RodadaLembrete>(`${base(hackathonId)}/executar`, { method: "POST" }),
};
