// lib/api-dados-pessoais.ts — Dados pessoais e solicitações do titular (LGPD, BE-S7-09).
//
// Rotas reais do backend (app/views/dados_pessoais.py):
// - GET  /me/dados-pessoais                                     (qualquer conta logada, inclusive pendente)
// - POST /me/solicitacoes-dados                                 (pedido de ACESSO ou EXCLUSAO numa edição)
// - GET  /me/solicitacoes-dados                                 (minhas solicitações, paginado)
// - GET  /me/solicitacoes-dados/{id}
// - GET  /admin/hackathons/{id}/solicitacoes-dados              (Organizador/DEV; filtro por situação)
// - GET  /admin/hackathons/{id}/solicitacoes-dados/{sid}
// - POST /admin/hackathons/{id}/solicitacoes-dados/{sid}/responder
//
// Regras do backend:
// - o titular só pede numa edição com a qual tem vínculo (equipe, comprovante, autodeclaração
//   ou aceite de termo); equipe interna da organização dona da edição também pode (403 se não);
// - um pedido ABERTO do mesmo tipo na mesma edição devolve o mesmo protocolo (não duplica);
// - o pedido de exclusão NÃO apaga nada automaticamente: a organização analisa e responde;
// - a resposta é única (409 se já respondida), até 5000 caracteres, e não executa exclusão;
// - a lista do organizador traz só o `usuario_id` do titular, sem nome nem e-mail.

import {
  comprovantes as comprovantesApi,
  request,
  type FuncaoMembro,
  type PapelUsuario,
  type StatusComprovante,
  type TipoTermo,
  type Usuario,
} from "./api";
import { usuariosAdmin } from "./api-admin";
import type { TipoIntegrante } from "./api-participante";

/* ───────────────────────────── Tipos do contrato ───────────────────────────── */

export type TipoSolicitacaoDados = "ACESSO" | "EXCLUSAO";
export type SituacaoSolicitacaoDados = "ABERTA" | "RESPONDIDA";
export type EventoSolicitacaoDados = "CRIADA" | "RESPONDIDA";

export interface VinculoEquipe {
  equipe_id: string;
  hackathon_id: string;
  equipe_nome: string | null;
  funcao: FuncaoMembro | null;
  tipo_integrante: TipoIntegrante;
  entrou_em: string | null;
}

export interface DeclaracaoPessoal {
  id: string;
  hackathon_id: string;
  tipo: TipoIntegrante;
  instituicao: string | null;
  curso: string | null;
  periodo: number | null;
  organizacao: string | null;
  cargo: string | null;
  declarada_em: string | null;
}

export interface ComprovantePessoal {
  id: string;
  hackathon_id: string;
  arquivo_url: string;
  tipo_vinculo: TipoIntegrante;
  status: StatusComprovante;
  motivo_recusa: string | null;
  enviado_em: string | null;
  validado_em: string | null;
}

export interface AceitePessoal {
  id: string;
  termo_id: string;
  hackathon_id: string;
  tipo: TipoTermo;
  versao: string;
  titulo: string;
  aceito_em: string;
}

export interface PerfilPessoal extends Usuario {
  max_equipes?: number | null;
}

export interface DadosPessoais {
  perfil: PerfilPessoal;
  equipes: VinculoEquipe[];
  declaracoes: DeclaracaoPessoal[];
  comprovantes: ComprovantePessoal[];
  aceites: AceitePessoal[];
}

export interface EventoSolicitacao {
  tipo: EventoSolicitacaoDados;
  ocorrido_em: string;
  mensagem: string;
}

export interface SolicitacaoDados {
  id: string;
  protocolo: string;
  hackathon_id: string;
  tipo: TipoSolicitacaoDados;
  situacao: SituacaoSolicitacaoDados;
  criada_em: string;
  respondida_em: string | null;
  resposta: string | null;
  historico: EventoSolicitacao[];
}

export interface SolicitacaoDadosAdmin extends SolicitacaoDados {
  usuario_id: string;
  respondida_por: string | null;
}

/* ───────────────────────────── Endpoints ───────────────────────────── */

const enc = encodeURIComponent;
const LIMITE = 100;

export const dadosPessoais = {
  obter: () => request<DadosPessoais>("/me/dados-pessoais"),
  solicitar: (hackathonId: string, tipo: TipoSolicitacaoDados) =>
    request<SolicitacaoDados>("/me/solicitacoes-dados", {
      method: "POST",
      body: { hackathon_id: hackathonId, tipo },
    }),
  /** Todas as minhas solicitações (páginas de 100). */
  async minhas(): Promise<SolicitacaoDados[]> {
    const todas: SolicitacaoDados[] = [];
    for (let deslocamento = 0; deslocamento < 2000; deslocamento += LIMITE) {
      const pagina = await request<SolicitacaoDados[]>("/me/solicitacoes-dados", {
        query: { limite: LIMITE, deslocamento },
      });
      todas.push(...pagina);
      if (pagina.length < LIMITE) break;
    }
    return todas;
  },
};

const adminBase = (hackathonId: string) => `/admin/hackathons/${enc(hackathonId)}/solicitacoes-dados`;

export const solicitacoesDadosAdmin = {
  /** Todas as solicitações da edição (páginas de 100), com filtro opcional por situação. */
  async listar(hackathonId: string, situacao?: SituacaoSolicitacaoDados): Promise<SolicitacaoDadosAdmin[]> {
    const todas: SolicitacaoDadosAdmin[] = [];
    for (let deslocamento = 0; deslocamento < 5000; deslocamento += LIMITE) {
      const pagina = await request<SolicitacaoDadosAdmin[]>(adminBase(hackathonId), {
        query: situacao ? { situacao, limite: LIMITE, deslocamento } : { limite: LIMITE, deslocamento },
      });
      todas.push(...pagina);
      if (pagina.length < LIMITE) break;
    }
    return todas;
  },
  responder: (hackathonId: string, solicitacaoId: string, resposta: string) =>
    request<SolicitacaoDadosAdmin>(`${adminBase(hackathonId)}/${enc(solicitacaoId)}/responder`, {
      method: "POST",
      body: { resposta: resposta.trim() },
    }),
};

export interface Titular {
  nome: string | null;
  email: string;
}

/**
 * Nome e e-mail dos titulares, para o Organizador saber quem pediu (a API de solicitações
 * só manda o id). Junta duas fontes que o Organizador já pode ler:
 * - comprovantes da edição (participantes), em todas as situações;
 * - usuários da equipe interna que ele gerencia.
 * Falhas são ignoradas: quem não for encontrado aparece só pelo protocolo.
 */
export async function titularesDaEdicao(hackathonId: string): Promise<Map<string, Titular>> {
  const mapa = new Map<string, Titular>();

  const porStatus = async (status: StatusComprovante) => {
    for (let deslocamento = 0; deslocamento < 4000; deslocamento += 200) {
      const pagina = await comprovantesApi.fila({ status, hackathon_id: hackathonId, limite: 200, deslocamento });
      for (const c of pagina) mapa.set(c.usuario.id, { nome: c.usuario.nome, email: c.usuario.email });
      if (pagina.length < 200) break;
    }
  };

  const equipeInterna = async () => {
    for (let deslocamento = 0; deslocamento < 2000; deslocamento += LIMITE) {
      const pagina = await usuariosAdmin.listar({ limite: LIMITE, deslocamento });
      for (const u of pagina) if (!mapa.has(u.id)) mapa.set(u.id, { nome: u.nome, email: u.email });
      if (pagina.length < LIMITE) break;
    }
  };

  await Promise.allSettled([porStatus("PENDENTE"), porStatus("APROVADO"), porStatus("RECUSADO"), equipeInterna()]);
  return mapa;
}

/* ───────────────────────────── Regras puras ───────────────────────────── */

export const ROTULO_TIPO_SOLICITACAO: Record<TipoSolicitacaoDados, string> = {
  ACESSO: "Acesso aos dados",
  EXCLUSAO: "Exclusão dos dados",
};

export const DESCRICAO_TIPO_SOLICITACAO: Record<TipoSolicitacaoDados, string> = {
  ACESSO: "Pedir à organização uma cópia ou confirmação dos dados pessoais que ela trata nesta edição.",
  EXCLUSAO:
    "Pedir à organização que exclua ou anonimize seus dados desta edição. Nada é apagado automaticamente: a organização analisa o pedido e responde, inclusive sobre dados que precisam ser mantidos.",
};

export const ROTULO_SITUACAO_SOLICITACAO: Record<SituacaoSolicitacaoDados, string> = {
  ABERTA: "Aguardando resposta",
  RESPONDIDA: "Respondida",
};

export const ROTULO_EVENTO_SOLICITACAO: Record<EventoSolicitacaoDados, string> = {
  CRIADA: "Pedido registrado",
  RESPONDIDA: "Resposta da organização",
};

export const ROTULO_STATUS_COMPROVANTE: Record<StatusComprovante, string> = {
  PENDENTE: "Em análise",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
};

export const ROTULO_TIPO_TERMO: Record<TipoTermo, string> = {
  REGULAMENTO: "Regulamento",
  TERMO_CONSENTIMENTO: "Termo de consentimento",
};

export const ROTULO_FUNCAO: Record<FuncaoMembro, string> = {
  LIDER: "Líder",
  DESENVOLVEDOR: "Desenvolvimento",
  DESIGNER: "Design",
  NEGOCIOS: "Negócios",
  OUTRO: "Outra",
};

/** Mesmos perfis que o backend trata como equipe interna da organização. */
const INTERNOS: PapelUsuario[] = ["ORGANIZADOR", "COMITE_CIENTIFICO", "COMITE_TECNICO", "MENTOR"];
export const ehEquipeInterna = (papel: PapelUsuario) => INTERNOS.includes(papel);

/**
 * Edições em que o titular pode pedir: as que aparecem nos próprios dados (equipe,
 * autodeclaração, comprovante, aceite) e, para a equipe interna, as edições da organização.
 */
export function edicoesDoTitular(dados: DadosPessoais, edicoesDaOrganizacao: string[] = []): string[] {
  const ids = [
    ...dados.equipes.map((e) => e.hackathon_id),
    ...dados.declaracoes.map((d) => d.hackathon_id),
    ...dados.comprovantes.map((c) => c.hackathon_id),
    ...dados.aceites.map((a) => a.hackathon_id),
    ...(ehEquipeInterna(dados.perfil.papel) ? edicoesDaOrganizacao : []),
  ];
  return Array.from(new Set(ids));
}

/** Pedido aberto do mesmo tipo na mesma edição (o backend devolve esse mesmo protocolo). */
export function pedidoAberto(
  lista: SolicitacaoDados[],
  hackathonId: string,
  tipo: TipoSolicitacaoDados
): SolicitacaoDados | undefined {
  return lista.find((s) => s.hackathon_id === hackathonId && s.tipo === tipo && s.situacao === "ABERTA");
}

/** Mais recentes primeiro. */
export function ordenarSolicitacoes<T extends SolicitacaoDados>(lista: T[]): T[] {
  return [...lista].sort((a, b) => (b.criada_em ?? "").localeCompare(a.criada_em ?? ""));
}

/** Coloca/atualiza uma solicitação na lista (pelo id), mantendo a ordem por data. */
export function juntarSolicitacao<T extends SolicitacaoDados>(lista: T[], item: T): T[] {
  return ordenarSolicitacoes([item, ...lista.filter((s) => s.id !== item.id)]);
}

/** Conteúdo do arquivo "meus dados" (JSON legível), para o titular guardar uma cópia. */
export function arquivoDosDados(dados: DadosPessoais, geradoEm: Date = new Date()): string {
  return JSON.stringify({ gerado_em: geradoEm.toISOString(), ...dados }, null, 2);
}

export const TAMANHO_MAXIMO_RESPOSTA = 5000;

/** Erro do texto da resposta do Organizador (ou null). */
export function erroResposta(texto: string): string | null {
  const t = texto.trim();
  if (!t) return "Escreva a resposta ao titular.";
  if (t.length > TAMANHO_MAXIMO_RESPOSTA) return `Use no máximo ${TAMANHO_MAXIMO_RESPOSTA} caracteres.`;
  return null;
}
