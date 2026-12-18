"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  admin,
  ApiError,
  hackathons as hackathonsApi,
  termos as termosApi,
  type HackathonDados,
  type HackathonResponse,
  type StatusHackathon,
  type Termo,
} from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { fasesAdmin, STATUS_FINAIS, type FasesDaEdicao } from "@/lib/api-fases";
import { campoNome } from "@/lib/validacao";
import { ROTULO_STATUS } from "@/components/plataforma/hackathon-util";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  EyeOff,
  Globe,
  Plus,
  Rocket,
  Save,
  X,
} from "lucide-react";

const STATUS: { valor: StatusHackathon; rotulo: string }[] = [
  { valor: "RASCUNHO", rotulo: "Rascunho" },
  { valor: "INSCRICOES", rotulo: "Inscrições abertas" },
  { valor: "INSCRICOES_ENCERRADAS", rotulo: "Inscrições encerradas" },
  { valor: "ATIVO", rotulo: "Ativo" },
  { valor: "EM_AVALIACAO", rotulo: "Em avaliação" },
  { valor: "FINALIZADO", rotulo: "Finalizado" },
  { valor: "CANCELADO", rotulo: "Cancelado" },
];

const COR_STATUS: Record<string, string> = {
  RASCUNHO: "border-amber-200 bg-amber-50 text-amber-800",
  INSCRICOES: "border-emerald-200 bg-emerald-50 text-emerald-800",
  INSCRICOES_ENCERRADAS: "border-sky-200 bg-sky-50 text-sky-800",
  ATIVO: "border-emerald-200 bg-emerald-50 text-emerald-800",
  EM_AVALIACAO: "border-violet-200 bg-violet-50 text-violet-800",
  FINALIZADO: "border-gray-200 bg-gray-100 text-gray-700",
  CANCELADO: "border-red-200 bg-red-50 text-red-700",
};

const CAMPOS_DATA = [
  { campo: "inscricoes_inicio", rotulo: "Início das inscrições" },
  { campo: "inscricoes_fim", rotulo: "Fim das inscrições" },
  { campo: "homologacao_fim", rotulo: "Fim da homologação" },
  { campo: "propostas_inicio", rotulo: "Início das propostas" },
  { campo: "propostas_fim", rotulo: "Fim das propostas" },
  { campo: "data_inicio", rotulo: "Início do evento" },
  { campo: "data_fim", rotulo: "Fim do evento" },
] as const;

type CampoData = (typeof CAMPOS_DATA)[number]["campo"];

type Form = {
  nome: string;
  tema: string;
  descricao: string;
  local: string;
  status: StatusHackathon;
  min_integrantes: string;
  max_integrantes: string;
  avaliadores_por_proposta: string;
} & Record<CampoData, string>;

const FORM_VAZIO: Form = {
  nome: "",
  tema: "",
  descricao: "",
  local: "",
  status: "RASCUNHO",
  min_integrantes: "3",
  max_integrantes: "5",
  avaliadores_por_proposta: "",
  inscricoes_inicio: "",
  inscricoes_fim: "",
  homologacao_fim: "",
  propostas_inicio: "",
  propostas_fim: "",
  data_inicio: "",
  data_fim: "",
};

const GRUPOS_DATA: {
  titulo: string;
  descricao: string;
  campos: CampoData[];
}[] = [
  {
    titulo: "Inscrições",
    descricao: "Janela em que as equipes podem se inscrever.",
    campos: ["inscricoes_inicio", "inscricoes_fim"],
  },
  {
    titulo: "Propostas",
    descricao: "Período de envio e ajuste da proposta científica.",
    campos: ["propostas_inicio", "propostas_fim"],
  },
  {
    titulo: "Evento",
    descricao: "Início e encerramento das atividades presenciais.",
    campos: ["data_inicio", "data_fim"],
  },
  {
    titulo: "Homologação",
    descricao: "Prazo final para conferir comprovantes e vínculos.",
    campos: ["homologacao_fim"],
  },
];

const inp =
  "w-full rounded-xl border border-gray-300 bg-[#F6F9F8] px-3 py-2.5 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none disabled:opacity-60";
const lbl =
  "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gray-600";

function isoParaLocal(iso?: string | null): string {
  if (!iso) return "";
  const comFuso = /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`;
  const d = new Date(comFuso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(
    d.getHours()
  )}:${p(d.getMinutes())}`;
}

function localParaIso(valor: string): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function formatarData(valor?: string | null): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatarDataHoraLocal(valor: string): string {
  if (!valor) return "Não definida";
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "Data inválida";
  return d.toLocaleString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function resumoPeriodo(
  inicio?: string | null,
  fim?: string | null
): string {
  const a = formatarData(inicio);
  const b = formatarData(fim);
  if (a && b) return `${a} — ${b}`;
  return a ?? b ?? "Datas não definidas";
}

function paraForm(h: HackathonResponse): Form {
  return {
    nome: h.nome ?? "",
    tema: h.tema ?? "",
    descricao: h.descricao ?? "",
    local: h.local ?? "",
    status: h.status ?? "INSCRICOES",
    min_integrantes: String(h.min_integrantes ?? 3),
    max_integrantes: String(h.max_integrantes ?? 5),
    avaliadores_por_proposta: h.avaliadores_por_proposta
      ? String(h.avaliadores_por_proposta)
      : "",
    inscricoes_inicio: isoParaLocal(h.inscricoes_inicio),
    inscricoes_fim: isoParaLocal(h.inscricoes_fim),
    homologacao_fim: isoParaLocal(h.homologacao_fim),
    propostas_inicio: isoParaLocal(h.propostas_inicio),
    propostas_fim: isoParaLocal(h.propostas_fim),
    data_inicio: isoParaLocal(h.data_inicio),
    data_fim: isoParaLocal(h.data_fim),
  };
}

function paraPayload(f: Form): HackathonDados {
  const dados: HackathonDados = {
    nome: f.nome.trim() || null,
    tema: f.tema.trim() || null,
    descricao: f.descricao.trim() || null,
    local: f.local.trim() || null,
    status: f.status,
    min_integrantes: Number(f.min_integrantes),
    max_integrantes: Number(f.max_integrantes),
    avaliadores_por_proposta: f.avaliadores_por_proposta
      ? Number(f.avaliadores_por_proposta)
      : null,
  };
  for (const { campo } of CAMPOS_DATA) dados[campo] = localParaIso(f[campo]);
  return dados;
}

const msgErro = (e: unknown) => {
  if (e instanceof ApiError && e.status === 403) {
    return "Somente o Organizador (ou DEV) pode criar e editar a edição.";
  }
  return e instanceof Error ? e.message : "Erro inesperado.";
};

function SeloStatus({ status }: { status?: StatusHackathon | null }) {
  if (!status) {
    return (
      <span className="inline-flex rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
        Sem status
      </span>
    );
  }

  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${
        COR_STATUS[status] ?? "border-gray-200 bg-gray-100 text-gray-700"
      }`}
    >
      {ROTULO_STATUS[status]}
    </span>
  );
}

export default function AdminHackathonPage() {
  return (
    <Suspense fallback={null}>
      <GerenciarHackathon />
    </Suspense>
  );
}

function GerenciarHackathon() {
  const { pronto } = useSession(["ORGANIZADOR"]);
  const params = useSearchParams();
  const idDaUrl = params.get("id") ?? undefined;
  const novoDaUrl = params.get("novo") === "1";

  const [lista, setLista] = useState<HackathonResponse[]>([]);
  const [selecionadoId, setSelecionadoId] = useState<string>("");
  const [form, setForm] = useState<Form>(FORM_VAZIO);
  const [snapshot, setSnapshot] = useState(JSON.stringify(FORM_VAZIO));
  const [termosVigentes, setTermosVigentes] = useState<Termo[] | null>(null);
  // Situação das fases (BE-S7-05): diz quais datas o PATCH ainda aceita mudar.
  const [fases, setFases] = useState<FasesDaEdicao | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (manterId?: string) => {
    setCarregando(true);
    setErro(null);
    try {
      const edicoes = await hackathonsApi.daMinhaOrganizacao();
      setLista(edicoes);
      const alvo =
        manterId === ""
          ? undefined
          : edicoes.find((h) => h.id === manterId) ??
            edicoes.find((h) => h.status === "INSCRICOES") ??
            edicoes[0];
      if (alvo) {
        const proximo = paraForm(alvo);
        setSelecionadoId(alvo.id);
        setForm(proximo);
        setSnapshot(JSON.stringify(proximo));
      } else {
        setSelecionadoId("");
        setForm(FORM_VAZIO);
        setSnapshot(JSON.stringify(FORM_VAZIO));
      }
    } catch (e) {
      setErro(msgErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (pronto) carregar(novoDaUrl ? "" : idDaUrl);
  }, [pronto, carregar, idDaUrl, novoDaUrl]);

  useEffect(() => {
    setTermosVigentes(null);
    if (!selecionadoId) return;
    let ativo = true;
    termosApi
      .vigentes(selecionadoId)
      .then((t) => ativo && setTermosVigentes(t))
      .catch(() => ativo && setTermosVigentes([]));
    return () => {
      ativo = false;
    };
  }, [selecionadoId]);

  // Fases do edital: o PATCH não muda mais o status nem o fim de fase já
  // iniciada (409). A consulta diz o que está travado para a tela prevenir.
  useEffect(() => {
    if (!selecionadoId) return;
    let ativo = true;
    fasesAdmin
      .consultar(selecionadoId)
      .then((f) => ativo && setFases(f))
      .catch(() => ativo && setFases(null));
    return () => {
      ativo = false;
    };
  }, [selecionadoId]);

  const selecionar = (id: string) => {
    setMensagem(null);
    setErro(null);
    setSelecionadoId(id);
    const h = lista.find((x) => x.id === id);
    const proximo = h ? paraForm(h) : FORM_VAZIO;
    setForm(proximo);
    setSnapshot(JSON.stringify(proximo));
  };

  const set = (campo: keyof Form, valor: string) =>
    setForm((f) => ({ ...f, [campo]: valor }));

  // Publicar = salvar o formulário e mudar o status pela transição
  // RASCUNHO → INSCRICOES (o PATCH não muda mais o status; BE-S7-05).
  const publicar = async () => {
    if (!selecionadoId) return;
    setSalvando(true);
    setMensagem(null);
    setErro(null);
    try {
      await admin.editarHackathon(selecionadoId, paraPayload(form));
      await fasesAdmin.transicionar(selecionadoId, {
        status_destino: "INSCRICOES",
      });
      setMensagem(
        "Hackathon publicado! Ele já aparece no site e as inscrições estão abertas."
      );
      await carregar(selecionadoId);
    } catch (err) {
      setErro(msgErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem(null);
    setErro(null);
    try {
      const dados = paraPayload(form);
      const salvo = selecionadoId
        ? await admin.editarHackathon(selecionadoId, dados)
        : await admin.criarHackathon(dados);
      setMensagem(selecionadoId ? "Edição atualizada." : "Edição criada.");
      await carregar(salvo.id);
    } catch (err) {
      setErro(msgErro(err));
    } finally {
      setSalvando(false);
    }
  };

  if (!pronto) return null;

  const tiposVigentes = new Set((termosVigentes ?? []).map((t) => t.tipo));
  const termosOk =
    tiposVigentes.has("REGULAMENTO") &&
    tiposVigentes.has("TERMO_CONSENTIMENTO");

  const gravado = lista.find((h) => h.id === selecionadoId);
  const ehRascunho = gravado?.status === "RASCUNHO";

  const checklist = [
    { ok: Boolean(form.nome.trim()), texto: "Nome do hackathon" },
    {
      ok: Boolean(form.descricao.trim()),
      texto: "Descrição para a página pública",
    },
    {
      ok: Boolean(form.inscricoes_inicio && form.inscricoes_fim),
      texto: "Período de inscrições",
    },
    { ok: Boolean(form.data_inicio), texto: "Data do evento" },
    {
      ok: termosOk,
      texto: "Regulamento e termo de consentimento publicados",
    },
  ];
  const pendentes = checklist.filter((c) => !c.ok).length;

  const periodos = [
    {
      rotulo: "Inscrições",
      inicio: form.inscricoes_inicio,
      fim: form.inscricoes_fim,
    },
    {
      rotulo: "Propostas",
      inicio: form.propostas_inicio,
      fim: form.propostas_fim,
    },
    { rotulo: "Evento", inicio: form.data_inicio, fim: form.data_fim },
  ];

  const periodosInvalidos = periodos.filter(
    (p) => p.inicio && p.fim && new Date(p.fim) < new Date(p.inicio)
  );

  const alterado = JSON.stringify(form) !== snapshot;

  // Travamentos do novo contrato do PATCH (BE-S7-05): com edição existente, o
  // status só muda em Fases do edital; o fim de fase já iniciada só muda por
  // prorrogação; depois da homologação do resultado científico (e nas
  // edições finalizadas/canceladas) nenhuma data do edital muda por aqui.
  const fasesDaEdicao = fases?.hackathon_id === selecionadoId ? fases : null;
  const statusTravado = Boolean(selecionadoId && gravado?.status);
  const datasTravadas =
    fasesDaEdicao !== null &&
    (fasesDaEdicao.resultado_cientifico_homologado ||
      (fasesDaEdicao.status !== null && STATUS_FINAIS.includes(fasesDaEdicao.status)));
  const fimTravado = (campo: CampoData): boolean => {
    if (fasesDaEdicao === null) return false;
    if (datasTravadas) {
      return campo !== "data_inicio" && campo !== "data_fim";
    }
    const faseDoCampo =
      campo === "inscricoes_fim"
        ? "INSCRICOES"
        : campo === "homologacao_fim"
          ? "HOMOLOGACAO"
          : campo === "propostas_fim"
            ? "PROPOSTAS"
            : null;
    if (faseDoCampo === null) return false;
    const situacao = fasesDaEdicao.fases.find((f) => f.fase === faseDoCampo)?.situacao;
    return situacao === "EM_ANDAMENTO" || situacao === "ENCERRADA";
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            &larr; Voltar ao Painel Admin
          </Link>

          <h1 className="mt-2 text-2xl font-extrabold text-gray-900">
            Edições do hackathon
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-600">
            Escolha uma edição para editar ou crie uma nova. As datas são
            exibidas e editadas no seu fuso horário; a API grava em UTC.
          </p>
        </div>

        <button
          type="button"
          onClick={() => selecionar("")}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova edição
        </button>
      </div>

      {mensagem && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {mensagem}
        </div>
      )}
      {erro && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {erro}
        </div>
      )}

      {carregando ? (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <div className="h-72 animate-pulse rounded-2xl bg-gray-100" />
          <div className="h-96 animate-pulse rounded-2xl bg-gray-100" />
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr]">
          <aside className="space-y-3 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between px-2 pb-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">
                  Edições
                </h2>
                <span className="text-xs font-semibold text-gray-500">
                  {lista.length}
                </span>
              </div>

              <div className="space-y-2">
                {lista.map((h) => {
                  const ativo = h.id === selecionadoId;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => selecionar(h.id)}
                      className={`w-full rounded-xl border border-l-4 p-3 text-left transition ${
                        ativo
                          ? "border-emerald-300 border-l-emerald-500 bg-emerald-50"
                          : "border-gray-200 border-l-gray-200 bg-white hover:border-emerald-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-bold text-gray-900">
                          {h.nome || "Sem nome"}
                        </span>
                        <SeloStatus status={h.status} />
                      </div>

                      <p className="mt-2 flex items-center gap-1 text-[11px] text-gray-500">
                        <CalendarDays
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        {resumoPeriodo(h.inscricoes_inicio, h.inscricoes_fim)}
                      </p>
                    </button>
                  );
                })}

                {lista.length === 0 && (
                  <p className="rounded-xl border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500">
                    Nenhuma edição criada ainda.
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 text-xs text-gray-600">
              <p className="font-bold text-gray-900">Dica</p>
              <p className="mt-1">
                Rascunhos não aparecem no site. Publique quando o período de
                inscrições estiver definido.
              </p>
            </div>
          </aside>

          <section className="space-y-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    {selecionadoId ? "Editando" : "Nova edição"}
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold text-gray-900">
                    {form.nome.trim() || "Hackathon sem nome"}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      alterado
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {alterado ? "Alterações não salvas" : "Tudo salvo"}
                  </span>
                  <SeloStatus status={form.status} />
                </div>
              </div>

              <p className="mt-2 text-sm text-gray-600">
                {selecionadoId
                  ? "Alterações só aparecem no site depois de salvar."
                  : "Preencha os dados e salve para criar a edição como rascunho."}
              </p>
            </div>

            {gravado && ehRascunho && (
              <section
                className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
                aria-labelledby="aviso-rascunho"
              >
                <div className="flex gap-3">
                  <EyeOff
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div>
                    <h2
                      id="aviso-rascunho"
                      className="text-sm font-bold text-amber-900"
                    >
                      Rascunho: este hackathon não aparece no site
                    </h2>
                    <p className="mt-0.5 text-xs text-amber-800">
                      Quando estiver pronto, publique para ele aparecer na
                      vitrine e abrir as inscrições.
                    </p>
                  </div>
                </div>

                <ul className="mt-3 grid gap-1.5 pl-8 sm:grid-cols-2">
                  {checklist.map((c) => (
                    <li
                      key={c.texto}
                      className={`flex items-center gap-1.5 text-xs ${
                        c.ok ? "text-emerald-800" : "text-amber-800"
                      }`}
                    >
                      {c.ok ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {c.texto}
                        <span className="sr-only">
                          {c.ok ? " (pronto)" : " (pendente)"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap items-center gap-3 pl-8">
                  <button
                    type="button"
                    onClick={publicar}
                    disabled={salvando}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                    {salvando ? "Publicando..." : "Publicar e abrir inscrições"}
                  </button>
                  <span className="text-[11px] text-amber-800">
                    {pendentes > 0
                      ? `${pendentes} ${
                          pendentes === 1
                            ? "item recomendado está pendente"
                            : "itens recomendados estão pendentes"
                        }, mas já dá para publicar.`
                      : "Tudo pronto para publicar."}
                  </span>
                </div>
              </section>
            )}

            {gravado && !ehRascunho && (
              <p className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-xs text-gray-600">
                <Globe
                  className="h-4 w-4 text-emerald-700"
                  aria-hidden="true"
                />
                Publicado no site como{" "}
                <strong className="text-gray-900">
                  {ROTULO_STATUS[gravado.status ?? "INSCRICOES"]}
                </strong>
                .
                <Link
                  href={`/hackathons/${gravado.id}`}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Ver página pública &rarr;
                </Link>
              </p>
            )}

            {selecionadoId && termosVigentes !== null && (
              <div
                className={`rounded-2xl border p-3 text-xs ${
                  termosOk
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                {termosOk
                  ? "Regulamento e termo de consentimento vigentes publicados."
                  : "Faltam termos vigentes (regulamento e/ou termo de consentimento). Sem eles os participantes não conseguem entrar em equipes."}{" "}
                <Link
                  href={`/admin/termos?hackathon_id=${encodeURIComponent(
                    selecionadoId
                  )}`}
                  className="font-bold underline"
                >
                  {termosOk ? "Gerenciar termos" : "Publicar termos"} &rarr;
                </Link>
              </div>
            )}

            <form onSubmit={salvar} className="space-y-4">
              <section className="rounded-2xl border border-gray-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-gray-900">
                  Identidade da edição
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Dados que aparecem na vitrine e na página pública.
                </p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label className={lbl} htmlFor="h-nome">
                      Nome
                    </label>
                    <input {...campoNome}
                      id="h-nome"
                      className={inp}
                      maxLength={255}
                      value={form.nome}
                      onChange={(e) => set("nome", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={lbl} htmlFor="h-tema">
                      Tema geral da edição
                    </label>
                    <input
                      id="h-tema"
                      className={inp}
                      maxLength={255}
                      value={form.tema}
                      onChange={(e) => set("tema", e.target.value)}
                    />
                    {selecionadoId && (
                      <Link
                        href={`/admin/temas?hackathon_id=${encodeURIComponent(
                          selecionadoId
                        )}`}
                        className="mt-1 inline-block text-[11px] text-emerald-700 hover:underline"
                      >
                        Temas que o participante escolhe na proposta &rarr;
                      </Link>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className={lbl} htmlFor="h-descricao">
                      Descrição
                    </label>
                    <textarea
                      id="h-descricao"
                      rows={4}
                      maxLength={5000}
                      className={inp}
                      value={form.descricao}
                      onChange={(e) => set("descricao", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={lbl} htmlFor="h-local">
                      Local
                    </label>
                    <input
                      id="h-local"
                      className={inp}
                      maxLength={255}
                      placeholder="Ex.: Belém, PA · On-line · Híbrido"
                      value={form.local}
                      onChange={(e) => set("local", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={lbl} htmlFor="h-status">
                      Status
                    </label>
                    <select
                      id="h-status"
                      className={inp}
                      value={form.status}
                      disabled={statusTravado}
                      onChange={(e) =>
                        set("status", e.target.value as StatusHackathon)
                      }
                    >
                      {STATUS.map((s) => (
                        <option key={s.valor} value={s.valor}>
                          {s.rotulo}
                        </option>
                      ))}
                    </select>
                    {statusTravado && (
                      <p className="mt-1 text-[11px] text-gray-500">
                        O status de uma edição existente muda em{" "}
                        <Link
                          href={`/admin/fases?hackathon=${encodeURIComponent(selecionadoId)}`}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Fases do edital
                        </Link>
                        , um passo por vez e com registro no histórico.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-gray-900">
                  Participação
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Regras de formação das equipes e da avaliação.
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className={lbl} htmlFor="h-min">
                      Mínimo de integrantes
                    </label>
                    <input
                      id="h-min"
                      type="number"
                      min={1}
                      required
                      className={inp}
                      value={form.min_integrantes}
                      onChange={(e) => set("min_integrantes", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={lbl} htmlFor="h-max">
                      Máximo de integrantes
                    </label>
                    <input
                      id="h-max"
                      type="number"
                      min={1}
                      required
                      className={inp}
                      value={form.max_integrantes}
                      onChange={(e) => set("max_integrantes", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={lbl} htmlFor="h-avaliadores">
                      Avaliadores por proposta
                    </label>
                    <select
                      id="h-avaliadores"
                      className={inp}
                      value={form.avaliadores_por_proposta}
                      onChange={(e) =>
                        set("avaliadores_por_proposta", e.target.value)
                      }
                    >
                      <option value="">Não definido</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-extrabold text-gray-900">
                      Calendário
                    </h2>
                    <p className="mt-1 text-xs text-gray-500">
                      Datas no seu fuso horário. A API grava em UTC.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {periodos.map((p) => (
                      <span
                        key={p.rotulo}
                        className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 font-semibold text-gray-600"
                      >
                        {p.rotulo}: {resumoPeriodo(p.inicio, p.fim)}
                      </span>
                    ))}
                  </div>
                </div>

                {periodosInvalidos.length > 0 && (
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    O fim é anterior ao início em:{" "}
                    {periodosInvalidos.map((p) => p.rotulo).join(", ")}. Revise
                    antes de salvar.
                  </p>
                )}

                <div className="mt-4 space-y-3">
                  {GRUPOS_DATA.map((grupo) => (
                    <div
                      key={grupo.titulo}
                      className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-4"
                    >
                      <div className="flex items-center gap-2">
                        <CalendarDays
                          className="h-4 w-4 text-emerald-700"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-bold text-gray-900">
                          {grupo.titulo}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        {grupo.descricao}
                      </p>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {grupo.campos.map((campo) => {
                          const meta = CAMPOS_DATA.find(
                            (c) => c.campo === campo
                          );
                          const travado = fimTravado(campo);
                          return (
                            <div key={campo}>
                              <label
                                className={lbl}
                                htmlFor={`data-${campo}`}
                              >
                                {meta?.rotulo}
                              </label>
                              <input
                                id={`data-${campo}`}
                                type="datetime-local"
                                className={inp}
                                value={form[campo]}
                                disabled={travado}
                                onChange={(e) => set(campo, e.target.value)}
                              />
                              <p className="mt-1 text-[11px] text-gray-500">
                                {form[campo]
                                  ? formatarDataHoraLocal(form[campo])
                                  : "Não definida"}
                              </p>
                              {travado && (
                                <p className="mt-1 text-[11px] text-gray-500">
                                  {datasTravadas
                                    ? "Data travada: o resultado científico já foi homologado ou a edição terminou."
                                    : "A fase já começou: o fim só muda por prorrogação em Fases do edital."}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-lg">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs text-gray-500">
                    {selecionadoId
                      ? "As alterações valem para a página pública assim que salvar."
                      : "A nova edição começa como rascunho, se o status for Rascunho."}
                  </p>

                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      alterado
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {alterado ? "Alterações não salvas" : "Tudo salvo"}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={salvando || (Boolean(selecionadoId) && !alterado)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {salvando
                    ? "Salvando..."
                    : selecionadoId
                      ? alterado
                        ? "Salvar alterações"
                        : "Sem alterações"
                      : "Criar edição"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}