"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Download, ExternalLink, GitBranch, Lock, ShieldCheck } from "lucide-react";
import { ApiError, CATALOGO_ODS, formatarDataBrasilia, type TemaItem } from "@/lib/api";
import {
  ehNaoEncontrado,
  formatarDecimal,
  obterTema,
  type CriterioRubricaResp,
  type RubricaResp,
} from "@/lib/api-avaliacao";
import {
  CLASSIFICACOES,
  comiteTecnicoApi,
  ehAntesDoPrazoFinal,
  erroNota,
  faltasParaEnviar,
  LIMITE_PARECER,
  montarPayload,
  notaEstimada,
  notasParaCampos,
  rotuloClassificacao,
  rubricaPorFase,
  type AvaliacaoTecnica,
  type ClassificacaoProjetoFinal,
  type ProjetoParaAvaliar,
} from "@/lib/api-comite-tecnico";
import { estadoRepositorio, formatarTamanho } from "@/lib/api-submissao-final";
import { useSession } from "@/lib/useSession";
import {
  apagarRascunhoLocal,
  copiaLocalMaisNova,
  lerRascunhoLocal,
  mesmoConteudo,
  salvarRascunhoLocal,
} from "@/lib/rascunhoLocal";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";

/**
 * Avaliação técnica de um projeto final designado (BE-S6-10, RF16, RF49, RN12).
 * Rascunho pode ficar incompleto; o envio exige todas as notas, parecer e classificação
 * e é definitivo.
 */

const inp =
  "w-full bg-[#F6F9F8] border border-gray-300 rounded-lg p-2.5 text-gray-900 focus:border-emerald-500 focus:outline-none text-sm disabled:opacity-60";
const lbl = "block text-[11px] uppercase text-gray-600 mb-1 font-semibold";

const TOM_REPO: Record<"ok" | "alerta" | "neutro", string> = {
  ok: "bg-emerald-100 text-emerald-800",
  alerta: "bg-red-100 text-red-800",
  neutro: "bg-gray-100 text-gray-700",
};

/** O que fica guardado no navegador enquanto a avaliação não é salva no servidor (SES-03). */
type CopiaAvaliacao = { notas: Record<string, string>; parecer: string; classificacao: ClassificacaoProjetoFinal | "" };
const chaveCopia = (id: string) => `avaliacao-tecnica:${id}`;
const paraComparar = (c: CopiaAvaliacao) => ({ ...c, notas: JSON.stringify(c.notas, Object.keys(c.notas).sort()) });

async function buscarTudo(id: string) {
  const projeto = await comiteTecnicoApi.projeto(id);
  const [rubrica, avaliacao, tema] = await Promise.all([
    rubricaPorFase.publicada(projeto.hackathon_id, "PROJETO_FINAL").catch((e: unknown) => {
      if (ehNaoEncontrado(e)) return null;
      throw e;
    }),
    comiteTecnicoApi.avaliacao(id).catch((e: unknown) => {
      if (ehNaoEncontrado(e)) return null;
      throw e;
    }),
    projeto.tema_id ? obterTema(projeto.tema_id).catch(() => null) : Promise.resolve(null),
  ]);
  return { projeto, rubrica, avaliacao, tema };
}

export default function AvaliarProjetoFinalPage({ params }: { params: Promise<{ submissaoId: string }> }) {
  const { submissaoId: id } = use(params);
  const { pronto } = useSession(["COMITE_TECNICO"]);

  const [projeto, setProjeto] = useState<ProjetoParaAvaliar | null>(null);
  const [rubrica, setRubrica] = useState<RubricaResp | null>(null);
  const [tema, setTema] = useState<TemaItem | null>(null);
  const [avaliacao, setAvaliacao] = useState<AvaliacaoTecnica | null>(null);

  const [notas, setNotas] = useState<Record<string, string>>({});
  const [parecer, setParecer] = useState("");
  const [classificacao, setClassificacao] = useState<ClassificacaoProjetoFinal | "">("");
  const [alterado, setAlterado] = useState(false);
  const [copiaRestaurada, setCopiaRestaurada] = useState(false);

  const [carregando, setCarregando] = useState(true);
  const [naoEncontrado, setNaoEncontrado] = useState(false);
  const [antesDoPrazo, setAntesDoPrazo] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [ocupado, setOcupado] = useState<"salvar" | "enviar" | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  const aplicarAvaliacao = (a: AvaliacaoTecnica | null) => {
    setAvaliacao(a);
    setNotas(notasParaCampos(a?.notas));
    setParecer(a?.parecer ?? "");
    setClassificacao(a?.classificacao ?? "");
    setAlterado(false);
  };

  useEffect(() => {
    if (!pronto) return;
    buscarTudo(id)
      .then(({ projeto: p, rubrica: r, avaliacao: a, tema: t }) => {
        setProjeto(p);
        setRubrica(r);
        setTema(t);
        aplicarAvaliacao(a);
        if (a?.status === "ENVIADA") {
          apagarRascunhoLocal(chaveCopia(id));
          return;
        }
        // SES-03: a sessão venceu antes de salvar? Traz de volta o que estava digitado.
        const copia = lerRascunhoLocal<CopiaAvaliacao>(chaveCopia(id));
        const doServidor: CopiaAvaliacao = {
          notas: notasParaCampos(a?.notas),
          parecer: a?.parecer ?? "",
          classificacao: a?.classificacao ?? "",
        };
        if (
          copia &&
          !mesmoConteudo(paraComparar(copia.dados), paraComparar(doServidor), ["notas", "parecer", "classificacao"]) &&
          copiaLocalMaisNova(copia.salvo_em, a?.atualizado_em)
        ) {
          setNotas(copia.dados.notas);
          setParecer(copia.dados.parecer);
          setClassificacao(copia.dados.classificacao);
          setAlterado(true);
          setCopiaRestaurada(true);
        } else {
          apagarRascunhoLocal(chaveCopia(id));
        }
      })
      .catch((e: unknown) => {
        if (ehNaoEncontrado(e)) setNaoEncontrado(true);
        else setErro(e);
      })
      .finally(() => setCarregando(false));
  }, [pronto, id]);

  // Guarda cada alteração ainda não salva; "Salvar rascunho" e o envio apagam a cópia.
  useEffect(() => {
    if (!alterado || avaliacao?.status === "ENVIADA") return;
    salvarRascunhoLocal<CopiaAvaliacao>(chaveCopia(id), { notas, parecer, classificacao });
  }, [alterado, avaliacao?.status, id, notas, parecer, classificacao]);

  // Aviso do navegador ao sair com alterações não salvas.
  useEffect(() => {
    if (!alterado) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [alterado]);

  const criterios = useMemo<CriterioRubricaResp[]>(
    () => [...(rubrica?.criterios ?? [])].sort((a, b) => a.ordem - b.ordem),
    [rubrica]
  );
  const enviada = avaliacao?.status === "ENVIADA";
  const semSubmissao = !!projeto && !projeto.pronto_para_avaliacao;
  const bloqueado = enviada || semSubmissao || !rubrica;
  const errosNotas = useMemo(
    () => Object.fromEntries(criterios.map((c) => [c.id, erroNota(c, notas[c.id] ?? "")])),
    [criterios, notas]
  );
  const temErroNota = Object.values(errosNotas).some(Boolean);
  const preenchidas = criterios.filter((c) => (notas[c.id] ?? "").trim()).length;
  const estimativa = useMemo(() => notaEstimada(criterios, notas), [criterios, notas]);

  const mudar = () => {
    setAlterado(true);
    setMensagem(null);
  };

  const tratarErro = (e: unknown) => {
    // 409 de prazo: não é erro do avaliador, só ainda não abriu.
    if (e instanceof ApiError && e.status === 409 && ehAntesDoPrazoFinal(e.message)) setAntesDoPrazo(true);
    else setErro(e);
  };

  const salvar = async () => {
    if (temErroNota) {
      setErro("Corrija as notas inválidas antes de salvar.");
      return;
    }
    if (parecer.length > LIMITE_PARECER) {
      setErro(`O parecer pode ter até ${LIMITE_PARECER.toLocaleString("pt-BR")} caracteres.`);
      return;
    }
    setOcupado("salvar");
    setMensagem(null);
    setErro(null);
    try {
      aplicarAvaliacao(await comiteTecnicoApi.salvarRascunho(id, montarPayload(criterios, notas, parecer, classificacao)));
      apagarRascunhoLocal(chaveCopia(id));
      setCopiaRestaurada(false);
      setAntesDoPrazo(false);
      setMensagem("Rascunho salvo.");
    } catch (e) {
      tratarErro(e);
    } finally {
      setOcupado(null);
    }
  };

  const enviar = async () => {
    const faltas = faltasParaEnviar(criterios, notas, parecer, classificacao);
    if (faltas.length) {
      setErro(`Para enviar: ${faltas.join("; ")}.`);
      return;
    }
    if (
      !window.confirm(
        `Enviar a avaliação com a classificação "${rotuloClassificacao(classificacao || null)}"? Depois do envio ela é definitiva e não pode mais ser alterada.`
      )
    )
      return;
    setOcupado("enviar");
    setMensagem(null);
    setErro(null);
    try {
      aplicarAvaliacao(await comiteTecnicoApi.enviar(id, montarPayload(criterios, notas, parecer, classificacao)));
      apagarRascunhoLocal(chaveCopia(id));
      setCopiaRestaurada(false);
      setAntesDoPrazo(false);
      setMensagem("Avaliação enviada.");
    } catch (e) {
      tratarErro(e);
    } finally {
      setOcupado(null);
    }
  };

  const baixar = async () => {
    if (!projeto) return;
    setBaixando(true);
    setErro(null);
    try {
      await comiteTecnicoApi.baixarRelatorio(projeto);
    } catch (e) {
      setErro(e);
    } finally {
      setBaixando(false);
    }
  };

  if (!pronto) return null;

  const tituloOds = (n: number) => CATALOGO_ODS.find((o) => o.numero === n)?.titulo ?? "";
  const artefatos = projeto?.submissao_final ?? null;
  const verificacao = artefatos ? estadoRepositorio(artefatos.repositorio.estado_revalidacao) : null;

  return (
    <main className="min-h-screen bg-[#F6F9F8] text-gray-700 p-6 flex justify-center selection:bg-emerald-500/30">
      <div className="w-full max-w-5xl space-y-6">
        <Link href="/comite-tecnico" className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold inline-block">
          &larr; Voltar aos projetos finais
        </Link>

        {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
        {mensagem && (
          <div role="status" className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-700 text-xs">
            {mensagem}
          </div>
        )}
        {copiaRestaurada && (
          <div role="status" className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-800 text-xs">
            Recuperamos notas e parecer que você digitou neste navegador e ainda não estavam salvos. Confira e clique
            em <strong>Salvar rascunho</strong> para guardar no servidor.
          </div>
        )}

        {carregando ? (
          <p className="text-emerald-700 text-xs font-mono">Carregando projeto...</p>
        ) : naoEncontrado ? (
          <div className="bg-white p-8 rounded-2xl border border-emerald-100 text-sm">
            Projeto não encontrado ou não designado a você.{" "}
            <Link href="/comite-tecnico" className="font-semibold text-emerald-700 hover:underline">
              Ver meus projetos
            </Link>
          </div>
        ) : projeto ? (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Projeto */}
            <section className="lg:col-span-2 bg-white p-6 rounded-2xl border border-emerald-100 shadow-lg h-fit space-y-4">
              <div>
                <p className="text-[10px] uppercase text-emerald-700 font-bold">Projeto final</p>
                <h1 className="text-xl font-bold text-gray-900 mt-1 break-words">{projeto.titulo || "Projeto sem título"}</h1>
              </div>

              {artefatos ? (
                <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
                  <p className="text-[11px] text-gray-600">
                    <strong className="text-violet-800">Versão {artefatos.numero_versao}</strong> · protocolo{" "}
                    <code className="font-mono">{artefatos.protocolo.slice(0, 8)}</code>
                  </p>
                  <a
                    href={artefatos.repositorio.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:border-emerald-500"
                  >
                    <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{artefatos.repositorio.url.replace("https://github.com/", "")}</span>
                    <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="sr-only">(abre em nova aba)</span>
                  </a>
                  <button
                    type="button"
                    onClick={baixar}
                    disabled={baixando}
                    className="flex w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:border-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {baixando ? "Baixando..." : `Relatório final (PDF, ${formatarTamanho(artefatos.relatorio.tamanho_bytes)})`}
                  </button>
                  <p className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Repositório público no envio (
                      {formatarDataBrasilia(artefatos.repositorio.validado_em)})
                    </span>
                    {verificacao && artefatos.repositorio.revalidado_em && (
                      <span className={`rounded-full px-2 py-0.5 font-bold ${TOM_REPO[verificacao.tom]}`}>
                        {verificacao.texto} · {formatarDataBrasilia(artefatos.repositorio.revalidado_em)}
                      </span>
                    )}
                  </p>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" /> A equipe ainda não enviou a submissão final
                  (repositório e relatório). A avaliação fica disponível depois do envio.
                </p>
              )}

              {tema && (
                <div>
                  <p className={lbl}>Tema</p>
                  <p className="text-sm text-gray-900">{tema.titulo}</p>
                </div>
              )}
              <div>
                <p className={lbl}>Descrição da proposta</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{projeto.descricao || "—"}</p>
              </div>
              {projeto.bases_dados && (
                <div>
                  <p className={lbl}>Bases de dados</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{projeto.bases_dados}</p>
                </div>
              )}
              {!!projeto.ods?.length && (
                <div>
                  <p className={lbl}>ODS</p>
                  <ul className="space-y-0.5">
                    {projeto.ods.map((n) => (
                      <li key={n} className="text-xs text-emerald-700">
                        {n}. {tituloOds(n)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {projeto.documento_url && (
                <a
                  href={projeto.documento_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Documento da proposta científica
                </a>
              )}
            </section>

            {/* Avaliação */}
            <section className="lg:col-span-3 bg-white p-6 rounded-2xl border border-emerald-100 shadow-lg h-fit space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Sua avaliação técnica</h2>
                  <p className="text-[11px] text-gray-500">
                    {enviada && avaliacao?.enviada_em
                      ? `Enviada em ${formatarDataBrasilia(avaliacao.enviada_em)}`
                      : avaliacao
                        ? `Rascunho salvo em ${formatarDataBrasilia(avaliacao.atualizado_em)}`
                        : "Ainda não iniciada"}
                    {alterado && " · alterações não salvas"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-gray-500 font-semibold">{enviada ? "Nota final" : "Nota estimada"}</p>
                  <p className="text-2xl font-bold text-emerald-700">
                    {enviada ? formatarDecimal(avaliacao?.nota_final) : estimativa !== null ? formatarDecimal(estimativa) : "—"}
                    <span className="text-xs text-gray-500"> / 10</span>
                  </p>
                </div>
              </div>

              {enviada && (
                <p className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" /> Avaliação enviada com a classificação &quot;
                  {rotuloClassificacao(avaliacao?.classificacao)}&quot;. Ela não pode mais ser alterada.
                </p>
              )}
              {antesDoPrazo && !enviada && (
                <p className="flex items-center gap-2 text-xs text-amber-800 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" /> A avaliação técnica começa depois do prazo final
                  de submissão das equipes. Você já pode ler o projeto; volte para avaliar quando o prazo terminar.
                </p>
              )}

              {!rubrica ? (
                <p className="text-xs text-amber-700 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  A rubrica do projeto final desta edição ainda não foi publicada. A avaliação só pode ser feita depois da
                  publicação.
                </p>
              ) : (
                <>
                  <div className="space-y-3">
                    <p className="text-[11px] text-gray-500">
                      Notas por critério ({preenchidas}/{criterios.length}). A nota final é a soma ponderada das notas
                      normalizadas de 0 a 10 e é calculada pelo servidor no envio.
                    </p>
                    {criterios.map((c) => (
                      <div key={c.id} className="bg-[#F6F9F8] border border-gray-200 rounded-xl p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-gray-900">
                              {c.nome}{" "}
                              <span className="text-[11px] font-semibold text-emerald-700">peso {formatarDecimal(c.peso)}%</span>
                            </p>
                            <p className="text-xs text-gray-600 mt-0.5">{c.descricao}</p>
                          </div>
                          <div className="sm:w-36">
                            <label className={lbl} htmlFor={`nota-${c.id}`}>
                              Nota ({c.escala_min} a {c.escala_max})
                            </label>
                            <input
                              id={`nota-${c.id}`}
                              inputMode="decimal"
                              className={`${inp} ${errosNotas[c.id] ? "border-red-500/60" : ""}`}
                              disabled={bloqueado}
                              aria-invalid={!!errosNotas[c.id]}
                              value={notas[c.id] ?? ""}
                              onChange={(e) => {
                                setNotas((ns) => ({ ...ns, [c.id]: e.target.value }));
                                mudar();
                              }}
                            />
                          </div>
                        </div>
                        {errosNotas[c.id] && <p className="text-[11px] text-red-600 mt-1">{errosNotas[c.id]}</p>}
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className={lbl} htmlFor="parecer">
                      Parecer *
                    </label>
                    <textarea
                      id="parecer"
                      rows={6}
                      maxLength={LIMITE_PARECER}
                      className={`${inp} resize-y`}
                      disabled={bloqueado}
                      placeholder="Justifique as notas: arquitetura, qualidade do código, testes, documentação, pontos fortes e o que melhorar."
                      value={parecer}
                      onChange={(e) => {
                        setParecer(e.target.value);
                        mudar();
                      }}
                    />
                    <p className="text-[11px] text-gray-500 mt-1 flex justify-between gap-2">
                      <span>Depois do resultado final, a equipe vê o parecer sem saber quem avaliou.</span>
                      <span className="shrink-0">
                        {parecer.length.toLocaleString("pt-BR")} / {LIMITE_PARECER.toLocaleString("pt-BR")}
                      </span>
                    </p>
                  </div>

                  <fieldset>
                    <legend className={lbl}>Classificação *</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {CLASSIFICACOES.map((c) => (
                        <label
                          key={c.valor}
                          className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-sm ${
                            bloqueado ? "" : "cursor-pointer"
                          } ${classificacao === c.valor ? c.cor : "border-gray-200 text-gray-600"}`}
                        >
                          <span className="flex items-center gap-2 font-semibold">
                            <input
                              type="radio"
                              name="classificacao"
                              value={c.valor}
                              disabled={bloqueado}
                              checked={classificacao === c.valor}
                              onChange={() => {
                                setClassificacao(c.valor);
                                mudar();
                              }}
                            />
                            {c.rotulo}
                          </span>
                          <span className="text-[11px] opacity-80">{c.ajuda}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {!bloqueado && (
                    <div className="flex flex-col sm:flex-row gap-2 border-t border-gray-200 pt-5">
                      <button
                        type="button"
                        onClick={salvar}
                        disabled={!!ocupado}
                        className="flex-1 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 disabled:opacity-50 text-gray-900 font-bold rounded-lg text-sm cursor-pointer"
                      >
                        {ocupado === "salvar" ? "Salvando..." : "Salvar rascunho"}
                      </button>
                      <button
                        type="button"
                        onClick={enviar}
                        disabled={!!ocupado}
                        className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg text-sm cursor-pointer"
                      >
                        {ocupado === "enviar" ? "Enviando..." : "Enviar avaliação"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}
