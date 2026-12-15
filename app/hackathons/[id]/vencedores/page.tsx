"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, CalendarDays, MapPin, Trophy } from "lucide-react";
import { ApiError, formatarDataBrasilia } from "@/lib/api";
import { ROTULO_SITUACAO_FASE, type FaseCronograma, type SituacaoFase } from "@/lib/api-conteudo";
import { ROTULO_FORMATO_APRESENTACAO } from "@/lib/api-finalistas";
import { formatarValorPremio } from "@/lib/api-premiacao";
import {
  resultadosPublicos,
  type ResultadosPublicos,
  type TrilhaPublicada,
} from "@/lib/api-publicacao-resultados";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";

/**
 * Vencedores e resultados finais públicos de uma edição (BE-S7-03).
 * Página pública: a rota do backend não exige login e é chamada sem token.
 * Antes da publicação a API responde publicado=false com trilhas vazia, sem
 * expor vencedores. O retrato publicado é imutável e não traz integrantes,
 * notas nem pareceres; o link de apresentações online não é divulgado.
 */

function Cronograma({ fases }: { fases: FaseCronograma[] }) {
  if (fases.length === 0) return null;
  return (
    <section aria-label="Cronograma da edição" className="space-y-3">
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
        <CalendarDays className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Cronograma
      </h2>
      <ul className="space-y-2">
        {fases.map((f, i) => (
          <li
            key={f.id ?? `${f.nome}-${i}`}
            className={
              f.atual
                ? "bg-emerald-50 border border-emerald-300 rounded-xl p-3 text-xs"
                : "bg-[#F6F9F8] border border-gray-200 rounded-xl p-3 text-xs"
            }
          >
            <p className="font-bold text-gray-900">
              {f.nome}{" "}
              <span
                className={
                  f.atual ? "font-semibold text-emerald-700" : "font-normal text-gray-500"
                }
              >
                · {ROTULO_SITUACAO_FASE[f.situacao as SituacaoFase] ?? f.situacao}
              </span>
            </p>
            <p className="mt-1 text-gray-700">
              {formatarDataBrasilia(f.inicio)} até {formatarDataBrasilia(f.fim)}
            </p>
            {f.descricao && <p className="mt-1 text-gray-600">{f.descricao}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Trilha({ trilha, posicoesDivulgadas }: { trilha: TrilhaPublicada; posicoesDivulgadas: boolean }) {
  return (
    <section aria-label={trilha.titulo} className="space-y-4">
      <h2 className="text-base font-bold text-gray-900">{trilha.titulo}</h2>

      {trilha.vencedores.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-amber-800">
            <Trophy className="h-4 w-4" aria-hidden="true" /> Vencedores
          </h3>
          <ul className="space-y-3">
            {trilha.vencedores.map((v) => {
              const valor = formatarValorPremio(v.premio.valor);
              return (
                <li
                  key={v.submissao_id}
                  className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-1"
                >
                  <p className="text-sm font-bold text-gray-900">
                    {posicoesDivulgadas && v.posicao ? `${v.posicao}º · ` : ""}
                    {v.titulo || "Sem título"}
                  </p>
                  <p className="text-xs text-gray-700">
                    Equipe: <strong className="text-gray-900">{v.equipe || "—"}</strong>
                  </p>
                  {v.tema && <p className="text-[11px] text-emerald-700">Tema: {v.tema}</p>}
                  <p className="text-xs font-semibold text-amber-900">
                    Prêmio: {v.premio.nome}
                    {valor ? ` · ${valor}` : ""}
                  </p>
                  {v.premio.descricao && <p className="text-xs text-gray-600">{v.premio.descricao}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {trilha.finalistas.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-800">
            <Award className="h-4 w-4" aria-hidden="true" /> Finalistas e apresentações
          </h3>
          <ul className="space-y-3">
            {trilha.finalistas.map((f) => (
              <li
                key={f.submissao_id}
                className="bg-[#F6F9F8] border border-emerald-200 rounded-xl p-4 space-y-1"
              >
                <p className="text-sm font-bold text-gray-900">
                  {posicoesDivulgadas && f.posicao ? `${f.posicao}º · ` : ""}
                  {f.titulo || "Sem título"}
                </p>
                <p className="text-xs text-gray-700">
                  Equipe: <strong className="text-gray-900">{f.equipe || "—"}</strong>
                </p>
                {f.tema && <p className="text-[11px] text-emerald-700">Tema: {f.tema}</p>}
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-700">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    {formatarDataBrasilia(f.apresentacao_em)}
                  </span>
                  <span>{ROTULO_FORMATO_APRESENTACAO[f.formato]}</span>
                  {f.local ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      {f.local}
                    </span>
                  ) : (
                    <span className="text-gray-500">Link da apresentação enviado às equipes</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {trilha.vencedores.length === 0 && trilha.finalistas.length === 0 && (
        <p className="text-xs text-gray-600">Nenhum vencedor ou finalista nesta trilha.</p>
      )}
    </section>
  );
}

export default function VencedoresPublicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [dados, setDados] = useState<ResultadosPublicos | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<unknown>(null);

  // Estado só nos callbacks da promise: o efeito abaixo chama esta função.
  const carregar = useCallback(() => {
    resultadosPublicos
      .obter(id)
      .then((d) => {
        setErro(null);
        setDados(d);
      })
      .catch((e) => {
        setDados(null);
        setErro(e);
      })
      .finally(() => setCarregando(false));
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // 404 (edição inexistente ou em rascunho) e 422 (id malformado) viram "não encontrado".
  const naoEncontrado = erro instanceof ApiError && (erro.status === 404 || erro.status === 422);

  return (
    <main className="min-h-screen bg-[#F6F9F8] text-gray-700 p-6 flex justify-center selection:bg-emerald-500/30">
      <div className="w-full max-w-3xl bg-white p-8 rounded-2xl border border-emerald-100 shadow-lg h-fit space-y-6">
        <Link
          href={`/hackathons/${id}`}
          className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold inline-block"
        >
          &larr; Voltar à edição
        </Link>

        <div>
          <p className="text-[11px] uppercase tracking-widest font-bold text-emerald-700">Resultado oficial</p>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">Vencedores e resultados finais</h1>
          {dados?.hackathon_nome && <p className="text-sm text-gray-600 mt-1">{dados.hackathon_nome}</p>}
        </div>

        {carregando ? (
          <p className="text-emerald-700 text-xs font-mono">Carregando vencedores...</p>
        ) : naoEncontrado ? (
          <p className="text-xs text-gray-600 bg-[#F6F9F8] border border-gray-200 rounded-lg p-4">
            Edição não encontrada. Confira o link.
          </p>
        ) : erro !== null ? (
          <ApiErrorAlert
            erro={erro}
            onRetry={() => {
              setCarregando(true);
              carregar();
            }}
          />
        ) : !dados ? null : !dados.publicado ? (
          <>
            <div className="text-xs text-amber-800 bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
              Resultados em breve: os vencedores desta edição ainda não foram publicados. Acompanhe o cronograma
              abaixo e volte depois da publicação oficial.
            </div>
            <Cronograma fases={dados.cronograma} />
          </>
        ) : (
          <>
            <p className="text-xs text-gray-600">
              Publicado em {formatarDataBrasilia(dados.publicado_em)}.{" "}
              {dados.posicoes_divulgadas
                ? "Vencedores e finalistas por trilha, com as posições divulgadas pela organização."
                : "Vencedores e finalistas por trilha, sem posições."}{" "}
              Notas, pareceres e integrantes das equipes não são divulgados publicamente.
            </p>

            {dados.trilhas.length === 0 ? (
              <p className="text-xs text-gray-600 bg-[#F6F9F8] border border-gray-200 rounded-lg p-4">
                Nenhum vencedor foi publicado nesta edição.
              </p>
            ) : (
              dados.trilhas.map((trilha) => (
                <Trilha key={trilha.codigo} trilha={trilha} posicoesDivulgadas={dados.posicoes_divulgadas} />
              ))
            )}

            <Cronograma fases={dados.cronograma} />
          </>
        )}
      </div>
    </main>
  );
}
