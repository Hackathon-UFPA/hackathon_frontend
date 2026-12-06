"use client";

// Organizador: designação dos projetos finais ao Comitê Técnico (BE-S6-09, RF47, RF48, RN13, Q07).
// 1. Quantidade de avaliadores por projeto (2 ou 3).
// 2. Distribuição automática.
// 3. Troca manual (antes da avaliação começar) e substituição excepcional (avaliador inelegível).
// 4. Conflitos de interesse declarados.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldAlert, Shuffle, UserCog, Users } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { ApiError, hackathons as hackathonsApi, type Usuario } from "@/lib/api";
import {
  avaliacaoTecnicaAdmin as api,
  cargaPorAvaliador,
  conflitosPorEquipe,
  edicaoEncerrada,
  elegiveis as filtrarElegiveis,
  erroMotivo,
  erroRedistribuicao,
  legivel,
  LIMITE_MOTIVO,
  QUANTIDADES,
  resumoProjetos,
  rotuloPessoa,
  situacaoDesignacao,
  type ConflitoTecnico,
  type DistribuicaoTecnica,
  type EdicaoTecnica,
  type ProjetoFinalAdmin,
  type QuantidadeAvaliadores,
} from "@/lib/api-avaliacao-tecnica";
import { resultadoAdmin } from "@/lib/api-resultado";

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const btnPequeno =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer";

interface InfoEquipe {
  nome: string | null;
  tema: string | null;
}

/** Erros do back com ids trocados por nomes (projeto e avaliador). */
function traduzir(e: unknown, nomes: Map<string, string>): unknown {
  return e instanceof ApiError && e.message ? new ApiError(e.status, legivel(e.message, nomes), e.fields, e.retryAfter) : e;
}

function Aviso({ tom, children }: { tom: "info" | "alerta"; children: ReactNode }) {
  return (
    <p
      className={`rounded-xl border p-3 text-xs ${
        tom === "alerta" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-100 bg-emerald-50/50 text-emerald-900"
      }`}
    >
      {children}
    </p>
  );
}

/* ───────────────────────────── Cartão de um projeto final ───────────────────────────── */

function CartaoProjeto({
  projeto,
  equipe,
  qtd,
  bloqueado,
  elegiveis,
  elegiveisIds,
  impedidos,
  carga,
  nomes,
  onAtualizado,
}: {
  projeto: ProjetoFinalAdmin;
  equipe: InfoEquipe | undefined;
  qtd: number | null;
  bloqueado: boolean;
  elegiveis: Usuario[];
  elegiveisIds: Set<string>;
  impedidos: Map<string, Set<string>>;
  carga: Map<string, number>;
  nomes: Map<string, string>;
  onAtualizado: (p: ProjetoFinalAdmin, mensagem: string) => void;
}) {
  const [modo, setModo] = useState<"ver" | "trocar" | { substituir: string }>("ver");
  const [escolhas, setEscolhas] = useState<string[]>([]);
  const [substituto, setSubstituto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const impedidosEquipe = impedidos.get(projeto.equipe_id);
  const designadosIds = new Set(projeto.avaliadores.map((a) => a.id));
  const incompleto = !!qtd && projeto.avaliadores.length < qtd;
  const titulo = projeto.titulo || "Projeto sem título";

  const abrirTroca = () => {
    if (!qtd) return;
    // Mantém quem ainda pode continuar; o resto fica para escolher.
    const ficam = projeto.avaliadores
      .map((a) => a.id)
      .filter((id) => situacaoDesignacao(id, projeto.equipe_id, elegiveisIds, impedidos) === "OK")
      .slice(0, qtd);
    setEscolhas([...ficam, ...Array(Math.max(0, qtd - ficam.length)).fill("")]);
    setErro(null);
    setModo("trocar");
  };

  const salvarTroca = async () => {
    if (!qtd) return;
    const problema = erroRedistribuicao(escolhas, qtd, impedidosEquipe);
    if (problema) {
      setErro(problema);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const r = await api.redistribuir(projeto.submissao_id, escolhas);
      setModo("ver");
      onAtualizado(r, `Avaliadores de "${titulo}" atualizados.`);
    } catch (e) {
      setErro(traduzir(e, nomes));
    } finally {
      setSalvando(false);
    }
  };

  const salvarSubstituicao = async (designacaoId: string) => {
    const problema = !substituto ? "Escolha o substituto." : erroMotivo(motivo);
    if (problema) {
      setErro(problema);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const r = await api.substituir(projeto.submissao_id, designacaoId, substituto, motivo);
      setModo("ver");
      setSubstituto("");
      setMotivo("");
      onAtualizado(r, `Avaliador substituído em "${titulo}". A nota final volta a ficar oculta para as equipes até nova liberação.`);
    } catch (e) {
      setErro(traduzir(e, nomes));
    } finally {
      setSalvando(false);
    }
  };

  const designacaoEmSubstituicao =
    typeof modo === "object" ? projeto.avaliadores.find((a) => a.designacao_id === modo.substituir) : undefined;

  return (
    <li className={`rounded-xl border p-4 ${incompleto ? "border-amber-200 bg-amber-50/30" : "border-gray-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-bold text-gray-900">{titulo}</p>
          <p className="mt-0.5 text-xs text-gray-600">
            {equipe?.nome ? <>Equipe {equipe.nome}</> : <span className="font-mono">equipe {projeto.equipe_id.slice(0, 8)}</span>}
            {equipe?.tema && <> · {equipe.tema}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              projeto.pronto_para_avaliacao ? "bg-violet-100 text-violet-800" : "bg-gray-100 text-gray-600"
            }`}
          >
            {projeto.pronto_para_avaliacao ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Clock className="h-3 w-3" aria-hidden="true" />
            )}
            {projeto.pronto_para_avaliacao ? "Submissão final enviada" : "Aguardando submissão final"}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              projeto.avaliadores.length === 0
                ? "bg-gray-100 text-gray-600"
                : incompleto
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {projeto.avaliadores.length}
            {qtd ? ` de ${qtd}` : ""} {projeto.avaliadores.length === 1 ? "avaliador" : "avaliadores"}
          </span>
        </div>
      </div>

      {projeto.avaliadores.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {projeto.avaliadores.map((a) => {
            const situacao = situacaoDesignacao(a.id, projeto.equipe_id, elegiveisIds, impedidos);
            return (
              <li key={a.designacao_id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700">
                <span className="flex flex-wrap items-center gap-2">
                  {rotuloPessoa(a)}
                  {situacao !== "OK" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      {situacao === "CONFLITO" ? "Conflito declarado" : "Não está mais elegível"}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  {a.atribuido_em && <span className="text-[11px] text-gray-500">desde {dataHora(a.atribuido_em)}</span>}
                  {situacao !== "OK" && !bloqueado && modo === "ver" && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                      onClick={() => {
                        setErro(null);
                        setSubstituto("");
                        setMotivo(situacao === "CONFLITO" ? "Conflito de interesse declarado com a equipe." : "");
                        setModo({ substituir: a.designacao_id });
                      }}
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" /> Substituir
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-gray-500">Ainda sem avaliadores.</p>
      )}

      {erro !== null && (
        <div className="mt-3">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />
        </div>
      )}

      {modo === "ver" && (
        <button
          type="button"
          className={`${btnPequeno} mt-3`}
          disabled={!qtd || bloqueado || elegiveis.length === 0}
          title={!qtd ? "Defina a quantidade de avaliadores antes." : undefined}
          onClick={abrirTroca}
        >
          <UserCog className="h-3.5 w-3.5" aria-hidden="true" /> Trocar avaliadores
        </button>
      )}

      {modo === "trocar" && qtd && (
        <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
          <p className="text-xs text-gray-600">
            Escolha {qtd} avaliadores. Quem continuar na lista mantém a designação; quem sair fica no histórico. Só é
            possível enquanto nenhum avaliador começou a avaliação deste projeto (nem rascunho).
          </p>
          {escolhas.map((v, i) => (
            <div key={i}>
              <label className={rotulo} htmlFor={`troca-${projeto.submissao_id}-${i}`}>
                Avaliador {i + 1}
              </label>
              <select
                id={`troca-${projeto.submissao_id}-${i}`}
                className={campo}
                value={v}
                onChange={(e) => setEscolhas((es) => es.map((x, j) => (j === i ? e.target.value : x)))}
              >
                <option value="">Escolha...</option>
                {elegiveis.map((u) => {
                  const conflito = !!impedidosEquipe?.has(u.id);
                  const repetido = escolhas.some((x, j) => j !== i && x === u.id);
                  const n = carga.get(u.id) ?? 0;
                  return (
                    <option key={u.id} value={u.id} disabled={conflito || repetido}>
                      {rotuloPessoa(u)} · {n} {n === 1 ? "projeto" : "projetos"}
                      {conflito ? " · conflito declarado" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimario} onClick={salvarTroca} disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar avaliadores"}
            </button>
            <button type="button" className={btnSecundario} onClick={() => setModo("ver")} disabled={salvando}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {designacaoEmSubstituicao && typeof modo === "object" && (
        <div className="mt-3 space-y-3 rounded-xl border border-red-100 bg-red-50/40 p-3">
          <p className="text-xs text-gray-700">
            Substituição excepcional de <strong>{rotuloPessoa(designacaoEmSubstituicao)}</strong>. Use quando o avaliador
            perdeu a elegibilidade depois de designado (conta, organização, perfil ou conflito). A designação antiga e um
            eventual rascunho ficam no histórico. Não é possível se ele já enviou a avaliação definitiva.
          </p>
          <div>
            <label className={rotulo} htmlFor={`subst-${designacaoEmSubstituicao.designacao_id}`}>
              Substituto
            </label>
            <select
              id={`subst-${designacaoEmSubstituicao.designacao_id}`}
              className={campo}
              value={substituto}
              onChange={(e) => setSubstituto(e.target.value)}
            >
              <option value="">Escolha...</option>
              {elegiveis
                .filter((u) => !designadosIds.has(u.id))
                .map((u) => {
                  const conflito = !!impedidosEquipe?.has(u.id);
                  const n = carga.get(u.id) ?? 0;
                  return (
                    <option key={u.id} value={u.id} disabled={conflito}>
                      {rotuloPessoa(u)} · {n} {n === 1 ? "projeto" : "projetos"}
                      {conflito ? " · conflito declarado" : ""}
                    </option>
                  );
                })}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor={`motivo-${designacaoEmSubstituicao.designacao_id}`}>
              Motivo da substituição
            </label>
            <textarea
              id={`motivo-${designacaoEmSubstituicao.designacao_id}`}
              rows={2}
              maxLength={LIMITE_MOTIVO}
              className={campo}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          <p className="text-[11px] text-amber-800">A substituição oculta a nota final das equipes até ela ser liberada de novo.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnPrimario}
              onClick={() => salvarSubstituicao(designacaoEmSubstituicao.designacao_id)}
              disabled={salvando || !substituto || !!erroMotivo(motivo)}
            >
              {salvando ? "Substituindo..." : "Confirmar substituição"}
            </button>
            <button type="button" className={btnSecundario} onClick={() => setModo("ver")} disabled={salvando}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/* ───────────────────────────── Conflitos de interesse ───────────────────────────── */

function Conflitos({
  hackathonId,
  bloqueado,
  conflitos,
  projetos,
  equipes,
  comiteDaOrganizacao,
  nomes,
  onRegistrado,
}: {
  hackathonId: string;
  bloqueado: boolean;
  conflitos: ConflitoTecnico[];
  projetos: ProjetoFinalAdmin[];
  equipes: Map<string, InfoEquipe>;
  comiteDaOrganizacao: Usuario[];
  nomes: Map<string, string>;
  onRegistrado: (c: ConflitoTecnico) => void;
}) {
  const [equipeId, setEquipeId] = useState("");
  const [avaliadorId, setAvaliadorId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const pessoa = useMemo(() => new Map(comiteDaOrganizacao.map((u) => [u.id, u])), [comiteDaOrganizacao]);
  const nomeEquipe = (id: string) => {
    const info = equipes.get(id);
    const projeto = projetos.find((p) => p.equipe_id === id);
    return info?.nome || projeto?.titulo || `equipe ${id.slice(0, 8)}`;
  };
  // Equipes com projeto final e, antes da homologação científica, as que enviaram proposta.
  const equipesOrdenadas = useMemo(
    () =>
      [...new Set(projetos.length ? projetos.map((p) => p.equipe_id) : [...equipes.keys()])].sort((a, b) =>
        nomeEquipe(a).localeCompare(nomeEquipe(b), "pt-BR")
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projetos, equipes]
  );

  const repetido = conflitos.some((c) => c.equipe_id === equipeId && c.avaliador_id === avaliadorId);
  const projetoDaEquipe = projetos.find((p) => p.equipe_id === equipeId);
  const designado = !!projetoDaEquipe?.avaliadores.some((a) => a.id === avaliadorId);
  const problemaMotivo = motivo ? erroMotivo(motivo) : null;

  const registrar = async () => {
    const problema = !equipeId || !avaliadorId ? "Escolha a equipe e o avaliador." : erroMotivo(motivo);
    if (problema) {
      setErro(problema);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const c = await api.registrarConflito(hackathonId, { equipe_id: equipeId, avaliador_id: avaliadorId, motivo });
      onRegistrado(c);
      setAvaliadorId("");
      setMotivo("");
    } catch (e) {
      setErro(traduzir(e, nomes));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <section aria-labelledby="titulo-conflitos" className={cartao}>
      <h2 id="titulo-conflitos" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
        <ShieldAlert className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Conflitos de interesse
      </h2>
      <p className="mt-1 max-w-prose text-xs text-gray-600">
        Integrantes e mentores (atuais ou antigos) da equipe já ficam de fora automaticamente. Registre aqui outros
        vínculos, como orientador de um integrante. O registro não pode ser desfeito.
      </p>

      {!bloqueado && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={rotulo} htmlFor="conf-equipe">
              Equipe
            </label>
            <select id="conf-equipe" className={campo} value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
              <option value="">Escolha...</option>
              {equipesOrdenadas.map((id) => (
                <option key={id} value={id}>
                  {nomeEquipe(id)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="conf-avaliador">
              Avaliador do Comitê Técnico
            </label>
            <select id="conf-avaliador" className={campo} value={avaliadorId} onChange={(e) => setAvaliadorId(e.target.value)}>
              <option value="">Escolha...</option>
              {comiteDaOrganizacao.map((u) => (
                <option key={u.id} value={u.id}>
                  {rotuloPessoa(u)}
                  {!u.ativo || u.situacao_conta !== "ATIVA" ? " · conta inativa" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={rotulo} htmlFor="conf-motivo">
              Motivo
            </label>
            <textarea
              id="conf-motivo"
              rows={2}
              maxLength={LIMITE_MOTIVO}
              className={`${campo} ${problemaMotivo ? "border-red-400" : ""}`}
              placeholder="Ex.: orientador de um integrante da equipe."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          {repetido && (
            <div className="sm:col-span-2">
              <Aviso tom="alerta">Este conflito já está registrado.</Aviso>
            </div>
          )}
          {designado && !repetido && (
            <div className="sm:col-span-2">
              <Aviso tom="alerta">
                Este avaliador está designado ao projeto desta equipe. Se a avaliação do projeto ainda não começou, troque-o
                primeiro em &quot;Trocar avaliadores&quot;. Se já começou, registre o conflito e depois use &quot;Substituir&quot;.
              </Aviso>
            </div>
          )}
          {erro !== null && (
            <div className="sm:col-span-2">
              <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />
            </div>
          )}
          <div className="sm:col-span-2">
            <button
              type="button"
              className={btnPrimario}
              onClick={registrar}
              disabled={salvando || !equipeId || !avaliadorId || !motivo.trim() || !!problemaMotivo || repetido}
            >
              {salvando ? "Registrando..." : "Registrar conflito"}
            </button>
          </div>
        </div>
      )}

      {conflitos.length > 0 ? (
        <ul className="mt-5 divide-y divide-gray-100 rounded-xl border border-gray-200">
          {conflitos.map((c) => {
            const p = pessoa.get(c.avaliador_id);
            return (
              <li key={c.id} className="px-4 py-3 text-xs text-gray-700">
                <p>
                  <strong className="font-semibold text-gray-900">{p ? rotuloPessoa(p) : `avaliador ${c.avaliador_id.slice(0, 8)}`}</strong>{" "}
                  × {nomeEquipe(c.equipe_id)}
                </p>
                <p className="mt-0.5 whitespace-pre-line text-gray-600">{c.motivo}</p>
                <p className="mt-0.5 text-[11px] text-gray-500">Registrado em {dataHora(c.registrado_em)}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-gray-500">Nenhum conflito declarado nesta edição.</p>
      )}
    </section>
  );
}

/* ───────────────────────────── Tela ───────────────────────────── */

export function GestaoComiteTecnico({ hackathonInicial }: { hackathonInicial?: string | null }) {
  const [edicoes, setEdicoes] = useState<EdicaoTecnica[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [comite, setComite] = useState<Usuario[] | null>(null);
  const [erroComite, setErroComite] = useState<unknown>(null);

  // Dados da edição: undefined = carregando; projetos null = resultado científico não homologado.
  const [projetos, setProjetos] = useState<ProjetoFinalAdmin[] | null | undefined>(undefined);
  const [conflitos, setConflitos] = useState<ConflitoTecnico[]>([]);
  const [equipes, setEquipes] = useState<Map<string, InfoEquipe>>(new Map());
  const [versao, setVersao] = useState(0);

  const [qtdEscolhida, setQtdEscolhida] = useState<QuantidadeAvaliadores | null>(null);
  const [ocupado, setOcupado] = useState<"config" | "distribuir" | null>(null);
  const [distribuicao, setDistribuicao] = useState<DistribuicaoTecnica | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  // Edições da organização e Comitê Técnico (uma vez).
  useEffect(() => {
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        const ls = lista as EdicaoTecnica[];
        setEdicoes(ls);
        const alvo =
          ls.find((h) => h.id === hackathonInicial) ??
          ls.find((h) => h.status === "ATIVO") ??
          ls.find((h) => h.status === "EM_AVALIACAO") ??
          ls.find((h) => !edicaoEncerrada(h)) ??
          ls[0];
        setHackathonId(alvo?.id ?? "");
      })
      .catch((e: unknown) => {
        setErro(e);
        setEdicoes([]);
      });
    api
      .comiteTecnico()
      .then(setComite)
      .catch((e: unknown) => {
        setErroComite(e);
        setComite([]);
      });
  }, [hackathonInicial]);

  // Dados da edição escolhida.
  useEffect(() => {
    if (!hackathonId) return;
    let vivo = true;
    Promise.all([
      api.designacoes(hackathonId).catch((e: unknown) => {
        // 409 = resultado científico ainda não homologado: não há projetos finais.
        if (e instanceof ApiError && e.status === 409) return null;
        throw e;
      }),
      api.conflitos(hackathonId),
      resultadoAdmin.consultar(hackathonId).catch(() => null),
    ])
      .then(([ps, cs, resultado]) => {
        if (!vivo) return;
        setProjetos(ps);
        setConflitos(cs);
        setEquipes(
          new Map(
            (resultado?.propostas ?? []).map((p) => [p.equipe_id, { nome: p.equipe_nome ?? null, tema: p.tema_titulo ?? null }])
          )
        );
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setErro(e);
        setProjetos([]);
      });
    return () => {
      vivo = false;
    };
  }, [hackathonId, versao]);

  const edicao = edicoes?.find((h) => h.id === hackathonId);
  const qtd = edicao?.avaliadores_por_projeto_final ?? null;
  const encerrada = edicaoEncerrada(edicao);
  const lista = useMemo(() => projetos ?? [], [projetos]);

  const elegiveis = useMemo(() => filtrarElegiveis(comite ?? [], edicao?.organizacao_id), [comite, edicao?.organizacao_id]);
  const elegiveisIds = useMemo(() => new Set(elegiveis.map((u) => u.id)), [elegiveis]);
  const comiteDaOrganizacao = useMemo(
    () =>
      (comite ?? [])
        .filter((u) => u.papel === "COMITE_TECNICO" && (u.organizacao_id ?? null) === (edicao?.organizacao_id ?? null))
        .sort((a, b) => rotuloPessoa(a).localeCompare(rotuloPessoa(b), "pt-BR")),
    [comite, edicao?.organizacao_id]
  );
  const impedidos = useMemo(() => conflitosPorEquipe(conflitos), [conflitos]);
  const carga = useMemo(() => cargaPorAvaliador(lista), [lista]);
  const resumo = resumoProjetos(lista, qtd);

  // Nomes para as mensagens do back (ids de projeto e de avaliador).
  const nomes = useMemo(() => {
    const m = new Map<string, string>();
    for (const u of comite ?? []) m.set(u.id.toLowerCase(), rotuloPessoa(u));
    for (const p of lista) {
      const eq = equipes.get(p.equipe_id)?.nome;
      m.set(p.submissao_id.toLowerCase(), `"${p.titulo || "sem título"}"${eq ? ` (equipe ${eq})` : ""}`);
      for (const a of p.avaliadores) m.set(a.id.toLowerCase(), rotuloPessoa(a));
    }
    return m;
  }, [comite, lista, equipes]);

  const trocarEdicao = (id: string) => {
    if (id === hackathonId) return;
    setHackathonId(id);
    setProjetos(undefined);
    setConflitos([]);
    setEquipes(new Map());
    setQtdEscolhida(null);
    setDistribuicao(null);
    setMensagem(null);
    setErro(null);
  };

  const salvarQuantidade = async () => {
    if (!qtdEscolhida || qtdEscolhida === qtd) return;
    setOcupado("config");
    setErro(null);
    setMensagem(null);
    try {
      const r = await api.configurar(hackathonId, qtdEscolhida);
      setEdicoes((ls) => ls?.map((h) => (h.id === r.hackathon_id ? { ...h, avaliadores_por_projeto_final: r.avaliadores_por_projeto_final } : h)) ?? ls);
      setQtdEscolhida(null);
      setMensagem(`Cada projeto final terá ${r.avaliadores_por_projeto_final} avaliadores do Comitê Técnico.`);
    } catch (e) {
      setErro(e);
    } finally {
      setOcupado(null);
    }
  };

  const distribuir = async () => {
    if (
      !window.confirm(
        "Distribuir os projetos finais entre o Comitê Técnico? Projetos completos ou com avaliação iniciada não mudam; avaliadores que perderam a elegibilidade são trocados."
      )
    )
      return;
    setOcupado("distribuir");
    setErro(null);
    setMensagem(null);
    setDistribuicao(null);
    try {
      setDistribuicao(await api.distribuir(hackathonId));
      setVersao((v) => v + 1);
    } catch (e) {
      setErro(traduzir(e, nomes));
    } finally {
      setOcupado(null);
    }
  };

  const atualizarProjeto = useCallback((p: ProjetoFinalAdmin, msg: string) => {
    setProjetos((ls) => ls?.map((x) => (x.submissao_id === p.submissao_id ? p : x)) ?? ls);
    setMensagem(msg);
    setErro(null);
  }, []);

  if (edicoes === null) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-gray-900">Comitê Técnico</h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Defina quantos avaliadores do Comitê Técnico leem cada projeto final, distribua os projetos e ajuste as
          designações. Os projetos são as propostas aprovadas no resultado científico.
        </p>
      </header>

      {edicoes.length === 0 ? (
        <Aviso tom="alerta">Nenhuma edição cadastrada.</Aviso>
      ) : (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-tecnica">
            Edição
          </label>
          <select id="sel-edicao-tecnica" className={campo} value={hackathonId} onChange={(e) => trocarEdicao(e.target.value)}>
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
      {encerrada && (
        <Aviso tom="alerta">Esta edição está finalizada ou cancelada: as designações e os conflitos só podem ser consultados.</Aviso>
      )}

      {hackathonId && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            {/* 1. Quantidade */}
            <section aria-labelledby="titulo-qtd" className={cartao}>
              <h2 id="titulo-qtd" className="text-base font-extrabold text-gray-900">
                1. Avaliadores por projeto
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Atual: <strong className="text-gray-900">{qtd ? `${qtd} avaliadores` : "não definida"}</strong>. A quantidade
                fica travada depois que qualquer avaliador salvar a primeira avaliação técnica da edição (inclusive rascunho).
              </p>
              <fieldset className="mt-4" disabled={encerrada || ocupado !== null}>
                <legend className="sr-only">Quantidade de avaliadores por projeto</legend>
                <div className="flex flex-wrap gap-2">
                  {QUANTIDADES.map((n) => {
                    const marcado = (qtdEscolhida ?? qtd) === n;
                    return (
                      <label
                        key={n}
                        className={`cursor-pointer rounded-xl border px-4 py-2 text-sm font-semibold ${
                          marcado ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-gray-300 bg-white text-gray-700"
                        }`}
                      >
                        <input
                          type="radio"
                          name="qtd-tecnica"
                          className="sr-only"
                          checked={marcado}
                          onChange={() => setQtdEscolhida(n)}
                        />
                        {n} avaliadores
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    className={btnPrimario}
                    onClick={salvarQuantidade}
                    disabled={!qtdEscolhida || qtdEscolhida === qtd || encerrada || ocupado !== null}
                  >
                    {ocupado === "config" ? "Salvando..." : "Salvar"}
                  </button>
                </div>
              </fieldset>
            </section>

            {/* 2. Comitê disponível */}
            <section aria-labelledby="titulo-comite" className={cartao}>
              <h2 id="titulo-comite" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                <Users className="h-5 w-5 text-emerald-700" aria-hidden="true" /> 2. Comitê Técnico disponível
              </h2>
              {comite === null ? (
                <div className="mt-3 h-12 animate-pulse rounded-xl bg-gray-100" aria-busy="true" />
              ) : (
                <>
                  <p className="mt-1 text-xs text-gray-600">
                    <strong className="text-gray-900">{elegiveis.length}</strong>{" "}
                    {elegiveis.length === 1 ? "avaliador elegível" : "avaliadores elegíveis"} (conta ativa, da organização
                    da edição).
                  </p>
                  {erroComite !== null && (
                    <div className="mt-2">
                      <ApiErrorAlert erro={erroComite} onClose={() => setErroComite(null)} />
                    </div>
                  )}
                  {qtd && elegiveis.length < qtd && (
                    <div className="mt-3">
                      <Aviso tom="alerta">
                        São necessários pelo menos {qtd} avaliadores elegíveis e sem conflito com cada equipe.{" "}
                        <Link href="/admin/usuarios" className="font-semibold underline">
                          Cadastrar no Comitê Técnico
                        </Link>
                      </Aviso>
                    </div>
                  )}
                  {elegiveis.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Avaliadores elegíveis e quantidade de projetos">
                      {elegiveis.map((u) => (
                        <li key={u.id} className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] text-gray-700">
                          {u.nome || u.email} · <strong>{carga.get(u.id) ?? 0}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          </div>

          {projetos === undefined ? (
            <div className="h-40 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando projetos finais" />
          ) : projetos === null ? (
            <Aviso tom="alerta">
              O resultado da avaliação científica desta edição ainda não foi homologado, então ainda não há projetos finais
              para designar. Homologue em{" "}
              <Link href="/admin/resultado" className="font-semibold underline">
                Resultado
              </Link>
              .
            </Aviso>
          ) : (
            <>
              {/* 3. Distribuição */}
              <section aria-labelledby="titulo-distribuir" className={cartao}>
                <h2 id="titulo-distribuir" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                  <Shuffle className="h-5 w-5 text-emerald-700" aria-hidden="true" /> 3. Distribuição automática
                </h2>
                <p className="mt-1 max-w-prose text-xs text-gray-600">
                  Completa cada projeto até {qtd ?? "N"} avaliadores, sempre com quem tem menos projetos, e deixa de fora
                  integrantes, mentores e conflitos declarados. Pode ser feita antes da submissão final das equipes. Se faltar
                  avaliador para algum projeto, nada é gravado.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className={btnPrimario}
                    onClick={distribuir}
                    disabled={!qtd || encerrada || ocupado !== null || lista.length === 0}
                    title={!qtd ? "Defina a quantidade de avaliadores antes." : undefined}
                  >
                    <Shuffle className="h-4 w-4" aria-hidden="true" />
                    {ocupado === "distribuir" ? "Distribuindo..." : "Distribuir projetos"}
                  </button>
                  <span className="text-xs text-gray-600">
                    {resumo.total} {resumo.total === 1 ? "projeto" : "projetos"} · {resumo.semAvaliador} sem avaliador
                    {qtd ? ` · ${resumo.incompletos} incompleto(s)` : ""} · {resumo.prontos} com submissão final
                  </span>
                </div>
                {distribuicao && (
                  <p role="status" className="mt-3 text-xs font-semibold text-emerald-800">
                    {distribuicao.projetos_distribuidos} projeto(s) receberam avaliadores ({distribuicao.designacoes_criadas}{" "}
                    designação(ões) nova(s)); {distribuicao.projetos_ja_completos} já estavam completos.
                  </p>
                )}
              </section>

              {/* 4. Projetos */}
              <section aria-labelledby="titulo-projetos" className={cartao}>
                <h2 id="titulo-projetos" className="text-base font-extrabold text-gray-900">
                  4. Projetos finais e avaliadores
                </h2>
                <p className="mt-1 max-w-prose text-xs text-gray-600">
                  &quot;Trocar avaliadores&quot; só funciona antes de a avaliação do projeto começar. Depois disso, um avaliador
                  que perdeu a elegibilidade é trocado por &quot;Substituir&quot;.
                </p>
                {lista.length === 0 ? (
                  <p className="mt-4 text-xs text-gray-500">Nenhuma proposta foi aprovada no resultado científico desta edição.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {lista.map((p) => (
                      <CartaoProjeto
                        key={p.submissao_id}
                        projeto={p}
                        equipe={equipes.get(p.equipe_id)}
                        qtd={qtd}
                        bloqueado={encerrada}
                        elegiveis={elegiveis}
                        elegiveisIds={elegiveisIds}
                        impedidos={impedidos}
                        carga={carga}
                        nomes={nomes}
                        onAtualizado={atualizarProjeto}
                      />
                    ))}
                  </ul>
                )}
                {lista.some((p) =>
                  p.avaliadores.some((a) => situacaoDesignacao(a.id, p.equipe_id, elegiveisIds, impedidos) !== "OK")
                ) && (
                  <div className="mt-4">
                    <Aviso tom="alerta">
                      <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                      Há avaliadores que não estão mais elegíveis. Em projetos sem avaliação iniciada, a distribuição
                      automática já os troca; nos demais, use &quot;Substituir&quot;.
                    </Aviso>
                  </div>
                )}
              </section>
            </>
          )}

          <Conflitos
            key={hackathonId}
            hackathonId={hackathonId}
            bloqueado={encerrada}
            conflitos={conflitos}
            projetos={lista}
            equipes={equipes}
            comiteDaOrganizacao={comiteDaOrganizacao}
            nomes={nomes}
            onRegistrado={(c) => {
              setConflitos((cs) => [...cs, c]);
              setMensagem("Conflito registrado. Esse avaliador não será mais designado ao projeto da equipe.");
              setErro(null);
            }}
          />
        </>
      )}
    </div>
  );
}
