"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  RefreshCw,
  Trophy,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { formatarNota } from "@/lib/api-resultado";
import {
  detalheResultado,
  monitoramentoAdmin,
  type DetalheResultado,
  type EdicaoResumo,
  type PropostaResultado,
} from "@/lib/api-monitoramento";

type Filtro = "TODAS" | "COMPLETAS" | "PENDENTES" | "APROVADAS";

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: "TODAS", rotulo: "Todas" },
  { id: "COMPLETAS", rotulo: "Avaliadas" },
  { id: "PENDENTES", rotulo: "Pendentes" },
  { id: "APROVADAS", rotulo: "Aprovadas" },
];

function SeloProposta({ proposta }: { proposta: PropostaResultado }) {
  if (!proposta.completa) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
        <AlertTriangle className="h-3 w-3" />
        Pendente
      </span>
    );
  }

  if (proposta.aprovada === false) {
    return (
      <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
        Não aprovada
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
      <CheckCircle2 className="h-3 w-3" />
      Avaliada
    </span>
  );
}

function ConteudoResultado() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState(idDaUrl ?? "");
  const [detalhe, setDetalhe] = useState<DetalheResultado | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("TODAS");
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
      setDetalhe(await detalheResultado(hackathonId));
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
    if (filtro === "COMPLETAS") {
      return detalhe.propostas.filter((p) => p.completa);
    }
    if (filtro === "PENDENTES") {
      return detalhe.propostas.filter((p) => !p.completa);
    }
    if (filtro === "APROVADAS") {
      return detalhe.propostas.filter((p) => p.aprovada === true);
    }
    return detalhe.propostas;
  }, [detalhe, filtro]);

  const cards = [
    {
      rotulo: "Propostas",
      valor: detalhe?.total ?? 0,
      detalhe: "Recebidas na edição",
      icone: ClipboardCheck,
      cor: "text-sky-700 bg-sky-50",
    },
    {
      rotulo: "Avaliadas",
      valor: detalhe?.avaliadas ?? 0,
      detalhe: "Com avaliação completa",
      icone: CheckCircle2,
      cor: "text-emerald-700 bg-emerald-50",
    },
    {
      rotulo: "Média geral",
      valor: formatarNota(detalhe?.mediaGeral ?? null),
      detalhe: "Média das notas lançadas",
      icone: Gauge,
      cor: "text-violet-700 bg-violet-50",
    },
    {
      rotulo: "Pendências",
      valor: detalhe?.pendencias.length ?? 0,
      detalhe: "Itens para homologar",
      icone: AlertTriangle,
      cor: "text-amber-800 bg-amber-50",
    },
  ];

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
          Resultado científico
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Confira o ranking das propostas, as avaliações concluídas e o que falta
          para homologar o resultado.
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
          href={`/admin/resultado?hackathon_id=${selecionada}`}
          className="ml-auto rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
        >
          Abrir gestão do resultado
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
            {cards.map((card) => {
              const Icone = card.icone;
              return (
                <div
                  key={card.rotulo}
                  className="rounded-2xl border border-gray-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase text-gray-500">
                      {card.rotulo}
                    </p>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${card.cor}`}
                    >
                      <Icone className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-1 text-2xl font-extrabold text-gray-900">
                    {card.valor}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{card.detalhe}</p>
                </div>
              );
            })}
          </div>

          {detalhe.homologado ? (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <Trophy className="h-4 w-4 text-emerald-700" />
              <p className="text-sm font-semibold text-emerald-900">
                Resultado homologado e pronto para divulgação.
              </p>
            </div>
          ) : detalhe.podeHomologar ? (
            <div className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
              <CheckCircle2 className="h-4 w-4 text-sky-700" />
              <p className="text-sm font-semibold text-sky-900">
                Todas as avaliações foram concluídas. O resultado pode ser
                homologado.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-700" />
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  O resultado ainda não pode ser homologado.
                </p>
                {detalhe.pendencias.length > 0 && (
                  <ul className="mt-1 list-inside list-disc text-xs text-amber-800">
                    {detalhe.pendencias.map((pendencia, indice) => (
                      <li key={`${pendencia}-${indice}`}>{pendencia}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {FILTROS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFiltro(item.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  filtro === item.id
                    ? "border border-emerald-600 bg-emerald-600 text-white shadow-sm"
                    : "border border-gray-300 bg-transparent text-gray-700 hover:border-gray-400"
                }`}
                style={filtro === item.id ? { color: "#ffffff" } : undefined}
              >
                {item.rotulo}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Proposta</th>
                    <th className="px-4 py-3">Equipe</th>
                    <th className="px-4 py-3">Tema</th>
                    <th className="px-4 py-3">Avaliações</th>
                    <th className="px-4 py-3">Nota</th>
                    <th className="px-4 py-3">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {propostasFiltradas.map((proposta, indice) => (
                    <tr key={proposta.submissao_id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-bold text-gray-400">
                        {indice + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-gray-900">
                        {proposta.titulo ?? "Sem título"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {proposta.equipe_nome ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {proposta.tema_titulo ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {proposta.avaliacoes_enviadas} /{" "}
                        {proposta.avaliadores_designados}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">
                        {formatarNota(proposta.nota_media)}
                      </td>
                      <td className="px-4 py-3">
                        <SeloProposta proposta={proposta} />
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
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-gray-700">
            Selecione uma edição para ver o resultado.
          </p>
        </div>
      )}
    </div>
  );
}


export default function MonitoramentoResultadoPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoResultado />
    </Suspense>
  );
}
