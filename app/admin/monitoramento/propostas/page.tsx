"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { formatarNota } from "@/lib/api-resultado";
import {
  detalhePropostas,
  monitoramentoAdmin,
  ROTULO_SITUACAO_PROPOSTA,
  type DetalhePropostas,
  type EdicaoResumo,
  type PropostaMonitorada,
  type SituacaoProposta,
} from "@/lib/api-monitoramento";

const CORES_SITUACAO: Record<SituacaoProposta, string> = {
  SEM_AVALIADOR: "border border-red-200 bg-red-50 text-red-700",
  AGUARDANDO: "border border-amber-200 bg-amber-50 text-amber-800",
  PARCIAL: "border border-sky-200 bg-sky-50 text-sky-800",
  COMPLETA: "border border-emerald-200 bg-emerald-50 text-emerald-800",
};

function BadgeSituacao({ situacao }: { situacao: SituacaoProposta }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${CORES_SITUACAO[situacao]}`}
    >
      {ROTULO_SITUACAO_PROPOSTA[situacao]}
    </span>
  );
}

function ConteudoPropostas() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState(idDaUrl ?? "");
  const [detalhe, setDetalhe] = useState<DetalhePropostas | null>(null);
  const [filtro, setFiltro] = useState<SituacaoProposta | "TODAS">("TODAS");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<unknown>(null);

  const carregarEdicoes = useCallback(async () => {
    try {
      const lista = await monitoramentoAdmin.edicoes();
      setEdicoes(lista);
      if (!idDaUrl && lista.length > 0) setSelecionada(lista[0].id);
    } catch (e) {
      setErro(e);
    }
  }, [idDaUrl]);

  const carregarDetalhe = useCallback(async (hackathonId: string) => {
    if (!hackathonId) return;
    setCarregando(true);
    setErro(null);
    try {
      setDetalhe(await detalhePropostas(hackathonId));
    } catch (e) {
      setErro(e);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarEdicoes();
  }, [carregarEdicoes]);

  useEffect(() => {
    if (selecionada) carregarDetalhe(selecionada);
  }, [selecionada, carregarDetalhe]);

  const propostasFiltradas = useMemo(() => {
    if (!detalhe) return [];
    if (filtro === "TODAS") return detalhe.propostas;
    return detalhe.propostas.filter((p) => p.situacao === filtro);
  }, [detalhe, filtro]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/admin/monitoramento?hackathon_id=${selecionada}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao monitoramento
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold text-gray-900">
          Propostas e avaliação científica
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Veja quais propostas estão sem avaliador, aguardando avaliação ou
          completas.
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
          onClick={() => selecionada && carregarDetalhe(selecionada)}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:border-gray-400"
        >
          <RefreshCw className="h-4 w-4" />
          Atualizar
        </button>

        <Link
          href="/admin/avaliacoes"
          className="ml-auto rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
        >
          Ir para Distribuição
        </Link>
      </div>

      {erro !== null && (
        <ApiErrorAlert
          erro={erro}
          onRetry={() => selecionada && carregarDetalhe(selecionada)}
          onClose={() => setErro(null)}
        />
      )}

      {carregando ? (
        <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
      ) : detalhe ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { rotulo: "Sem avaliador", valor: detalhe.semAvaliador },
              { rotulo: "Aguardando", valor: detalhe.aguardando },
              { rotulo: "Parciais", valor: detalhe.parciais },
              { rotulo: "Completas", valor: detalhe.completas },
            ].map((item) => (
              <div
                key={item.rotulo}
                className="rounded-2xl border border-gray-200 bg-white p-4"
              >
                <p className="text-xs font-semibold uppercase text-gray-500">
                  {item.rotulo}
                </p>
                <p className="mt-1 text-2xl font-extrabold text-gray-900">
                  {item.valor}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                "TODAS",
                "SEM_AVALIADOR",
                "AGUARDANDO",
                "PARCIAL",
                "COMPLETA",
              ] as const
            ).map((valor) => (
              <button
                key={valor}
                type="button"
                onClick={() => setFiltro(valor)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
  filtro === valor
    ? "border border-emerald-600 bg-emerald-600 text-white shadow-sm"
    : "border border-gray-300 bg-transparent text-gray-700 hover:border-gray-400"
}`}
style={filtro === valor ? { color: "#ffffff" } : undefined}
              >
                {valor === "TODAS"
                  ? `Todas (${detalhe.total})`
                  : `${ROTULO_SITUACAO_PROPOSTA[valor]}`}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Proposta</th>
                    <th className="px-4 py-3">Equipe</th>
                    <th className="px-4 py-3">Tema</th>
                    <th className="px-4 py-3">Avaliadores</th>
                    <th className="px-4 py-3">Enviadas</th>
                    <th className="px-4 py-3">Nota</th>
                    <th className="px-4 py-3">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {propostasFiltradas.map((p) => (
                    <tr key={p.submissao_id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-semibold text-gray-900">
                        {p.titulo ?? "Sem título"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {p.equipe_nome ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {p.tema_titulo ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {p.avaliadores.length > 0
                          ? p.avaliadores
                              .map((a) => a.nome ?? a.email)
                              .join(", ")
                          : "Nenhum"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {p.avaliacoes_enviadas} / {p.avaliadores_designados}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {formatarNota(p.nota_media)}
                      </td>
                      <td className="px-4 py-3">
                        <BadgeSituacao situacao={p.situacao} />
                      </td>
                    </tr>
                  ))}

                  {propostasFiltradas.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-gray-500"
                      >
                        Nenhuma proposta neste filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}


export default function MonitoramentoPropostasPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoPropostas />
    </Suspense>
  );
}
