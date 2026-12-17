"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Award, CheckCircle2, Lock, Pencil, Plus, Trash2, Trophy, X } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { finalistasAdmin, type Finalista, type SelecaoFinalistas } from "@/lib/api-finalistas";
import {
  formatarValorPremio,
  premiacaoAdmin,
  ROTULO_ESTADO_PREMIACAO,
  ROTULO_EVENTO_PREMIACAO,
  tituloTrilhaPremiavel,
  TRILHAS_COM_PREMIO,
  valorParaApi,
  type HistoricoPremiacao,
  type Premiacao,
  type Premio,
} from "@/lib/api-premiacao";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): premiação por trilha (BE-S7-02). Catálogo de prêmios,
 * atribuição aos finalistas e aprovação da decisão. Depois da aprovação o
 * backend bloqueia qualquer alteração. Nada é divulgado às equipes nem ao
 * público aqui: a divulgação acontece na publicação de vencedores (BE-S7-03).
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

interface FormPremio {
  trilha_codigo: string;
  nome: string;
  descricao: string;
  valor: string;
}

const formVazio = (): FormPremio => ({
  trilha_codigo: TRILHAS_COM_PREMIO[0].codigo,
  nome: "",
  descricao: "",
  valor: "",
});

function erroDoForm(form: FormPremio, comTrilha: boolean): string | null {
  if (comTrilha && !form.trilha_codigo) return "Escolha a trilha.";
  if (!form.nome.trim()) return "Informe o nome do prêmio.";
  if (form.nome.trim().length > 160) return "O nome deve ter até 160 caracteres.";
  if (form.descricao.length > 2000) return "A descrição deve ter até 2000 caracteres.";
  if (valorParaApi(form.valor) === "invalido") return "Informe um valor válido (ex.: 5.000,00) ou deixe vazio.";
  return null;
}

function CamposPremio({
  form,
  onChange,
  comTrilha,
  trilhas,
  desabilitado,
  idBase,
}: {
  form: FormPremio;
  onChange: (f: FormPremio) => void;
  comTrilha: boolean;
  trilhas: { codigo: string; titulo: string }[];
  desabilitado: boolean;
  idBase: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {comTrilha && (
        <div>
          <label className={rotulo} htmlFor={`${idBase}-trilha`}>
            Trilha
          </label>
          <select
            id={`${idBase}-trilha`}
            className={campo}
            value={form.trilha_codigo}
            onChange={(e) => onChange({ ...form, trilha_codigo: e.target.value })}
            disabled={desabilitado}
          >
            {trilhas.map((t) => (
              <option key={t.codigo} value={t.codigo}>
                {t.titulo}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className={rotulo} htmlFor={`${idBase}-nome`}>
          Nome do prêmio
        </label>
        <input
          id={`${idBase}-nome`}
          className={campo}
          value={form.nome}
          maxLength={160}
          placeholder="Ex.: 1º lugar"
          onChange={(e) => onChange({ ...form, nome: e.target.value })}
          disabled={desabilitado}
        />
      </div>
      <div>
        <label className={rotulo} htmlFor={`${idBase}-valor`}>
          Valor (opcional)
        </label>
        <input maxLength={20}
          id={`${idBase}-valor`}
          className={campo}
          value={form.valor}
          inputMode="decimal"
          placeholder="Ex.: 5.000,00"
          onChange={(e) => onChange({ ...form, valor: e.target.value })}
          disabled={desabilitado}
        />
      </div>
      <div className="sm:col-span-2">
        <label className={rotulo} htmlFor={`${idBase}-descricao`}>
          Descrição (opcional)
        </label>
        <textarea
          id={`${idBase}-descricao`}
          className={campo}
          value={form.descricao}
          maxLength={2000}
          rows={2}
          placeholder="O que o prêmio inclui"
          onChange={(e) => onChange({ ...form, descricao: e.target.value })}
          disabled={desabilitado}
        />
      </div>
    </div>
  );
}

function ConteudoPagina() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonInicial = searchParams.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<HackathonResponse[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [premiacao, setPremiacao] = useState<Premiacao | null>(null);
  const [selecao, setSelecao] = useState<SelecaoFinalistas | null>(null);
  const [historico, setHistorico] = useState<HistoricoPremiacao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  const [formNovo, setFormNovo] = useState<FormPremio>(formVazio);
  const [tentouNovo, setTentouNovo] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [formEdicao, setFormEdicao] = useState<FormPremio>(formVazio);
  const [tentouEdicao, setTentouEdicao] = useState(false);
  const [finalistaEscolhido, setFinalistaEscolhido] = useState<Record<string, string>>({});
  const [observacao, setObservacao] = useState("");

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
    Promise.all([
      premiacaoAdmin.consultar(hackathonId),
      finalistasAdmin.consultar(hackathonId),
      premiacaoAdmin.historico(hackathonId),
    ])
      .then(([p, s, h]) => {
        if (!vivo) return;
        setPremiacao(p);
        setSelecao(s);
        setHistorico(h);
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
    setPremiacao(null);
    setSelecao(null);
    setHistorico(null);
    setMensagem(null);
    setErro(null);
    setEditandoId(null);
    setFormNovo(formVazio());
    setTentouNovo(false);
    setObservacao("");
    setHackathonId(id);
  };

  const titulosTrilhas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const t of selecao?.trilhas ?? []) mapa.set(t.codigo, t.titulo);
    return mapa;
  }, [selecao]);

  // O backend só aceita as trilhas premiáveis; os títulos vêm da seleção quando ela existe.
  const trilhasDoForm = useMemo(
    () => TRILHAS_COM_PREMIO.map((t) => ({ codigo: t.codigo, titulo: tituloTrilhaPremiavel(t.codigo, titulosTrilhas) })),
    [titulosTrilhas]
  );

  // Cada finalista recebe um prêmio: quem já venceu outro prêmio sai das opções de atribuição.
  const finalistasJaPremiados = useMemo(() => {
    const ids = new Set<string>();
    for (const p of premiacao?.premios ?? []) {
      if (p.vencedor) ids.add(p.vencedor.finalista_id);
    }
    return ids;
  }, [premiacao]);

  const finalistasPorTrilha = useMemo(() => {
    const mapa = new Map<string, Finalista[]>();
    for (const t of selecao?.trilhas ?? []) mapa.set(t.codigo, t.finalistas);
    return mapa;
  }, [selecao]);

  const premiosPorTrilha = useMemo(() => {
    const mapa = new Map<string, Premio[]>();
    for (const p of premiacao?.premios ?? []) {
      const lista = mapa.get(p.trilha_codigo) ?? [];
      lista.push(p);
      mapa.set(p.trilha_codigo, lista);
    }
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [premiacao]);

  // Devolve true só quando a ação deu certo: quem chamou só limpa/fecha o formulário nesse caso.
  const executar = async (acao: () => Promise<unknown>, sucesso: string): Promise<boolean> => {
    setEnviando(true);
    setMensagem(null);
    setErro(null);
    try {
      await acao();
      setMensagem(sucesso);
      recarregar();
      return true;
    } catch (e) {
      setErro(e);
      recarregar();
      return false;
    } finally {
      setEnviando(false);
    }
  };

  const criarPremio = async () => {
    setTentouNovo(true);
    if (erroDoForm(formNovo, true)) return;
    const deuCerto = await executar(
      () =>
        premiacaoAdmin.criarPremio(hackathonId, {
          trilha_codigo: formNovo.trilha_codigo,
          nome: formNovo.nome.trim(),
          descricao: formNovo.descricao.trim() ? formNovo.descricao.trim() : null,
          valor: valorParaApi(formNovo.valor) as string | null,
        }),
      "Prêmio cadastrado no catálogo da trilha."
    );
    if (deuCerto) {
      setFormNovo(formVazio());
      setTentouNovo(false);
    }
  };

  const abrirEdicao = (p: Premio) => {
    setEditandoId(p.premio_id);
    setTentouEdicao(false);
    setFormEdicao({
      trilha_codigo: p.trilha_codigo,
      nome: p.nome,
      descricao: p.descricao ?? "",
      valor: p.valor ? p.valor.replace(".", ",") : "",
    });
  };

  const salvarEdicao = async (p: Premio) => {
    setTentouEdicao(true);
    if (erroDoForm(formEdicao, false)) return;
    const deuCerto = await executar(
      () =>
        premiacaoAdmin.atualizarPremio(hackathonId, p.premio_id, {
          nome: formEdicao.nome.trim(),
          descricao: formEdicao.descricao.trim() ? formEdicao.descricao.trim() : null,
          valor: valorParaApi(formEdicao.valor) as string | null,
        }),
      "Prêmio atualizado."
    );
    if (deuCerto) setEditandoId(null);
  };

  const removerPremio = async (p: Premio) => {
    if (!window.confirm(`Remover o prêmio "${p.nome}" do catálogo? A remoção fica registrada no histórico.`)) return;
    await executar(() => premiacaoAdmin.removerPremio(hackathonId, p.premio_id), "Prêmio removido do catálogo.");
  };

  const atribuir = async (p: Premio) => {
    const finalistaId = finalistaEscolhido[p.premio_id] ?? "";
    if (!finalistaId) {
      setErro(new Error("Escolha um finalista para atribuir o prêmio."));
      return;
    }
    const finalista = (finalistasPorTrilha.get(p.trilha_codigo) ?? []).find((f) => f.finalista_id === finalistaId);
    if (
      !window.confirm(
        `Atribuir "${p.nome}" a ${finalista?.equipe_nome ? `equipe ${finalista.equipe_nome}` : "este finalista"} (${finalista?.titulo || "projeto sem título"})?`
      )
    )
      return;
    await executar(() => premiacaoAdmin.atribuir(hackathonId, p.premio_id, finalistaId), "Prêmio atribuído ao finalista.");
  };

  const removerAtribuicao = async (p: Premio) => {
    if (!window.confirm(`Remover a atribuição de "${p.nome}"? O prêmio volta a ficar sem vencedor.`)) return;
    await executar(() => premiacaoAdmin.removerAtribuicao(hackathonId, p.premio_id), "Atribuição removida.");
  };

  const aprovar = async () => {
    if (!premiacao) return;
    if (
      !window.confirm(
        `Aprovar a premiação? São ${premiacao.total_premios} prêmio(s) e ${premiacao.total_atribuicoes} atribuição(ões). Depois da aprovação, nenhum prêmio pode ser criado, alterado, removido ou atribuído, e a publicação de vencedores é liberada.`
      )
    )
      return;
    const deuCerto = await executar(
      () => premiacaoAdmin.aprovar(hackathonId, observacao),
      "Premiação aprovada. A publicação de vencedores já pode ser feita."
    );
    if (deuCerto) setObservacao("");
  };

  if (!pronto || !user) return null;

  const aprovada = premiacao?.estado === "APROVADA";
  const semFinalistas = !premiacao?.selecao_finalistas_concluida;
  const erroNovo = tentouNovo ? erroDoForm(formNovo, true) : null;
  const erroEdicao = tentouEdicao ? erroDoForm(formEdicao, false) : null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
          <Award className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Premiação por trilha
        </h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Monte o catálogo de prêmios de cada trilha, atribua cada prêmio a um finalista e aprove a decisão. Nada é
          divulgado às equipes ou ao público nesta tela: a divulgação acontece na publicação de vencedores.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-premiacao">
            Edição
          </label>
          <select
            id="sel-edicao-premiacao"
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
      ) : carregando || !premiacao ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : (
        <>
          <section
            className={
              aprovada
                ? "rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-900 sm:p-6"
                : cartao
            }
          >
            <p className="flex items-center gap-2 text-sm font-bold text-gray-900">
              {aprovada ? (
                <Lock className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Trophy className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              )}
              Premiação {ROTULO_ESTADO_PREMIACAO[premiacao.estado].toLowerCase()}
            </p>
            <p className="mt-1 text-xs text-gray-600">
              {premiacao.total_premios} prêmio(s) no catálogo · {premiacao.total_atribuicoes} atribuição(ões) a
              finalistas.
              {aprovada && premiacao.decidido_em && (
                <>
                  {" "}
                  Aprovada em {dataHora(premiacao.decidido_em)}.
                  {premiacao.observacao && ` Observação: ${premiacao.observacao}`}
                </>
              )}
            </p>
            {aprovada && (
              <Link
                href={`/admin/publicacao-resultados?hackathon_id=${hackathonId}`}
                className="mt-2 inline-block text-xs font-semibold text-emerald-700 underline"
              >
                Ir para a publicação de vencedores
              </Link>
            )}
          </section>

          {semFinalistas && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 text-xs text-amber-900 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-bold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Finalistas ainda não selecionados
              </p>
              <p className="mt-1">
                Você já pode montar o catálogo de prêmios, mas a atribuição a finalistas só é liberada depois da seleção
                de finalistas.
              </p>
              <Link href={`/admin/finalistas?hackathon_id=${hackathonId}`} className="mt-2 inline-block font-semibold underline">
                Ir para os finalistas
              </Link>
            </section>
          )}

          {!aprovada && (
            <section className={cartao} aria-labelledby="titulo-novo-premio">
              <h2 id="titulo-novo-premio" className="flex items-center gap-2 text-base font-extrabold text-gray-900">
                <Plus className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Novo prêmio
              </h2>
              <div className="mt-4">
                <CamposPremio
                  form={formNovo}
                  onChange={setFormNovo}
                  comTrilha
                  trilhas={trilhasDoForm}
                  desabilitado={enviando}
                  idBase="novo-premio"
                />
              </div>
              {erroNovo && (
                <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-700">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" /> {erroNovo}
                </p>
              )}
              <button type="button" className={`${btnPrimario} mt-4`} onClick={criarPremio} disabled={enviando}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {enviando ? "Cadastrando..." : "Cadastrar prêmio"}
              </button>
            </section>
          )}

          {premiacao.premios.length === 0 ? (
            <section className={cartao}>
              <p className="text-sm text-gray-600">Nenhum prêmio cadastrado nesta edição.</p>
            </section>
          ) : (
            premiosPorTrilha.map(([codigo, premios]) => (
              <section key={codigo} className={cartao} aria-label={`Prêmios da trilha ${tituloTrilhaPremiavel(codigo, titulosTrilhas)}`}>
                <h2 className="text-base font-extrabold text-gray-900">
                  {tituloTrilhaPremiavel(codigo, titulosTrilhas)}{" "}
                  <span className="text-sm font-normal text-gray-500">
                    ({premios.length} {premios.length === 1 ? "prêmio" : "prêmios"})
                  </span>
                </h2>
                <ul className="mt-4 space-y-3">
                  {premios.map((p) => {
                    const valor = formatarValorPremio(p.valor);
                    const finalistas = finalistasPorTrilha.get(codigo) ?? [];
                    return (
                      <li key={p.premio_id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-4 text-xs text-gray-700">
                        {editandoId === p.premio_id ? (
                          <>
                            <CamposPremio
                              form={formEdicao}
                              onChange={setFormEdicao}
                              comTrilha={false}
                              trilhas={trilhasDoForm}
                              desabilitado={enviando}
                              idBase={`editar-${p.premio_id}`}
                            />
                            {erroEdicao && (
                              <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-700">
                                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> {erroEdicao}
                              </p>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button type="button" className={btnPrimario} onClick={() => salvarEdicao(p)} disabled={enviando}>
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                {enviando ? "Salvando..." : "Salvar alterações"}
                              </button>
                              <button type="button" className={btnSecundario} onClick={() => setEditandoId(null)} disabled={enviando}>
                                <X className="h-4 w-4" aria-hidden="true" /> Cancelar
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-start gap-3">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-gray-900 break-words">
                                  {p.nome}
                                  {valor ? <span className="font-normal text-gray-600"> · {valor}</span> : null}
                                </p>
                                {p.descricao && <p className="mt-1 break-words">{p.descricao}</p>}
                                {p.vencedor ? (
                                  <p className="mt-2 font-semibold text-emerald-800">
                                    Vencedor: {p.vencedor.titulo || "Projeto sem título"}
                                    {p.vencedor.equipe_nome ? ` (equipe ${p.vencedor.equipe_nome})` : ""} · {p.vencedor.posicao}º
                                    lugar · atribuído em {dataHora(p.vencedor.atribuido_em)}
                                  </p>
                                ) : (
                                  <p className="mt-2 text-gray-500">Sem vencedor atribuído.</p>
                                )}
                              </div>
                            </div>

                            {!aprovada && (
                              <div className="mt-3 flex flex-wrap items-end gap-2">
                                {!p.vencedor && !semFinalistas && finalistas.length === 0 && (
                                  <span className="text-gray-500">Nenhum finalista nesta trilha.</span>
                                )}
                                {!p.vencedor &&
                                  !semFinalistas &&
                                  finalistas.length > 0 &&
                                  finalistas.every((f) => finalistasJaPremiados.has(f.finalista_id)) && (
                                    <span className="text-gray-500">
                                      Todos os finalistas desta trilha já receberam um prêmio.
                                    </span>
                                  )}
                                {!p.vencedor &&
                                  !semFinalistas &&
                                  finalistas.some((f) => !finalistasJaPremiados.has(f.finalista_id)) && (
                                  <>
                                    <div className="min-w-56 flex-1">
                                      <label className={rotulo} htmlFor={`atribuir-${p.premio_id}`}>
                                        Atribuir a um finalista
                                      </label>
                                      <select
                                        id={`atribuir-${p.premio_id}`}
                                        className={campo}
                                        value={finalistaEscolhido[p.premio_id] ?? ""}
                                        onChange={(e) =>
                                          setFinalistaEscolhido((atual) => ({ ...atual, [p.premio_id]: e.target.value }))
                                        }
                                        disabled={enviando}
                                      >
                                        <option value="">Escolha o finalista</option>
                                        {finalistas
                                          .filter((f) => !finalistasJaPremiados.has(f.finalista_id))
                                          .map((f) => (
                                            <option key={f.finalista_id} value={f.finalista_id}>
                                              {f.posicao}º · {f.titulo || "Projeto sem título"}
                                              {f.equipe_nome ? ` (equipe ${f.equipe_nome})` : ""}
                                            </option>
                                          ))}
                                      </select>
                                    </div>
                                    <button type="button" className={btnPrimario} onClick={() => atribuir(p)} disabled={enviando}>
                                      <Award className="h-4 w-4" aria-hidden="true" /> Atribuir
                                    </button>
                                  </>
                                )}
                                {p.vencedor && (
                                  <button type="button" className={btnSecundario} onClick={() => removerAtribuicao(p)} disabled={enviando}>
                                    <X className="h-4 w-4" aria-hidden="true" /> Remover atribuição
                                  </button>
                                )}
                                <button type="button" className={btnSecundario} onClick={() => abrirEdicao(p)} disabled={enviando}>
                                  <Pencil className="h-4 w-4" aria-hidden="true" /> Editar
                                </button>
                                {p.vencedor ? (
                                  <span className="text-gray-500">
                                    Para excluir este prêmio, remova a atribuição primeiro.
                                  </span>
                                ) : (
                                  <button type="button" className={btnSecundario} onClick={() => removerPremio(p)} disabled={enviando}>
                                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Remover
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}

          {!aprovada && premiacao.premios.length > 0 && (
            <section className={cartao} aria-labelledby="titulo-aprovar-premiacao">
              <h2 id="titulo-aprovar-premiacao" className="text-base font-extrabold text-gray-900">
                Aprovar a premiação
              </h2>
              <p className="mt-1 max-w-prose text-xs text-gray-600">
                A aprovação encerra a decisão: nenhum prêmio poderá ser criado, alterado, removido ou atribuído depois
                dela, e a publicação de vencedores fica liberada. Confira as atribuições antes de aprovar.
              </p>
              <div className="mt-4 max-w-xl">
                <label className={rotulo} htmlFor="observacao-aprovacao">
                  Observação da aprovação (opcional)
                </label>
                <textarea
                  id="observacao-aprovacao"
                  className={campo}
                  value={observacao}
                  maxLength={2000}
                  rows={2}
                  placeholder="Ex.: decisão da organização em reunião"
                  onChange={(e) => setObservacao(e.target.value)}
                  disabled={enviando}
                />
              </div>
              {(semFinalistas || premiacao.total_atribuicoes === 0) && (
                <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {semFinalistas
                    ? "A aprovação exige a seleção de finalistas concluída."
                    : "A aprovação exige ao menos uma atribuição: atribua um prêmio a um finalista antes de aprovar."}
                </p>
              )}
              <button
                type="button"
                className={`${btnPrimario} mt-4`}
                onClick={aprovar}
                disabled={enviando || semFinalistas || premiacao.total_atribuicoes === 0}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {enviando ? "Aprovando..." : "Aprovar premiação"}
              </button>
            </section>
          )}

          {historico && historico.eventos.length > 0 && (
            <section className={cartao} aria-label="Histórico da premiação">
              <h2 className="text-base font-extrabold text-gray-900">Histórico</h2>
              <ul className="mt-3 space-y-2 text-xs text-gray-700">
                {historico.eventos.map((e) => (
                  <li key={e.evento_id} className="flex flex-wrap gap-x-3 gap-y-1">
                    <span className="font-semibold text-gray-900">{ROTULO_EVENTO_PREMIACAO[e.tipo]}</span>
                    <span className="text-gray-500">{dataHora(e.ocorrido_em)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function AdminPremiacaoPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoPagina />
    </Suspense>
  );
}
