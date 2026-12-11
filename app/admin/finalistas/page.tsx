"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Award, CalendarClock, CheckCircle2, ExternalLink, Lock, MapPin } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { ApiError, hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { formatarNota } from "@/lib/api-nota-final";
import { resultadoFinalAdmin, type ResultadoFinalAdmin } from "@/lib/api-resultado-final";
import {
  agendaVazia,
  ehLinkHttps,
  erroAgenda,
  exigeLink,
  finalistasAdmin,
  FORMATOS_APRESENTACAO,
  mensagemFinalistas,
  montarPedido,
  ROTULO_FORMATO_APRESENTACAO,
  trilhasClassificadas,
  type AgendaForm,
  type FormatoApresentacao,
  type SelecaoFinalistas,
  type TrilhaClassificada,
} from "@/lib/api-finalistas";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): seleção dos finalistas e agenda das apresentações (BE-S7-01).
 * Exige o resultado final homologado. A seleção é única: depois de gravada não pode
 * ser editada nem desfeita, e todos os integrantes das equipes finalistas são avisados.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

function LocalOuLink({ valor }: { valor: string }) {
  return ehLinkHttps(valor) ? (
    <a
      href={valor}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 break-all font-semibold text-emerald-700 underline"
    >
      {valor} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
    </a>
  ) : (
    <span className="break-words">{valor}</span>
  );
}

function SelecaoGravada({ selecao }: { selecao: SelecaoFinalistas }) {
  return (
    <>
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-900 sm:p-6">
        <p className="flex items-center gap-2 text-sm font-bold">
          <Lock className="h-4 w-4" aria-hidden="true" /> Seleção de finalistas concluída
        </p>
        <p className="mt-1">
          Gravada em {dataHora(selecao.decidido_em)}.
          {selecao.total_notificacoes !== null &&
            ` ${selecao.total_notificacoes} aviso(s) criado(s) na central para os integrantes das equipes.`}{" "}
          A seleção não pode ser alterada.
        </p>
      </section>

      {selecao.trilhas.map((t) => (
        <section key={t.codigo} className={cartao} aria-label={`Finalistas da trilha ${t.titulo}`}>
          <h2 className="text-base font-extrabold text-gray-900">
            {t.titulo}{" "}
            <span className="text-sm font-normal text-gray-500">
              ({t.quantidade} {t.quantidade === 1 ? "finalista" : "finalistas"})
            </span>
          </h2>
          <ul className="mt-4 space-y-3">
            {t.finalistas.map((f) => (
              <li key={f.finalista_id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-4 text-xs text-gray-700">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-extrabold text-amber-800">
                    {f.posicao}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 break-words">{f.titulo || "Projeto sem título"}</p>
                    <p className="text-[11px] text-gray-500">{f.equipe_nome ? `Equipe ${f.equipe_nome}` : "Equipe sem nome"}</p>
                    <div className="mt-2 grid gap-1 sm:grid-cols-3">
                      <p className="flex items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        {dataHora(f.apresentacao_em)}
                      </p>
                      <p>{ROTULO_FORMATO_APRESENTACAO[f.formato]}</p>
                      <p className="flex items-start gap-1.5 sm:col-span-1">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                        <LocalOuLink valor={f.local_ou_link} />
                      </p>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function CampoAgenda({
  idBase,
  agenda,
  onChange,
  desabilitado,
  erro,
}: {
  idBase: string;
  agenda: AgendaForm;
  onChange: (a: AgendaForm) => void;
  desabilitado: boolean;
  erro: string | null;
}) {
  const link = exigeLink(agenda.formato);
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1.4fr]">
      <div>
        <label className={rotulo} htmlFor={`${idBase}-data`}>
          Data e horário
        </label>
        <input
          id={`${idBase}-data`}
          type="datetime-local"
          className={campo}
          value={agenda.data}
          onChange={(e) => onChange({ ...agenda, data: e.target.value })}
          disabled={desabilitado}
        />
      </div>
      <div>
        <label className={rotulo} htmlFor={`${idBase}-formato`}>
          Formato
        </label>
        <select
          id={`${idBase}-formato`}
          className={campo}
          value={agenda.formato}
          onChange={(e) => onChange({ ...agenda, formato: e.target.value as FormatoApresentacao })}
          disabled={desabilitado}
        >
          {FORMATOS_APRESENTACAO.map((f) => (
            <option key={f} value={f}>
              {ROTULO_FORMATO_APRESENTACAO[f]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={rotulo} htmlFor={`${idBase}-local`}>
          {link ? "Link da apresentação (https)" : "Local da apresentação"}
        </label>
        <input
          id={`${idBase}-local`}
          type={link ? "url" : "text"}
          className={campo}
          value={agenda.local}
          maxLength={2048}
          placeholder={link ? "https://meet.exemplo.com/sala" : "Ex.: Auditório do ICEN, UFPA"}
          onChange={(e) => onChange({ ...agenda, local: e.target.value })}
          disabled={desabilitado}
        />
      </div>
      {erro && <p className="text-[11px] font-semibold text-red-700 sm:col-span-3">{erro}</p>}
    </div>
  );
}

function FormularioSelecao({
  trilhas,
  enviando,
  onEnviar,
}: {
  trilhas: TrilhaClassificada[];
  enviando: boolean;
  onEnviar: (quantidades: Record<string, number>, agendas: Record<string, AgendaForm>) => void;
}) {
  const [quantidades, setQuantidades] = useState<Record<string, number>>(() =>
    Object.fromEntries(trilhas.map((t) => [t.codigo, Math.min(3, t.projetos.length)]))
  );
  const [agendas, setAgendas] = useState<Record<string, AgendaForm>>({});
  const [tentou, setTentou] = useState(false);

  const agendaDe = (id: string) => agendas[id] ?? agendaVazia();
  const mudarAgenda = (id: string, a: AgendaForm) => setAgendas((atual) => ({ ...atual, [id]: a }));

  const selecionados = (t: TrilhaClassificada) => t.projetos.slice(0, quantidades[t.codigo] ?? 1);

  const repetirPrimeira = (t: TrilhaClassificada) => {
    const lista = selecionados(t);
    if (lista.length < 2) return;
    const base = agendaDe(lista[0].submissao_id);
    setAgendas((atual) => {
      const novo = { ...atual };
      for (const p of lista.slice(1)) {
        novo[p.submissao_id] = { ...agendaDe(p.submissao_id), formato: base.formato, local: base.local };
      }
      return novo;
    });
  };

  const erros = useMemo(() => {
    const mapa: Record<string, string | null> = {};
    for (const t of trilhas) for (const p of t.projetos.slice(0, quantidades[t.codigo] ?? 1)) {
      mapa[p.submissao_id] = erroAgenda(agendas[p.submissao_id] ?? agendaVazia());
    }
    return mapa;
  }, [trilhas, quantidades, agendas]);

  const totalErros = Object.values(erros).filter(Boolean).length;
  const totalFinalistas = trilhas.reduce((s, t) => s + (quantidades[t.codigo] ?? 1), 0);

  const enviar = () => {
    setTentou(true);
    if (totalErros > 0) return;
    onEnviar(quantidades, agendas);
  };

  return (
    <>
      {trilhas.map((t) => {
        const qtd = quantidades[t.codigo] ?? 1;
        return (
          <section key={t.codigo} className={cartao} aria-label={`Trilha ${t.titulo}`}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-gray-900">{t.titulo}</h2>
                <p className="text-xs text-gray-600">
                  {t.projetos.length} {t.projetos.length === 1 ? "projeto classificado" : "projetos classificados"}. Os
                  finalistas são sempre as primeiras posições do ranking oficial.
                </p>
              </div>
              <div className="w-40">
                <label className={rotulo} htmlFor={`qtd-${t.codigo}`}>
                  Quantidade de finalistas
                </label>
                <select
                  id={`qtd-${t.codigo}`}
                  className={campo}
                  value={qtd}
                  onChange={(e) => setQuantidades((atual) => ({ ...atual, [t.codigo]: Number(e.target.value) }))}
                  disabled={enviando}
                >
                  {t.projetos.map((_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {t.projetos.map((p, i) => {
                const finalista = i < qtd;
                return (
                  <li
                    key={p.submissao_id}
                    className={`rounded-xl border p-4 text-xs ${
                      finalista ? "border-emerald-200 bg-emerald-50/40" : "border-gray-200 bg-gray-50 opacity-70"
                    }`}
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          finalista ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {p.posicao ?? i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 break-words">{p.titulo || "Projeto sem título"}</p>
                        <p className="text-[11px] text-gray-500">
                          {p.equipe_nome ? `Equipe ${p.equipe_nome}` : "Equipe sem nome"} · Nota final{" "}
                          {formatarNota(p.composicao.nota_final)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          finalista ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {finalista ? "Finalista" : "Fora da final"}
                      </span>
                    </div>
                    {finalista && (
                      <CampoAgenda
                        idBase={`ag-${p.submissao_id}`}
                        agenda={agendaDe(p.submissao_id)}
                        onChange={(a) => mudarAgenda(p.submissao_id, a)}
                        desabilitado={enviando}
                        erro={tentou ? erros[p.submissao_id] ?? null : null}
                      />
                    )}
                  </li>
                );
              })}
            </ul>

            {qtd > 1 && (
              <button
                type="button"
                className={`${btnSecundario} mt-3`}
                onClick={() => repetirPrimeira(t)}
                disabled={enviando}
              >
                Usar o local e o formato do 1º nos demais
              </button>
            )}
          </section>
        );
      })}

      <section className={cartao} aria-labelledby="titulo-confirmar-finalistas">
        <h2 id="titulo-confirmar-finalistas" className="text-base font-extrabold text-gray-900">
          Confirmar seleção
        </h2>
        <p className="mt-1 max-w-prose text-xs text-gray-600">
          A seleção é definitiva: grava os {totalFinalistas} finalista(s) com a agenda de cada apresentação e avisa todos
          os integrantes das equipes na central. Não existe como editar nem desfazer depois.
        </p>
        {tentou && totalErros > 0 && (
          <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-700">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Corrija {totalErros}{" "}
            {totalErros === 1 ? "agenda" : "agendas"} antes de confirmar.
          </p>
        )}
        <button type="button" className={`${btnPrimario} mt-4`} onClick={enviar} disabled={enviando}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {enviando ? "Gravando..." : "Selecionar finalistas e avisar as equipes"}
        </button>
      </section>
    </>
  );
}

function Conteudo() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonInicial = searchParams.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<HackathonResponse[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [resultado, setResultado] = useState<ResultadoFinalAdmin | null>(null);
  const [selecao, setSelecao] = useState<SelecaoFinalistas | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const [enviando, setEnviando] = useState(false);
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
    Promise.all([resultadoFinalAdmin.consultar(hackathonId), finalistasAdmin.consultar(hackathonId)])
      .then(([r, s]) => {
        if (!vivo) return;
        setResultado(r);
        setSelecao(s);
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
    setSelecao(null);
    setMensagem(null);
    setErro(null);
    setHackathonId(id);
  };

  const edicao = edicoes?.find((h) => h.id === hackathonId) ?? null;
  const trilhas = useMemo(() => (resultado?.homologado ? trilhasClassificadas(resultado.projetos) : []), [resultado]);

  const selecionar = async (quantidades: Record<string, number>, agendas: Record<string, AgendaForm>) => {
    const pedido = montarPedido(trilhas, quantidades, agendas);
    const total = pedido.trilhas.reduce((s, t) => s + t.quantidade, 0);
    if (
      !window.confirm(
        `Selecionar ${total} finalista(s)? A seleção e a agenda ficam gravadas, todos os integrantes das equipes finalistas são avisados na central e não é possível editar nem desfazer.`
      )
    )
      return;

    setEnviando(true);
    setMensagem(null);
    setErro(null);
    try {
      const s = await finalistasAdmin.selecionar(hackathonId, pedido);
      setSelecao(s);
      setMensagem("Finalistas selecionados. As equipes foram avisadas na central de notificações.");
    } catch (e) {
      setErro(e instanceof ApiError ? new ApiError(e.status, mensagemFinalistas(e.message), e.fields) : e);
      if (e instanceof ApiError && e.status === 409) recarregar();
    } finally {
      setEnviando(false);
    }
  };

  if (!pronto || !user) return null;

  const concluida = !!selecao?.selecao_id;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
          <Award className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Finalistas e apresentações
        </h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Escolha quantos projetos de cada trilha vão para a final e marque a apresentação de cada um. Os finalistas são
          sempre as primeiras posições do resultado final homologado.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-finalistas">
            Edição
          </label>
          <select
            id="sel-edicao-finalistas"
            className={campo}
            value={hackathonId}
            onChange={(e) => trocarEdicao(e.target.value)}
            disabled={enviando}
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
      ) : carregando || !resultado || !selecao ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : concluida ? (
        <SelecaoGravada selecao={selecao} />
      ) : !resultado.homologado ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 text-xs text-amber-900 sm:p-6">
          <p className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Resultado final ainda não homologado
          </p>
          <p className="mt-1">A seleção de finalistas só é liberada depois da homologação do resultado final.</p>
          <Link href={`/admin/resultado-final?hackathon_id=${hackathonId}`} className="mt-2 inline-block font-semibold underline">
            Ir para o resultado final
          </Link>
        </section>
      ) : edicao?.status === "CANCELADO" ? (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-800 sm:p-6">
          Esta edição foi cancelada. Não é possível selecionar finalistas.
        </section>
      ) : trilhas.length === 0 ? (
        <section className={cartao}>
          <p className="text-sm text-gray-600">Nenhum projeto classificado no resultado final desta edição.</p>
        </section>
      ) : (
        <FormularioSelecao key={hackathonId} trilhas={trilhas} enviando={enviando} onEnviar={selecionar} />
      )}
    </main>
  );
}

export default function AdminFinalistasPage() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}
