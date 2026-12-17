"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Eye, EyeOff, Lock, Scale, Trophy } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, rotulo } from "@/components/mentores/ui";
import { ApiError, hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import {
  agruparPendencias,
  complemento,
  erroPesos,
  formatarNota,
  mensagemLiberacao,
  motivoParaNaoLiberar,
  normalizarPeso,
  notaFinalAdmin as api,
  pesoParaCampo,
  projetosPorId,
  ROTULO_PENDENCIA,
  type PesosNotaFinal,
  type ProjetoRanking,
  type Ranking,
} from "@/lib/api-nota-final";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): pesos da nota final, ranking por trilha e liberação da nota para as
 * equipes (BE-S6-11, RF49 a RF51, RN20, RN26).
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

function nomeProjeto(p: Pick<ProjetoRanking, "titulo" | "equipe_nome">) {
  return (
    <>
      <span className="block font-semibold text-gray-900 break-words">{p.titulo || "Projeto sem título"}</span>
      <span className="block text-[11px] text-gray-500">{p.equipe_nome ? `Equipe ${p.equipe_nome}` : "Equipe sem nome"}</span>
    </>
  );
}

/** Tabela de projetos com a composição da nota. `posicao` = mostrar a coluna de posição. */
function TabelaProjetos({ projetos, posicao, vazio }: { projetos: ProjetoRanking[]; posicao: boolean; vazio: string }) {
  if (!projetos.length) return <p className="text-xs text-gray-500">{vazio}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead className="border-b border-gray-200 text-[10px] uppercase text-gray-500">
          <tr>
            {posicao && <th className="py-2 pr-3 font-semibold">Posição</th>}
            <th className="py-2 pr-3 font-semibold">Projeto</th>
            <th className="py-2 pr-3 font-semibold">Tema</th>
            <th className="py-2 pr-3 text-right font-semibold">Científica</th>
            <th className="py-2 pr-3 text-right font-semibold">Técnica</th>
            <th className="py-2 text-right font-semibold">Nota final</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {projetos.map((p) => (
            <tr key={p.submissao_id} className="align-top">
              {posicao && (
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
              )}
              <td className="py-2.5 pr-3">{nomeProjeto(p)}</td>
              <td className="py-2.5 pr-3 text-gray-600">{p.tema_titulo || "—"}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums">{formatarNota(p.composicao.nota_cientifica)}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums">
                {formatarNota(p.composicao.nota_tecnica)}
                <span className="block text-[10px] text-gray-500">
                  {p.composicao.avaliacoes_tecnicas} {p.composicao.avaliacoes_tecnicas === 1 ? "avaliação" : "avaliações"}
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
  const [pesos, setPesos] = useState<PesosNotaFinal | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const [cientifico, setCientifico] = useState("");
  const [tecnico, setTecnico] = useState("");
  const [ocupado, setOcupado] = useState<"pesos" | "visibilidade" | null>(null);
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
    Promise.all([api.pesos(hackathonId), api.ranking(hackathonId)])
      .then(([p, r]) => {
        if (!vivo) return;
        setPesos(p);
        setRanking(r);
        setCientifico(pesoParaCampo(p.peso_comite_cientifico));
        setTecnico(pesoParaCampo(p.peso_comite_tecnico));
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
    setPesos(null);
    setRanking(null);
    setMensagem(null);
    setErro(null);
    setHackathonId(id);
  };

  const problemaPesos = cientifico || tecnico ? erroPesos(cientifico, tecnico) : null;
  const pesosIguais =
    !!pesos &&
    normalizarPeso(cientifico) !== null &&
    Number(normalizarPeso(cientifico)) === Number(pesos.peso_comite_cientifico) &&
    Number(normalizarPeso(tecnico)) === Number(pesos.peso_comite_tecnico);

  const salvarPesos = async () => {
    const c = normalizarPeso(cientifico);
    const t = normalizarPeso(tecnico);
    if (!c || !t || erroPesos(cientifico, tecnico)) return;
    setOcupado("pesos");
    setMensagem(null);
    setErro(null);
    try {
      const p = await api.definirPesos(hackathonId, c, t);
      setPesos(p);
      setMensagem(`Pesos salvos: Comitê Científico ${pesoParaCampo(p.peso_comite_cientifico)}% e Comitê Técnico ${pesoParaCampo(p.peso_comite_tecnico)}%.`);
      recarregar();
    } catch (e) {
      setErro(e);
    } finally {
      setOcupado(null);
    }
  };

  const mudarVisibilidade = async (visivel: boolean) => {
    if (
      visivel &&
      !window.confirm("Liberar a nota final? Cada equipe passa a ver a composição da própria nota (sem posição e sem dados de outras equipes).")
    )
      return;
    setOcupado("visibilidade");
    setMensagem(null);
    setErro(null);
    try {
      const r = await api.visibilidade(hackathonId, visivel);
      setRanking((atual) => (atual ? { ...atual, visivel_para_equipes: r.visivel_para_equipes } : atual));
      setMensagem(r.visivel_para_equipes ? "Nota final liberada para as equipes." : "Nota final ocultada das equipes.");
    } catch (e) {
      setErro(e instanceof ApiError && e.status === 409 ? new ApiError(409, mensagemLiberacao(e.message)) : e);
      recarregar();
    } finally {
      setOcupado(null);
    }
  };

  const porId = useMemo(() => (ranking ? projetosPorId(ranking) : new Map<string, ProjetoRanking>()), [ranking]);
  const grupos = ranking ? agruparPendencias(ranking.pendencias) : [];
  const motivo = ranking ? motivoParaNaoLiberar(ranking) : null;
  const travadosSemPesos = !!pesos?.travados && pesos.peso_comite_cientifico === null;

  if (!pronto || !user) return null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold text-gray-900">Nota final e ranking</h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          A nota final combina a média do Comitê Científico (homologada) com a média do Comitê Técnico, pelos pesos da
          edição. O ranking separa os projetos pela trilha definida na avaliação técnica.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-nota">
            Edição
          </label>
          <select id="sel-edicao-nota" className={campo} value={hackathonId} onChange={(e) => trocarEdicao(e.target.value)}>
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
      ) : carregando || !pesos || !ranking ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Pesos */}
            <section aria-labelledby="titulo-pesos" className={cartao}>
              <h2 id="titulo-pesos" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                <Scale className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Pesos da nota final
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Em porcentagem, somando 100. Só podem ser definidos antes da abertura da avaliação: depois da primeira
                avaliação (científica ou técnica, inclusive rascunho), ficam travados.
              </p>

              {travadosSemPesos ? (
                <p className="mt-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  A avaliação desta edição começou sem os pesos configurados. A API recusa a configuração tardia, então a
                  nota final não pode ser calculada. A regularização depende de decisão da organização.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={rotulo} htmlFor="peso-cientifico">
                        Comitê Científico (%)
                      </label>
                      <input maxLength={10}
                        id="peso-cientifico"
                        inputMode="decimal"
                        className={campo}
                        disabled={pesos.travados || ocupado !== null}
                        value={cientifico}
                        onChange={(e) => {
                          setCientifico(e.target.value);
                          const resto = complemento(e.target.value);
                          if (resto !== null) setTecnico(resto);
                        }}
                      />
                    </div>
                    <div>
                      <label className={rotulo} htmlFor="peso-tecnico">
                        Comitê Técnico (%)
                      </label>
                      <input maxLength={10}
                        id="peso-tecnico"
                        inputMode="decimal"
                        className={campo}
                        disabled={pesos.travados || ocupado !== null}
                        value={tecnico}
                        onChange={(e) => {
                          setTecnico(e.target.value);
                          const resto = complemento(e.target.value);
                          if (resto !== null) setCientifico(resto);
                        }}
                      />
                    </div>
                  </div>
                  {problemaPesos && <p className="text-xs text-red-700">{problemaPesos}</p>}
                  {pesos.travados ? (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Pesos travados: a avaliação já começou.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className={btnPrimario}
                      onClick={salvarPesos}
                      disabled={ocupado !== null || !cientifico || !tecnico || !!problemaPesos || pesosIguais}
                    >
                      {ocupado === "pesos" ? "Salvando..." : "Salvar pesos"}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Divulgação */}
            <section aria-labelledby="titulo-divulgacao" className={cartao}>
              <h2 id="titulo-divulgacao" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                {ranking.visivel_para_equipes ? (
                  <Eye className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-5 w-5 text-gray-500" aria-hidden="true" />
                )}
                Nota para as equipes
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Liberada, cada equipe vê só a composição da própria nota: médias de cada comitê, pesos e nota final. Não vê
                posição, outras equipes nem avaliadores.
              </p>
              <p className="mt-4">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    ranking.visivel_para_equipes ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {ranking.visivel_para_equipes ? "Liberada" : "Oculta"}
                </span>
              </p>
              <div className="mt-4 space-y-2">
                {ranking.visivel_para_equipes ? (
                  <button type="button" className={btnSecundario} onClick={() => mudarVisibilidade(false)} disabled={ocupado !== null}>
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                    {ocupado === "visibilidade" ? "Ocultando..." : "Ocultar das equipes"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={btnPrimario}
                    onClick={() => mudarVisibilidade(true)}
                    disabled={ocupado !== null || !ranking.pode_liberar_para_equipes}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    {ocupado === "visibilidade" ? "Liberando..." : "Liberar para as equipes"}
                  </button>
                )}
                {motivo && !ranking.visivel_para_equipes && <p className="text-xs text-amber-800">{motivo}</p>}
              </div>
            </section>
          </div>

          {/* Pendências */}
          {grupos.length > 0 && (
            <section aria-labelledby="titulo-pendencias" className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 sm:p-6">
              <h2 id="titulo-pendencias" className="flex items-center gap-2 text-base font-extrabold text-amber-900">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" /> Pendências ({ranking.pendencias.length})
              </h2>
              <p className="mt-1 text-xs text-amber-900">
                Enquanto houver pendência, as posições não são calculadas e a nota não pode ser liberada.
              </p>
              <ul className="mt-3 space-y-3">
                {grupos.map((g) => (
                  <li key={g.codigo} className="text-xs text-amber-900">
                    <p className="font-bold">
                      {ROTULO_PENDENCIA[g.codigo]}
                      {g.itens.length > 1 ? ` (${g.itens.length})` : ""}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {g.itens.map((p, i) => {
                        const projeto = p.submissao_id ? porId.get(p.submissao_id) : undefined;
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
                    {g.codigo === "AVALIACAO_TECNICA_PENDENTE" && (
                      <Link href={`/admin/avaliacao-tecnica?hackathon_id=${hackathonId}`} className="mt-1 inline-block font-semibold underline">
                        Ver designações do Comitê Técnico
                      </Link>
                    )}
                    {g.codigo === "RESULTADO_NAO_HOMOLOGADO" && (
                      <Link href="/admin/resultado" className="mt-1 inline-block font-semibold underline">
                        Ir para a homologação do resultado
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Ranking */}
          <section aria-labelledby="titulo-ranking" className={cartao}>
            <h2 id="titulo-ranking" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
              <Trophy className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Ranking por trilha
            </h2>
            <p className="mt-1 max-w-prose text-xs text-gray-600">
              Calculado na hora com as avaliações enviadas. Desempate: maior nota técnica, maior nota científica, envio da
              proposta mais antigo. O retrato definitivo é gravado na homologação do resultado final.
            </p>
            {!ranking.homologado ? (
              <p className="mt-4 text-xs text-gray-500">O ranking aparece depois da homologação do resultado científico.</p>
            ) : ranking.trilhas.length === 0 ? (
              <p className="mt-4 text-xs text-gray-500">Nenhum projeto com classificação técnica consolidada ainda.</p>
            ) : (
              <div className="mt-5 space-y-6">
                {ranking.trilhas.map((t) => (
                  <div key={t.codigo}>
                    <h3 className="mb-2 text-sm font-bold text-gray-900">
                      {t.titulo} <span className="font-normal text-gray-500">({t.projetos.length})</span>
                    </h3>
                    <TabelaProjetos projetos={t.projetos} posicao vazio="Nenhum projeto nesta trilha." />
                  </div>
                ))}
              </div>
            )}
          </section>

          {ranking.projetos_pendentes.length > 0 && (
            <section aria-labelledby="titulo-pendentes" className={cartao}>
              <h2 id="titulo-pendentes" className="text-base font-extrabold text-gray-900">
                Aguardando avaliação ou classificação técnica ({ranking.projetos_pendentes.length})
              </h2>
              <div className="mt-4">
                <TabelaProjetos projetos={ranking.projetos_pendentes} posicao={false} vazio="" />
              </div>
            </section>
          )}

          {ranking.projetos_nao_aprovados.length > 0 && (
            <section aria-labelledby="titulo-nao-aprovados" className={cartao}>
              <h2 id="titulo-nao-aprovados" className="text-base font-extrabold text-gray-900">
                Não aprovados na avaliação técnica ({ranking.projetos_nao_aprovados.length})
              </h2>
              <div className="mt-4">
                <TabelaProjetos projetos={ranking.projetos_nao_aprovados} posicao={false} vazio="" />
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function AdminNotaFinalPage() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}
