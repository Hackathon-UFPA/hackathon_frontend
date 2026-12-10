"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";
import { ChevronRight, ClipboardList, Scale } from "lucide-react";
import ErroParcial from "@/components/feedback/ErroParcial";
import FaixaPesos, { corDoCriterio, porcentagem } from "@/components/publico/FaixaPesos";
import FundoAnimado from "@/components/plataforma/FundoAnimado";
import { formatarData } from "@/components/plataforma/hackathon-util";
import { PAINEL_SECAO } from "@/components/plataforma/painel";
import { ApiError, type FaseRubrica } from "@/lib/api";
import { formatarPeso, paginaPublica, ROTULO_FASE_RUBRICA } from "@/lib/api-publico";
import { useCarga } from "@/lib/useCarga";

const FASES: FaseRubrica[] = ["PROPOSTA", "PROJETO_FINAL"];

const TITULO: Record<FaseRubrica, string> = {
  PROPOSTA: "Como as propostas são avaliadas",
  PROJETO_FINAL: "Como os projetos finais são avaliados",
};

/** PUB-05: rubrica publicada da edição, por fase. Não exige login (RF17). */
function RubricaPublicaConteudo() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const fase: FaseRubrica = params.get("fase") === "PROJETO_FINAL" ? "PROJETO_FINAL" : "PROPOSTA";

  const buscarEdicao = useCallback(() => paginaPublica.edicao(id), [id]);
  const buscarRubrica = useCallback(() => paginaPublica.rubrica(id, fase), [id, fase]);
  const edicao = useCarga(buscarEdicao);
  const rubrica = useCarga(buscarRubrica);

  const edicaoInexistente =
    edicao.estado === "erro" && edicao.erro instanceof ApiError && [404, 422].includes(edicao.erro.status);
  const nome = edicao.dados?.nome || "Hackathon";
  const criterios = [...(rubrica.dados?.criterios ?? [])].sort((a, b) => a.ordem - b.ordem);

  const trocarFase = (nova: FaseRubrica) => {
    router.replace(`/hackathons/${id}/rubrica${nova === "PROPOSTA" ? "" : "?fase=PROJETO_FINAL"}`, { scroll: false });
  };

  if (edicaoInexistente) {
    return (
      <main className="relative min-h-[70vh] px-4 py-20 text-center">
        <FundoAnimado intensidade="suave" trechos={false} />
        <div className={`${PAINEL_SECAO} mx-auto max-w-md`}>
          <h1 className="text-lg font-bold text-gray-900">Hackathon não encontrado</h1>
          <p className="mt-2 text-sm text-gray-600">O link pode estar errado ou o hackathon ainda não foi publicado.</p>
          <Link href="/hackathons" className="mt-5 inline-flex rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
            Ver todos os hackathons
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="relative pb-10">
      <FundoAnimado intensidade="suave" trechos={false} />
      <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
        <nav aria-label="Caminho" className="mb-4 flex flex-wrap items-center gap-1 text-xs text-gray-500">
          <Link href="/hackathons" className="hover:text-emerald-700">Hackathons</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href={`/hackathons/${id}`} className="max-w-[16rem] truncate hover:text-emerald-700">{nome}</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="text-gray-700">Rubrica de avaliação</span>
        </nav>

        <header className={PAINEL_SECAO}>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-emerald-700">{nome}</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">{TITULO[fase]}</h1>
            </div>
            <div role="tablist" aria-label="Fase da avaliação" className="inline-flex shrink-0 rounded-xl border border-gray-200 bg-white/80 p-1">
              {FASES.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={fase === f}
                  onClick={() => trocarFase(f)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 cursor-pointer ${
                    fase === f ? "bg-emerald-600 text-white" : "text-gray-600 hover:text-emerald-700"
                  }`}
                >
                  {ROTULO_FASE_RUBRICA[f]}
                </button>
              ))}
            </div>
          </div>
        </header>

        <section aria-labelledby="titulo-criterios" className={`${PAINEL_SECAO} mt-6`} aria-busy={rubrica.estado === "carregando"}>
          <h2 id="titulo-criterios" className="sr-only">Critérios de {ROTULO_FASE_RUBRICA[fase].toLowerCase()}</h2>

          {rubrica.estado === "carregando" ? (
            <div className="space-y-4">
              <div className="h-5 animate-pulse rounded-full bg-gray-100" />
              {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />)}
            </div>
          ) : rubrica.estado === "erro" ? (
            <ErroParcial oQue="a rubrica" erro={rubrica.erro} onTentarDeNovo={rubrica.recarregar} />
          ) : !rubrica.dados || criterios.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <ClipboardList className="h-10 w-10 text-emerald-300" aria-hidden="true" />
              <p className="text-base font-bold text-gray-900">
                A rubrica de {ROTULO_FASE_RUBRICA[fase].toLowerCase()} ainda não foi publicada
              </p>
              <p className="max-w-md text-sm text-gray-600">
                A organização publica os critérios antes da avaliação, e eles não mudam durante o evento. Volte mais
                perto dessa etapa{fase === "PROPOSTA" ? "" : " ou veja os critérios da proposta"}.
              </p>
              {fase === "PROJETO_FINAL" && (
                <button type="button" onClick={() => trocarFase("PROPOSTA")} className="text-sm font-semibold text-emerald-700 hover:underline cursor-pointer">
                  Ver a rubrica da proposta
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="max-w-prose text-sm leading-relaxed text-gray-700">
                Cada avaliador dá uma nota por critério, dentro da escala indicada. A nota é convertida para 0 a 10 e
                multiplicada pelo peso do critério; a soma é a nota {fase === "PROPOSTA" ? "da proposta" : "do projeto"}.
              </p>
              {rubrica.dados.publicada_em && (
                <p className="mt-1 text-xs text-gray-500">Publicada em {formatarData(rubrica.dados.publicada_em)}. Não muda durante o evento.</p>
              )}

              <div className="mt-6">
                <FaixaPesos criterios={criterios} somaPesos={rubrica.dados.soma_pesos} alta />
              </div>

              <ol className="mt-6 divide-y divide-gray-200/80">
                {criterios.map((c, i) => {
                  const pct = porcentagem(c.peso, rubrica.dados!.soma_pesos);
                  return (
                    <li key={c.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-x-4 py-4 first:pt-0 last:pb-0">
                      <span aria-hidden="true" className="mt-1.5 h-3 w-3 rounded-full" style={{ backgroundColor: corDoCriterio(i) }} />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-gray-900">{c.nome}</h3>
                        {c.descricao && <p className="mt-1 max-w-prose whitespace-pre-line text-sm text-gray-600">{c.descricao}</p>}
                        <p className="mt-1.5 text-xs text-gray-500">
                          Nota de {c.escala_min} a {c.escala_max}
                        </p>
                      </div>
                      <p className="text-right">
                        <span className="block text-2xl font-extrabold leading-none text-gray-900">{formatarPeso(pct)}%</span>
                        <span className="mt-1 block text-xs text-gray-500">do peso</span>
                      </p>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>

        <p className="mt-6 flex items-center gap-2 text-sm text-gray-600">
          <Scale className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <Link href={`/hackathons/${id}`} className="font-semibold text-emerald-700 hover:underline">
            Voltar para a página do hackathon
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function RubricaPublicaPage() {
  return (
    <Suspense fallback={null}>
      <RubricaPublicaConteudo />
    </Suspense>
  );
}
