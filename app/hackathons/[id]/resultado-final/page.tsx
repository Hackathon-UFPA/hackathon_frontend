"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { ChevronRight, Hourglass, Trophy } from "lucide-react";
import ErroParcial from "@/components/feedback/ErroParcial";
import FundoAnimado from "@/components/plataforma/FundoAnimado";
import { formatarData } from "@/components/plataforma/hackathon-util";
import { PAINEL_SECAO } from "@/components/plataforma/painel";
import { ApiError } from "@/lib/api";
import { paginaPublica, type ProjetoClassificadoPublico } from "@/lib/api-publico";
import { useCarga } from "@/lib/useCarga";

/** Com posições divulgadas, a ordem é a da classificação; sem elas, alfabética pela equipe. */
function ordenar(projetos: ProjetoClassificadoPublico[], comPosicao: boolean) {
  return [...projetos].sort((a, b) =>
    comPosicao && a.posicao !== null && b.posicao !== null
      ? a.posicao - b.posicao
      : (a.equipe ?? "").localeCompare(b.equipe ?? "", "pt-BR")
  );
}

/**
 * PUB-07: resultado final público (BE-S6-12). Não exige login. Antes da homologação a API
 * responde `divulgado=false` sem nenhuma trilha. Nunca há notas nem pareceres aqui.
 */
export default function ResultadoFinalPublicoPage() {
  const { id } = useParams<{ id: string }>();
  const buscar = useCallback(() => paginaPublica.resultadoFinal(id), [id]);
  const resultado = useCarga(buscar);
  const d = resultado.dados;
  const inexistente =
    resultado.estado === "erro" && resultado.erro instanceof ApiError && [404, 422].includes(resultado.erro.status);
  const nome = d?.hackathon_nome || "Hackathon";
  const comPosicao = !!d?.posicoes_divulgadas;

  return (
    <main className="relative pb-10">
      <FundoAnimado intensidade="suave" trechos={false} />
      <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
        <nav aria-label="Caminho" className="mb-4 flex flex-wrap items-center gap-1 text-xs text-gray-500">
          <Link href="/hackathons" className="hover:text-emerald-700">Hackathons</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link href={`/hackathons/${id}`} className="max-w-[16rem] truncate hover:text-emerald-700">{nome}</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="text-gray-700">Resultado final</span>
        </nav>

        <header className={PAINEL_SECAO}>
          <p className="text-sm font-semibold text-emerald-700">{nome}</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">Resultado final</h1>
          {d?.divulgado && (
            <p className="mt-3 max-w-prose text-sm text-gray-600">
              {d.divulgado_em ? `Homologado em ${formatarData(d.divulgado_em)}. ` : ""}
              {comPosicao
                ? "Projetos classificados por trilha, na ordem da avaliação final."
                : "A organização não divulgou a classificação: os projetos de cada trilha aparecem em ordem alfabética pela equipe."}
            </p>
          )}
        </header>

        <div className="mt-6 space-y-6" aria-busy={resultado.estado === "carregando"}>
          {resultado.estado === "carregando" ? (
            <div className={PAINEL_SECAO}>
              <div className="space-y-3">
                {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />)}
              </div>
            </div>
          ) : inexistente ? (
            <div className={`${PAINEL_SECAO} text-center`}>
              <p className="text-lg font-bold text-gray-900">Hackathon não encontrado</p>
              <p className="mt-2 text-sm text-gray-600">O link pode estar errado ou o hackathon ainda não foi publicado.</p>
              <Link href="/hackathons" className="mt-5 inline-flex rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
                Ver todos os hackathons
              </Link>
            </div>
          ) : resultado.estado === "erro" ? (
            <div className={PAINEL_SECAO}>
              <ErroParcial oQue="o resultado final" erro={resultado.erro} onTentarDeNovo={resultado.recarregar} />
            </div>
          ) : !d?.divulgado ? (
            <div className={`${PAINEL_SECAO} flex flex-col items-center gap-3 text-center`}>
              <Hourglass className="h-10 w-10 text-emerald-300" aria-hidden="true" />
              <p className="text-base font-bold text-gray-900">O resultado final ainda não foi divulgado</p>
              <p className="max-w-md text-sm text-gray-600">
                Ele aparece aqui quando a organização homologar a avaliação dos projetos finais. Enquanto isso, veja as
                propostas aprovadas da edição.
              </p>
              <Link href={`/hackathons/${id}/aprovadas`} className="text-sm font-semibold text-emerald-700 hover:underline">
                Ver propostas aprovadas
              </Link>
            </div>
          ) : d.trilhas.every((t) => t.projetos.length === 0) ? (
            <div className={`${PAINEL_SECAO} text-center`}>
              <p className="text-base font-bold text-gray-900">Nenhum projeto foi classificado nesta edição.</p>
            </div>
          ) : (
            d.trilhas
              .filter((t) => t.projetos.length > 0)
              .map((t) => (
                <section key={t.codigo} aria-labelledby={`trilha-${t.codigo}`} className={PAINEL_SECAO}>
                  <h2 id={`trilha-${t.codigo}`} className="flex items-center gap-2 text-lg font-bold text-gray-900">
                    <Trophy className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                    {t.titulo}
                  </h2>
                  <ol className="mt-5 space-y-3">
                    {ordenar(t.projetos, comPosicao).map((p) => {
                      const podio = comPosicao && p.posicao !== null && p.posicao <= 3;
                      return (
                        <li
                          key={p.submissao_id}
                          className={`flex items-start gap-4 rounded-2xl border bg-white/90 p-4 ${
                            podio ? "border-emerald-300" : "border-gray-200"
                          }`}
                        >
                          {comPosicao && p.posicao !== null && (
                            <span
                              className={`w-12 shrink-0 text-center text-3xl font-extrabold leading-none tabular-nums ${
                                podio ? "text-emerald-700" : "text-gray-400"
                              }`}
                            >
                              {p.posicao}º
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900">{p.titulo || "Projeto sem título"}</p>
                            <p className="mt-0.5 text-sm text-gray-600">
                              Equipe <strong className="font-semibold text-gray-800">{p.equipe || "sem nome"}</strong>
                            </p>
                            {p.tema && (
                              <p className="mt-2 inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                                {p.tema}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))
          )}
        </div>

        <p className="mt-6 text-sm">
          <Link href={`/hackathons/${id}`} className="font-semibold text-emerald-700 hover:underline">
            Voltar para a página do hackathon
          </Link>
        </p>
      </div>
    </main>
  );
}
