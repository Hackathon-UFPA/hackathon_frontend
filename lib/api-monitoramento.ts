// lib/api-monitoramento.ts — agregação dos indicadores do organizador.
// Usa apenas rotas já existentes no front. Falha em uma fonte não derruba o restante.

import { request } from "./api";
import {
  distribuicaoApi,
  type PropostaDesignadaAdmin,
} from "./api-avaliacao";
import {
  avaliacaoTecnicaAdmin,
  type ProjetoFinalAdmin,
} from "./api-avaliacao-tecnica";
import {
  entregas,
  marcosAdmin,
  type Marco,
} from "./api-mentoria";
import {
  mentoresAdmin,
  mentoria,
  type Atribuicao,
  type Mentor,
} from "./api-mentores";
import {
  notaFinalAdmin,
  type PesosNotaFinal,
  type Ranking,
} from "./api-nota-final";
import {
  resultadoAdmin,
  type ResultadoAvaliacao,
} from "./api-resultado";



/* ───────────────────────────── Tipos ───────────────────────────── */

type EquipeAprovada = {
  equipe_id?: string | null;
  id?: string | null;
  equipe_nome?: string | null;
  nome?: string | null;
  nome_equipe?: string | null;
};

export interface EdicaoResumo {
  id: string;
  nome: string;
  status: string;
  ano?: number | null;
}

export type EstadoEtapa =
  | "CONCLUIDA"
  | "EM_ANDAMENTO"
  | "PENDENTE"
  | "BLOQUEADA";

export interface EtapaMonitoramento {
  id: string;
  titulo: string;
  descricao: string;
  estado: EstadoEtapa;
  total: number;
  concluidos: number;
  pendentes: number;
  detalhe: string;
  href: string;
}

export type TomAlerta = "critico" | "atencao" | "info";

export interface AlertaMonitoramento {
  id: string;
  titulo: string;
  descricao: string;
  quantidade: number;
  tom: TomAlerta;
  href: string;
}

export interface ResumoMonitoramento {
  hackathonId: string;
  etapas: EtapaMonitoramento[];
  alertas: AlertaMonitoramento[];
  percentualGeral: number;
  totalEquipes: number;
  totalPropostas: number;
  totalPendencias: number;
  atualizadoEm: string;
}

/* ───────────────────────────── Apoio ───────────────────────────── */

const vazio = <T,>(valor: T) => valor;

async function seguro<T>(promessa: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promessa;
  } catch {
    return fallback;
  }
}

function estadoPorContagem(
  total: number,
  concluidos: number,
  bloqueada = false
): EstadoEtapa {
  if (bloqueada) return "BLOQUEADA";
  if (total === 0) return "PENDENTE";
  if (concluidos >= total) return "CONCLUIDA";
  if (concluidos > 0) return "EM_ANDAMENTO";
  return "PENDENTE";
}

function percentual(concluidos: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((concluidos / total) * 100);
}

/* ───────────────────────────── Edições ───────────────────────────── */

export const monitoramentoAdmin = {
  edicoes: () =>
    request<EdicaoResumo[]>("/admin/hackathons", {
      query: { limite: 100 },
    }),

  resumo: (hackathonId: string) => carregarMonitoramento(hackathonId),
};

/* ───────────────────────────── Carga principal ───────────────────────────── */

async function carregarMonitoramento(
  hackathonId: string
): Promise<ResumoMonitoramento> {
  const [
    resultado,
    designacoes,
    marcos,
    aprovadas,
    tecnica,
    ranking,
    pesos,
  ] = await Promise.all([
    seguro<ResultadoAvaliacao | null>(
      resultadoAdmin.consultar(hackathonId),
      null
    ),
    seguro<PropostaDesignadaAdmin[]>(
      distribuicaoApi.designacoes(hackathonId),
      []
    ),
    seguro<Marco[]>(marcosAdmin.listar(hackathonId), []),
    seguro<{ homologado: boolean; equipes: EquipeAprovada[] }>(
      mentoria.equipesAprovadas(hackathonId),
      { homologado: false, equipes: [] }
    ),
    seguro<ProjetoFinalAdmin[]>(
      avaliacaoTecnicaAdmin.designacoes(hackathonId),
      []
    ),
    seguro<Ranking | null>(notaFinalAdmin.ranking(hackathonId), null),
    seguro<PesosNotaFinal | null>(
      notaFinalAdmin.pesos(hackathonId),
      null
    ),
  ]);

  const equipes = aprovadas.equipes ?? [];

  const semMentor = await Promise.all(
  equipes.map(async (equipe) => {
    const equipeId = equipe.equipe_id ?? equipe.id;
    if (!equipeId) return 1;

    const atual = await seguro(mentoria.atual(equipeId), null);
    return atual && !atual.encerrada_em ? 0 : 1;
  })
);

  const totalSemMentor = semMentor.reduce<number>((acc, n) => acc + n, 0);

  const propostas = resultado?.propostas ?? [];
  const totalPropostas = resultado?.total_propostas ?? propostas.length;

  const semAvaliador = propostas.filter(
    (p) => (p.avaliadores_designados ?? 0) === 0
  ).length;

  const avaliacoesPendentes = propostas.filter(
    (p) =>
      (p.avaliadores_designados ?? 0) > 0 &&
      (p.avaliacoes_enviadas ?? 0) < (p.avaliadores_designados ?? 0)
  ).length;

  const avaliacoesCompletas = propostas.filter(
    (p) =>
      (p.avaliadores_designados ?? 0) > 0 &&
      (p.avaliacoes_enviadas ?? 0) >= (p.avaliadores_designados ?? 0)
  ).length;

  const totalAvaliacoesEsperadas = propostas.reduce(
    (acc, p) => acc + (p.avaliadores_designados ?? 0),
    0
  );
  const totalAvaliacoesEnviadas = propostas.reduce(
    (acc, p) => acc + (p.avaliacoes_enviadas ?? 0),
    0
  );

  const projetos = tecnica ?? [];
  const semAvaliadorTecnico = projetos.filter(
    (p) => (p.avaliadores?.length ?? 0) === 0
  ).length;
  const prontosTecnicos = projetos.filter(
    (p) => p.pronto_para_avaliacao
  ).length;

  const pendenciasRanking = ranking?.pendencias?.length ?? 0;
  const pesosConfigurados =
    pesos?.peso_comite_cientifico !== null &&
    pesos?.peso_comite_cientifico !== undefined &&
    pesos?.peso_comite_tecnico !== null &&
    pesos?.peso_comite_tecnico !== undefined;

  const resultadoHomologado = resultado?.homologado ?? false;
  const resultadoPodeHomologar = resultado?.pode_homologar ?? false;
  const resultadoPendencias = resultado?.pendencias?.length ?? 0;

  const marcosCriados = marcos.length;
  const equipesSemMentorEtapa = totalSemMentor;

  const etapas: EtapaMonitoramento[] = [
    {
      id: "inscricoes",
      titulo: "Inscrições e comprovantes",
      descricao: "Validação do vínculo dos participantes",
      estado: "PENDENTE",
      total: 0,
      concluidos: 0,
      pendentes: 0,
      detalhe: "Indicadores disponíveis na tela de Comprovantes.",
      href: "/admin/comprovantes",
    },
    {
      id: "equipes",
      titulo: "Equipes e homologação",
      descricao: "Formação, composição e homologação",
      estado: estadoPorContagem(equipes.length, resultadoHomologado ? equipes.length : 0),
      total: equipes.length,
      concluidos: resultadoHomologado ? equipes.length : 0,
      pendentes: resultadoHomologado ? 0 : equipes.length,
      detalhe: aprovadas.homologado
        ? `${equipes.length} equipe(s) aprovadas no resultado científico.`
        : "Resultado científico ainda não homologado.",
      href: "/admin/monitoramento/equipes",
    },
    {
      id: "propostas",
      titulo: "Propostas enviadas",
      descricao: "Propostas recebidas e distribuídas",
      estado: estadoPorContagem(totalPropostas, totalPropostas),
      total: totalPropostas,
      concluidos: totalPropostas,
      pendentes: 0,
      detalhe: `${totalPropostas} proposta(s) na edição.`,
      href: "/admin/monitoramento/propostas",
    },
    {
      id: "distribuicao",
      titulo: "Distribuição científica",
      descricao: "Propostas com avaliadores designados",
      estado: estadoPorContagem(totalPropostas, totalPropostas - semAvaliador),
      total: totalPropostas,
      concluidos: totalPropostas - semAvaliador,
      pendentes: semAvaliador,
      detalhe:
        semAvaliador > 0
          ? `${semAvaliador} proposta(s) sem avaliador.`
          : "Todas as propostas têm avaliador.",
      href: "/admin/avaliacoes",
    },
    {
      id: "avaliacoes",
      titulo: "Avaliações científicas",
      descricao: "Avaliações enviadas pelo comitê",
      estado: estadoPorContagem(
        totalAvaliacoesEsperadas,
        totalAvaliacoesEnviadas
      ),
      total: totalAvaliacoesEsperadas,
      concluidos: totalAvaliacoesEnviadas,
      pendentes: Math.max(
        0,
        totalAvaliacoesEsperadas - totalAvaliacoesEnviadas
      ),
      detalhe: `${avaliacoesCompletas} proposta(s) completas, ${avaliacoesPendentes} pendente(s).`,
      href: "/admin/avaliacoes",
    },
    {
      id: "resultado",
      titulo: "Resultado científico",
      descricao: "Homologação e divulgação",
      estado: resultadoHomologado
        ? "CONCLUIDA"
        : resultadoPodeHomologar
          ? "EM_ANDAMENTO"
          : "PENDENTE",
      total: 1,
      concluidos: resultadoHomologado ? 1 : 0,
      pendentes: resultadoHomologado ? 0 : 1,
      detalhe: resultadoHomologado
        ? "Resultado homologado."
        : resultadoPodeHomologar
          ? "Pronto para homologar."
          : `${resultadoPendencias} pendência(s) para homologar.`,
      href: "/admin/monitoramento/resultado",
    },
    {
      id: "mentoria",
      titulo: "Mentoria e entregas",
      descricao: "Marcos, entregas e mentores",
      estado:
        equipes.length === 0
          ? "BLOQUEADA"
          : estadoPorContagem(equipes.length, equipes.length - equipesSemMentorEtapa),
      total: equipes.length,
      concluidos: equipes.length - equipesSemMentorEtapa,
      pendentes: equipesSemMentorEtapa,
      detalhe:
        equipes.length === 0
          ? "Aguarda equipes aprovadas."
          : `${marcosCriados} marco(s) e ${equipesSemMentorEtapa} equipe(s) sem mentor.`,
      href: "/admin/monitoramento/mentoria",
    },
    {
      id: "submissao-final",
      titulo: "Submissão final",
      descricao: "Relatórios e repositórios finais",
      estado: equipes.length === 0 ? "BLOQUEADA" : "PENDENTE",
      total: equipes.length,
      concluidos: 0,
      pendentes: equipes.length,
      detalhe:
        equipes.length === 0
          ? "Aguarda equipes aprovadas."
          : "Detalhamento por equipe será exibido na tela da etapa.",
      href: "/admin/mentoria/marcos",
    },
    {
      id: "avaliacao-tecnica",
      titulo: "Comitê técnico",
      descricao: "Projetos finais e avaliação técnica",
      estado:
        projetos.length === 0
          ? "BLOQUEADA"
          : estadoPorContagem(projetos.length, projetos.length - semAvaliadorTecnico),
      total: projetos.length,
      concluidos: projetos.length - semAvaliadorTecnico,
      pendentes: semAvaliadorTecnico,
      detalhe:
        projetos.length === 0
          ? "Aguarda a homologação científica."
          : `${semAvaliadorTecnico} projeto(s) sem avaliador e ${prontosTecnicos} pronto(s).`,
      href: "/admin/avaliacao-tecnica",
    },
    {
      id: "nota-final",
      titulo: "Nota final e ranking",
      descricao: "Pesos, ranking e divulgação",
      estado: pesosConfigurados
        ? pendenciasRanking > 0
          ? "EM_ANDAMENTO"
          : "CONCLUIDA"
        : "PENDENTE",
      total: 1,
      concluidos: pesosConfigurados && pendenciasRanking === 0 ? 1 : 0,
      pendentes: pesosConfigurados && pendenciasRanking === 0 ? 0 : 1,
      detalhe: pesosConfigurados
        ? `${pendenciasRanking} pendência(s) no ranking.`
        : "Pesos da nota final não configurados.",
      href: "/admin/nota-final",
    },
  ];

  const alertas: AlertaMonitoramento[] = [];

  if (semAvaliador > 0) {
    alertas.push({
      id: "sem-avaliador",
      titulo: "Propostas sem avaliador",
      descricao: "Propostas enviadas que ainda não foram distribuídas.",
      quantidade: semAvaliador,
      tom: "critico",
      href: "/admin/avaliacoes",
    });
  }

  if (avaliacoesPendentes > 0) {
    alertas.push({
      id: "avaliacoes-pendentes",
      titulo: "Avaliações científicas pendentes",
      descricao: "Propostas com avaliadores designados e avaliação incompleta.",
      quantidade: avaliacoesPendentes,
      tom: "atencao",
      href: "/admin/avaliacoes",
    });
  }

  if (equipesSemMentorEtapa > 0) {
    alertas.push({
      id: "sem-mentor",
      titulo: "Equipes sem mentor",
      descricao: "Equipes aprovadas que ainda não têm mentor atribuído.",
      quantidade: equipesSemMentorEtapa,
      tom: "critico",
      href: "/admin/mentoria",
    });
  }

  if (semAvaliadorTecnico > 0) {
    alertas.push({
      id: "tecnico-sem-avaliador",
      titulo: "Projetos finais sem avaliador",
      descricao: "Projetos que ainda não receberam avaliador técnico.",
      quantidade: semAvaliadorTecnico,
      tom: "critico",
      href: "/admin/avaliacao-tecnica",
    });
  }

  if (resultadoPodeHomologar && !resultadoHomologado) {
    alertas.push({
      id: "resultado-pronto",
      titulo: "Resultado pronto para homologar",
      descricao: "Todas as avaliações foram concluídas.",
      quantidade: 1,
      tom: "info",
      href: "/admin/resultado",
    });
  }

  if (!pesosConfigurados && totalPropostas > 0) {
    alertas.push({
      id: "pesos",
      titulo: "Pesos da nota final não configurados",
      descricao: "Defina os pesos antes de liberar o ranking.",
      quantidade: 1,
      tom: "atencao",
      href: "/admin/nota-final",
    });
  }

  const concluidas = etapas.filter((e) => e.estado === "CONCLUIDA").length;
  const percentualGeral = percentual(concluidas, etapas.length);

  return {
    hackathonId,
    etapas,
    alertas,
    percentualGeral,
    totalEquipes: equipes.length,
    totalPropostas,
    totalPendencias: alertas.reduce((acc, a) => acc + a.quantidade, 0),
    atualizadoEm: new Date().toISOString(),
  };
}

/* ───────────────────────────── Rótulos ───────────────────────────── */

export const ROTULO_ESTADO: Record<EstadoEtapa, string> = {
  CONCLUIDA: "Concluída",
  EM_ANDAMENTO: "Em andamento",
  PENDENTE: "Pendente",
  BLOQUEADA: "Bloqueada",
};

export function corDoEstado(estado: EstadoEtapa): string {
  if (estado === "CONCLUIDA") return "border-emerald-300 bg-emerald-50";
  if (estado === "EM_ANDAMENTO") return "border-amber-300 bg-amber-50";
  if (estado === "BLOQUEADA") return "border-gray-300 bg-gray-100";
  return "border-sky-300 bg-sky-50";
}

export function badgeDoEstado(estado: EstadoEtapa): string {
  if (estado === "CONCLUIDA") return "bg-emerald-600 text-white";
  if (estado === "EM_ANDAMENTO") return "bg-amber-500 text-white";
  if (estado === "BLOQUEADA") return "bg-gray-500 text-white";
  return "bg-sky-600 text-white";
}

/* ───────────────────────────── Detalhe: propostas ───────────────────────────── */

export type SituacaoProposta =
  | "SEM_AVALIADOR"
  | "AGUARDANDO"
  | "PARCIAL"
  | "COMPLETA";

export interface AvaliadorDaProposta {
  id: string;
  nome: string | null;
  email: string;
}

export interface PropostaMonitorada {
  submissao_id: string;
  equipe_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  tema_titulo: string | null;
  avaliadores_designados: number;
  avaliacoes_enviadas: number;
  nota_media: string | number | null;
  situacao: SituacaoProposta;
  avaliadores: AvaliadorDaProposta[];
}

export interface DetalhePropostas {
  hackathonId: string;
  propostas: PropostaMonitorada[];
  total: number;
  semAvaliador: number;
  aguardando: number;
  parciais: number;
  completas: number;
}

function situacaoDaProposta(
  designados: number,
  enviadas: number
): SituacaoProposta {
  if (designados === 0) return "SEM_AVALIADOR";
  if (enviadas === 0) return "AGUARDANDO";
  if (enviadas < designados) return "PARCIAL";
  return "COMPLETA";
}

export const ROTULO_SITUACAO_PROPOSTA: Record<SituacaoProposta, string> = {
  SEM_AVALIADOR: "Sem avaliador",
  AGUARDANDO: "Aguardando avaliação",
  PARCIAL: "Avaliação parcial",
  COMPLETA: "Completa",
};

export async function detalhePropostas(
  hackathonId: string
): Promise<DetalhePropostas> {
  const [resultado, designacoes] = await Promise.all([
    seguro<ResultadoAvaliacao | null>(
      resultadoAdmin.consultar(hackathonId),
      null
    ),
    seguro<PropostaDesignadaAdmin[]>(
      distribuicaoApi.designacoes(hackathonId),
      []
    ),
  ]);

  const avaliadoresPorSubmissao = new Map(
    designacoes.map((d) => [d.submissao_id, d.avaliadores ?? []])
  );

  const propostas: PropostaMonitorada[] = (resultado?.propostas ?? []).map(
    (p) => {
      const avaliadores = avaliadoresPorSubmissao.get(p.submissao_id) ?? [];

      return {
        submissao_id: p.submissao_id,
        equipe_id: p.equipe_id,
        equipe_nome: p.equipe_nome ?? null,
        titulo: p.titulo ?? null,
        tema_titulo: p.tema_titulo ?? null,
        avaliadores_designados: p.avaliadores_designados ?? 0,
        avaliacoes_enviadas: p.avaliacoes_enviadas ?? 0,
        nota_media: p.nota_media ?? null,
        situacao: situacaoDaProposta(
          p.avaliadores_designados ?? 0,
          p.avaliacoes_enviadas ?? 0
        ),
        avaliadores: avaliadores.map((a) => ({
          id: a.id,
          nome: a.nome ?? null,
          email: a.email,
        })),
      };
    }
  );

  return {
    hackathonId,
    propostas,
    total: propostas.length,
    semAvaliador: propostas.filter((p) => p.situacao === "SEM_AVALIADOR")
      .length,
    aguardando: propostas.filter((p) => p.situacao === "AGUARDANDO").length,
    parciais: propostas.filter((p) => p.situacao === "PARCIAL").length,
    completas: propostas.filter((p) => p.situacao === "COMPLETA").length,
  };
}

/* ─────────────────────────── Detalhe: equipes ─────────────────────────── */

export interface EquipeMonitorada {
  id: string;
  nome: string;
  lider: string | null;
  email_lider: string | null;
  instituicao: string | null;
  membros: number;
  homologada: boolean;
  mentor: string | null;
  aprovada_cientifica: boolean;
}

export interface DetalheEquipes {
  hackathonId: string;
  equipes: EquipeMonitorada[];
  total: number;
  homologadas: number;
  pendentes: number;
  semMentor: number;
  aprovadas: number;
  resultadoHomologado: boolean;
}

type EquipeAprovadaBruta = {
  equipe_id?: string | null;
  id?: string | null;
  nome?: string | null;
  nome_equipe?: string | null;
  equipe_nome?: string | null;
  lider?: string | { nome?: string | null; email?: string | null } | null;
  lider_nome?: string | null;
  lider_email?: string | null;
  instituicao?: string | null;
  membros?: unknown[] | null;
};

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim().length > 0 ? valor : null;
}

function nomeDoMentor(valor: unknown): string | null {
  if (!valor || typeof valor !== "object") return null;

  const objeto = valor as Record<string, unknown>;
  const mentor = objeto.mentor;

  if (mentor && typeof mentor === "object") {
    const nome = (mentor as Record<string, unknown>).nome;
    if (typeof nome === "string" && nome.trim()) return nome;
  }

  return texto(objeto.mentor_nome) ?? texto(objeto.nome);
}

export async function detalheEquipes(
  hackathonId: string
): Promise<DetalheEquipes> {
  const aprovadas = await seguro<{
    homologado: boolean;
    equipes: EquipeAprovadaBruta[];
  }>(
    mentoria.equipesAprovadas(hackathonId) as unknown as Promise<{
      homologado: boolean;
      equipes: EquipeAprovadaBruta[];
    }>,
    { homologado: false, equipes: [] }
  );

  const lista = aprovadas.equipes ?? [];

  console.log("EQUIPES APROVADAS:", lista);

  const mentores = await Promise.all(
    lista.map(async (equipe) => {
      const id = texto(equipe.equipe_id) ?? texto(equipe.id);
      if (!id) return null;

      const atual = await seguro<unknown>(mentoria.atual(id), null);
      return nomeDoMentor(atual);
    })
  );

  const equipes: EquipeMonitorada[] = lista.map((equipe, indice) => {
    const liderObjeto =
      equipe.lider && typeof equipe.lider === "object" ? equipe.lider : null;

    return {
      id:
        texto(equipe.equipe_id) ??
        texto(equipe.id) ??
        `equipe-${indice}`,
      nome:
        texto(equipe.equipe_nome) ??
        texto(equipe.nome) ??
        texto(equipe.nome_equipe) ??
        "Equipe sem nome",
      lider:
        liderObjeto?.nome ??
        equipe.lider_nome ??
        texto(equipe.lider) ??
        null,
      email_lider: liderObjeto?.email ?? equipe.lider_email ?? null,
      instituicao: equipe.instituicao ?? null,
      membros: Array.isArray(equipe.membros) ? equipe.membros.length : 0,
      homologada: aprovadas.homologado,
      mentor: mentores[indice] ?? null,
      aprovada_cientifica: true,
    };
  });

  const homologadas = equipes.filter((e) => e.homologada).length;

  return {
    hackathonId,
    equipes,
    total: equipes.length,
    homologadas,
    pendentes: equipes.length - homologadas,
    semMentor: equipes.filter((e) => !e.mentor).length,
    aprovadas: equipes.length,
    resultadoHomologado: aprovadas.homologado,
  };
}

/* ─────────────────────────── Detalhe: resultado ─────────────────────────── */

export interface PropostaResultado {
  submissao_id: string;
  equipe_nome: string | null;
  titulo: string | null;
  tema_titulo: string | null;
  nota_media: string | number | null;
  avaliadores_designados: number;
  avaliacoes_enviadas: number;
  completa: boolean;
  aprovada: boolean | null;
}

export interface DetalheResultado {
  hackathonId: string;
  homologado: boolean;
  podeHomologar: boolean;
  pendencias: string[];
  propostas: PropostaResultado[];
  total: number;
  avaliadas: number;
  pendentes: number;
  mediaGeral: number | null;
  aprovadas: number;
}

type PendenciaResultado = string | { mensagem?: string | null; descricao?: string | null };

export async function detalheResultado(
  hackathonId: string
): Promise<DetalheResultado> {
  const resultado = await seguro<ResultadoAvaliacao | null>(
    resultadoAdmin.consultar(hackathonId),
    null
  );

  const propostas: PropostaResultado[] = (resultado?.propostas ?? [])
    .map((p) => {
      const designados = p.avaliadores_designados ?? 0;
      const enviadas = p.avaliacoes_enviadas ?? 0;
      const bruta = p as unknown as { aprovada?: boolean | null };

      return {
        submissao_id: p.submissao_id,
        equipe_nome: p.equipe_nome ?? null,
        titulo: p.titulo ?? null,
        tema_titulo: p.tema_titulo ?? null,
        nota_media: p.nota_media ?? null,
        avaliadores_designados: designados,
        avaliacoes_enviadas: enviadas,
        completa: designados > 0 && enviadas >= designados,
        aprovada: bruta.aprovada ?? null,
      };
    })
    .sort((a, b) => {
      const notaA = Number(a.nota_media ?? 0);
      const notaB = Number(b.nota_media ?? 0);
      return notaB - notaA;
    });

  const notas = propostas
    .map((p) => Number(p.nota_media))
    .filter((n) => Number.isFinite(n) && n > 0);

  const mediaGeral =
    notas.length > 0
      ? notas.reduce((acc, n) => acc + n, 0) / notas.length
      : null;

  const pendencias = ((resultado?.pendencias ?? []) as PendenciaResultado[])
    .map((p) =>
      typeof p === "string" ? p : p.mensagem ?? p.descricao ?? null
    )
    .filter((p): p is string => Boolean(p));

  return {
    hackathonId,
    homologado: resultado?.homologado ?? false,
    podeHomologar: resultado?.pode_homologar ?? false,
    pendencias,
    propostas,
    total: propostas.length,
    avaliadas: propostas.filter((p) => p.completa).length,
    pendentes: propostas.filter((p) => !p.completa).length,
    mediaGeral,
    aprovadas: propostas.filter((p) => p.aprovada === true).length,
  };
}

/* ─────────────────────────── Detalhe: mentoria ─────────────────────────── */

export interface EquipeComMentor {
  id: string;
  nome: string;
  mentor: string | null;
}

export interface MarcoMonitorado {
  id: string;
  titulo: string;
  descricao: string | null;
  prazo: string | null;
  status: string;
  obrigatorio: boolean;
  entregues: number;
  totalEquipes: number;
}

export interface DetalheMentoria {
  hackathonId: string;
  equipes: EquipeComMentor[];
  marcos: MarcoMonitorado[];
  totalEquipes: number;
  comMentor: number;
  semMentor: number;
  totalMarcos: number;
  marcosConcluidos: number;
}

type EquipeAprovadaMentoria = {
  equipe_id?: string | null;
  id?: string | null;
  equipe_nome?: string | null;
  nome?: string | null;
  nome_equipe?: string | null;
};

type MarcoBruto = {
  id?: string | null;
  titulo?: string | null;
  nome?: string | null;
  descricao?: string | null;
  prazo?: string | null;
  data_limite?: string | null;
  data?: string | null;
  status?: string | null;
  obrigatorio?: boolean | null;
};

export async function detalheMentoria(
  hackathonId: string
): Promise<DetalheMentoria> {
  const [aprovadas, marcosBrutos, mentores] = await Promise.all([
    seguro<{ homologado: boolean; equipes: EquipeAprovadaMentoria[] }>(
      mentoria.equipesAprovadas(hackathonId) as unknown as Promise<{
        homologado: boolean;
        equipes: EquipeAprovadaMentoria[];
      }>,
      { homologado: false, equipes: [] }
    ),
    seguro<MarcoBruto[]>(
      marcosAdmin.listar(hackathonId) as unknown as Promise<MarcoBruto[]>,
      []
    ),
    seguro<Mentor[]>(mentoresAdmin.listarTodos(), []),
  ]);

  const lista = aprovadas.equipes ?? [];

  const entregasPorEquipe = await Promise.all(
  lista.map(async (equipe) => {
    const equipeId = texto(equipe.equipe_id) ?? texto(equipe.id);
    if (!equipeId) return { equipeId: null, lista: [] as Awaited<ReturnType<typeof entregas.listar>> };

    return {
      equipeId,
      lista: await seguro<Awaited<ReturnType<typeof entregas.listar>>>(
        entregas.listar(equipeId),
        []
      ),
    };
  })
);

const entregasPorMarco = new Map<string, Set<string>>();

for (const item of entregasPorEquipe) {
  if (!item.equipeId) continue;
  for (const entrega of item.lista) {
    const equipesDoMarco = entregasPorMarco.get(entrega.marco_id) ?? new Set<string>();
    equipesDoMarco.add(item.equipeId);
    entregasPorMarco.set(entrega.marco_id, equipesDoMarco);
  }
}

  const nomesPorMentor = new Map<string, string>();

  for (const mentor of mentores) {
    nomesPorMentor.set(
      mentor.id,
      texto(mentor.nome) ?? texto(mentor.email) ?? "Mentor"
    );
  }

  const equipes: EquipeComMentor[] = await Promise.all(
    lista.map(async (equipe, indice) => {
      const equipeId = texto(equipe.equipe_id) ?? texto(equipe.id);

      const atual = equipeId
        ? await seguro<Atribuicao | null>(mentoria.atual(equipeId), null)
        : null;

      const vigente = atual && !atual.encerrada_em;

      return {
        id: equipeId ?? `equipe-${indice}`,
        nome:
          texto(equipe.equipe_nome) ??
          texto(equipe.nome) ??
          texto(equipe.nome_equipe) ??
          "Equipe sem nome",
        mentor: vigente
          ? nomesPorMentor.get(atual.mentor_id) ?? "Mentor atribuído"
          : null,
      };
    })
  );

  const totalEquipes = lista.length;

const marcos: MarcoMonitorado[] = marcosBrutos.map((marco, indice) => {
  const id = texto(marco.id) ?? `marco-${indice}`;
  const entregues = entregasPorMarco.get(id)?.size ?? 0;
  const concluido = totalEquipes > 0 && entregues >= totalEquipes;

  return {
    id,
    titulo: texto(marco.titulo) ?? texto(marco.nome) ?? "Marco sem título",
    descricao: texto(marco.descricao),
    prazo: texto(marco.data_limite) ?? texto(marco.prazo) ?? texto(marco.data),
    status: concluido ? "CONCLUIDO" : "PENDENTE",
    obrigatorio: marco.obrigatorio === true,
    entregues,
    totalEquipes,
  };
});

  const semMentor = equipes.filter((e) => !e.mentor).length;

  return {
    hackathonId,
    equipes,
    marcos,
    totalEquipes: equipes.length,
    comMentor: equipes.length - semMentor,
    semMentor,
    totalMarcos: marcos.length,
    marcosConcluidos: marcos.filter((m) => m.status === "CONCLUIDO").length,
  };
}