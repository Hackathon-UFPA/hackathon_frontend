"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Inbox, Send, ShieldCheck } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { ApiError, hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import {
  erroResposta,
  juntarSolicitacao,
  ordenarSolicitacoes,
  ROTULO_EVENTO_SOLICITACAO,
  ROTULO_SITUACAO_SOLICITACAO,
  ROTULO_TIPO_SOLICITACAO,
  solicitacoesDadosAdmin as api,
  TAMANHO_MAXIMO_RESPOSTA,
  titularesDaEdicao,
  type SituacaoSolicitacaoDados,
  type SolicitacaoDadosAdmin,
  type Titular,
} from "@/lib/api-dados-pessoais";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): pedidos de acesso e exclusão de dados pessoais da edição (LGPD, BE-S7-09).
 * A resposta é única e fica no histórico do titular. A plataforma não apaga nada
 * automaticamente: a resposta registra o que a organização fez ou por que não fez.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

type Filtro = SituacaoSolicitacaoDados | "TODAS";

function FormResposta({
  s,
  hackathonId,
  onRespondida,
}: {
  s: SolicitacaoDadosAdmin;
  hackathonId: string;
  onRespondida: (s: SolicitacaoDadosAdmin) => void;
}) {
  const [texto, setTexto] = useState("");
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const problema = erroResposta(texto);

  const responder = async () => {
    setTentou(true);
    if (problema) return;
    if (!window.confirm("Registrar esta resposta? Ela é definitiva e o titular passa a vê-la em Meus dados.")) return;
    setEnviando(true);
    setErro(null);
    try {
      onRespondida(await api.responder(hackathonId, s.id, texto));
    } catch (e) {
      setErro(e);
      if (e instanceof ApiError && e.status === 409) onRespondida({ ...s }); // já respondida: recarrega
    } finally {
      setEnviando(false);
    }
  };

  const id = `resp-${s.id}`;
  return (
    <div className="mt-4 space-y-2">
      {s.tipo === "EXCLUSAO" && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          A plataforma não exclui dados automaticamente. Antes de responder, providencie a exclusão ou anonimização
          pelos meios da organização, ou explique ao titular quais dados precisam ser mantidos e por quê.
        </p>
      )}
      <label className={rotulo} htmlFor={id}>
        Resposta ao titular
      </label>
      <textarea
        id={id}
        rows={4}
        className={campo}
        value={texto}
        maxLength={TAMANHO_MAXIMO_RESPOSTA}
        onChange={(e) => setTexto(e.target.value)}
        disabled={enviando}
        placeholder={
          s.tipo === "ACESSO"
            ? "Ex.: Enviamos para o seu e-mail a cópia dos dados tratados nesta edição."
            : "Ex.: Seus dados desta edição foram anonimizados em 12/12/2026, exceto..."
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className={tentou && problema ? "font-semibold text-red-700" : "text-gray-500"}>
          {tentou && problema ? problema : `${texto.trim().length}/${TAMANHO_MAXIMO_RESPOSTA}`}
        </span>
        <button type="button" className={btnPrimario} onClick={responder} disabled={enviando}>
          <Send className="h-4 w-4" aria-hidden="true" />
          {enviando ? "Registrando..." : "Registrar resposta"}
        </button>
      </div>
      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
    </div>
  );
}

function Conteudo() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonInicial = searchParams.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<HackathonResponse[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [lista, setLista] = useState<SolicitacaoDadosAdmin[] | null>(null);
  const [titulares, setTitulares] = useState<Map<string, Titular>>(new Map());
  const [filtro, setFiltro] = useState<Filtro>("ABERTA");
  const [versao, setVersao] = useState(0);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  useEffect(() => {
    if (!pronto || !user) return;
    hackathonsApi
      .daMinhaOrganizacao()
      .then((todas) => {
        setEdicoes(todas);
        const alvo =
          todas.find((h) => h.id === hackathonInicial) ??
          todas.find((h) => !ENCERRADOS.includes(h.status ?? "")) ??
          todas[0];
        setHackathonId(alvo?.id ?? "");
      })
      .catch((e: unknown) => {
        setErro(e);
        setEdicoes([]);
      });
  }, [pronto, user, hackathonInicial]);

  useEffect(() => {
    if (!hackathonId) return;
    let vivo = true;
    api
      .listar(hackathonId)
      .then((l) => vivo && setLista(ordenarSolicitacoes(l)))
      .catch((e: unknown) => vivo && setErro(e));
    titularesDaEdicao(hackathonId).then((m) => vivo && setTitulares(m));
    return () => {
      vivo = false;
    };
  }, [hackathonId, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const trocarEdicao = (id: string) => {
    if (id === hackathonId) return;
    setLista(null);
    setTitulares(new Map());
    setMensagem(null);
    setErro(null);
    setHackathonId(id);
  };

  const abertas = useMemo(() => (lista ?? []).filter((s) => s.situacao === "ABERTA").length, [lista]);
  const visiveis = useMemo(
    () => (lista ?? []).filter((s) => filtro === "TODAS" || s.situacao === filtro),
    [lista, filtro]
  );

  const aoResponder = (s: SolicitacaoDadosAdmin) => {
    if (s.situacao === "RESPONDIDA") {
      setLista((atual) => juntarSolicitacao(atual ?? [], s));
      setMensagem(`Resposta registrada no protocolo ${s.protocolo}.`);
    } else {
      recarregar();
    }
  };

  if (!pronto || !user) return null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
          <ShieldCheck className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Solicitações de dados (LGPD)
        </h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Pedidos de acesso e de exclusão de dados pessoais feitos pelos titulares desta edição. Cada pedido recebe uma
          única resposta, que fica registrada no histórico e aparece para o titular.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
          <div>
            <label className={rotulo} htmlFor="sel-edicao-lgpd">
              Edição
            </label>
            <select id="sel-edicao-lgpd" className={campo} value={hackathonId} onChange={(e) => trocarEdicao(e.target.value)}>
              {edicoes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome || "Sem nome"}
                  {h.status ? ` (${h.status})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="sel-filtro-lgpd">
              Mostrar
            </label>
            <select
              id="sel-filtro-lgpd"
              className={campo}
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as Filtro)}
            >
              <option value="ABERTA">Aguardando resposta ({abertas})</option>
              <option value="RESPONDIDA">Respondidas ({(lista?.length ?? 0) - abertas})</option>
              <option value="TODAS">Todas ({lista?.length ?? 0})</option>
            </select>
          </div>
        </div>
      )}

      {mensagem && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          {mensagem}
        </p>
      )}
      {erro !== null && <ApiErrorAlert erro={erro} onRetry={recarregar} onClose={() => setErro(null)} />}

      {edicoes && edicoes.length === 0 ? (
        <p className="text-sm text-gray-600">Nenhuma edição cadastrada.</p>
      ) : !lista ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : visiveis.length === 0 ? (
        <section className={`${cartao} flex items-center gap-3 text-sm text-gray-600`}>
          <Inbox className="h-5 w-5 text-gray-400" aria-hidden="true" />
          {filtro === "ABERTA" ? "Nenhum pedido aguardando resposta." : "Nenhum pedido nesta lista."}
        </section>
      ) : (
        <ul className="space-y-4">
          {visiveis.map((s) => {
            const titular = titulares.get(s.usuario_id);
            return (
              <li key={s.id} className={cartao}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-gray-900">{ROTULO_TIPO_SOLICITACAO[s.tipo]}</p>
                    <p className="text-xs text-gray-700">
                      {titular ? (
                        <>
                          <strong>{titular.nome || "Sem nome"}</strong> · {titular.email}
                        </>
                      ) : (
                        <span className="text-gray-500">Titular não identificado nas listas da organização</span>
                      )}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      Protocolo <span className="font-mono">{s.protocolo}</span> · pedido em {dataHora(s.criada_em)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      s.situacao === "RESPONDIDA" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {ROTULO_SITUACAO_SOLICITACAO[s.situacao]}
                  </span>
                </div>

                {s.historico.length > 0 && (
                  <ol className="mt-3 space-y-1 border-l-2 border-gray-200 pl-3 text-xs">
                    {s.historico.map((e, i) => (
                      <li key={`${e.tipo}-${i}`}>
                        <span className="font-semibold text-gray-800">{ROTULO_EVENTO_SOLICITACAO[e.tipo] ?? e.tipo}</span>
                        <span className="text-gray-500"> · {dataHora(e.ocorrido_em)}</span>
                        {e.tipo === "RESPONDIDA" ? null : <span className="block text-gray-600">{e.mensagem}</span>}
                      </li>
                    ))}
                  </ol>
                )}

                {s.situacao === "RESPONDIDA" ? (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <p className="flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Respondida em {dataHora(s.respondida_em)}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-gray-800">{s.resposta}</p>
                  </div>
                ) : (
                  <FormResposta s={s} hackathonId={hackathonId} onRespondida={aoResponder} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

export default function AdminSolicitacoesDadosPage() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}
