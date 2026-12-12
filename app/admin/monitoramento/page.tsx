"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  badgeDoEstado,
  corDoEstado,
  monitoramentoAdmin,
  ROTULO_ESTADO,
  type EdicaoResumo,
  type EtapaMonitoramento,
  type ResumoMonitoramento,
} from "@/lib/api-monitoramento";

function EtapaCard({ etapa }: { etapa: EtapaMonitoramento }) {
  return (
    <Link
      href={etapa.href}
      className={`group flex h-full flex-col rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${corDoEstado(
        etapa.estado
      )}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-extrabold text-gray-900">{etapa.titulo}</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeDoEstado(
            etapa.estado
          )}`}
        >
          {ROTULO_ESTADO[etapa.estado]}
        </span>
      </div>

      <p className="mt-1 text-xs text-gray-600">{etapa.descricao}</p>

      <p className="mt-3 text-2xl font-extrabold text-gray-900">
        {etapa.concluidos}
        <span className="text-sm font-semibold text-gray-500">
          {" "}
          / {etapa.total}
        </span>
      </p>

      <p className="mt-1 line-clamp-2 text-xs text-gray-600">{etapa.detalhe}</p>

      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
        Abrir etapa
        <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export default function MonitoramentoPage() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState<string>(idDaUrl ?? "");
  const [resumo, setResumo] = useState<ResumoMonitoramento | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const carregarEdicoes = useCallback(async () => {
    try {
      const lista = await monitoramentoAdmin.edicoes();
      setEdicoes(lista);
      if (!idDaUrl && lista.length > 0) {
        setSelecionada(lista[0].id);
      }
    } catch (e) {
      setErro(e);
    }
  }, [idDaUrl]);

  const carregarResumo = useCallback(
    async (hackathonId: string, silencioso = false) => {
      if (!hackathonId) return;
      if (silencioso) setAtualizando(true);
      else setCarregando(true);

      try {
        const dados = await monitoramentoAdmin.resumo(hackathonId);
        setResumo(dados);
      } catch (e) {
        setErro(e);
      } finally {
        setCarregando(false);
        setAtualizando(false);
      }
    },
    []
  );

  useEffect(() => {
    carregarEdicoes();
  }, [carregarEdicoes]);

  useEffect(() => {
    if (selecionada) carregarResumo(selecionada);
  }, [selecionada, carregarResumo]);

  const edicaoAtual = useMemo(
    () => edicoes.find((e) => e.id === selecionada) ?? null,
    [edicoes, selecionada]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">
            Monitoramento da edição
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Acompanhe o funil de etapas, as pendências e o que precisa de ação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selecionada}
            onChange={(e) => setSelecionada(e.target.value)}
            className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800"
          >
            <option value="">Selecione uma edição</option>
            {edicoes.map((edicao) => (
              <option key={edicao.id} value={edicao.id}>
                {edicao.nome}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => selecionada && carregarResumo(selecionada, true)}
            disabled={!selecionada || atualizando}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:border-emerald-300 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${atualizando ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
        </div>
      </div>

      {erro !== null && (
        <ApiErrorAlert
          erro={erro}
          onRetry={() => selecionada && carregarResumo(selecionada)}
          onClose={() => setErro(null)}
        />
      )}

      {!selecionada ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-gray-700">
            Selecione uma edição para começar.
          </p>
        </div>
      ) : carregando ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-gray-100"
            />
          ))}
        </div>
      ) : resumo ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Conclusão geral
              </p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-700">
                {resumo.percentualGeral}%
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {edicaoAtual?.nome ?? "Edição selecionada"}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Equipes
              </p>
              <p className="mt-1 text-3xl font-extrabold text-gray-900">
                {resumo.totalEquipes}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Equipes aprovadas no resultado científico
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Propostas
              </p>
              <p className="mt-1 text-3xl font-extrabold text-gray-900">
                {resumo.totalPropostas}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Propostas registradas na edição
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Pendências
              </p>
              <p className="mt-1 text-3xl font-extrabold text-amber-600">
                {resumo.totalPendencias}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Itens que precisam de atenção
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">
                  Funil de etapas
                </h2>
                <p className="text-sm text-gray-600">
                  Clique em uma etapa para abrir a tela que resolve as
                  pendências.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {resumo.etapas.map((etapa) => (
                <EtapaCard key={etapa.id} etapa={etapa} />
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="text-lg font-extrabold text-gray-900">
              Precisa de atenção
            </h2>

            {resumo.alertas.length === 0 ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <CheckCircle2 className="h-5 w-5" />
                Nenhuma pendência crítica no momento.
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                {resumo.alertas.map((alerta) => (
                  <Link
                    key={alerta.id}
                    href={alerta.href}
                    className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 p-3 transition hover:border-emerald-300 hover:bg-gray-50"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 rounded-full p-1.5 ${
                          alerta.tom === "critico"
                            ? "bg-red-100 text-red-700"
                            : alerta.tom === "atencao"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-sky-100 text-sky-700"
                        }`}
                      >
                        <AlertTriangle className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-gray-900">
                          {alerta.titulo}
                        </p>
                        <p className="text-xs text-gray-600">
                          {alerta.descricao}
                        </p>
                      </div>
                    </div>

                    <span className="rounded-full bg-gray-900 px-2.5 py-1 text-xs font-bold text-white">
                      {alerta.quantidade}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <p className="text-xs text-gray-500">
            Atualizado em{" "}
            {new Date(resumo.atualizadoEm).toLocaleString("pt-BR")}.
          </p>
        </>
      ) : null}
    </div>
  );
}