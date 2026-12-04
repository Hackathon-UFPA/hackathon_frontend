"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Briefcase, CalendarDays, ClipboardList, Handshake, RefreshCw, Users } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnSecundario, dataHora } from "@/components/mentores/ui";
import { BarraProgresso, useAgora } from "@/components/mentoria/CalendarioMarcos";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { mentoria, type EquipeAcompanhada } from "@/lib/api-mentores";
import { tempoAtePrazo } from "@/lib/api-mentoria";
import { ordenarPorAtencao, painelMentor, type EquipeNoPainel, type ResumoPainel } from "@/lib/api-painel-mentor";
import { ROTULO_CATEGORIA } from "@/lib/api-participante";
import { useSession } from "@/lib/useSession";
import { COR_STATUS, ROTULO_STATUS, periodo } from "@/components/plataforma/hackathon-util";

/** Resumo do painel (BE-S6-04): soma de todas as equipes acompanhadas hoje. */
function ResumoMentoria({ resumo, equipes }: { resumo: ResumoPainel; equipes: number }) {
  const itens = [
    { rotulo: equipes === 1 ? "Equipe acompanhada" : "Equipes acompanhadas", valor: equipes, destaque: false },
    {
      rotulo: "Entregas parciais",
      valor: `${resumo.entregues}/${resumo.total}`,
      destaque: false,
    },
    { rotulo: "Ainda no prazo", valor: resumo.pendentes, destaque: false },
    {
      rotulo: resumo.equipes_com_nao_entregues
        ? `Sem entrega (${resumo.equipes_com_nao_entregues} ${resumo.equipes_com_nao_entregues === 1 ? "equipe" : "equipes"})`
        : "Sem entrega",
      valor: resumo.nao_entregues,
      destaque: resumo.nao_entregues > 0,
    },
  ];
  return (
    <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {itens.map((i) => (
        <div
          key={i.rotulo}
          className={`rounded-2xl border bg-white p-4 ${i.destaque ? "border-red-200" : "border-emerald-100"}`}
        >
          <dt className="text-xs font-semibold text-gray-500">{i.rotulo}</dt>
          <dd className={`mt-1 text-2xl font-extrabold ${i.destaque ? "text-red-700" : "text-gray-900"}`}>{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Progresso de uma equipe no card: barra, atrasos e próximo prazo. */
function ProgressoNoCard({ dados, agora }: { dados: EquipeNoPainel; agora: number }) {
  const p = dados.progresso;
  if (p.total === 0) {
    return <p className="mt-3 text-xs text-gray-500">A edição ainda não tem marcos de entrega.</p>;
  }
  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-2">
        <BarraProgresso feitas={p.entregues} total={p.total} />
        <span className="shrink-0 text-xs font-semibold text-gray-700">
          {p.entregues}/{p.total}
        </span>
      </div>
      {p.nao_entregues > 0 && (
        <p className="flex items-center gap-1 text-xs font-semibold text-red-700">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {p.nao_entregues} {p.nao_entregues === 1 ? "marco sem entrega" : "marcos sem entrega"}
        </p>
      )}
      <p className="text-xs text-gray-600">
        {dados.proximo_marco ? (
          <>
            Próximo: <strong className="font-semibold text-gray-900">{dados.proximo_marco.titulo}</strong> (
            {tempoAtePrazo(dados.proximo_marco.data_limite, agora)})
          </>
        ) : (
          "Nenhum prazo parcial em aberto."
        )}
      </p>
    </div>
  );
}

/** Painel do mentor: resumo das entregas e equipes que ele acompanha, agrupadas por hackathon. */
export default function MentorPage() {
  const { user, pronto } = useSession(["MENTOR"]);
  const [equipes, setEquipes] = useState<EquipeAcompanhada[] | null>(null);
  const [incluirEncerradas, setIncluirEncerradas] = useState(false);
  const [hackathons, setHackathons] = useState<Record<string, HackathonResponse | null>>({});
  // Progresso vem do painel (BE-S6-04). Se falhar, a lista continua funcionando sem ele.
  const [painel, setPainel] = useState<{ resumo: ResumoPainel; porEquipe: Map<string, EquipeNoPainel> } | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const agora = useAgora();

  const carregar = useCallback(
    () =>
      Promise.all([
        mentoria.minhasEquipes({ apenas_vigentes: !incluirEncerradas, limite: 100 }),
        painelMentor.obter().catch(() => null),
      ])
        .then(async ([lista, dadosPainel]) => {
          setEquipes(lista);
          setPainel(
            dadosPainel
              ? { resumo: dadosPainel.resumo, porEquipe: new Map(dadosPainel.equipes.map((e) => [e.equipe_id, e])) }
              : null
          );
          const ids = [...new Set(lista.map((e) => e.atribuicao.hackathon_id))];
          const pares = await Promise.all(
            ids.map(async (id) => [id, await hackathonsApi.obter(id).catch(() => null)] as const)
          );
          setHackathons(Object.fromEntries(pares));
        })
        .catch((e: unknown) => {
          setErro(e);
          setEquipes([]);
        }),
    [incluirEncerradas]
  );

  useEffect(() => {
    if (pronto) carregar();
  }, [pronto, carregar]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, EquipeAcompanhada[]>();
    for (const e of equipes ?? []) {
      const id = e.atribuicao.hackathon_id;
      mapa.set(id, [...(mapa.get(id) ?? []), e]);
    }
    // Dentro de cada edição: vigentes antes das encerradas; entre as vigentes, quem tem atraso primeiro.
    return [...mapa.entries()].map(([id, itens]) => {
      const vigentes = itens.filter((e) => !e.atribuicao.encerrada_em);
      const encerradas = itens.filter((e) => e.atribuicao.encerrada_em);
      const ordenadas = ordenarPorAtencao(vigentes, (e) => painel?.porEquipe.get(e.atribuicao.equipe_id));
      return [id, [...ordenadas, ...encerradas]] as const;
    });
  }, [equipes, painel]);

  if (!pronto || !user) return null;

  const vigentes = (equipes ?? []).filter((e) => !e.atribuicao.encerrada_em).length;
  const primeiroNome = (user.nome ?? "").split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-5 rounded-3xl border border-emerald-100 bg-white p-6 shadow-[0_8px_40px_-16px_rgba(6,78,59,0.2)] sm:p-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-5">
          <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 sm:flex">
            <Handshake className="h-8 w-8" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-700">Painel do mentor</p>
            <h1 className="text-2xl font-extrabold text-gray-900 sm:text-3xl">
              {primeiroNome ? `Olá, ${primeiroNome}!` : "Olá!"}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600">
              <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
              {[user.empresa_parceira, user.area_atuacao].filter(Boolean).join(" · ") || "Mentor"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          {!painel && (
            <div className="text-right">
              <p className="text-3xl font-extrabold text-gray-900">{equipes ? vigentes : "—"}</p>
              <p className="text-xs text-gray-500">{vigentes === 1 ? "equipe acompanhada" : "equipes acompanhadas"}</p>
            </div>
          )}
          <button type="button" onClick={() => carregar()} className={btnSecundario}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Atualizar
          </button>
        </div>
      </header>

      {painel && painel.porEquipe.size > 0 && <ResumoMentoria resumo={painel.resumo} equipes={painel.porEquipe.size} />}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">Suas equipes</h2>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={incluirEncerradas}
            onChange={(e) => setIncluirEncerradas(e.target.checked)}
            className="h-4 w-4 accent-emerald-600"
          />
          Mostrar mentorias encerradas
        </label>
      </div>

      {erro !== null && (
        <div className="mt-4">
          <ApiErrorAlert erro={erro} onRetry={() => { setErro(null); carregar(); }} onClose={() => setErro(null)} />
        </div>
      )}

      {equipes === null ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white" />)}
        </div>
      ) : equipes.length === 0 ? (
        <div className="mt-4 rounded-3xl border border-gray-200 bg-white p-10 text-center">
          <Users className="mx-auto h-12 w-12 text-emerald-300" aria-hidden="true" />
          <p className="mt-3 text-lg font-bold text-gray-900">Nenhuma equipe por enquanto</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
            Quando a organização atribuir uma equipe a você, ela aparece aqui e você recebe um aviso em{" "}
            <Link href="/notificacoes" className="font-semibold text-emerald-700 hover:underline">notificações</Link> e por e-mail.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-8">
          {grupos.map(([hackathonId, itens]) => {
            const h = hackathons[hackathonId];
            const quando = h ? periodo(h.data_inicio, h.data_fim) : null;
            return (
              <section key={hackathonId} aria-label={h?.nome ?? "Hackathon"}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {h ? (
                    <Link href={`/hackathons/${hackathonId}`} className="text-base font-bold text-gray-900 hover:text-emerald-700">
                      {h.nome || "Hackathon"}
                    </Link>
                  ) : (
                    <span className="text-base font-bold text-gray-900">Hackathon</span>
                  )}
                  {h?.status && (
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${COR_STATUS[h.status]}`}>
                      {ROTULO_STATUS[h.status]}
                    </span>
                  )}
                  {quando && (
                    <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {quando}
                    </span>
                  )}
                </div>
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {itens.map(({ atribuicao: a, equipe_nome }) => {
                    const dados = a.encerrada_em ? undefined : painel?.porEquipe.get(a.equipe_id);
                    const atrasada = (dados?.progresso.nao_entregues ?? 0) > 0;
                    return (
                      <li
                        key={a.id}
                        className={`rounded-2xl border bg-white p-5 ${
                          a.encerrada_em ? "border-gray-200 opacity-75" : atrasada ? "border-red-200" : "border-emerald-100"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-base font-bold text-gray-900">{equipe_nome || "Equipe sem nome"}</p>
                          {a.encerrada_em ? (
                            <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-600">Encerrada</span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">Em andamento</span>
                          )}
                        </div>
                        <p className="mt-2 text-xs text-gray-500">
                          {dados && <>{ROTULO_CATEGORIA[dados.categoria] ?? dados.categoria} · </>}
                          Mentoria desde {dataHora(a.atribuido_em)}
                        </p>
                        {a.encerrada_em && <p className="text-xs text-gray-500">Encerrada em {dataHora(a.encerrada_em)}</p>}
                        {dados && <ProgressoNoCard dados={dados} agora={agora} />}
                        {!a.encerrada_em && (
                          <Link
                            href={`/mentor/equipes/${a.equipe_id}`}
                            className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                          >
                            <ClipboardList className="h-4 w-4" aria-hidden="true" /> Ver marcos e entregas
                            <span className="sr-only"> de {equipe_nome || "Equipe sem nome"}</span>
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}