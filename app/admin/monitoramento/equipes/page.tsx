"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  UserX,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  detalheEquipes,
  monitoramentoAdmin,
  type DetalheEquipes,
  type EdicaoResumo,
} from "@/lib/api-monitoramento";

type Filtro = "TODAS" | "COM_MENTOR" | "SEM_MENTOR";

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: "TODAS", rotulo: "Todas" },
  { id: "COM_MENTOR", rotulo: "Com mentor" },
  { id: "SEM_MENTOR", rotulo: "Sem mentor" },
];

function ConteudoEquipes() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState(idDaUrl ?? "");
  const [detalhe, setDetalhe] = useState<DetalheEquipes | null>(null);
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
      setDetalhe(await detalheEquipes(hackathonId));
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

  const equipesFiltradas = useMemo(() => {
    if (!detalhe) return [];
    if (filtro === "COM_MENTOR") {
      return detalhe.equipes.filter((e) => e.mentor);
    }
    if (filtro === "SEM_MENTOR") {
      return detalhe.equipes.filter((e) => !e.mentor);
    }
    return detalhe.equipes;
  }, [detalhe, filtro]);

  const cards: { rotulo: string; valor: number | string }[] = [
    { rotulo: "Equipes aprovadas", valor: detalhe?.total ?? 0 },
    { rotulo: "Com mentor", valor: detalhe?.comMentor ?? 0 },
    { rotulo: "Sem mentor", valor: detalhe?.semMentor ?? 0 },
    {
      rotulo: "Resultado científico",
      valor: detalhe?.resultadoHomologado ? "Homologado" : "Não homologado",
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
          Equipes e homologação
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Acompanhe a homologação das equipes aprovadas e a presença de mentores.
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
            {cards.map((card) => (
              <div
                key={card.rotulo}
                className="rounded-2xl border border-gray-200 bg-white p-4"
              >
                <p className="text-xs font-semibold uppercase text-gray-500">
                  {card.rotulo}
                </p>
                <p className="mt-1 text-2xl font-extrabold text-gray-900">
                  {card.valor}
                </p>
              </div>
            ))}
          </div>

          {!detalhe.resultadoHomologado && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <p className="text-sm font-semibold text-amber-900">
                O resultado científico ainda não foi homologado. As equipes
                aprovadas aparecem aqui depois da homologação.
              </p>
            </div>
          )}

          {detalhe.semMentor > 0 && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <UserX className="h-4 w-4 text-amber-700" />
              <p className="text-sm font-semibold text-amber-900">
                {detalhe.semMentor}{" "}
                {detalhe.semMentor === 1
                  ? "equipe está sem mentor"
                  : "equipes estão sem mentor"}
                .
              </p>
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
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Equipe</th>
                    <th className="px-4 py-3">Proposta aprovada</th>
                    <th className="px-4 py-3">Mentor</th>
                    <th className="px-4 py-3">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {equipesFiltradas.map((equipe) => (
                    <tr key={equipe.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-semibold text-gray-900">
                        {equipe.nome}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {equipe.titulo ?? "—"}
                        {equipe.tema_titulo && (
                          <span className="block text-xs text-gray-500">
                            {equipe.tema_titulo}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {equipe.mentor ?? (
                          <span className="text-xs font-bold text-amber-700">
                            Sem mentor
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Aprovada e homologada
                        </span>
                      </td>
                    </tr>
                  ))}

                  {equipesFiltradas.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-sm text-gray-500"
                      >
                        {detalhe.resultadoHomologado
                          ? "Nenhuma equipe neste filtro."
                          : "Nenhuma equipe aprovada ainda — o resultado aguarda homologação."}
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
            Selecione uma edição para ver as equipes.
          </p>
        </div>
      )}
    </div>
  );
}


export default function MonitoramentoEquipesPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoEquipes />
    </Suspense>
  );
}
