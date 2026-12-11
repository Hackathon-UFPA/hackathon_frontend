// components/modulo-d/ResultadoFinal.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, formatarDataBrasilia } from "@/lib/api";
import { rotuloClassificacao } from "@/lib/api-comite-tecnico";
import { formatarNota, pesoParaCampo } from "@/lib/api-nota-final";
import {
  resultadoFinalEquipe,
  ROTULO_SITUACAO_RESULTADO_FINAL,
  type ResultadoFinalEquipe,
} from "@/lib/api-resultado-final";

/**
 * Resultado final privado da equipe (BE-S6-12).
 * Antes da homologação a API responde `divulgado = false`, sem nenhum dado de
 * avaliação. Depois, mostra só o próprio resultado: situação, trilha, posição
 * (se autorizada), composição da nota e pareceres técnicos anônimos.
 * 404 = a equipe não tem projeto no resultado final.
 */
export function ResultadoFinal({ equipeId }: { equipeId: string }) {
  const [resultado, setResultado] = useState<ResultadoFinalEquipe | null>(null);
  const [semProjeto, setSemProjeto] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setResultado(await resultadoFinalEquipe.obter(equipeId));
      setSemProjeto(false);
    } catch (err: unknown) {
      setResultado(null);
      if (err instanceof ApiError && err.status === 404) {
        setSemProjeto(true);
      } else {
        setSemProjeto(false);
        setErro(
          err instanceof ApiError && err.status === 403
            ? "Somente os integrantes da equipe podem consultar este resultado."
            : err instanceof Error
              ? err.message
              : "Não foi possível consultar o resultado final."
        );
      }
    } finally {
      setCarregando(false);
    }
  }, [equipeId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const composicao = resultado?.composicao ?? null;

  return (
    <section className="bg-gray-50 border border-gray-200 backdrop-blur-md rounded-2xl p-6 shadow-lg space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Resultado Final</h2>
          <p className="text-xs text-gray-600">
            Resultado definitivo do projeto. Visível só para a equipe.
          </p>
        </div>
        <button
          type="button"
          onClick={carregar}
          disabled={carregando}
          className="px-3.5 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-100 hover:text-gray-900 cursor-pointer disabled:opacity-50"
        >
          {carregando ? "Consultando..." : "Atualizar"}
        </button>
      </div>

      {carregando && !resultado && !semProjeto && (
        <p className="text-xs text-emerald-700 animate-pulse">Consultando resultado final...</p>
      )}

      {erro && (
        <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 text-xs">
          {erro}
        </div>
      )}

      {semProjeto && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800">
          <p className="font-bold">Sua equipe não participa do resultado final</p>
          <p className="mt-1">
            Só entram no resultado final os projetos aprovados na avaliação científica. Se a sua equipe foi aprovada e
            mesmo assim esta mensagem aparece, fale com a organização.
          </p>
        </div>
      )}

      {resultado && !resultado.divulgado && (
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700 space-y-1">
          <p className="font-bold text-gray-900">Resultado final ainda não divulgado</p>
          <p>
            O resultado aparece aqui depois que a organização homologar o resultado final da edição. Até lá, nenhuma
            informação da avaliação técnica é exibida.
          </p>
        </div>
      )}

      {resultado && resultado.divulgado && (
        <div className="space-y-4">
          <div
            className={`p-4 rounded-xl border text-xs space-y-1 ${
              resultado.situacao === "CLASSIFICADO"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800"
                : "bg-red-500/10 border-red-500/30 text-red-700"
            }`}
          >
            <p className="text-sm font-extrabold">
              {resultado.situacao ? ROTULO_SITUACAO_RESULTADO_FINAL[resultado.situacao] : "Resultado divulgado"}
              {resultado.trilha_titulo ? ` — ${resultado.trilha_titulo}` : ""}
              {resultado.posicao ? ` · ${resultado.posicao}º lugar na trilha` : ""}
            </p>
            {resultado.titulo && (
              <p>
                Projeto: <strong>{resultado.titulo}</strong>
              </p>
            )}
            {resultado.divulgado_em && (
              <p className="opacity-80">Divulgado em {formatarDataBrasilia(resultado.divulgado_em)}</p>
            )}
          </div>

          {composicao && (
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="text-sm font-bold text-gray-900">Composição da nota final</h3>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-gray-500">Comitê Científico</dt>
                  <dd className="mt-0.5 text-base font-extrabold tabular-nums text-gray-900">
                    {formatarNota(composicao.nota_cientifica)}
                  </dd>
                  <dd className="text-[11px] text-gray-500">peso {pesoParaCampo(composicao.peso_cientifico)}%</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Comitê Técnico</dt>
                  <dd className="mt-0.5 text-base font-extrabold tabular-nums text-gray-900">
                    {formatarNota(composicao.nota_tecnica)}
                  </dd>
                  <dd className="text-[11px] text-gray-500">
                    peso {pesoParaCampo(composicao.peso_tecnico)}% · {composicao.avaliacoes_tecnicas}{" "}
                    {composicao.avaliacoes_tecnicas === 1 ? "avaliação" : "avaliações"}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-500">Nota final</dt>
                  <dd className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-800">
                    {formatarNota(composicao.nota_final)}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-gray-500">
                As notas são as médias de cada comitê. Notas individuais e a identidade dos avaliadores não são
                divulgadas.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-gray-900">
              Pareceres do Comitê Técnico ({resultado.pareceres.length})
            </h3>
            {resultado.pareceres.length === 0 ? (
              <p className="text-xs text-gray-600">Nenhum parecer foi disponibilizado.</p>
            ) : (
              resultado.pareceres.map((p, i) => (
                <div key={i} className="rounded-xl border border-gray-200 bg-[#F6F9F8]/70 p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-800">Parecer {i + 1}</span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        p.classificacao === "NAO_APROVADO"
                          ? "border-red-500/40 text-red-700"
                          : "border-emerald-500/40 text-emerald-700"
                      }`}
                    >
                      {rotuloClassificacao(p.classificacao)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-700 whitespace-pre-line leading-relaxed">
                    {p.parecer || "Sem texto de parecer."}
                  </p>
                </div>
              ))
            )}
            <p className="text-[11px] text-gray-500">Os pareceres não identificam quem os escreveu.</p>
          </div>
        </div>
      )}
    </section>
  );
}
