import { API_URL, ApiError, clearSession, getToken, request, type SituacaoEquipe } from "./api";
import { ROTULO_PAPEL } from "./api-admin";

/**
 * Comunicados do organizador (BE-S7-07).
 * Contrato: `app/schemas/comunicado.py`, `app/views/comunicado.py`,
 * `docs/comunicados.md` e `app/const/enums.py` do backend.
 * Rotas em `/admin/hackathons/{id}/comunicados` (Organizador da organização
 * dona da edição e DEV; edição de outra organização responde 403).
 *
 * O aviso chega só na central de notificações (tipo COMUNICADO, canal
 * PLATAFORMA): não há e-mail nesta entrega. O segmento é resolvido e os
 * destinatários são fixados na primeira tentativa de publicação — quem entra
 * na edição depois não recebe. Publicado não se edita nem se cancela:
 * correção é um novo comunicado com `corrige_comunicado_id`.
 */

export type EstadoComunicado = "RASCUNHO" | "AGENDADO" | "PUBLICADO" | "CANCELADO";

export const ROTULO_ESTADO_COMUNICADO: Record<EstadoComunicado, string> = {
  RASCUNHO: "Rascunho",
  AGENDADO: "Agendado",
  PUBLICADO: "Publicado",
  CANCELADO: "Cancelado",
};

export const COR_ESTADO_COMUNICADO: Record<EstadoComunicado, string> = {
  RASCUNHO: "bg-gray-100 text-gray-700",
  AGENDADO: "bg-sky-100 text-sky-800",
  PUBLICADO: "bg-emerald-100 text-emerald-800",
  CANCELADO: "bg-red-100 text-red-800",
};

/** Único canal aceito na criação/edição; EMAIL responde 422. */
export type CanalComunicado = "PLATAFORMA";

export const ROTULO_CANAL: Record<CanalComunicado, string> = {
  PLATAFORMA: "Plataforma (central de notificações)",
};

/** Papéis que podem receber comunicado; Organizador e DEV nunca recebem. */
export type PapelSegmento = "PARTICIPANTE" | "MENTOR" | "COMITE_TECNICO" | "COMITE_CIENTIFICO";

export const PAPEIS_SEGMENTO: PapelSegmento[] = [
  "PARTICIPANTE",
  "MENTOR",
  "COMITE_TECNICO",
  "COMITE_CIENTIFICO",
];

/** Plural para o resumo de quem recebe; o singular vem de `ROTULO_PAPEL`. */
export const ROTULO_PAPEIS_SEGMENTO: Record<PapelSegmento, string> = {
  PARTICIPANTE: "Participantes",
  MENTOR: "Mentores",
  COMITE_TECNICO: "Comitê técnico",
  COMITE_CIENTIFICO: "Comitê científico",
};

export const SITUACOES_EQUIPE: SituacaoEquipe[] = [
  "EM_FORMACAO",
  "AGUARDANDO_HOMOLOGACAO",
  "HOMOLOGADA",
  "NAO_HOMOLOGADA",
];

/**
 * Rótulo da situação da equipe para o segmento. `BadgeSituacaoEquipe`
 * (components/modulo-c/StatusBadges) tem os mesmos textos, mas só dentro do
 * componente, sem mapa exportado para reutilizar aqui.
 */
export const ROTULO_SITUACAO_EQUIPE: Record<SituacaoEquipe, string> = {
  EM_FORMACAO: "Em formação",
  AGUARDANDO_HOMOLOGACAO: "Aguardando homologação",
  HOMOLOGADA: "Homologada",
  NAO_HOMOLOGADA: "Não homologada",
};

/** Funil derivado da equipe (`docs/comunicados.md`). */
export type EtapaSegmento =
  | "INSCRICAO_CONCLUIDA"
  | "HOMOLOGADA"
  | "PROPOSTA_ENVIADA"
  | "PROPOSTA_APROVADA"
  | "FINALISTA";

export const ETAPAS_SEGMENTO: EtapaSegmento[] = [
  "INSCRICAO_CONCLUIDA",
  "HOMOLOGADA",
  "PROPOSTA_ENVIADA",
  "PROPOSTA_APROVADA",
  "FINALISTA",
];

export const ROTULO_ETAPA: Record<EtapaSegmento, string> = {
  INSCRICAO_CONCLUIDA: "Inscrição concluída",
  HOMOLOGADA: "Equipe homologada",
  PROPOSTA_ENVIADA: "Proposta enviada",
  PROPOSTA_APROVADA: "Proposta aprovada",
  FINALISTA: "Finalista",
};

export const TITULO_MAX = 150;
export const CORPO_MAX = 5000;
/** Acima disto a publicação responde 422 (segmento grande demais). */
export const MAX_DESTINATARIOS = 5000;
/** Máximo de itens por lista do segmento (papeis/situação/etapa são menores). */
export const MAX_ITENS_SEGMENTO = 100;

/**
 * Segmento de destinatários. Os campos combinam com E; os valores dentro de
 * um campo, com OU. `{}` é a edição inteira. Listas vazias não são aceitas
 * (mínimo 1 item quando o campo está presente): omita o campo.
 * Filtros de equipe só valem para PARTICIPANTE: sem `papeis` assumem
 * PARTICIPANTE; combinados com outro papel respondem 422.
 */
export interface SegmentoComunicado {
  papeis?: PapelSegmento[];
  situacao_equipe?: SituacaoEquipe[];
  etapa?: EtapaSegmento[];
  tema_ids?: string[];
  trilha_codigos?: string[];
  equipe_ids?: string[];
}

export interface Comunicado {
  id: string;
  hackathon_id: string;
  titulo: string;
  corpo: string;
  /** Só traz as chaves usadas. */
  segmento: SegmentoComunicado;
  canais: string[];
  estado: EstadoComunicado;
  /** UUID de quem criou; a resposta não traz nome, por isso a tela não o exibe. */
  criado_por: string;
  criado_em: string;
  agendado_para: string | null;
  agendado_por: string | null;
  publicado_em: string | null;
  /** Nulo em publicado = publicado pelo agendador. */
  publicado_por: string | null;
  cancelado_em: string | null;
  /** Nulo em cancelado = cancelado pela plataforma. */
  cancelado_por: string | null;
  /** Nulo até a primeira tentativa de publicação fixar os destinatários. */
  total_destinatarios: number | null;
  corrige_comunicado_id: string | null;
  /** Só o detalhe preenche; na lista vem nulo. */
  entregues: number | null;
}

export interface ComunicadoCriar {
  titulo: string;
  corpo: string;
  segmento?: SegmentoComunicado;
  canais?: CanalComunicado[];
  /** Só aponta para PUBLICADO da mesma edição; senão 409. */
  corrige_comunicado_id?: string | null;
}

/** PATCH: omita o que não muda; só rascunho aceita edição (409 nos demais). */
export interface ComunicadoAtualizar {
  titulo?: string;
  corpo?: string;
  segmento?: SegmentoComunicado;
  canais?: CanalComunicado[];
}

export interface HistoricoDeComunicados {
  total: number;
  limite: number;
  deslocamento: number;
  itens: Comunicado[];
}

/** Lista administrativa auditada: nunca traz e-mail; `nome` pode ser nulo. */
export interface DestinatarioComunicado {
  usuario_id: string;
  nome: string | null;
}

export interface DestinatariosDoComunicado {
  total: number;
  limite: number;
  deslocamento: number;
  itens: DestinatarioComunicado[];
}

/** Equipe na lista do painel administrativo (`app/schemas/painel_admin.py`). */
export interface EquipeDoPainel {
  equipe_id: string;
  nome: string | null;
  categoria: string;
  situacao: SituacaoEquipe;
  integrantes: number;
  proposta: string;
  tema_id: string | null;
  tema_titulo: string | null;
  inscricao_concluida_em: string | null;
  homologada_em: string | null;
  criado_em: string | null;
}

export interface EquipesDoPainel {
  total: number;
  limite: number;
  deslocamento: number;
  itens: EquipeDoPainel[];
}

/* ───────────────────────────── Validações espelhadas ───────────────────────────── */

/**
 * HTML recusado pelo backend: o mesmo padrão de `app/schemas/comunicado.py`
 * (`<`, espaços opcionais, `[/!?]` opcional, espaços opcionais e letra, `!`,
 * `?` ou `-`). Espelhar o padrão exato evita a tela aceitar o que o back
 * recusa com 422.
 */
const REGEX_HTML = /<\s*[/!?]?\s*[A-Za-z!?-]/;

export function contemHtml(texto: string): boolean {
  return REGEX_HTML.test(texto);
}

/** Problema do título no formato do backend, ou `null` se estiver válido. */
export function problemaTitulo(titulo: string): string | null {
  if (titulo.trim() === "") return "Informe o título do comunicado.";
  if (/[\r\n]/.test(titulo)) return "O título precisa ser uma linha só, sem quebra de linha.";
  if (titulo.trim().length > TITULO_MAX) return `O título pode ter no máximo ${TITULO_MAX} caracteres.`;
  if (contemHtml(titulo)) return "O título é texto simples: remova qualquer marcação HTML (ex.: <b>).";
  return null;
}

/** Problema do corpo no formato do backend, ou `null` se estiver válido. */
export function problemaCorpo(corpo: string): string | null {
  if (corpo.trim() === "") return "Escreva o texto do comunicado.";
  if (corpo.trim().length > CORPO_MAX) return `O texto pode ter no máximo ${CORPO_MAX} caracteres.`;
  if (contemHtml(corpo)) {
    return "O texto é simples, sem HTML: remova marcações como <b>, <p> ou <br> e use só o texto com quebras de linha.";
  }
  return null;
}

/** Remove listas vazias: campo presente no segmento exige ao menos 1 item. */
export function limparSegmento(segmento: SegmentoComunicado): SegmentoComunicado {
  const limpo: SegmentoComunicado = {};
  if (segmento.papeis !== undefined && segmento.papeis.length > 0) limpo.papeis = segmento.papeis;
  if (segmento.situacao_equipe !== undefined && segmento.situacao_equipe.length > 0) {
    limpo.situacao_equipe = segmento.situacao_equipe;
  }
  if (segmento.etapa !== undefined && segmento.etapa.length > 0) limpo.etapa = segmento.etapa;
  if (segmento.tema_ids !== undefined && segmento.tema_ids.length > 0) limpo.tema_ids = segmento.tema_ids;
  if (segmento.trilha_codigos !== undefined && segmento.trilha_codigos.length > 0) {
    limpo.trilha_codigos = segmento.trilha_codigos;
  }
  if (segmento.equipe_ids !== undefined && segmento.equipe_ids.length > 0) limpo.equipe_ids = segmento.equipe_ids;
  return limpo;
}

export function segmentoVazio(segmento: SegmentoComunicado): boolean {
  return Object.keys(limparSegmento(segmento)).length === 0;
}

/** Verdadeiro quando algum filtro de equipe está em uso (só vale para participantes). */
export function temFiltroDeEquipe(segmento: SegmentoComunicado): boolean {
  return (
    (segmento.situacao_equipe !== undefined && segmento.situacao_equipe.length > 0) ||
    (segmento.etapa !== undefined && segmento.etapa.length > 0) ||
    (segmento.tema_ids !== undefined && segmento.tema_ids.length > 0) ||
    (segmento.trilha_codigos !== undefined && segmento.trilha_codigos.length > 0) ||
    (segmento.equipe_ids !== undefined && segmento.equipe_ids.length > 0)
  );
}

/**
 * Publicação começada e ainda não concluída: destinatários já fixados, mas
 * algum aviso falhou. Nesse estado o backend recusa cancelar e reagendar
 * (409); publicar de novo completa quem falta.
 */
export function publicacaoEmAndamento(comunicado: Comunicado): boolean {
  return comunicado.estado === "AGENDADO" && comunicado.total_destinatarios !== null;
}

export interface ResolvedoresSegmento {
  /** Nome do tema pelo id, quando a tela já carregou os temas da edição. */
  temaNome?: (temaId: string) => string | null;
  /** Nome da equipe pelo id, quando a tela já conhece a equipe. */
  equipeNome?: (equipeId: string) => string | null;
  /** Título da trilha pelo código (ex.: `tituloTrilhaPremiavel`). */
  trilhaTitulo?: (codigo: string) => string;
}

const FRASE_SITUACAO: Record<SituacaoEquipe, string> = {
  EM_FORMACAO: "equipes em formação",
  AGUARDANDO_HOMOLOGACAO: "equipes aguardando homologação",
  HOMOLOGADA: "equipes homologadas",
  NAO_HOMOLOGADA: "equipes não homologadas",
};

function plural(quantidade: number, singular: string, pluralTexto: string): string {
  return quantidade === 1 ? `1 ${singular}` : `${quantidade} ${pluralTexto}`;
}

function resumirIds(
  ids: string[],
  resolver: ((id: string) => string | null) | undefined,
  rotuloSingular: string,
  rotuloPlural: string,
): string {
  const nomes = ids.map((id) => resolver?.(id) ?? null).filter((nome): nome is string => nome !== null);
  const semNome = ids.length - nomes.length;
  if (nomes.length === 0) return plural(ids.length, rotuloSingular, rotuloPlural);
  const prefixo = ids.length === 1 ? rotuloSingular : rotuloPlural;
  const lista = nomes.join(", ");
  return semNome > 0 ? `${prefixo}: ${lista} e mais ${plural(semNome, rotuloSingular, rotuloPlural)}` : `${prefixo}: ${lista}`;
}

/**
 * Resumo legível de quem recebe, sem mostrar UUID cru: ids de tema/equipe
 * viram nome quando a tela já os carregou; sem nome, viram contagem.
 */
export function resumoSegmento(segmento: SegmentoComunicado, resolvedores: ResolvedoresSegmento = {}): string {
  const limpo = limparSegmento(segmento);
  if (segmentoVazio(limpo)) return "Edição inteira";

  const partes: string[] = [];
  if (limpo.papeis !== undefined && limpo.papeis.length > 0) {
    partes.push(limpo.papeis.map((p) => ROTULO_PAPEIS_SEGMENTO[p] ?? ROTULO_PAPEL[p] ?? p).join(", "));
  } else if (temFiltroDeEquipe(limpo)) {
    // Filtro de equipe sem papel explícito assume PARTICIPANTE no backend.
    partes.push(ROTULO_PAPEIS_SEGMENTO.PARTICIPANTE);
  }
  if (limpo.situacao_equipe !== undefined && limpo.situacao_equipe.length > 0) {
    partes.push(limpo.situacao_equipe.map((s) => FRASE_SITUACAO[s] ?? ROTULO_SITUACAO_EQUIPE[s] ?? s).join(" ou "));
  }
  if (limpo.etapa !== undefined && limpo.etapa.length > 0) {
    partes.push(
      `na etapa: ${limpo.etapa.map((e) => (ROTULO_ETAPA[e] ?? e).toLowerCase()).join(" ou ")}`,
    );
  }
  if (limpo.tema_ids !== undefined && limpo.tema_ids.length > 0) {
    partes.push(resumirIds(limpo.tema_ids, resolvedores.temaNome, "tema", "temas"));
  }
  if (limpo.trilha_codigos !== undefined && limpo.trilha_codigos.length > 0) {
    const titulos = limpo.trilha_codigos.map((c) => resolvedores.trilhaTitulo?.(c) ?? c);
    partes.push(`trilha: ${titulos.join(", ")}`);
  }
  if (limpo.equipe_ids !== undefined && limpo.equipe_ids.length > 0) {
    partes.push(resumirIds(limpo.equipe_ids, resolvedores.equipeNome, "equipe selecionada", "equipes selecionadas"));
  }
  return partes.join(" · ");
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const base = (hackathonId: string) => `/admin/hackathons/${enc(hackathonId)}/comunicados`;

function cabecalhos(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function falha(res: Response): Promise<ApiError> {
  let mensagem = `Erro ${res.status}`;
  const fields: Record<string, string> = {};
  try {
    const dados = (await res.json()) as { detail?: unknown };
    if (typeof dados.detail === "string") {
      mensagem = dados.detail;
    } else if (Array.isArray(dados.detail)) {
      // 422 do FastAPI: lista de { loc, msg }, como no núcleo `request`.
      for (const item of dados.detail as { loc: (string | number)[]; msg: string }[]) {
        const campo = String(item.loc[item.loc.length - 1] ?? "");
        if (campo && !fields[campo]) fields[campo] = item.msg;
      }
      const [primeiro] = Object.entries(fields);
      mensagem = `Há campos inválidos no formulário${primeiro ? ` (${primeiro[0]}: ${primeiro[1]})` : ""}.`;
    }
  } catch {
    // mantém a mensagem padrão
  }
  if (res.status === 401) clearSession();
  return new ApiError(res.status, mensagem, fields);
}

/** GET paginado cujo total vem no cabeçalho `X-Total-Count` (como nos lembretes). */
async function buscarComTotal<T>(caminho: string, query: URLSearchParams): Promise<{ total: number; itens: T[] }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${caminho}?${query.toString()}`, {
      headers: { Accept: "application/json", ...cabecalhos() },
    });
  } catch {
    throw new ApiError(0, "Não foi possível conectar ao servidor. Verifique sua conexão.");
  }
  if (!res.ok) throw await falha(res);
  const itens = (await res.json()) as T[];
  const total = Number(res.headers.get("X-Total-Count") ?? itens.length);
  return { total, itens };
}

export const comunicadosAdmin = {
  /** Histórico da edição, do mais recente ao mais antigo. Na lista, `entregues` vem nulo. */
  async listar(
    hackathonId: string,
    {
      estado,
      limite = 20,
      deslocamento = 0,
    }: { estado?: EstadoComunicado; limite?: number; deslocamento?: number } = {},
  ): Promise<HistoricoDeComunicados> {
    const query = new URLSearchParams({ limite: String(limite), deslocamento: String(deslocamento) });
    if (estado !== undefined) query.set("estado", estado);
    const pagina = await buscarComTotal<Comunicado>(base(hackathonId), query);
    return { total: pagina.total, limite, deslocamento, itens: pagina.itens };
  },

  /** Detalhe com `entregues` preenchido (quantos avisos já foram criados). */
  detalhe: (hackathonId: string, comunicadoId: string) =>
    request<Comunicado>(`${base(hackathonId)}/${enc(comunicadoId)}`),

  /**
   * Cria um rascunho. Edição FINALIZADO/CANCELADO responde 409;
   * `corrige_comunicado_id` fora de um PUBLICADO da mesma edição, 409;
   * canal EMAIL, 422.
   */
  criar: (hackathonId: string, dados: ComunicadoCriar) =>
    request<Comunicado>(base(hackathonId), { method: "POST", body: dados }),

  /** Edita só rascunho (409 nos demais estados). Envie só os campos definidos. */
  editar: (hackathonId: string, comunicadoId: string, dados: ComunicadoAtualizar) =>
    request<Comunicado>(`${base(hackathonId)}/${enc(comunicadoId)}`, { method: "PATCH", body: dados }),

  /**
   * Agenda (ou reagenda) a publicação. `agendadoPara` é ISO com fuso, no
   * futuro: data passada ou sem fuso responde 422; estado que não aceita
   * agendamento ou edição encerrada, 409.
   */
  agendar: (hackathonId: string, comunicadoId: string, agendadoPara: string) =>
    request<Comunicado>(`${base(hackathonId)}/${enc(comunicadoId)}/agendar`, {
      method: "POST",
      body: { agendado_para: agendadoPara },
    }),

  /**
   * Publica agora; idempotente. Fixa os destinatários na primeira tentativa.
   * Se algum aviso falhar, o estado segue AGENDADO com `agendado_para` igual
   * a agora e o agendador completa — publicar de novo conclui quem falta.
   * Segmento vazio ou acima de 5.000 destinatários responde 422.
   */
  publicar: (hackathonId: string, comunicadoId: string) =>
    request<Comunicado>(`${base(hackathonId)}/${enc(comunicadoId)}/publicar`, { method: "POST" }),

  /** Cancela rascunho ou agendado ainda não iniciado (409 nos demais casos). Nada é apagado. */
  cancelar: (hackathonId: string, comunicadoId: string) =>
    request<Comunicado>(`${base(hackathonId)}/${enc(comunicadoId)}/cancelar`, { method: "POST" }),

  /**
   * Destinatários fixados (só nome, sem e-mails). Cada consulta gera um
   * evento na trilha de auditoria: a tela avisa antes de chamar. Antes da
   * fixação (`total_destinatarios` nulo) a lista vem vazia.
   */
  async destinatarios(
    hackathonId: string,
    comunicadoId: string,
    { limite = 20, deslocamento = 0 }: { limite?: number; deslocamento?: number } = {},
  ): Promise<DestinatariosDoComunicado> {
    const query = new URLSearchParams({ limite: String(limite), deslocamento: String(deslocamento) });
    const pagina = await buscarComTotal<DestinatarioComunicado>(
      `${base(hackathonId)}/${enc(comunicadoId)}/destinatarios`,
      query,
    );
    return { total: pagina.total, limite, deslocamento, itens: pagina.itens };
  },

  /**
   * Busca equipes da edição pelo nome para montar `equipe_ids` do segmento.
   * Não há rota de "todas as equipes" no front: usa a lista do painel
   * administrativo (`GET /admin/hackathons/{id}/painel/equipes`), que aceita
   * `busca` (parte do nome, sem diferenciar maiúsculas) e devolve
   * `{ total, limite, deslocamento, itens }` em ordem alfabética. Sem busca,
   * devolve as primeiras 100 equipes — a tela usa isso para resolver nomes
   * de equipes já selecionadas; acima de 100 equipes, os nomes fora dessa
   * primeira página só aparecem depois de uma busca pelo nome.
   */
  buscarEquipes: (hackathonId: string, busca: string) =>
    request<EquipesDoPainel>(`/admin/hackathons/${enc(hackathonId)}/painel/equipes`, {
      query: { limite: MAX_ITENS_SEGMENTO, deslocamento: 0, ...(busca.trim() !== "" ? { busca: busca.trim() } : {}) },
    }),
};
