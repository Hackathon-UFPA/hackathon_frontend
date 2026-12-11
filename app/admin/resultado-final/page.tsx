"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Lock, Trophy } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { ApiError, hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { formatarNota, pesoParaCampo } from "@/lib/api-nota-final";
import {
  agruparPendenciasResultadoFinal,
  agruparProjetosResultadoFinal,
  mensagemHomologacao,
  resultadoFinalAdmin as api,
  ROTULO_PENDENCIA_RESULTADO_FINAL,
  ROTULO_SITUACAO_RESULTADO_FINAL,
  type ProjetoResultadoFinal,
  type ResultadoFinalAdmin,
} from "@/lib/api-resultado-final";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): prévia e homologação do resultado final (BE-S6-12).
 * A homologação grava um retrato imutável e avisa as equipes na central;
 * não existe rota para desfazer.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

function Resumo({ rotulo: texto, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{texto}</p>
      <p className="mt-1 text-lg font-extrabold text-gray-900">{valor}</p>
    </div>
  );
}

function TabelaProjetos({ projetos }: { projetos: ProjetoResultadoFinal[] }) {
  if (!projetos.length) return <p className="text-xs text-gray-500">Nenhum projeto neste grupo.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-xs">
        <thead className="border-b border-gray-200 text-[10px] uppercase text-gray-500">
          <tr>
            <th className="py-2 pr-3 font-semibold">Posição</th>
            <th className="py-2 pr-3 font-semibold">Projeto</th>
            <th className="py-2 pr-3 font-semibold">Tema</th>
            <th className="py-2 pr-3 font-semibold">Situação</th>
            <th className="py-2 pr-3 text-right font-semibold">Científica</th>
            <th className="py-2 pr-3 text-right font-semibold">Técnica</th>
            <th className="py-2 text-right font-semibold">Nota final</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {projetos.map((p) => (
            <tr key={p.submissao_id} className="align-top">
              <td className="py-2.5 pr-3">
                {p.posicao ? (
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                      p.posicao === 1
                        ? "bg-amber-100 text-amber-800"
                        : p.posicao <= 3
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {p.posicao}
                  </span>
                ) : (
                  <span className="text-gray-400">—</span>
                )}
              </td>
              <td className="py-2.5 pr-3">
                <span className="block font-semibold text-gray-900 break-words">{p.titulo || "Projeto sem título"}</span>
                <span className="block text-[11px] text-gray-500">
                  {p.equipe_nome ? `Equipe ${p.equipe_nome}` : "Equipe sem nome"}
                </span>
              </td>
              <td className="py-2.5 pr-3 text-gray-600">{p.tema_titulo || "—"}</td>
              <td className="py-2.5 pr-3">
                {p.situacao ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.situacao === "CLASSIFICADO" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                    }`}
                  >
                    {ROTULO_SITUACAO_RESULTADO_FINAL[p.situacao]}
                  </span>
                ) : (
                  <span className="text-gray-500">Pendente</span>
                )}
              </td>
              <td className="py-2.5 pr-3 text-right tabular-nums">{formatarNota(p.composicao.nota_cientifica)}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums">
                {formatarNota(p.composicao.nota_tecnica)}
                <span className="block text-[10px] text-gray-500">
                  {p.composicao.avaliacoes_tecnicas}{" "}
                  {p.composicao.avaliacoes_tecnicas === 1 ? "avaliação" : "avaliações"}
                </span>
              </td>
              <td className="py-2.5 text-right text-sm font-extrabold tabular-nums text-emerald-800">
                {formatarNota(p.composicao.nota_final)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Conteudo() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonInicial = searchParams.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<HackathonResponse[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [resultado, setResultado] = useState<ResultadoFinalAdmin | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const [divulgarPosicoes, setDivulgarPosicoes] = useState(false);
  const [homologando, setHomologando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  useEffect(() => {
    if (!pronto || !user) return;
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        setEdicoes(lista);
        const alvo =
          lista.find((h) => h.id === hackathonInicial) ??
          lista.find((h) => h.status === "EM_AVALIACAO") ??
          lista.find((h) => h.status === "ATIVO") ??
          lista.find((h) => !ENCERRADOS.includes(h.status ?? "")) ??
          lista[0];
        setHackathonId(alvo?.id ?? "");
        if (!alvo) setCarregando(false);
      })
      .catch((e: unknown) => {
        setErro(e);
        setEdicoes([]);
        setCarregando(false);
      });
  }, [pronto, user, hackathonInicial]);

  useEffect(() => {
    if (!hackathonId) return;
    let vivo = true;
    api
      .consultar(hackathonId)
      .then((r) => {
        if (!vivo) return;
        setResultado(r);
        setDivulgarPosicoes(r.divulgar_posicoes ?? false);
      })
      .catch((e: unknown) => vivo && setErro(e))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [hackathonId, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const trocarEdicao = (id: string) => {
    if (id === hackathonId) return;
    setCarregando(true);
    setResultado(null);
    setMensagem(null);
    setErro(null);
    setHackathonId(id);
  };

  const homologar = async () => {
    if (!resultado?.pode_homologar || resultado.homologado) return;
    const avisoPosicoes = divulgarPosicoes
      ? "As posições na trilha serão divulgadas às equipes e na lista pública."
      : "As posições não serão divulgadas: equipes e público verão só a trilha e a situação.";
    if (
      !window.confirm(
        `Homologar o resultado final? Isso grava o retrato oficial, avisa todas as equipes na central e não pode ser desfeito. ${avisoPosicoes}`
      )
    )
      return;

    setHomologando(true);
    setMensagem(null);
    setErro(null);
    try {
      const r = await api.homologar(hackathonId, divulgarPosicoes);
      setResultado(r);
      setMensagem("Resultado final homologado. As equipes foram avisadas na central de notificações.");
    } catch (e) {
      setErro(e instanceof ApiError ? new ApiError(e.status, mensagemHomologacao(e.message)) : e);
      recarregar();
    } finally {
      setHomologando(false);
    }
  };

  const gruposPendencias = resultado ? agruparPendenciasResultadoFinal(resultado.pendencias) : [];
  const gruposProjetos = useMemo(
    () => (resultado ? agruparProjetosResultadoFinal(resultado.projetos) : []),
    [resultado]
  );
  const projetoPorId = useMemo(
    () => new Map((resultado?.projetos ?? []).map((p) => [p.submissao_id, p])),
    [resultado]
  );

  if (!pronto || !user) return null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold text-gray-900">Resultado final</h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Prévia do resultado definitivo da edição. A homologação grava o retrato oficial (trilha, posição, notas e
          pareceres anônimos), avisa as equipes e bloqueia novas avaliações e designações do Comitê Técnico.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-resultado-final">
            Edição
          </label>
          <select
            id="sel-edicao-resultado-final"
            className={campo}
            value={hackathonId}
            onChange={(e) => trocarEdicao(e.target.value)}
          >
            {edicoes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nome || "Sem nome"}
                {h.status ? ` (${h.status})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {mensagem && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          {mensagem}
        </p>
      )}
      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}

      {edicoes && edicoes.length === 0 ? (
        <p className="text-sm text-gray-600">Nenhuma edição cadastrada.</p>
      ) : carregando || !resultado ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : (
        <>
          <section aria-label="Resumo do resultado final" className={cartao}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                <Trophy className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                {resultado.homologado ? "Resultado homologado" : "Prévia do resultado"}
              </h2>
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  resultado.homologado
                    ? "bg-emerald-100 text-emerald-800"
                    : resultado.pode_homologar
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                {resultado.homologado ? "Homologado" : resultado.pode_homologar ? "Pronto para homologar" : "Com pendências"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Resumo rotulo="Projetos" valor={String(resultado.total_projetos)} />
              <Resumo rotulo="Classificados" valor={String(resultado.total_classificados)} />
              <Resumo rotulo="Não aprovados" valor={String(resultado.total_nao_aprovados)} />
              <Resumo
                rotulo="Pesos (científico/técnico)"
                valor={
                  resultado.peso_comite_cientifico === null || resultado.peso_comite_tecnico === null
                    ? "—"
                    : `${pesoParaCampo(resultado.peso_comite_cientifico)}% / ${pesoParaCampo(resultado.peso_comite_tecnico)}%`
                }
              />
            </div>

            {resultado.homologado && (
              <div className="mt-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <p className="flex items-center gap-2 font-bold">
                  <Lock className="h-4 w-4" aria-hidden="true" /> Retrato oficial gravado
                </p>
                <p>
                  Homologado por <strong>{resultado.homologado_por_nome || "—"}</strong> em{" "}
                  {dataHora(resultado.homologado_em)}. Posições{" "}
                  {resultado.divulgar_posicoes ? "divulgadas" : "não divulgadas"}.
                  {resultado.total_notificacoes !== null &&
                    ` ${resultado.total_notificacoes} aviso(s) criado(s) na central.`}
                </p>
                <Link
                  href={`/hackathons/${resultado.hackathon_id}/resultado-final`}
                  className="inline-block font-semibold underline"
                >
                  Ver a lista pública do resultado final
                </Link>
              </div>
            )}
          </section>

          {!resultado.homologado && gruposPendencias.length > 0 && (
            <section
              aria-labelledby="titulo-pendencias-final"
              className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 sm:p-6"
            >
              <h2 id="titulo-pendencias-final" className="flex items-center gap-2 text-base font-extrabold text-amber-900">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" /> Pendências ({resultado.pendencias.length})
              </h2>
              <p className="mt-1 text-xs text-amber-900">
                A homologação só é liberada quando não houver nenhuma pendência.
              </p>
              <ul className="mt-3 space-y-3">
                {gruposPendencias.map((g) => (
                  <li key={g.codigo} className="text-xs text-amber-900">
                    <p className="font-bold">
                      {ROTULO_PENDENCIA_RESULTADO_FINAL[g.codigo]}
                      {g.itens.length > 1 ? ` (${g.itens.length})` : ""}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {g.itens.map((p, i) => {
                        const projeto = p.submissao_id ? projetoPorId.get(p.submissao_id) : undefined;
                        return (
                          <li key={`${g.codigo}-${p.submissao_id ?? i}`}>
                            {projeto ? (
                              <>
                                <strong>{projeto.titulo || "Projeto sem título"}</strong>
                                {projeto.equipe_nome ? ` (equipe ${projeto.equipe_nome})` : ""}: {p.mensagem}
                              </>
                            ) : (
                              p.mensagem
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {(g.codigo === "AVALIACAO_TECNICA_PENDENTE" || g.codigo === "CLASSIFICACAO_TECNICA_PENDENTE") && (
                      <Link
                        href={`/admin/avaliacao-tecnica?hackathon_id=${hackathonId}`}
                        className="mt-1 inline-block font-semibold underline"
                      >
                        Ver designações do Comitê Técnico
                      </Link>
                    )}
                    {g.codigo === "RESULTADO_NAO_HOMOLOGADO" && (
                      <Link href={`/admin/resultado?hackathon_id=${hackathonId}`} className="mt-1 inline-block font-semibold underline">
                        Ir para a homologação do resultado científico
                      </Link>
                    )}
                    {g.codigo === "PESOS_NAO_CONFIGURADOS" && (
                      <Link href={`/admin/nota-final?hackathon_id=${hackathonId}`} className="mt-1 inline-block font-semibold underline">
                        Ver pesos da nota final
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="titulo-projetos-final" className={cartao}>
            <h2 id="titulo-projetos-final" className="text-base font-extrabold text-gray-900">
              Projetos
            </h2>
            <p className="mt-1 max-w-prose text-xs text-gray-600">
              {resultado.homologado
                ? "Retrato oficial gravado na homologação. Avaliadores nunca são identificados."
                : "Prévia calculada pelo ranking da nota final. O retrato definitivo só é gravado na homologação."}
            </p>
            {resultado.projetos.length === 0 ? (
              <p className="mt-4 text-xs text-gray-500">Nenhum projeto aprovado na fase científica nesta edição.</p>
            ) : (
              <div className="mt-5 space-y-6">
                {gruposProjetos.map((grupo) => (
                  <div key={grupo.chave}>
                    <h3 className="mb-2 text-sm font-bold text-gray-900">
                      {grupo.titulo} <span className="font-normal text-gray-500">({grupo.projetos.length})</span>
                    </h3>
                    <TabelaProjetos projetos={grupo.projetos} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {!resultado.homologado && (
            <section aria-labelledby="titulo-homologar-final" className={cartao}>
              <h2 id="titulo-homologar-final" className="text-base font-extrabold text-gray-900">
                Homologar resultado final
              </h2>
              <p className="mt-1 max-w-prose text-xs text-gray-600">
                A homologação é definitiva: grava o retrato oficial, avisa todos os integrantes das equipes na central e
                bloqueia avaliações, designações, substituições e conflitos do Comitê Técnico.
              </p>

              <fieldset className="mt-4 space-y-2">
                <legend className="text-xs font-semibold text-gray-700">Divulgação das posições</legend>
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-gray-200 p-3 text-xs text-gray-700">
                  <input
                    type="radio"
                    name="divulgar-posicoes"
                    className="mt-0.5"
                    checked={!divulgarPosicoes}
                    onChange={() => setDivulgarPosicoes(false)}
                    disabled={homologando}
                  />
                  <span>
                    <strong className="text-gray-900">Não divulgar posições</strong>
                    <span className="block text-gray-600">
                      Equipes e público veem só a trilha e a situação, sem a posição de cada projeto.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-gray-200 p-3 text-xs text-gray-700">
                  <input
                    type="radio"
                    name="divulgar-posicoes"
                    className="mt-0.5"
                    checked={divulgarPosicoes}
                    onChange={() => setDivulgarPosicoes(true)}
                    disabled={homologando}
                  />
                  <span>
                    <strong className="text-gray-900">Divulgar posições</strong>
                    <span className="block text-gray-600">
                      A posição na trilha aparece no painel da equipe, no aviso e na lista pública.
                    </span>
                  </span>
                </label>
                <p className="text-[11px] text-gray-500">Essa decisão fica gravada e não pode ser alterada depois.</p>
              </fieldset>

              <button
                type="button"
                className={`${btnPrimario} mt-4`}
                onClick={homologar}
                disabled={!resultado.pode_homologar || homologando}
                title={!resultado.pode_homologar ? "Resolva as pendências antes de homologar" : undefined}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {homologando ? "Homologando..." : "Homologar resultado final"}
              </button>
              {!resultado.pode_homologar && (
                <p className="mt-2 text-xs text-amber-800">Resolva as pendências acima para liberar a homologação.</p>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function AdminResultadoFinalPage() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}
