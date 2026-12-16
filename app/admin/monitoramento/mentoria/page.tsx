"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  RefreshCw,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  detalheMentoria,
  monitoramentoAdmin,
  type DetalheMentoria,
  type EdicaoResumo,
  type MarcoMonitorado,
} from "@/lib/api-monitoramento";

function formatarData(valor: string | null) {
  if (!valor) return null;
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const ROTULO_SITUACAO_MARCO: Record<MarcoMonitorado["situacao"], string> = {
  CONCLUIDO: "Concluído",
  EM_ANDAMENTO: "Em andamento",
  PENDENTE: "Pendente",
  ENCERRADO: "Encerrado sem entregas",
  FINAL: "Marco final",
};

function SeloMarco({ marco }: { marco: MarcoMonitorado }) {
  const concluido = marco.situacao === "CONCLUIDO";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${concluido
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
    >
      {concluido ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <Clock3 className="h-3 w-3" />
      )}
      {ROTULO_SITUACAO_MARCO[marco.situacao]}
    </span>
  );
}

function ConteudoMentoria() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState(idDaUrl ?? "");
  const [detalhe, setDetalhe] = useState<DetalheMentoria | null>(null);
  const [somenteSemMentor, setSomenteSemMentor] = useState(false);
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
      setDetalhe(await detalheMentoria(hackathonId));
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

  const equipesVisiveis = useMemo(() => {
    if (!detalhe) return [];
    if (somenteSemMentor) {
      return detalhe.equipes.filter((equipe) => !equipe.mentor);
    }
    return detalhe.equipes;
  }, [detalhe, somenteSemMentor]);

  const cards = [
    {
      rotulo: "Equipes aprovadas",
      valor: detalhe?.totalEquipes ?? 0,
      detalhe: "Com mentor ou aguardando",
      icone: Users,
      cor: "text-sky-700 bg-sky-50",
    },
    {
      rotulo: "Com mentor",
      valor: detalhe?.comMentor ?? 0,
      detalhe: "Cobertura de mentoria",
      icone: UserCheck,
      cor: "text-emerald-700 bg-emerald-50",
    },
    {
      rotulo: "Sem mentor",
      valor: detalhe?.semMentor ?? 0,
      detalhe: "Precisam de atribuição",
      icone: UserX,
      cor: "text-amber-800 bg-amber-50",
    },
    {
      rotulo: "Marcos",
      valor: detalhe?.totalMarcos ?? 0,
      detalhe: `${detalhe?.marcosConcluidos ?? 0} concluído(s)`,
      icone: CalendarDays,
      cor: "text-violet-700 bg-violet-50",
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
          Mentoria e entregas
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Veja quais equipes já têm mentor e acompanhe os marcos de entrega da
          edição.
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
          href={`/admin/mentoria/marcos?hackathon_id=${selecionada}`}
          className="ml-auto rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
        >
          Gerenciar marcos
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

          {detalhe.semMentor > 0 && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <p className="text-sm font-semibold text-amber-900">
                {detalhe.semMentor}{" "}
                {detalhe.semMentor === 1
                  ? "equipe aprovada está sem mentor"
                  : "equipes aprovadas estão sem mentor"}
                .
              </p>
            </div>
          )}

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-gray-900">
                  Cobertura de mentoria
                </h2>
                <p className="text-xs text-gray-500">
                  Equipes aprovadas e o mentor responsável.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSomenteSemMentor((valor) => !valor)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${somenteSemMentor
                    ? "border border-amber-500 bg-amber-500 text-white"
                    : "border border-gray-300 bg-transparent text-gray-700 hover:border-gray-400"
                  }`}
                style={somenteSemMentor ? { color: "#ffffff" } : undefined}
              >
                Somente sem mentor
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Equipe</th>
                      <th className="px-4 py-3">Mentor</th>
                      <th className="px-4 py-3">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {equipesVisiveis.map((equipe) => (
                      <tr key={equipe.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-semibold text-gray-900">
                          {equipe.nome}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          {equipe.mentor ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {equipe.mentor ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <UserCheck className="h-3 w-3" />
                              Com mentor
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <UserX className="h-3 w-3" />
                              Sem mentor
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {equipesVisiveis.length === 0 && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-4 py-8 text-center text-sm text-gray-500"
                        >
                          Nenhuma equipe neste filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-3">
              <h2 className="text-base font-extrabold text-gray-900">
                Marcos de entrega
              </h2>
              <p className="text-xs text-gray-500">
                Prazos e situação dos marcos da edição.
              </p>
            </div>

            {detalhe.marcos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-gray-700">
                  Nenhum marco cadastrado nesta edição.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {detalhe.marcos.map((marco) => {
                  const prazo = formatarData(marco.prazo);
                  const concluido = marco.situacao === "CONCLUIDO";

                  return (
                    <div
                      key={marco.id}
                      className={`rounded-2xl border border-l-4 bg-white p-4 shadow-sm ${concluido
                          ? "border-gray-200 border-l-emerald-500"
                          : "border-gray-200 border-l-amber-500"
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-gray-900">
                          {marco.titulo}
                        </h3>
                        <SeloMarco marco={marco} />
                      </div>

                      {marco.descricao && (
                        <p className="mt-2 line-clamp-2 text-xs text-gray-500">
                          {marco.descricao}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                        {prazo && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {prazo}
                          </span>
                        )}
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
                          {marco.tipo === "FINAL" ? "Final" : "Parcial"}
                        </span>
                        {marco.tipo === "PARCIAL" && (
                          <span>
                            {marco.entregues}/{marco.totalEquipes} entregas
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-gray-700">
            Selecione uma edição para ver a mentoria.
          </p>
        </div>
      )}
    </div>
  );
}


export default function MonitoramentoMentoriaPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoMentoria />
    </Suspense>
  );
}
