"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Info,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  btnPerigo,
  btnPrimario,
  btnSecundario,
  campo,
  dataHora,
  rotulo,
  useHackathonsDaOrganizacao,
} from "@/components/mentores/ui";
import { COR_STATUS, ROTULO_STATUS } from "@/components/plataforma/hackathon-util";
import { ApiError, temas as temasApi, type SituacaoEquipe, type TemaItem } from "@/lib/api";
import { ROTULO_PAPEL } from "@/lib/api-admin";
import {
  comunicadosAdmin,
  COR_ESTADO_COMUNICADO,
  CORPO_MAX,
  ETAPAS_SEGMENTO,
  limparSegmento,
  MAX_DESTINATARIOS,
  MAX_ITENS_SEGMENTO,
  PAPEIS_SEGMENTO,
  problemaCorpo,
  problemaTitulo,
  publicacaoEmAndamento,
  resumoSegmento,
  ROTULO_CANAL,
  ROTULO_ESTADO_COMUNICADO,
  ROTULO_ETAPA,
  ROTULO_SITUACAO_EQUIPE,
  SITUACOES_EQUIPE,
  TITULO_MAX,
  type CanalComunicado,
  type Comunicado,
  type DestinatarioComunicado,
  type EquipeDoPainel,
  type EstadoComunicado,
  type EtapaSegmento,
  type PapelSegmento,
  type SegmentoComunicado,
} from "@/lib/api-comunicados";
import { inputLocalParaIso, isoParaInputLocal } from "@/lib/api-conteudo";
import { STATUS_FINAIS } from "@/lib/api-fases";
import { TRILHAS_COM_PREMIO, tituloTrilhaPremiavel } from "@/lib/api-premiacao";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): comunicados da edição (BE-S7-07).
 * Avisos só dentro da plataforma (central de notificações, sem e-mail) para
 * um segmento da edição. Rascunho pode ser editado, agendado, publicado ou
 * cancelado; publicado é final — correção é um novo comunicado. Os
 * destinatários são fixados na primeira tentativa de publicação, e a lista
 * deles é administrativa e auditada.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const LIMITE = 20;
const LIMITE_DESTINATARIOS = 20;

type ModoFormulario =
  | { tipo: "novo" }
  | { tipo: "editar"; comunicado: Comunicado }
  | { tipo: "correcao"; original: Comunicado };

type Confirmacao = { tipo: "publicar" | "concluir" | "cancelar"; comunicado: Comunicado };

interface EquipeSelecionada {
  id: string;
  nome: string | null;
}

function mensagemErro(e: unknown): string {
  return e instanceof Error ? e.message : "Erro inesperado. Tente novamente.";
}

function CaixaSelecao({
  id,
  rotuloTexto,
  marcado,
  desabilitado,
  aoMudar,
  descricao,
}: {
  id: string;
  rotuloTexto: string;
  marcado: boolean;
  desabilitado?: boolean;
  aoMudar: (marcado: boolean) => void;
  descricao?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm ${
        desabilitado ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-emerald-500"
      }`}
    >
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
        checked={marcado}
        disabled={desabilitado}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span>
        <span className="font-semibold text-gray-800">{rotuloTexto}</span>
        {descricao && <span className="block text-xs text-gray-500">{descricao}</span>}
      </span>
    </label>
  );
}

function ConteudoComunicados() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");
  const edicoes = useHackathonsDaOrganizacao(user);

  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [filtroEstado, setFiltroEstado] = useState<"" | EstadoComunicado>("");
  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [versaoLista, setVersaoLista] = useState(0);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [erro, setErro] = useState<unknown>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  /** Relógio da tela, para validar "no futuro" sem reler o relógio no render. */
  const [agora, setAgora] = useState(() => Date.now());

  const [temasCarregados, setTemasCarregados] = useState<{ hackathonId: string; itens: TemaItem[] } | null>(null);
  const [erroTemas, setErroTemas] = useState<string | null>(null);
  /** Nomes de equipes já conhecidos (cache do painel e das buscas), para os resumos. */
  const [nomesEquipes, setNomesEquipes] = useState<Record<string, string>>({});

  const [detalheAbertoId, setDetalheAbertoId] = useState<string | null>(null);
  /** Espelho do detalhe aberto para descartar respostas atrasadas de outro comunicado. */
  const detalheAbertoRef = useRef<string | null>(null);
  const [detalhe, setDetalhe] = useState<Comunicado | null>(null);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [erroDetalhe, setErroDetalhe] = useState<unknown>(null);
  const [detalheCorrigido, setDetalheCorrigido] = useState<Comunicado | null>(null);
  const [carregandoCorrigido, setCarregandoCorrigido] = useState(false);

  const [destinatarios, setDestinatarios] = useState<DestinatarioComunicado[]>([]);
  const [destTotal, setDestTotal] = useState(0);
  const [destDeslocamento, setDestDeslocamento] = useState(0);
  const [destCarregado, setDestCarregado] = useState(false);
  const [destCarregando, setDestCarregando] = useState(false);
  const [destErro, setDestErro] = useState<unknown>(null);

  const [acaoId, setAcaoId] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [erroConfirmacao, setErroConfirmacao] = useState<unknown>(null);

  const [agendamento, setAgendamento] = useState<{ comunicado: Comunicado; valor: string } | null>(null);
  const [erroAgendar, setErroAgendar] = useState<unknown>(null);
  const [enviandoAgendar, setEnviandoAgendar] = useState(false);

  const [formulario, setFormulario] = useState<ModoFormulario | null>(null);
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [papeis, setPapeis] = useState<PapelSegmento[]>([]);
  const [situacoes, setSituacoes] = useState<SituacaoEquipe[]>([]);
  const [etapas, setEtapas] = useState<EtapaSegmento[]>([]);
  const [temaIds, setTemaIds] = useState<string[]>([]);
  const [trilhas, setTrilhas] = useState<string[]>([]);
  const [equipesSelecionadas, setEquipesSelecionadas] = useState<EquipeSelecionada[]>([]);
  const [buscaEquipe, setBuscaEquipe] = useState("");
  const [resultadosBusca, setResultadosBusca] = useState<EquipeDoPainel[] | null>(null);
  const [buscandoEquipes, setBuscandoEquipes] = useState(false);
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const [erroForm, setErroForm] = useState<unknown>(null);
  const [enviandoForm, setEnviandoForm] = useState(false);

  const semEdicoes = edicoes !== null && edicoes.length === 0;
  const inicial =
    edicoes?.find((h) => h.id === hackathonParam) ??
    edicoes?.find((h) => h.status !== null && h.status !== undefined && !STATUS_FINAIS.includes(h.status)) ??
    edicoes?.[0];
  const hackathonId = selecionada ?? inicial?.id ?? "";
  const edicaoAtual = edicoes?.find((h) => h.id === hackathonId);
  const edicaoEncerrada =
    edicaoAtual?.status !== null && edicaoAtual?.status !== undefined && STATUS_FINAIS.includes(edicaoAtual.status);

  const temasDaEdicao = temasCarregados?.hackathonId === hackathonId ? temasCarregados.itens : null;
  const mapaTemas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const tema of temasDaEdicao ?? []) mapa.set(tema.id, tema.titulo);
    return mapa;
  }, [temasDaEdicao]);

  const titulosComunicados = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const c of comunicados) mapa.set(c.id, c.titulo);
    if (detalhe !== null) mapa.set(detalhe.id, detalhe.titulo);
    if (detalheCorrigido !== null) mapa.set(detalheCorrigido.id, detalheCorrigido.titulo);
    return mapa;
  }, [comunicados, detalhe, detalheCorrigido]);

  const resolvedores = {
    temaNome: (temaId: string) => mapaTemas.get(temaId) ?? null,
    equipeNome: (equipeId: string) => nomesEquipes[equipeId] ?? null,
    trilhaTitulo: (codigo: string) => tituloTrilhaPremiavel(codigo),
  };

  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!pronto || !user || !hackathonId) return;
    let vivo = true;
    comunicadosAdmin
      .listar(hackathonId, {
        estado: filtroEstado === "" ? undefined : filtroEstado,
        limite: LIMITE,
        deslocamento,
      })
      .then((pagina) => {
        if (!vivo) return;
        if (pagina.itens.length === 0 && pagina.total > 0 && deslocamento >= pagina.total) {
          // A página ficou vazia (ex.: o último item dela foi cancelado):
          // volta para a última página com itens; o efeito carrega de novo.
          setDeslocamento(Math.max(0, Math.floor((pagina.total - 1) / LIMITE) * LIMITE));
          return;
        }
        setComunicados(pagina.itens);
        setTotal(pagina.total);
        setCarregandoLista(false);
      })
      .catch((e) => {
        if (!vivo) return;
        setErro(e);
        setCarregandoLista(false);
      });
    return () => {
      vivo = false;
    };
  }, [pronto, user, hackathonId, filtroEstado, deslocamento, versaoLista]);

  useEffect(() => {
    if (!pronto || !user || !hackathonId) return;
    let vivo = true;
    temasApi
      .listar(hackathonId, true)
      .then((itens) => {
        if (vivo) setTemasCarregados({ hackathonId, itens });
      })
      .catch(() => {
        if (!vivo) return;
        setTemasCarregados({ hackathonId, itens: [] });
        setErroTemas("Não foi possível carregar os temas desta edição. O filtro por tema fica indisponível até recarregar a página.");
      });
    // Cache de nomes de equipes para os resumos de segmento (melhor esforço:
    // sem ele, os resumos mostram contagens em vez de nomes).
    comunicadosAdmin
      .buscarEquipes(hackathonId, "")
      .then((pagina) => {
        if (!vivo) return;
        setNomesEquipes((anteriores) => {
          const proximos = { ...anteriores };
          for (const equipe of pagina.itens) {
            if (equipe.nome !== null) proximos[equipe.equipe_id] = equipe.nome;
          }
          return proximos;
        });
      })
      .catch(() => {
        // A busca de equipes no formulário mostra o erro se a rota falhar.
      });
    return () => {
      vivo = false;
    };
  }, [pronto, user, hackathonId]);

  const recarregarLista = () => {
    setCarregandoLista(true);
    setVersaoLista((v) => v + 1);
  };

  const limparDestinatarios = () => {
    setDestinatarios([]);
    setDestTotal(0);
    setDestDeslocamento(0);
    setDestCarregado(false);
    setDestErro(null);
  };

  const carregarDetalhe = async (comunicadoId: string) => {
    setCarregandoDetalhe(true);
    setErroDetalhe(null);
    try {
      const dados = await comunicadosAdmin.detalhe(hackathonId, comunicadoId);
      if (detalheAbertoRef.current !== comunicadoId) return;
      setDetalhe(dados);
    } catch (e) {
      if (detalheAbertoRef.current === comunicadoId) setErroDetalhe(e);
    } finally {
      if (detalheAbertoRef.current === comunicadoId) setCarregandoDetalhe(false);
    }
  };

  const alternarDetalhe = (comunicado: Comunicado) => {
    if (detalheAbertoId === comunicado.id) {
      detalheAbertoRef.current = null;
      setDetalheAbertoId(null);
      setDetalhe(null);
      setDetalheCorrigido(null);
      limparDestinatarios();
      return;
    }
    detalheAbertoRef.current = comunicado.id;
    setDetalheAbertoId(comunicado.id);
    setDetalhe(null);
    setDetalheCorrigido(null);
    limparDestinatarios();
    void carregarDetalhe(comunicado.id);
  };

  const abrirDestinatarios = (comunicado: Comunicado) => {
    if (detalheAbertoId !== comunicado.id) alternarDetalhe(comunicado);
  };

  const carregarDestinatarios = async (comunicadoId: string, desloc: number): Promise<boolean> => {
    setDestCarregando(true);
    setDestErro(null);
    try {
      const pagina = await comunicadosAdmin.destinatarios(hackathonId, comunicadoId, {
        limite: LIMITE_DESTINATARIOS,
        deslocamento: desloc,
      });
      setDestinatarios(pagina.itens);
      setDestTotal(pagina.total);
      setDestDeslocamento(desloc);
      setDestCarregado(true);
      return true;
    } catch (e) {
      setDestErro(e);
      return false;
    } finally {
      setDestCarregando(false);
    }
  };

  const verComunicadoCorrigido = async (corrigeId: string) => {
    setCarregandoCorrigido(true);
    try {
      setDetalheCorrigido(await comunicadosAdmin.detalhe(hackathonId, corrigeId));
    } catch (e) {
      setErroDetalhe(e);
    } finally {
      setCarregandoCorrigido(false);
    }
  };

  /* ───────────────────────────── Formulário ───────────────────────────── */

  const preencherSegmento = (segmento: SegmentoComunicado) => {
    setPapeis(segmento.papeis ?? []);
    setSituacoes(segmento.situacao_equipe ?? []);
    setEtapas(segmento.etapa ?? []);
    setTemaIds(segmento.tema_ids ?? []);
    setTrilhas(segmento.trilha_codigos ?? []);
    setEquipesSelecionadas(
      (segmento.equipe_ids ?? []).map((id) => ({ id, nome: nomesEquipes[id] ?? null })),
    );
  };

  const abrirFormulario = (modo: ModoFormulario) => {
    setErroForm(null);
    setBuscaEquipe("");
    setResultadosBusca(null);
    setErroBusca(null);
    if (modo.tipo === "novo") {
      setTitulo("");
      setCorpo("");
      preencherSegmento({});
    } else if (modo.tipo === "editar") {
      setTitulo(modo.comunicado.titulo);
      setCorpo(modo.comunicado.corpo);
      preencherSegmento(modo.comunicado.segmento);
    } else {
      // Correção: mesmo público do original e título sugerido, para revisar.
      setTitulo(`Correção — ${modo.original.titulo}`.slice(0, TITULO_MAX));
      setCorpo("");
      preencherSegmento(modo.original.segmento);
    }
    setFormulario(modo);
  };

  const fecharFormulario = () => {
    if (enviandoForm) return;
    setFormulario(null);
    setErroForm(null);
  };

  const outroPapelMarcado = papeis.some((p) => p !== "PARTICIPANTE");

  const alternarPapel = (papel: PapelSegmento, marcado: boolean) => {
    const proximos = marcado ? [...papeis, papel] : papeis.filter((p) => p !== papel);
    setPapeis(proximos);
    if (proximos.some((p) => p !== "PARTICIPANTE")) {
      // Filtros de equipe só valem para participantes (422 com outro papel).
      setSituacoes([]);
      setEtapas([]);
      setTemaIds([]);
      setTrilhas([]);
      setEquipesSelecionadas([]);
      setResultadosBusca(null);
    }
  };

  const alternarNaLista = <T,>(lista: T[], valor: T, marcado: boolean): T[] =>
    marcado ? [...lista, valor] : lista.filter((v) => v !== valor);

  const buscarEquipes = async () => {
    setBuscandoEquipes(true);
    setErroBusca(null);
    try {
      const pagina = await comunicadosAdmin.buscarEquipes(hackathonId, buscaEquipe);
      setResultadosBusca(pagina.itens);
      setNomesEquipes((anteriores) => {
        const proximos = { ...anteriores };
        for (const equipe of pagina.itens) {
          if (equipe.nome !== null) proximos[equipe.equipe_id] = equipe.nome;
        }
        return proximos;
      });
    } catch (e) {
      setErroBusca(mensagemErro(e));
      setResultadosBusca(null);
    } finally {
      setBuscandoEquipes(false);
    }
  };

  const adicionarEquipe = (equipe: EquipeDoPainel) => {
    if (equipesSelecionadas.some((e) => e.id === equipe.equipe_id)) return;
    if (equipesSelecionadas.length >= MAX_ITENS_SEGMENTO) return;
    setEquipesSelecionadas((anteriores) => [...anteriores, { id: equipe.equipe_id, nome: equipe.nome }]);
  };

  const segmentoDoFormulario = (): SegmentoComunicado =>
    limparSegmento({
      papeis,
      situacao_equipe: situacoes,
      etapa: etapas,
      tema_ids: temaIds,
      trilha_codigos: trilhas,
      equipe_ids: equipesSelecionadas.map((e) => e.id),
    });

  const problemaDoFormulario = (): string | null => {
    const problemaDoTitulo = problemaTitulo(titulo);
    if (problemaDoTitulo !== null) return problemaDoTitulo;
    const problemaDoCorpo = problemaCorpo(corpo);
    if (problemaDoCorpo !== null) return problemaDoCorpo;
    if (temaIds.length > MAX_ITENS_SEGMENTO) {
      return `O segmento aceita no máximo ${MAX_ITENS_SEGMENTO} temas. Desmarque alguns temas.`;
    }
    if (equipesSelecionadas.length > MAX_ITENS_SEGMENTO) {
      return `O segmento aceita no máximo ${MAX_ITENS_SEGMENTO} equipes. Remova algumas equipes.`;
    }
    return null;
  };

  const salvarFormulario = async (): Promise<boolean> => {
    if (formulario === null) return false;
    if (problemaDoFormulario() !== null) return false;
    setEnviandoForm(true);
    setErroForm(null);
    setSucesso(null);
    try {
      const segmento = segmentoDoFormulario();
      const canais: CanalComunicado[] = ["PLATAFORMA"];
      if (formulario.tipo === "editar") {
        const id = formulario.comunicado.id;
        await comunicadosAdmin.editar(hackathonId, id, {
          titulo: titulo.trim(),
          corpo: corpo.trim(),
          segmento,
          canais,
        });
        setSucesso("Rascunho atualizado. Ele continua sem ser enviado até você publicar ou agendar.");
        setFormulario(null);
        recarregarLista();
        if (detalheAbertoId === id) void carregarDetalhe(id);
      } else {
        await comunicadosAdmin.criar(hackathonId, {
          titulo: titulo.trim(),
          corpo: corpo.trim(),
          segmento,
          canais,
          ...(formulario.tipo === "correcao" ? { corrige_comunicado_id: formulario.original.id } : {}),
        });
        setSucesso(
          formulario.tipo === "correcao"
            ? "Correção criada como rascunho, ligada ao comunicado original. Revise e publique para avisar o mesmo público."
            : "Rascunho criado. Revise o texto e o público, e publique ou agende quando estiver pronto.",
        );
        setFormulario(null);
        setFiltroEstado("");
        setDeslocamento(0);
        recarregarLista();
      }
      return true;
    } catch (e) {
      // Em erro, o formulário fica aberto com tudo o que foi digitado.
      setErroForm(e);
      return false;
    } finally {
      setEnviandoForm(false);
    }
  };

  /* ───────────────────────────── Agendar / publicar / cancelar ───────────────────────────── */

  const abrirAgendamento = (comunicado: Comunicado) => {
    setAgendamento({ comunicado, valor: isoParaInputLocal(comunicado.agendado_para) });
    setErroAgendar(null);
    setSucesso(null);
  };

  const problemaDoAgendamento = (): string | null => {
    if (agendamento === null) return null;
    if (agendamento.valor === "") return "Informe a data e a hora da publicação.";
    const instante = new Date(agendamento.valor).getTime();
    if (Number.isNaN(instante)) return "Informe uma data e hora válidas.";
    if (instante <= agora) return "O horário precisa estar no futuro. Para enviar já, use Publicar agora.";
    return null;
  };

  const confirmarAgendamento = async (): Promise<boolean> => {
    if (agendamento === null) return false;
    if (problemaDoAgendamento() !== null) return false;
    if (new Date(agendamento.valor).getTime() <= Date.now()) {
      setErroAgendar(new ApiError(422, "O horário precisa estar no futuro. Ajuste o horário e tente de novo."));
      return false;
    }
    setEnviandoAgendar(true);
    setErroAgendar(null);
    try {
      const atualizado = await comunicadosAdmin.agendar(
        hackathonId,
        agendamento.comunicado.id,
        inputLocalParaIso(agendamento.valor),
      );
      setSucesso(
        `Comunicado agendado para ${dataHora(atualizado.agendado_para)}. O agendador publica no horário (atraso máximo de cerca de 1 minuto) e o público é resolvido na hora da publicação.`,
      );
      setAgendamento(null);
      recarregarLista();
      if (detalheAbertoId === atualizado.id) void carregarDetalhe(atualizado.id);
      return true;
    } catch (e) {
      setErroAgendar(e);
      return false;
    } finally {
      setEnviandoAgendar(false);
    }
  };

  const executarConfirmacao = async (): Promise<boolean> => {
    if (confirmacao === null) return false;
    const alvo = confirmacao.comunicado;
    setAcaoId(alvo.id);
    setErroConfirmacao(null);
    setSucesso(null);
    try {
      if (confirmacao.tipo === "cancelar") {
        await comunicadosAdmin.cancelar(hackathonId, alvo.id);
        setSucesso("Comunicado cancelado. Ele continua no histórico como cancelado e nada é apagado.");
      } else {
        const resultado = await comunicadosAdmin.publicar(hackathonId, alvo.id);
        if (resultado.estado === "PUBLICADO") {
          setSucesso(
            resultado.total_destinatarios !== null
              ? `Comunicado publicado para ${resultado.total_destinatarios} destinatário(s). O aviso já está na central de notificações de cada um.`
              : "Comunicado publicado. O aviso já está na central de notificações dos destinatários.",
          );
        } else {
          setSucesso(
            resultado.entregues !== null && resultado.total_destinatarios !== null
              ? `Publicação em andamento: ${resultado.entregues} de ${resultado.total_destinatarios} avisos entregues. O agendador completa o restante sozinho; você também pode concluir agora.`
              : "Publicação iniciada, mas nem todos os avisos foram criados ainda. O agendador completa o restante sozinho; abra os detalhes para acompanhar.",
          );
        }
      }
      setConfirmacao(null);
      recarregarLista();
      if (detalheAbertoId === alvo.id) {
        limparDestinatarios();
        void carregarDetalhe(alvo.id);
      }
      return true;
    } catch (e) {
      setErroConfirmacao(e);
      return false;
    } finally {
      setAcaoId(null);
    }
  };

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para gerenciar os comunicados.{" "}
          <Link href="/login" className="font-semibold text-emerald-700 underline">
            Entrar
          </Link>
        </p>
      </div>
    );
  }

  const problemaFormulario = formulario !== null ? problemaDoFormulario() : null;
  const camposErroForm = erroForm instanceof ApiError ? erroForm.fields : {};
  const erroCampoSegmento =
    camposErroForm.segmento ??
    camposErroForm.papeis ??
    camposErroForm.situacao_equipe ??
    camposErroForm.etapa ??
    camposErroForm.tema_ids ??
    camposErroForm.trilha_codigos ??
    camposErroForm.equipe_ids;
  const problemaAgendamento = problemaDoAgendamento();
  const camposErroAgendar = erroAgendar instanceof ApiError ? erroAgendar.fields : {};
  const segmentoAtual = formulario !== null ? segmentoDoFormulario() : {};
  const segmentoEhEdicaoInteira = Object.keys(segmentoAtual).length === 0;

  const linhaDatas = (c: Comunicado): string => {
    const partes = [`Criado em ${dataHora(c.criado_em)}`];
    if (c.estado === "AGENDADO" && !publicacaoEmAndamento(c)) partes.push(`Agendado para ${dataHora(c.agendado_para)}`);
    if (publicacaoEmAndamento(c)) {
      partes.push(`Publicação em andamento desde ${dataHora(c.agendado_para)}`);
      if (c.total_destinatarios !== null) partes.push(`${c.total_destinatarios} destinatário(s) fixado(s)`);
    }
    if (c.estado === "PUBLICADO") {
      partes.push(`Publicado em ${dataHora(c.publicado_em)}`);
      if (c.total_destinatarios !== null) partes.push(`para ${c.total_destinatarios} destinatário(s)`);
    }
    if (c.estado === "CANCELADO") partes.push(`Cancelado em ${dataHora(c.cancelado_em)}`);
    return partes.join(" · ");
  };

  const renderSegmentoDetalhado = (segmento: SegmentoComunicado) => {
    const limpo = limparSegmento(segmento);
    if (Object.keys(limpo).length === 0) {
      return (
        <p className="text-sm text-gray-700">
          Edição inteira: todos os participantes, mentores e comitês vinculados a esta edição, com conta ativa.
          Organizador e DEV nunca recebem comunicados.
        </p>
      );
    }
    const linhas: { rotuloLinha: string; valor: string }[] = [];
    if (limpo.papeis !== undefined && limpo.papeis.length > 0) {
      linhas.push({
        rotuloLinha: "Papéis",
        valor: limpo.papeis.map((p) => ROTULO_PAPEL[p] ?? p).join(", "),
      });
    }
    if (limpo.situacao_equipe !== undefined && limpo.situacao_equipe.length > 0) {
      linhas.push({
        rotuloLinha: "Situação da equipe",
        valor: limpo.situacao_equipe.map((s) => ROTULO_SITUACAO_EQUIPE[s] ?? s).join(" ou "),
      });
    }
    if (limpo.etapa !== undefined && limpo.etapa.length > 0) {
      linhas.push({
        rotuloLinha: "Etapa",
        valor: limpo.etapa.map((e) => ROTULO_ETAPA[e] ?? e).join(" ou "),
      });
    }
    if (limpo.tema_ids !== undefined && limpo.tema_ids.length > 0) {
      const nomes = limpo.tema_ids.map((id) => mapaTemas.get(id) ?? null).filter((n): n is string => n !== null);
      linhas.push({
        rotuloLinha: "Temas",
        valor:
          nomes.length === limpo.tema_ids.length
            ? nomes.join(", ")
            : `${limpo.tema_ids.length} tema(s) selecionado(s)${nomes.length > 0 ? `: ${nomes.join(", ")}` : ""}`,
      });
    }
    if (limpo.trilha_codigos !== undefined && limpo.trilha_codigos.length > 0) {
      linhas.push({
        rotuloLinha: "Trilhas",
        valor: limpo.trilha_codigos.map((codigo) => tituloTrilhaPremiavel(codigo)).join(", "),
      });
    }
    if (limpo.equipe_ids !== undefined && limpo.equipe_ids.length > 0) {
      const nomes = limpo.equipe_ids.map((id) => nomesEquipes[id] ?? null).filter((n): n is string => n !== null);
      linhas.push({
        rotuloLinha: "Equipes",
        valor:
          nomes.length === limpo.equipe_ids.length
            ? nomes.join(", ")
            : `${limpo.equipe_ids.length} equipe(s) selecionada(s)${nomes.length > 0 ? `: ${nomes.join(", ")}` : ""}`,
      });
    }
    return (
      <dl className="space-y-1.5 text-sm">
        {linhas.map((linha) => (
          <div key={linha.rotuloLinha} className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-gray-700">{linha.rotuloLinha}:</dt>
            <dd className="text-gray-700">{linha.valor}</dd>
          </div>
        ))}
        <p className="text-xs text-gray-500">Os filtros combinam entre si (E); dentro de um filtro, vale qualquer valor (OU).</p>
      </dl>
    );
  };

  const renderDetalhe = (comunicado: Comunicado) => {
    const dados = detalhe?.id === comunicado.id ? detalhe : null;
    const emAndamento = dados !== null && publicacaoEmAndamento(dados);
    return (
      <div className="mt-4 space-y-4 border-t border-gray-100 pt-4">
        {carregandoDetalhe && dados === null ? (
          <p className="text-sm text-gray-500">Carregando os detalhes…</p>
        ) : erroDetalhe !== null && dados === null ? (
          <ApiErrorAlert erro={erroDetalhe} onClose={() => setErroDetalhe(null)} />
        ) : dados === null ? null : (
          <>
            {emAndamento && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Publicação em andamento: {dados.entregues ?? 0} de {dados.total_destinatarios ?? 0} avisos entregues.
                Os destinatários já estão fixados e o agendador completa o restante sozinho; nesse estado não dá para
                cancelar nem reagendar.
              </p>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500">Texto do comunicado</h4>
              <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800">
                {dados.corpo}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500">Quem recebe</h4>
                <div className="mt-1.5">{renderSegmentoDetalhado(dados.segmento)}</div>
                <p className="mt-2 text-sm text-gray-700">
                  <span className="font-semibold">Canal:</span>{" "}
                  {dados.canais.length > 0
                    ? dados.canais.map((canal) => ROTULO_CANAL[canal as CanalComunicado] ?? "Canal não reconhecido").join(", ")
                    : ROTULO_CANAL.PLATAFORMA}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500">Datas e contagens</h4>
                <dl className="mt-1.5 space-y-1.5 text-sm text-gray-700">
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-semibold">Criado em:</dt>
                    <dd>{dataHora(dados.criado_em)}</dd>
                  </div>
                  {dados.agendado_para !== null && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">Agendado para:</dt>
                      <dd>{dataHora(dados.agendado_para)}</dd>
                    </div>
                  )}
                  {dados.publicado_em !== null && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">Publicado em:</dt>
                      <dd>
                        {dataHora(dados.publicado_em)}
                        {dados.publicado_por === null ? " (pelo agendador)" : ""}
                      </dd>
                    </div>
                  )}
                  {dados.cancelado_em !== null && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">Cancelado em:</dt>
                      <dd>
                        {dataHora(dados.cancelado_em)}
                        {dados.cancelado_por === null ? " (pela plataforma)" : ""}
                      </dd>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-semibold">Destinatários:</dt>
                    <dd>
                      {dados.total_destinatarios === null
                        ? "ainda não fixados (a fixação acontece na primeira tentativa de publicação)"
                        : `${dados.total_destinatarios} fixado(s)${dados.entregues !== null ? `, ${dados.entregues} aviso(s) entregue(s)` : ""}`}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {dados.corrige_comunicado_id !== null && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                <p>
                  Este comunicado corrige{" "}
                  <strong>
                    {titulosComunicados.get(dados.corrige_comunicado_id) ?? "um comunicado publicado anteriormente"}
                  </strong>
                  . O original continua publicado no histórico; esta correção é um aviso novo para o público.
                </p>
                {detalheCorrigido?.id === dados.corrige_comunicado_id ? (
                  <div className="mt-2 rounded-lg border border-sky-200 bg-white p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-gray-900">{detalheCorrigido.titulo}</p>
                      <button
                        type="button"
                        className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                        onClick={() => setDetalheCorrigido(null)}
                        aria-label="Fechar o comunicado corrigido"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {ROTULO_ESTADO_COMUNICADO[detalheCorrigido.estado] ?? detalheCorrigido.estado}
                      {detalheCorrigido.publicado_em !== null ? ` · Publicado em ${dataHora(detalheCorrigido.publicado_em)}` : ""}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{detalheCorrigido.corpo}</p>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${btnSecundario} mt-2`}
                    disabled={carregandoCorrigido}
                    onClick={() => void verComunicadoCorrigido(dados.corrige_comunicado_id as string)}
                  >
                    <Eye className="h-4 w-4" />
                    {carregandoCorrigido ? "Carregando…" : "Ver o comunicado corrigido"}
                  </button>
                )}
              </div>
            )}

            <div>
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
                <Users className="h-4 w-4" />
                Destinatários
              </h4>
              {dados.total_destinatarios === null ? (
                <p className="mt-1.5 text-sm text-gray-600">
                  A lista só existe depois da fixação dos destinatários, na primeira tentativa de publicação. Até lá,
                  ninguém foi avisado por este comunicado.
                </p>
              ) : !destCarregado ? (
                <div className="mt-1.5">
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    A lista de destinatários é administrativa e <strong>cada consulta fica registrada na trilha de
                    auditoria</strong> (quem consultou, qual comunicado e quando). Ela mostra só o nome de cada
                    pessoa, sem e-mails.
                  </p>
                  {destErro !== null && (
                    <div className="mt-2">
                      <ApiErrorAlert erro={destErro} onClose={() => setDestErro(null)} />
                    </div>
                  )}
                  <button
                    type="button"
                    className={`${btnSecundario} mt-2`}
                    disabled={destCarregando}
                    onClick={() => void carregarDestinatarios(dados.id, 0)}
                  >
                    <Users className="h-4 w-4" />
                    {destCarregando ? "Carregando…" : "Entendi — ver destinatários (consulta auditada)"}
                  </button>
                </div>
              ) : (
                <div className="mt-1.5">
                  <p className="text-xs text-gray-500">
                    Consulta registrada na auditoria. {destTotal} destinatário(s) fixado(s) no total; a lista mostra
                    só nomes, sem e-mails. Trocar de página é uma nova consulta auditada.
                  </p>
                  {destErro !== null && (
                    <div className="mt-2">
                      <ApiErrorAlert erro={destErro} onClose={() => setDestErro(null)} />
                    </div>
                  )}
                  {destinatarios.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-600">Nenhum destinatário nesta página.</p>
                  ) : (
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {destinatarios.map((destinatario) => (
                        <li
                          key={destinatario.usuario_id}
                          className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-1.5 text-sm text-gray-700"
                        >
                          {destinatario.nome ?? "Sem nome"}
                        </li>
                      ))}
                    </ul>
                  )}
                  {destTotal > LIMITE_DESTINATARIOS && (
                    <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
                      <span>
                        {destDeslocamento + 1}–{Math.min(destDeslocamento + LIMITE_DESTINATARIOS, destTotal)} de{" "}
                        {destTotal}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={btnSecundario}
                          disabled={destDeslocamento === 0 || destCarregando}
                          onClick={() => void carregarDestinatarios(dados.id, Math.max(0, destDeslocamento - LIMITE_DESTINATARIOS))}
                        >
                          Anterior
                        </button>
                        <button
                          type="button"
                          className={btnSecundario}
                          disabled={destDeslocamento + LIMITE_DESTINATARIOS >= destTotal || destCarregando}
                          onClick={() => void carregarDestinatarios(dados.id, destDeslocamento + LIMITE_DESTINATARIOS)}
                        >
                          Próxima
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const renderAcoes = (c: Comunicado) => {
    const emAcao = acaoId === c.id;
    const emAndamento = publicacaoEmAndamento(c);
    const tituloBloqueio = edicaoEncerrada
      ? "Edição finalizada ou cancelada: criar, agendar e publicar estão bloqueados."
      : undefined;
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {c.estado === "RASCUNHO" && (
          <>
            <button type="button" className={btnSecundario} disabled={emAcao} onClick={() => abrirFormulario({ tipo: "editar", comunicado: c })}>
              <Pencil className="h-4 w-4" />
              Editar
            </button>
            <button
              type="button"
              className={btnSecundario}
              disabled={emAcao || edicaoEncerrada}
              title={tituloBloqueio}
              onClick={() => abrirAgendamento(c)}
            >
              <CalendarClock className="h-4 w-4" />
              Agendar
            </button>
            <button
              type="button"
              className={btnPrimario}
              disabled={emAcao || edicaoEncerrada}
              title={tituloBloqueio}
              onClick={() => {
                setConfirmacao({ tipo: "publicar", comunicado: c });
                setErroConfirmacao(null);
              }}
            >
              <Send className="h-4 w-4" />
              Publicar agora
            </button>
            <button
              type="button"
              className={btnPerigo}
              disabled={emAcao}
              onClick={() => {
                setConfirmacao({ tipo: "cancelar", comunicado: c });
                setErroConfirmacao(null);
              }}
            >
              <Ban className="h-4 w-4" />
              Cancelar
            </button>
          </>
        )}
        {c.estado === "AGENDADO" && !emAndamento && (
          <>
            <button
              type="button"
              className={btnSecundario}
              disabled={emAcao || edicaoEncerrada}
              title={tituloBloqueio}
              onClick={() => abrirAgendamento(c)}
            >
              <CalendarClock className="h-4 w-4" />
              Reagendar
            </button>
            <button
              type="button"
              className={btnPrimario}
              disabled={emAcao || edicaoEncerrada}
              title={tituloBloqueio}
              onClick={() => {
                setConfirmacao({ tipo: "publicar", comunicado: c });
                setErroConfirmacao(null);
              }}
            >
              <Send className="h-4 w-4" />
              Publicar agora
            </button>
            <button
              type="button"
              className={btnPerigo}
              disabled={emAcao}
              onClick={() => {
                setConfirmacao({ tipo: "cancelar", comunicado: c });
                setErroConfirmacao(null);
              }}
            >
              <Ban className="h-4 w-4" />
              Cancelar
            </button>
          </>
        )}
        {emAndamento && (
          <button
            type="button"
            className={btnPrimario}
            disabled={emAcao || edicaoEncerrada}
            title={tituloBloqueio}
            onClick={() => {
              setConfirmacao({ tipo: "concluir", comunicado: c });
              setErroConfirmacao(null);
            }}
          >
            <Send className="h-4 w-4" />
            Concluir publicação
          </button>
        )}
        {c.estado === "PUBLICADO" && (
          <>
            <button
              type="button"
              className={btnSecundario}
              disabled={emAcao || edicaoEncerrada}
              title={tituloBloqueio}
              onClick={() => abrirFormulario({ tipo: "correcao", original: c })}
            >
              <Pencil className="h-4 w-4" />
              Criar correção
            </button>
            <button type="button" className={btnSecundario} disabled={emAcao} onClick={() => abrirDestinatarios(c)}>
              <Users className="h-4 w-4" />
              Ver destinatários
            </button>
          </>
        )}
        <button type="button" className={btnSecundario} onClick={() => alternarDetalhe(c)}>
          {detalheAbertoId === c.id ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {detalheAbertoId === c.id ? "Ocultar detalhes" : "Detalhes"}
        </button>
      </div>
    );
  };

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold text-gray-900">Comunicados</h1>
        <p className="mt-1 text-sm text-gray-600">
          Avisos oficiais da edição na central de notificações da plataforma (sem e-mail), para toda a edição ou para
          um segmento dela. Escreva como rascunho, revise o público e publique na hora ou agende.
        </p>
      </header>

      <div className={cartao}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-56 flex-1">
            <label className={rotulo} htmlFor="com-edicao">
              Edição
            </label>
            <select
              id="com-edicao"
              className={campo}
              value={hackathonId}
              onChange={(e) => {
                setSelecionada(e.target.value);
                setDeslocamento(0);
                detalheAbertoRef.current = null;
                setDetalheAbertoId(null);
                setDetalhe(null);
                setDetalheCorrigido(null);
                limparDestinatarios();
                setErro(null);
                setSucesso(null);
                setErroTemas(null);
                setCarregandoLista(true);
              }}
            >
              {(edicoes ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome || "Sem nome"}
                  {h.status ? ` (${ROTULO_STATUS[h.status] ?? h.status})` : ""}
                </option>
              ))}
            </select>
          </div>
          {edicaoAtual?.status && (
            <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${COR_STATUS[edicaoAtual.status]}`}>
              {ROTULO_STATUS[edicaoAtual.status] ?? edicaoAtual.status}
            </span>
          )}
          <button
            type="button"
            className={btnPrimario}
            disabled={!hackathonId || edicaoEncerrada}
            title={edicaoEncerrada ? "Edição finalizada ou cancelada: não aceita novos comunicados." : undefined}
            onClick={() => abrirFormulario({ tipo: "novo" })}
          >
            <Plus className="h-4 w-4" />
            Novo comunicado
          </button>
        </div>
        {semEdicoes && (
          <p className="mt-2 text-sm text-gray-500">
            Nenhuma edição da sua organização ainda. Crie uma edição para enviar comunicados dela aqui.
          </p>
        )}
        {edicaoEncerrada && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Esta edição está {edicaoAtual?.status ? (ROTULO_STATUS[edicaoAtual.status] ?? edicaoAtual.status).toLowerCase() : "encerrada"}:
            criar, agendar e publicar comunicados estão bloqueados. O histórico continua visível, e rascunhos ou
            agendamentos ainda não iniciados podem ser cancelados.
          </p>
        )}
      </div>

      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
      {sucesso !== null && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {sucesso}
        </p>
      )}

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Info className="h-5 w-5 text-emerald-700" />
          Como os comunicados funcionam
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-gray-700">
          <li>O aviso chega só na central de notificações da plataforma. Comunicado não envia e-mail.</li>
          <li>
            O segmento é resolvido e os destinatários são fixados na primeira tentativa de publicação: quem entra na
            edição depois não recebe o aviso. Segmento sem ninguém ou com mais de {MAX_DESTINATARIOS} pessoas é
            recusado na publicação.
          </li>
          <li>
            Comunicado publicado não se edita nem se cancela, e nada é apagado: para corrigir, crie uma correção, que
            é um novo comunicado ligado ao original.
          </li>
          <li>Agendado publica no horário pelo agendador, com atraso máximo de cerca de 1 minuto.</li>
          <li>
            A lista de destinatários é administrativa e auditada: cada consulta fica registrada e a lista nunca mostra
            e-mails, só nomes.
          </li>
        </ul>
      </section>

      <section className={cartao}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <History className="h-5 w-5 text-emerald-700" />
            Comunicados da edição
            {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
          </h2>
          <div>
            <label className={rotulo} htmlFor="com-filtro-estado">
              Filtrar por estado
            </label>
            <select
              id="com-filtro-estado"
              className={campo}
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value as "" | EstadoComunicado);
                setDeslocamento(0);
                setCarregandoLista(true);
              }}
            >
              <option value="">Todos</option>
              <option value="RASCUNHO">Rascunhos</option>
              <option value="AGENDADO">Agendados</option>
              <option value="PUBLICADO">Publicados</option>
              <option value="CANCELADO">Cancelados</option>
            </select>
          </div>
        </div>

        {carregandoLista ? (
          <p className="mt-4 text-sm text-gray-500">Carregando os comunicados…</p>
        ) : comunicados.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">
            {filtroEstado === ""
              ? "Nenhum comunicado nesta edição ainda. Crie o primeiro rascunho com o botão Novo comunicado."
              : `Nenhum comunicado ${ROTULO_ESTADO_COMUNICADO[filtroEstado].toLowerCase()} nesta edição. Troque o filtro para ver os demais.`}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {comunicados.map((c) => (
              <article key={c.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900">
                    <Megaphone className="h-4 w-4 shrink-0 text-emerald-700" />
                    {c.titulo}
                  </h3>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${COR_ESTADO_COMUNICADO[c.estado] ?? "bg-gray-100 text-gray-700"}`}>
                    {ROTULO_ESTADO_COMUNICADO[c.estado] ?? c.estado}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-gray-500">{linhaDatas(c)}</p>
                <p className="mt-1 text-sm text-gray-700">
                  <span className="font-semibold">Quem recebe:</span> {resumoSegmento(c.segmento, resolvedores)}
                </p>
                {c.corrige_comunicado_id !== null && (
                  <p className="mt-1 text-xs font-semibold text-sky-800">
                    Corrige: {titulosComunicados.get(c.corrige_comunicado_id) ?? "um comunicado publicado anteriormente"}
                  </p>
                )}
                {publicacaoEmAndamento(c) && (
                  <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    Publicação em andamento: os destinatários já foram fixados
                    {c.total_destinatarios !== null ? ` (${c.total_destinatarios})` : ""} e o agendador está
                    completando os avisos. Abra os detalhes para ver quantos já foram entregues. Nesse estado não dá
                    para cancelar nem reagendar.
                  </p>
                )}
                {renderAcoes(c)}
                {detalheAbertoId === c.id && renderDetalhe(c)}
              </article>
            ))}
          </div>
        )}

        {total > LIMITE && (
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <span>
              {deslocamento + 1}–{Math.min(deslocamento + LIMITE, total)} de {total}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento === 0 || carregandoLista}
                onClick={() => {
                  setDeslocamento(Math.max(0, deslocamento - LIMITE));
                  setCarregandoLista(true);
                }}
              >
                Anterior
              </button>
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento + LIMITE >= total || carregandoLista}
                onClick={() => {
                  setDeslocamento(deslocamento + LIMITE);
                  setCarregandoLista(true);
                }}
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </section>

      {formulario !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">
                {formulario.tipo === "editar"
                  ? "Editar rascunho"
                  : formulario.tipo === "correcao"
                    ? "Nova correção"
                    : "Novo comunicado"}
              </h2>
              <button
                type="button"
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                onClick={fecharFormulario}
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              {formulario.tipo === "editar"
                ? "Só rascunho pode ser editado. Salvar não envia nada: a publicação é um passo separado."
                : "Salvar cria um rascunho, sem enviar nada. Depois você revisa, agenda ou publica."}
            </p>

            {formulario.tipo === "correcao" && (
              <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                Esta correção fica ligada ao comunicado <strong>{formulario.original.titulo}</strong>, que continua
                publicado no histórico. O público abaixo já vem igual ao do original — ajuste se a correção for para
                outro grupo. Ao publicar, quem receber verá um aviso novo.
              </p>
            )}
            {formulario.tipo === "editar" && formulario.comunicado.corrige_comunicado_id !== null && (
              <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                Este rascunho corrige{" "}
                <strong>
                  {titulosComunicados.get(formulario.comunicado.corrige_comunicado_id) ??
                    "um comunicado publicado anteriormente"}
                </strong>
                . A ligação com o original não muda na edição.
              </p>
            )}
            {camposErroForm.corrige_comunicado_id && (
              <p className="mt-2 text-xs font-semibold text-red-700">{camposErroForm.corrige_comunicado_id}</p>
            )}

            <div className="mt-4">
              <label className={rotulo} htmlFor="com-titulo">
                Título
              </label>
              <input
                id="com-titulo"
                type="text"
                className={campo}
                maxLength={TITULO_MAX}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Mudança no horário da abertura"
              />
              <p className="mt-1 text-xs text-gray-500">
                {titulo.length} de {TITULO_MAX} caracteres. Uma linha só, em texto simples.
              </p>
              {camposErroForm.titulo && <p className="mt-1 text-xs font-semibold text-red-700">{camposErroForm.titulo}</p>}
            </div>

            <div className="mt-4">
              <label className={rotulo} htmlFor="com-corpo">
                Texto do comunicado
              </label>
              <textarea
                id="com-corpo"
                className={campo}
                rows={7}
                maxLength={CORPO_MAX}
                value={corpo}
                onChange={(e) => setCorpo(e.target.value)}
                placeholder="Escreva o aviso em texto simples. As quebras de linha são mantidas na central de notificações."
              />
              <p className="mt-1 text-xs text-gray-500">
                {corpo.length} de {CORPO_MAX} caracteres. Texto simples, sem HTML: marcações como &lt;b&gt; ou
                &lt;p&gt; são recusadas.
              </p>
              {camposErroForm.corpo && <p className="mt-1 text-xs font-semibold text-red-700">{camposErroForm.corpo}</p>}
            </div>

            <fieldset className="mt-5">
              <legend className="text-sm font-bold text-gray-900">Quem recebe</legend>
              <p className="mt-1 text-xs text-gray-500">
                Sem marcar nada, o comunicado vai para a edição inteira. Só recebem pessoas vinculadas a esta edição
                com conta ativa; Organizador e DEV nunca recebem.
              </p>
              <p className={`${rotulo} mt-3`}>Papéis</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PAPEIS_SEGMENTO.map((papel) => (
                  <CaixaSelecao
                    key={papel}
                    id={`com-papel-${papel}`}
                    rotuloTexto={ROTULO_PAPEL[papel] ?? papel}
                    marcado={papeis.includes(papel)}
                    aoMudar={(marcado) => alternarPapel(papel, marcado)}
                  />
                ))}
              </div>

              <p className={`${rotulo} mt-4`}>Filtros de equipe (só participantes)</p>
              {outroPapelMarcado && (
                <p className="mb-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  Com outro papel além de Participante marcado, os filtros de equipe ficam desativados e foram
                  limpos: eles só valem para participantes. Desmarque os outros papéis para usar os filtros de equipe.
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {SITUACOES_EQUIPE.map((situacao) => (
                  <CaixaSelecao
                    key={situacao}
                    id={`com-situacao-${situacao}`}
                    rotuloTexto={ROTULO_SITUACAO_EQUIPE[situacao] ?? situacao}
                    marcado={situacoes.includes(situacao)}
                    desabilitado={outroPapelMarcado}
                    aoMudar={(marcado) => setSituacoes((lista) => alternarNaLista(lista, situacao, marcado))}
                  />
                ))}
              </div>
              <p className={`${rotulo} mt-3`}>Etapa da equipe</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ETAPAS_SEGMENTO.map((etapa) => (
                  <CaixaSelecao
                    key={etapa}
                    id={`com-etapa-${etapa}`}
                    rotuloTexto={ROTULO_ETAPA[etapa] ?? etapa}
                    marcado={etapas.includes(etapa)}
                    desabilitado={outroPapelMarcado}
                    aoMudar={(marcado) => setEtapas((lista) => alternarNaLista(lista, etapa, marcado))}
                  />
                ))}
              </div>

              <p className={`${rotulo} mt-3`}>Temas da edição</p>
              {erroTemas !== null ? (
                <p className="text-sm text-red-700">{erroTemas}</p>
              ) : temasDaEdicao === null ? (
                <p className="text-sm text-gray-500">Carregando os temas…</p>
              ) : temasDaEdicao.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhum tema cadastrado nesta edição.</p>
              ) : (
                <div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2">
                  {temasDaEdicao.map((tema) => (
                    <CaixaSelecao
                      key={tema.id}
                      id={`com-tema-${tema.id}`}
                      rotuloTexto={tema.titulo}
                      descricao={tema.ativo ? undefined : "Tema inativo"}
                      marcado={temaIds.includes(tema.id)}
                      desabilitado={
                        outroPapelMarcado || (!temaIds.includes(tema.id) && temaIds.length >= MAX_ITENS_SEGMENTO)
                      }
                      aoMudar={(marcado) => setTemaIds((lista) => alternarNaLista(lista, tema.id, marcado))}
                    />
                  ))}
                </div>
              )}

              <p className={`${rotulo} mt-3`}>Trilhas do resultado final</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {TRILHAS_COM_PREMIO.map((trilha) => (
                  <CaixaSelecao
                    key={trilha.codigo}
                    id={`com-trilha-${trilha.codigo}`}
                    rotuloTexto={trilha.titulo}
                    marcado={trilhas.includes(trilha.codigo)}
                    desabilitado={outroPapelMarcado}
                    aoMudar={(marcado) => setTrilhas((lista) => alternarNaLista(lista, trilha.codigo, marcado))}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Trilha só vale depois do resultado final: antes disso, o backend recusa o segmento com trilha.
              </p>

              <p className={`${rotulo} mt-3`}>Equipes específicas</p>
              <div className="flex gap-2">
                <input
                  id="com-busca-equipe"
                  type="text"
                  className={campo}
                  maxLength={100}
                  value={buscaEquipe}
                  disabled={outroPapelMarcado}
                  onChange={(e) => setBuscaEquipe(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void buscarEquipes();
                    }
                  }}
                  placeholder="Buscar equipe pelo nome"
                />
                <button
                  type="button"
                  className={`${btnSecundario} shrink-0`}
                  disabled={outroPapelMarcado || buscandoEquipes}
                  onClick={() => void buscarEquipes()}
                >
                  <Search className="h-4 w-4" />
                  {buscandoEquipes ? "Buscando…" : "Buscar"}
                </button>
              </div>
              {erroBusca !== null && <p className="mt-1 text-xs font-semibold text-red-700">{erroBusca}</p>}
              {resultadosBusca !== null && !outroPapelMarcado && (
                resultadosBusca.length === 0 ? (
                  <p className="mt-2 text-sm text-gray-500">Nenhuma equipe encontrada com esse nome nesta edição.</p>
                ) : (
                  <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                    {resultadosBusca.map((equipe) => {
                      const jaSelecionada = equipesSelecionadas.some((e) => e.id === equipe.equipe_id);
                      return (
                        <li
                          key={equipe.equipe_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        >
                          <span className="text-gray-700">
                            <span className="font-semibold text-gray-900">{equipe.nome ?? "Sem nome"}</span>
                            {" · "}
                            {ROTULO_SITUACAO_EQUIPE[equipe.situacao] ?? equipe.situacao}
                            {equipe.tema_titulo !== null ? ` · ${equipe.tema_titulo}` : ""}
                          </span>
                          <button
                            type="button"
                            className={btnSecundario}
                            disabled={jaSelecionada || equipesSelecionadas.length >= MAX_ITENS_SEGMENTO}
                            onClick={() => adicionarEquipe(equipe)}
                          >
                            {jaSelecionada ? "Selecionada" : "Adicionar"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
              {equipesSelecionadas.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-semibold text-gray-700">
                    {equipesSelecionadas.length} equipe(s) selecionada(s) de no máximo {MAX_ITENS_SEGMENTO}:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {equipesSelecionadas.map((equipe) => (
                      <span
                        key={equipe.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900"
                      >
                        {equipe.nome ?? "Equipe selecionada"}
                        <button
                          type="button"
                          className="rounded-full p-0.5 hover:bg-emerald-200"
                          aria-label={`Remover ${equipe.nome ?? "equipe selecionada"}`}
                          onClick={() =>
                            setEquipesSelecionadas((lista) => lista.filter((e) => e.id !== equipe.id))
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {erroCampoSegmento && <p className="mt-2 text-xs font-semibold text-red-700">{erroCampoSegmento}</p>}
            </fieldset>

            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
              <p className="font-semibold">Quem recebe com esta seleção</p>
              <p className="mt-1">
                {segmentoEhEdicaoInteira
                  ? "Edição inteira: todos os participantes, mentores e comitês vinculados a esta edição, com conta ativa."
                  : resumoSegmento(segmentoAtual, resolvedores)}
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                O público é resolvido e fixado na hora da publicação, não agora. Canal: plataforma (central de
                notificações), sem e-mail.
              </p>
              {camposErroForm.canais && <p className="mt-1 text-xs font-semibold text-red-700">{camposErroForm.canais}</p>}
            </div>

            {problemaFormulario !== null && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {problemaFormulario}
              </p>
            )}
            {erroForm !== null && (
              <div className="mt-3">
                <ApiErrorAlert erro={erroForm} onClose={() => setErroForm(null)} />
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={btnSecundario} onClick={fecharFormulario} disabled={enviandoForm}>
                Voltar
              </button>
              <button
                type="button"
                className={btnPrimario}
                disabled={enviandoForm || problemaFormulario !== null}
                onClick={() => void salvarFormulario()}
              >
                {enviandoForm
                  ? "Salvando…"
                  : formulario.tipo === "editar"
                    ? "Salvar alterações"
                    : formulario.tipo === "correcao"
                      ? "Salvar correção como rascunho"
                      : "Salvar rascunho"}
              </button>
            </div>
          </div>
        </div>
      )}

      {agendamento !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">
                {agendamento.comunicado.estado === "AGENDADO" ? "Reagendar comunicado" : "Agendar comunicado"}
              </h2>
              <button
                type="button"
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                onClick={() => {
                  if (!enviandoAgendar) setAgendamento(null);
                }}
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-sm text-gray-700">
              <p>
                <strong>{agendamento.comunicado.titulo}</strong> · Quem recebe:{" "}
                {resumoSegmento(agendamento.comunicado.segmento, resolvedores)}
              </p>
              <p>
                O agendador publica no horário escolhido (atraso máximo de cerca de 1 minuto) e o público é resolvido
                na hora da publicação. Até lá, dá para reagendar, publicar na hora ou cancelar.
              </p>
              {agendamento.comunicado.estado === "AGENDADO" && (
                <p>Horário atual: {dataHora(agendamento.comunicado.agendado_para)}.</p>
              )}
            </div>
            <div className="mt-4">
              <label className={rotulo} htmlFor="com-agendar-para">
                Publicar em
              </label>
              <input
                id="com-agendar-para"
                type="datetime-local"
                className={campo}
                value={agendamento.valor}
                onChange={(e) => setAgendamento({ ...agendamento, valor: e.target.value })}
              />
              <p className="mt-1 text-xs text-gray-500">Horário de Belém; a plataforma grava em UTC. Precisa estar no futuro.</p>
              {camposErroAgendar.agendado_para && (
                <p className="mt-1 text-xs font-semibold text-red-700">{camposErroAgendar.agendado_para}</p>
              )}
            </div>
            {problemaAgendamento !== null && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {problemaAgendamento}
              </p>
            )}
            {erroAgendar !== null && (
              <div className="mt-3">
                <ApiErrorAlert erro={erroAgendar} onClose={() => setErroAgendar(null)} />
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={btnSecundario}
                disabled={enviandoAgendar}
                onClick={() => setAgendamento(null)}
              >
                Voltar
              </button>
              <button
                type="button"
                className={btnPrimario}
                disabled={enviandoAgendar || problemaAgendamento !== null}
                onClick={() => void confirmarAgendamento()}
              >
                <CalendarClock className="h-4 w-4" />
                {enviandoAgendar ? "Agendando…" : agendamento.comunicado.estado === "AGENDADO" ? "Reagendar" : "Agendar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmacao !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">
                {confirmacao.tipo === "cancelar"
                  ? "Cancelar comunicado"
                  : confirmacao.tipo === "concluir"
                    ? "Concluir publicação"
                    : "Publicar comunicado"}
              </h2>
              <button
                type="button"
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                onClick={() => {
                  if (acaoId === null) setConfirmacao(null);
                }}
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-sm text-gray-700">
              <p>
                <strong>{confirmacao.comunicado.titulo}</strong> · Quem recebe:{" "}
                {resumoSegmento(confirmacao.comunicado.segmento, resolvedores)}
              </p>
              {confirmacao.tipo === "publicar" && (
                <>
                  <p>
                    Publicar fixa os destinatários agora: o segmento é resolvido neste momento e quem entrar na
                    edição depois não recebe. O aviso vai para a central de notificações de cada destinatário, sem
                    e-mail.
                  </p>
                  <p>
                    Se o segmento não tiver ninguém ou passar de {MAX_DESTINATARIOS} pessoas, a publicação é recusada
                    e o comunicado continua como está. Depois de publicado, não dá para editar nem cancelar — só
                    criar uma correção.
                  </p>
                </>
              )}
              {confirmacao.tipo === "concluir" && (
                <p>
                  A publicação já começou e os destinatários estão fixados
                  {confirmacao.comunicado.total_destinatarios !== null
                    ? ` (${confirmacao.comunicado.total_destinatarios} no total)`
                    : ""}
                  . Publicar de novo só cria os avisos que faltam, sem duplicar os já entregues. O agendador também
                  completa sozinho; concluir agora só adianta o restante.
                </p>
              )}
              {confirmacao.tipo === "cancelar" && (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
                  Cancelar é definitivo: o comunicado fica no histórico como cancelado, não pode ser reativado e
                  ninguém é avisado por ele. Nada é apagado. Para avisar o mesmo público depois, crie um novo
                  comunicado.
                </p>
              )}
            </div>
            {erroConfirmacao !== null && (
              <div className="mt-3">
                <ApiErrorAlert erro={erroConfirmacao} onClose={() => setErroConfirmacao(null)} />
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={btnSecundario}
                disabled={acaoId !== null}
                onClick={() => setConfirmacao(null)}
              >
                Voltar
              </button>
              <button
                type="button"
                className={confirmacao.tipo === "cancelar" ? btnPerigo : btnPrimario}
                disabled={acaoId !== null}
                onClick={() => void executarConfirmacao()}
              >
                {acaoId !== null
                  ? "Processando…"
                  : confirmacao.tipo === "cancelar"
                    ? "Cancelar comunicado"
                    : confirmacao.tipo === "concluir"
                      ? "Concluir publicação"
                      : "Publicar agora"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function ComunicadosPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoComunicados />
    </Suspense>
  );
}
