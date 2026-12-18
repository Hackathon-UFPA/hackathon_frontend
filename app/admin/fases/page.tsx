"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Flag,
  History,
  Info,
  Lock,
  RotateCcw,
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
import { ApiError } from "@/lib/api";
import { inputLocalParaIso, isoParaInputLocal } from "@/lib/api-conteudo";
import {
  COR_SITUACAO_DA_FASE,
  fasesAdmin,
  justificativaValida,
  JUSTIFICATIVA_MAX,
  JUSTIFICATIVA_MIN,
  motivoNaoProrrogavel,
  ORDEM_STATUS,
  ROTULO_FASE_EDITAL,
  ROTULO_SITUACAO_DA_FASE,
  ROTULO_TIPO_MUDANCA,
  STATUS_FINAIS,
  type FaseNoEdital,
  type FasesDaEdicao,
  type MudancaDeFase,
  type TransicaoPermitida,
} from "@/lib/api-fases";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): fases do edital da edição (BE-S7-05, RF59).
 * O status muda um passo por vez pelas transições que o backend aceita
 * agora; o único retrocesso é reabrir as inscrições, com justificativa e
 * novo prazo. Inscrições, homologação e propostas podem ser prorrogadas
 * (só estendem) enquanto o backend aceitar. Toda mudança fica no
 * histórico, com quem fez, quando e por quê.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const LIMITE = 20;

type Acao =
  | { tipo: "transicao"; transicao: TransicaoPermitida }
  | { tipo: "prorrogacao"; fase: FaseNoEdital };

/** ISO da API (UTC, às vezes sem fuso) → instante comparável. */
function instante(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function ConteudoFases() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");
  const edicoes = useHackathonsDaOrganizacao(user);

  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [dados, setDados] = useState<FasesDaEdicao | null>(null);
  const [historico, setHistorico] = useState<MudancaDeFase[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [acao, setAcao] = useState<Acao | null>(null);
  /** Relógio da tela, para validar "no futuro" sem reler o relógio no render. */
  const [agora, setAgora] = useState(() => Date.now());
  const [justificativa, setJustificativa] = useState("");
  const [novoFim, setNovoFim] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroAcao, setErroAcao] = useState<unknown>(null);

  const semEdicoes = edicoes !== null && edicoes.length === 0;
  const inicial =
    edicoes?.find((h) => h.id === hackathonParam) ??
    edicoes?.find((h) => h.status !== null && h.status !== undefined && !STATUS_FINAIS.includes(h.status)) ??
    edicoes?.[0];
  const hackathonId = selecionada ?? inicial?.id ?? "";
  const edicaoAtual = edicoes?.find((h) => h.id === hackathonId);
  /** Só exibe dados da edição escolhida; os da anterior somem enquanto carrega. */
  const dadosDaEdicao = dados?.hackathon_id === hackathonId ? dados : null;
  const statusAtual = dadosDaEdicao?.status ?? null;
  const terminada = statusAtual !== null && STATUS_FINAIS.includes(statusAtual);
  /** Carregando enquanto os dados em tela não são os da edição escolhida. */
  const carregando = hackathonId !== "" && dadosDaEdicao === null && erro === null;

  const carregarHistorico = useCallback(async (id: string, desloc: number) => {
    const pagina = await fasesAdmin.historico(id, { limite: LIMITE, deslocamento: desloc });
    setHistorico(pagina.itens);
    setTotal(pagina.total);
    setDeslocamento(desloc);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!pronto || !user || !hackathonId) return;
    let vivo = true;
    (async () => {
      try {
        const [fases, pagina] = await Promise.all([
          fasesAdmin.consultar(hackathonId),
          fasesAdmin.historico(hackathonId, { limite: LIMITE, deslocamento: 0 }),
        ]);
        if (!vivo) return;
        setDados(fases);
        setHistorico(pagina.itens);
        setTotal(pagina.total);
        setDeslocamento(0);
      } catch (e) {
        if (vivo) setErro(e);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pronto, user, hackathonId]);

  const mudarPagina = async (novoDeslocamento: number) => {
    setErro(null);
    try {
      await carregarHistorico(hackathonId, novoDeslocamento);
    } catch (e) {
      setErro(e);
    }
  };

  const abrirAcao = (nova: Acao) => {
    setAcao(nova);
    setJustificativa("");
    setErroAcao(null);
    if (nova.tipo === "prorrogacao") {
      setNovoFim(isoParaInputLocal(nova.fase.fim));
    } else if (nova.transicao.exige_novo_fim_inscricoes) {
      const inscricoes = dados?.fases.find((f) => f.fase === "INSCRICOES");
      setNovoFim(isoParaInputLocal(inscricoes?.fim));
    } else {
      setNovoFim("");
    }
  };

  const fecharAcao = () => {
    if (enviando) return;
    setAcao(null);
    setErroAcao(null);
  };

  /** Validações que espelham o backend, para a tela prevenir o 409/422. */
  const problemaDoFormulario = (): string | null => {
    if (!acao || !dadosDaEdicao) return null;
    const novoFimMs = novoFim ? new Date(novoFim).getTime() : null;
    const fimDoEvento = instante(edicaoAtual?.data_fim);

    if (acao.tipo === "transicao") {
      const t = acao.transicao;
      if (t.exige_justificativa && !justificativaValida(justificativa)) {
        return `A justificativa é obrigatória e precisa ter de ${JUSTIFICATIVA_MIN} a ${JUSTIFICATIVA_MAX} caracteres.`;
      }
      if (!t.exige_justificativa && justificativa.trim() !== "" && !justificativaValida(justificativa)) {
        return `Se informar uma justificativa, ela precisa ter de ${JUSTIFICATIVA_MIN} a ${JUSTIFICATIVA_MAX} caracteres.`;
      }
      if (t.exige_novo_fim_inscricoes) {
        if (novoFimMs === null || Number.isNaN(novoFimMs)) return "Informe o novo fim das inscrições.";
        if (novoFimMs <= agora) return "O novo fim das inscrições precisa estar no futuro.";
        const homologacao = dadosDaEdicao.fases.find((f) => f.fase === "HOMOLOGACAO");
        const fimHomologacao = instante(homologacao?.fim);
        if (fimHomologacao !== null && novoFimMs > fimHomologacao) {
          return `O novo fim das inscrições não pode passar do fim da homologação (${dataHora(homologacao?.fim)}). Prorrogue a homologação antes de reabrir.`;
        }
        if (fimDoEvento !== null && novoFimMs > fimDoEvento) {
          return `O novo fim das inscrições não pode passar do fim do evento (${dataHora(edicaoAtual?.data_fim)}).`;
        }
      }
      return null;
    }

    const fase = acao.fase;
    if (!justificativaValida(justificativa)) {
      return `A justificativa é obrigatória e precisa ter de ${JUSTIFICATIVA_MIN} a ${JUSTIFICATIVA_MAX} caracteres.`;
    }
    if (novoFimMs === null || Number.isNaN(novoFimMs)) return "Informe o novo fim da fase.";
    const fimAtual = instante(fase.fim);
    if (fimAtual !== null && novoFimMs <= fimAtual) {
      return `A prorrogação só estende: o novo fim precisa ser depois do atual (${dataHora(fase.fim)}).`;
    }
    if (novoFimMs <= agora) return "O novo fim precisa estar no futuro.";
    if (fimDoEvento !== null && novoFimMs > fimDoEvento) {
      return `O novo fim não pode passar do fim do evento (${dataHora(edicaoAtual?.data_fim)}).`;
    }
    return null;
  };

  const executarAcao = async (): Promise<boolean> => {
    if (!acao || !dadosDaEdicao) return false;
    if (problemaDoFormulario() !== null) return false;
    // O relógio da tela anda de 30 em 30 s; confere de novo no envio para
    // não mandar um prazo que venceu enquanto o modal estava aberto.
    if (novoFim && new Date(novoFim).getTime() <= agora) {
      setErroAcao(new ApiError(422, "O novo fim precisa estar no futuro. Ajuste o horário e tente de novo."));
      return false;
    }
    setEnviando(true);
    setErroAcao(null);
    try {
      let resposta: FasesDaEdicao;
      let mensagem: string;
      if (acao.tipo === "transicao") {
        const t = acao.transicao;
        resposta = await fasesAdmin.transicionar(hackathonId, {
          status_destino: t.status_destino,
          ...(justificativa.trim() !== "" ? { justificativa: justificativa.trim() } : {}),
          ...(t.exige_novo_fim_inscricoes ? { novo_fim_inscricoes: inputLocalParaIso(novoFim) } : {}),
        });
        mensagem =
          t.tipo === "REABERTURA"
            ? `Inscrições reabertas até ${dataHora(resposta.fases.find((f) => f.fase === "INSCRICOES")?.fim)}.`
            : `Status alterado para ${ROTULO_STATUS[t.status_destino] ?? t.status_destino}.`;
      } else {
        resposta = await fasesAdmin.prorrogar(hackathonId, acao.fase.fase, {
          novo_fim: inputLocalParaIso(novoFim),
          justificativa: justificativa.trim(),
        });
        mensagem = `${ROTULO_FASE_EDITAL[acao.fase.fase]} prorrogada até ${dataHora(
          resposta.fases.find((f) => f.fase === acao.fase.fase)?.fim,
        )}.`;
      }
      setDados(resposta);
      setSucesso(mensagem);
      setAcao(null);
      setJustificativa("");
      setNovoFim("");
      try {
        await carregarHistorico(hackathonId, 0);
      } catch (e) {
        // A mudança já foi registrada; só o histórico não recarregou.
        setErro(e);
      }
      return true;
    } catch (e) {
      setErroAcao(e);
      return false;
    } finally {
      setEnviando(false);
    }
  };

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para gerenciar as fases do edital.{" "}
          <Link href="/login" className="font-semibold text-emerald-700 underline">
            Entrar
          </Link>
        </p>
      </div>
    );
  }

  const problema = problemaDoFormulario();
  const camposErro = erroAcao instanceof ApiError ? erroAcao.fields : {};

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold text-gray-900">Fases do edital</h1>
        <p className="mt-1 text-sm text-gray-600">
          Controle o status da edição, reabra as inscrições e prorrogue prazos. Cada mudança fica registrada no
          histórico, com responsável, data, hora e justificativa.
        </p>
      </header>

      <div className={cartao}>
        <label className={rotulo} htmlFor="fases-edicao">
          Edição
        </label>
        <select
          id="fases-edicao"
          className={campo}
          value={hackathonId}
          onChange={(e) => {
            setSelecionada(e.target.value);
            setAcao(null);
            setErro(null);
            setSucesso(null);
          }}
        >
          {(edicoes ?? []).map((h) => (
            <option key={h.id} value={h.id}>
              {h.nome || "Sem nome"}
              {h.status ? ` (${ROTULO_STATUS[h.status] ?? h.status})` : ""}
            </option>
          ))}
        </select>
        {semEdicoes && (
          <p className="mt-2 text-sm text-gray-500">
            Nenhuma edição da sua organização ainda. Crie uma edição para controlar as fases dela aqui.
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

      {carregando ? (
        <p className="text-sm text-gray-500">Carregando as fases da edição…</p>
      ) : dadosDaEdicao === null ? null : (
        <>
          <section className={cartao}>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Flag className="h-5 w-5 text-emerald-700" />
              Status da edição
            </h2>

            {statusAtual === null ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Esta edição está sem status gravado (dado antigo). As mudanças de status ficam indisponíveis até o
                status inicial ser definido na edição da edição; depois disso, o fluxo passa a valer aqui.
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {ORDEM_STATUS.map((s, i) => (
                    <span key={s} className="flex items-center gap-1.5">
                      {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-gray-400" />}
                      <span
                        className={
                          s === statusAtual
                            ? `rounded-full border px-2.5 py-1 text-xs font-bold ${COR_STATUS[s]}`
                            : "rounded-full border border-gray-200 px-2.5 py-1 text-xs text-gray-500"
                        }
                      >
                        {ROTULO_STATUS[s] ?? s}
                      </span>
                    </span>
                  ))}
                  {statusAtual === "CANCELADO" && (
                    <span className={`ml-2 rounded-full border px-2.5 py-1 text-xs font-bold ${COR_STATUS.CANCELADO}`}>
                      {ROTULO_STATUS.CANCELADO}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  O status avança um passo por vez. Cancelar vale de qualquer estado que ainda não terminou; edição
                  finalizada ou cancelada não reabre.
                </p>
              </>
            )}

            {dadosDaEdicao.resultado_cientifico_homologado && (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                O resultado científico já foi homologado: as datas do edital ficam travadas, as inscrições não podem
                ser reabertas e nenhuma fase aceita prorrogação.
              </p>
            )}

            <div className="mt-4">
              <h3 className="text-sm font-bold text-gray-900">Mudanças de status disponíveis agora</h3>
              {dadosDaEdicao.transicoes.length === 0 ? (
                <p className="mt-1 text-sm text-gray-500">
                  {terminada
                    ? "Nenhuma: a edição está terminada e o status é final."
                    : statusAtual === null
                      ? "Nenhuma enquanto a edição estiver sem status."
                      : "Nenhuma mudança de status está disponível neste momento."}
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {dadosDaEdicao.transicoes.map((t) => (
                    <button
                      key={`${t.tipo}-${t.status_destino}`}
                      type="button"
                      className={t.status_destino === "CANCELADO" ? btnPerigo : btnPrimario}
                      onClick={() => abrirAcao({ tipo: "transicao", transicao: t })}
                    >
                      {t.tipo === "REABERTURA" ? (
                        <>
                          <RotateCcw className="h-4 w-4" />
                          Reabrir inscrições
                        </>
                      ) : t.status_destino === "CANCELADO" ? (
                        "Cancelar edição"
                      ) : (
                        <>
                          Avançar para {ROTULO_STATUS[t.status_destino] ?? t.status_destino}
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {dadosDaEdicao.transicoes.some((t) => t.tipo === "REABERTURA") && (
                <p className="mt-2 text-xs text-gray-500">
                  A reabertura é o único retrocesso do fluxo: exige justificativa e um novo fim das inscrições no
                  futuro, sem passar do fim da homologação nem do fim do evento.
                </p>
              )}
            </div>
          </section>

          <section className={cartao}>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <CalendarRange className="h-5 w-5 text-emerald-700" />
              Prazos das fases
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {dadosDaEdicao.fases.map((f) => {
                const motivo = motivoNaoProrrogavel(f, dadosDaEdicao);
                return (
                  <div key={f.fase} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-gray-900">{ROTULO_FASE_EDITAL[f.fase] ?? f.fase}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${COR_SITUACAO_DA_FASE[f.situacao]}`}
                      >
                        {ROTULO_SITUACAO_DA_FASE[f.situacao] ?? f.situacao}
                      </span>
                    </div>
                    <dl className="mt-3 space-y-1 text-sm text-gray-700">
                      <div className="flex justify-between gap-2">
                        <dt className="text-gray-500">Início</dt>
                        <dd>{dataHora(f.inicio)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-gray-500">Fim</dt>
                        <dd className="font-semibold">{dataHora(f.fim)}</dd>
                      </div>
                    </dl>
                    {f.prorrogavel ? (
                      <button
                        type="button"
                        className={`${btnSecundario} mt-3 w-full`}
                        onClick={() => abrirAcao({ tipo: "prorrogacao", fase: f })}
                      >
                        <CalendarClock className="h-4 w-4" />
                        Prorrogar
                      </button>
                    ) : (
                      <p className="mt-3 text-xs text-gray-500">{motivo}</p>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-gray-500">
              A prorrogação só estende o fim, com justificativa obrigatória, sem passar do fim do evento
              {edicaoAtual?.data_fim ? ` (${dataHora(edicaoAtual.data_fim)})` : ""}. O fim das propostas também não
              passa de um marco de mentoria já cadastrado.
            </p>
          </section>

          <section className={cartao}>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Info className="h-5 w-5 text-emerald-700" />
              Como as fases funcionam
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-gray-700">
              <li>
                O status só muda por esta tela: editar a edição não muda mais o status nem o fim de uma fase que já
                começou — antes de a fase começar, o prazo ainda pode ser ajustado na edição.
              </li>
              <li>
                Inscrições só prorrogam com a edição em inscrições abertas; a homologação, com inscrições abertas ou
                encerradas; as propostas, até a edição estar em andamento.
              </li>
              <li>
                Depois da homologação do resultado científico, nenhuma data do edital muda e as inscrições não
                reabrem.
              </li>
              <li>
                Toda mudança entra no histórico abaixo e na trilha de auditoria (fluxo Fases da edição). Edição que
                já teve mudança de fase não pode ser excluída — o caminho para encerrá-la é cancelar.
              </li>
              <li>As regras de transição são provisórias, até a validação do Squad 1 e do professor.</li>
            </ul>
          </section>

          <section className={cartao}>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <History className="h-5 w-5 text-emerald-700" />
              Histórico de mudanças
              {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Registro imutável: transições, reaberturas e prorrogações, da mais recente para a mais antiga.
            </p>
            {historico.length === 0 ? (
              <p className="mt-4 text-sm text-gray-500">
                Nenhuma mudança registrada nesta edição ainda. Quando o status mudar ou um prazo for prorrogado, o
                registro aparece aqui.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                      <th className="py-2 pr-3 font-semibold">Quando</th>
                      <th className="py-2 pr-3 font-semibold">Mudança</th>
                      <th className="py-2 pr-3 font-semibold">Detalhe</th>
                      <th className="py-2 pr-3 font-semibold">Quem fez</th>
                      <th className="py-2 font-semibold">Justificativa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historico.map((m) => (
                      <tr key={m.id} className="border-b border-gray-100 align-top">
                        <td className="py-2 pr-3 whitespace-nowrap text-gray-700">{dataHora(m.criada_em)}</td>
                        <td className="py-2 pr-3">
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">
                            {ROTULO_TIPO_MUDANCA[m.tipo] ?? m.tipo}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-gray-700">
                          {m.tipo === "PRORROGACAO" ? (
                            <>
                              {m.fase ? (ROTULO_FASE_EDITAL[m.fase] ?? m.fase) : "Fase"}: {dataHora(m.fim_anterior)} →{" "}
                              {dataHora(m.fim_novo)}
                            </>
                          ) : (
                            <>
                              {ROTULO_STATUS[m.status_anterior] ?? m.status_anterior} →{" "}
                              {ROTULO_STATUS[m.status_novo] ?? m.status_novo}
                              {m.tipo === "REABERTURA" && m.fim_novo
                                ? ` (novo fim das inscrições: ${dataHora(m.fim_novo)})`
                                : ""}
                            </>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-gray-700">{m.usuario_nome ?? "—"}</td>
                        <td className="py-2 text-gray-600">{m.justificativa ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                    disabled={deslocamento === 0 || carregando}
                    onClick={() => void mudarPagina(Math.max(0, deslocamento - LIMITE))}
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    className={btnSecundario}
                    disabled={deslocamento + LIMITE >= total || carregando}
                    onClick={() => void mudarPagina(deslocamento + LIMITE)}
                  >
                    Próxima
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {acao !== null && dadosDaEdicao !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">
                {acao.tipo === "prorrogacao"
                  ? `Prorrogar ${ROTULO_FASE_EDITAL[acao.fase.fase] ?? acao.fase.fase}`
                  : acao.transicao.tipo === "REABERTURA"
                    ? "Reabrir inscrições"
                    : acao.transicao.status_destino === "CANCELADO"
                      ? "Cancelar edição"
                      : `Avançar para ${ROTULO_STATUS[acao.transicao.status_destino] ?? acao.transicao.status_destino}`}
              </h2>
              <button
                type="button"
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
                onClick={fecharAcao}
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-sm text-gray-700">
              {acao.tipo === "prorrogacao" && (
                <p>
                  Fim atual: <strong>{dataHora(acao.fase.fim)}</strong>. O novo fim precisa ser depois do atual e
                  estar no futuro
                  {edicaoAtual?.data_fim ? `, sem passar do fim do evento (${dataHora(edicaoAtual.data_fim)})` : ""}.
                  {acao.fase.fase === "PROPOSTAS"
                    ? " O fim das propostas também não passa de um marco de mentoria já cadastrado."
                    : ""}
                </p>
              )}
              {acao.tipo === "transicao" && acao.transicao.tipo === "REABERTURA" && (
                <p>
                  As inscrições voltam a ficar abertas até o novo fim informado. O novo fim não passa do fim da
                  homologação
                  {(() => {
                    const h = dadosDaEdicao.fases.find((f) => f.fase === "HOMOLOGACAO");
                    return h?.fim ? ` (${dataHora(h.fim)})` : "";
                  })()}{" "}
                  nem do fim do evento — se precisar de mais tempo, prorrogue a homologação antes.
                </p>
              )}
              {acao.tipo === "transicao" && acao.transicao.status_destino === "CANCELADO" && (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
                  Cancelar é definitivo: a edição não reabre, os prazos param de valer e o envio de propostas é
                  recusado. O histórico das mudanças continua registrado.
                </p>
              )}
              {acao.tipo === "transicao" &&
                acao.transicao.tipo !== "REABERTURA" &&
                acao.transicao.status_destino !== "CANCELADO" && (
                  <p>
                    A edição sai de {statusAtual ? (ROTULO_STATUS[statusAtual] ?? statusAtual) : "—"} para{" "}
                    {ROTULO_STATUS[acao.transicao.status_destino] ?? acao.transicao.status_destino}. A mudança fica
                    registrada no histórico e na trilha de auditoria.
                  </p>
                )}
            </div>

            {(acao.tipo === "prorrogacao" ||
              (acao.tipo === "transicao" && acao.transicao.exige_novo_fim_inscricoes)) && (
              <div className="mt-4">
                <label className={rotulo} htmlFor="fases-novo-fim">
                  {acao.tipo === "prorrogacao" ? "Novo fim da fase" : "Novo fim das inscrições"}
                </label>
                <input
                  id="fases-novo-fim"
                  type="datetime-local"
                  className={campo}
                  value={novoFim}
                  min={acao.tipo === "prorrogacao" ? isoParaInputLocal(acao.fase.fim) : undefined}
                  onChange={(e) => setNovoFim(e.target.value)}
                />
                <p className="mt-1 text-xs text-gray-500">Horário de Belém; a plataforma grava em UTC.</p>
                {(camposErro.novo_fim ?? camposErro.novo_fim_inscricoes) && (
                  <p className="mt-1 text-xs font-semibold text-red-700">
                    {camposErro.novo_fim ?? camposErro.novo_fim_inscricoes}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4">
              <label className={rotulo} htmlFor="fases-justificativa">
                Justificativa
                {acao.tipo === "prorrogacao" || (acao.tipo === "transicao" && acao.transicao.exige_justificativa)
                  ? " (obrigatória)"
                  : " (opcional)"}
              </label>
              <textarea
                id="fases-justificativa"
                className={campo}
                rows={3}
                maxLength={JUSTIFICATIVA_MAX}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder="Explique o motivo da mudança; fica registrado no histórico."
              />
              <p className="mt-1 text-xs text-gray-500">
                {justificativa.trim().length} de {JUSTIFICATIVA_MAX} caracteres (mínimo {JUSTIFICATIVA_MIN} quando
                informada).
              </p>
              {camposErro.justificativa && (
                <p className="mt-1 text-xs font-semibold text-red-700">{camposErro.justificativa}</p>
              )}
            </div>

            {problema !== null && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{problema}</p>
            )}
            {erroAcao !== null && <div className="mt-3"><ApiErrorAlert erro={erroAcao} onClose={() => setErroAcao(null)} /></div>}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={btnSecundario} onClick={fecharAcao} disabled={enviando}>
                Voltar
              </button>
              <button
                type="button"
                className={
                  acao.tipo === "transicao" && acao.transicao.status_destino === "CANCELADO" ? btnPerigo : btnPrimario
                }
                disabled={enviando || problema !== null}
                onClick={() => void executarAcao()}
              >
                {enviando
                  ? "Registrando…"
                  : acao.tipo === "prorrogacao"
                    ? "Prorrogar fase"
                    : acao.transicao.tipo === "REABERTURA"
                      ? "Reabrir inscrições"
                      : acao.transicao.status_destino === "CANCELADO"
                        ? "Cancelar edição"
                        : `Avançar para ${ROTULO_STATUS[acao.transicao.status_destino] ?? acao.transicao.status_destino}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function FasesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoFases />
    </Suspense>
  );
}
