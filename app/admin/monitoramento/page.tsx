"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileText,
  Flag,
  Gavel,
  RefreshCw,
  Users,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  monitoramentoAdmin,
  type EdicaoResumo,
  type EtapaMonitoramento,
} from "@/lib/api-monitoramento";

type Resumo = Awaited<ReturnType<typeof monitoramentoAdmin.resumo>>;

const ROTULO_ESTADO: Record<string, string> = {
  CONCLUIDA: "Concluída",
  PENDENTE: "Pendente",
  EM_ANDAMENTO: "Em andamento",
};

const BADGE_ESTADO: Record<string, string> = {
  CONCLUIDA: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  PENDENTE: "bg-amber-50 text-amber-800 border border-amber-200",
  EM_ANDAMENTO: "bg-sky-50 text-sky-800 border border-sky-200",
};

const PONTO_ESTADO: Record<string, string> = {
  CONCLUIDA: "bg-emerald-500",
  PENDENTE: "bg-amber-500",
  EM_ANDAMENTO: "bg-sky-500",
};

const BORDA_ESTADO: Record<string, string> = {
  CONCLUIDA: "border-l-emerald-500",
  PENDENTE: "border-l-amber-500",
  EM_ANDAMENTO: "border-l-sky-500",
};

function normalizar(valor: string) {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function percentual(concluidos: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((concluidos / total) * 100);
}

const CATEGORIAS = [
  {
    id: "preparacao",
    titulo: "Preparação da edição",
    descricao: "Inscrições, equipes e propostas recebidas.",
    icone: ClipboardList,
    cor: "bg-sky-50 text-sky-700",
    palavras: [
      "inscri",
      "comprovante",
      "equipe",
      "homologa",
      "proposta",
      "formacao",
    ],
  },
  {
    id: "avaliacao",
    titulo: "Avaliação científica",
    descricao: "Distribuição, avaliações e resultado do comitê.",
    icone: Gavel,
    cor: "bg-violet-50 text-violet-700",
    palavras: ["distribui", "avalia", "resultado", "cientific", "comite"],
  },
  {
    id: "finalizacao",
    titulo: "Finalização e entrega",
    descricao: "Acompanhamento, submissão final e correções.",
    icone: Flag,
    cor: "bg-amber-50 text-amber-700",
    palavras: [
      "monitor",
      "submiss",
      "correc",
      "correç",
      "entrega",
      "final",
      "premi",
    ],
  },
];

function categoriaDaEtapa(etapa: EtapaMonitoramento) {
  const texto = normalizar(`${etapa.id} ${etapa.titulo}`);

  const encontrada = CATEGORIAS.find((categoria) =>
    categoria.palavras.some((palavra) => texto.includes(palavra))
  );

  return encontrada?.id ?? "finalizacao";
}

function EtapaCard({
  etapa,
  hackathonId,
}: {
  etapa: EtapaMonitoramento;
  hackathonId: string;
}) {
  const [caminho, consulta] = etapa.href.split("?");
  const params = new URLSearchParams(consulta ?? "");
  params.set("hackathon_id", hackathonId);
  const href = `${caminho}?${params.toString()}`;

  const estado = etapa.estado?.toUpperCase() ?? "PENDENTE";
  const progresso = percentual(etapa.concluidos, etapa.total);

  return (
    <Link
      href={href}
      className={`group flex h-full flex-col rounded-2xl border border-l-4 border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-md ${
        BORDA_ESTADO[estado] ?? "border-l-gray-300"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              PONTO_ESTADO[estado] ?? "bg-gray-400"
            }`}
            aria-hidden="true"
          />
          <h3 className="text-sm font-bold text-gray-900">{etapa.titulo}</h3>
        </div>

        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            BADGE_ESTADO[estado] ?? "bg-gray-100 text-gray-600"
          }`}
        >
          {ROTULO_ESTADO[estado] ?? estado}
        </span>
      </div>

      <p className="mt-2 text-xs text-gray-500">{etapa.descricao}</p>

      <div className="mt-3 flex items-end justify-between gap-2">
        <p className="text-2xl font-extrabold text-gray-900">
          {etapa.concluidos}
          <span className="text-sm font-semibold text-gray-400">
            {" "}
            / {etapa.total}
          </span>
        </p>
        <span className="text-xs font-bold text-gray-500">{progresso}%</span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full ${
            estado === "CONCLUIDA"
              ? "bg-emerald-500"
              : estado === "EM_ANDAMENTO"
                ? "bg-sky-500"
                : "bg-amber-500"
          }`}
          style={{ width: `${progresso}%` }}
        />
      </div>

      <p className="mt-2 line-clamp-2 text-xs text-gray-500">{etapa.detalhe}</p>

      <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-emerald-700">
        Abrir etapa
        <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function ConteudoPrincipal() {
  const params = useSearchParams();
  const idDaUrl = params.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<EdicaoResumo[]>([]);
  const [selecionada, setSelecionada] = useState(idDaUrl ?? "");
  const [resumo, setResumo] = useState<Resumo | null>(null);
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

  const carregarResumo = useCallback(async (hackathonId: string) => {
    if (!hackathonId) return;
    setCarregando(true);
    setErro(null);
    try {
      setResumo(await monitoramentoAdmin.resumo(hackathonId));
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
    if (selecionada) carregarResumo(selecionada);
  }, [selecionada, carregarResumo]);

  const grupos = useMemo(() => {
    if (!resumo) return [];

    return CATEGORIAS.map((categoria) => {
      const etapas = resumo.etapas.filter(
        (etapa) => categoriaDaEtapa(etapa) === categoria.id
      );
      const concluidas = etapas.filter(
        (etapa) => etapa.estado?.toUpperCase() === "CONCLUIDA"
      ).length;
      const pendentes = etapas.length - concluidas;

      return { ...categoria, etapas, concluidas, pendentes };
    }).filter((grupo) => grupo.etapas.length > 0);
  }, [resumo]);

  const indicadores = useMemo(() => {
    const etapas = resumo?.etapas ?? [];
    const concluidas = etapas.filter(
      (etapa) => etapa.estado?.toUpperCase() === "CONCLUIDA"
    ).length;

    const progresso =
      etapas.length > 0
        ? Math.round(
            etapas.reduce((soma, etapa) => {
              if (etapa.total <= 0) return soma;
              return soma + etapa.concluidos / etapa.total;
            }, 0) /
              etapas.length *
              100
          )
        : 0;

    return {
      conclusaoGeral: progresso,
      pendencias: etapas.length - concluidas,
      concluidas,
      totalEtapas: etapas.length,
    };
  }, [resumo]);

  const metricas = [
    {
      rotulo: "Conclusão geral",
      valor: `${indicadores.conclusaoGeral}%`,
      detalhe: "Progresso das etapas da edição",
      icone: Activity,
      cor: "text-emerald-700 bg-emerald-50",
    },
    {
      rotulo: "Equipes",
      valor: resumo?.totalEquipes ?? 0,
      detalhe: "Aprovadas no resultado científico",
      icone: Users,
      cor: "text-sky-700 bg-sky-50",
    },
    {
      rotulo: "Propostas",
      valor: resumo?.totalPropostas ?? 0,
      detalhe: "Registradas na edição",
      icone: FileText,
      cor: "text-violet-700 bg-violet-50",
    },
    {
      rotulo: "Pendências",
      valor: indicadores.pendencias,
      detalhe: "Etapas que precisam de atenção",
      icone: AlertTriangle,
      cor: "text-amber-800 bg-amber-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">
            Monitoramento da edição
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Acompanhe o andamento por área, veja pendências e abra a etapa que
            precisa de ação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selecionada}
            onChange={(e) => setSelecionada(e.target.value)}
            className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm"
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
            onClick={() => selecionada && carregarResumo(selecionada)}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:border-gray-400"
          >
            <RefreshCw className="h-4 w-4" />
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

      {carregando ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-2xl bg-gray-100"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
        </div>
      ) : resumo ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metricas.map((metrica) => {
              const Icone = metrica.icone;
              return (
                <div
                  key={metrica.rotulo}
                  className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                      {metrica.rotulo}
                    </p>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${metrica.cor}`}
                    >
                      <Icone className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-1 text-2xl font-extrabold text-gray-900">
                    {metrica.valor}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{metrica.detalhe}</p>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock3 className="h-4 w-4 text-emerald-700" />
                <p className="text-sm font-bold text-emerald-900">
                  Clique em uma etapa para resolver as pendências
                </p>
              </div>
              <p className="text-xs font-semibold text-emerald-800">
                {indicadores.concluidas} de {indicadores.totalEtapas} etapas
                concluídas
              </p>
            </div>
          </div>

          <div className="space-y-8">
            {grupos.map((grupo) => {
              const Icone = grupo.icone;
              const progresso = percentual(
                grupo.concluidas,
                grupo.etapas.length
              );

              return (
                <section key={grupo.id}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${grupo.cor}`}
                      >
                        <Icone className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-base font-extrabold text-gray-900">
                          {grupo.titulo}
                        </h2>
                        <p className="text-xs text-gray-500">
                          {grupo.descricao}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {grupo.pendentes > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          {grupo.pendentes}{" "}
                          {grupo.pendentes === 1 ? "pendência" : "pendências"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Área concluída
                        </span>
                      )}
                      <span className="text-xs font-bold text-gray-500">
                        {grupo.concluidas}/{grupo.etapas.length}
                      </span>
                    </div>
                  </div>

                  <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${progresso}%` }}
                    />
                  </div>

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {grupo.etapas.map((etapa) => (
                      <EtapaCard
                        key={etapa.id}
                        etapa={etapa}
                        hackathonId={resumo.hackathonId}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-xs text-gray-600">
            <span className="font-bold text-gray-700">Legenda:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Concluída
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Em andamento
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Pendente
            </span>
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-gray-700">
            Selecione uma edição para começar o monitoramento.
          </p>
        </div>
      )}
    </div>
  );
}


export default function MonitoramentoPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoPrincipal />
    </Suspense>
  );
}
