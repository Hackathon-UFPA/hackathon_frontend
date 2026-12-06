"use client";

// Feedbacks do mentor e linha do tempo da mentoria (BE-S6-03, RF40, RF42).
// Mentor vigente escreve e corrige os próprios feedbacks; equipe e gestão só leem.

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { History, MessageSquareText, PencilLine, Send } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, rotulo } from "@/components/mentores/ui";
import { ApiError } from "@/lib/api";
import {
  erroTexto,
  feedbacksMentoria as api,
  incluirFeedback,
  LIMITE_TEXTO_FEEDBACK,
  organizarFeedbacks,
  situacaoAtual,
  STATUS_ACOMPANHAMENTO,
  type Feedback,
  type ItemHistorico,
  type StatusAcompanhamento,
} from "@/lib/api-feedbacks";
import { formatarPrazo, marcos as marcosApi, ordenarCalendario, type Marco } from "@/lib/api-mentoria";
import { novaChaveEnvio } from "@/lib/api-submissao-final";

const STATUS = Object.keys(STATUS_ACOMPANHAMENTO) as StatusAcompanhamento[];

function BadgeStatus({ status }: { status: StatusAcompanhamento }) {
  const s = STATUS_ACOMPANHAMENTO[status];
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${s.cor}`}>{s.rotulo}</span>;
}

/** Formulário do mentor: feedback novo ou correção de um feedback dele. */
function FormFeedback({
  equipeId,
  marcos,
  corrigindo,
  onSalvo,
  onCancelar,
}: {
  equipeId: string;
  marcos: Marco[];
  corrigindo?: Feedback;
  onSalvo: (f: Feedback) => void;
  onCancelar?: () => void;
}) {
  const [texto, setTexto] = useState(corrigindo?.texto ?? "");
  const [status, setStatus] = useState<StatusAcompanhamento>(corrigindo?.status_acompanhamento ?? "NO_RITMO");
  const [marcoId, setMarcoId] = useState(corrigindo?.marco_id ?? "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // Mesma chave enquanto o conteúdo não muda: repetir após falha de rede não duplica.
  const [chave, setChave] = useState(novaChaveEnvio);
  const problema = texto ? erroTexto(texto) : null;
  const igualAoOriginal =
    !!corrigindo &&
    texto.trim() === corrigindo.texto &&
    status === corrigindo.status_acompanhamento &&
    (marcoId || null) === corrigindo.marco_id;
  const id = corrigindo ? `fb-corr-${corrigindo.id}` : "fb-novo";

  const mudou = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setChave(novaChaveEnvio());
    setErro(null);
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (erroTexto(texto) || igualAoOriginal || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      const salvo = await api.criar(
        equipeId,
        {
          texto: texto.trim(),
          status_acompanhamento: status,
          marco_id: marcoId || null,
          // A entrega ligada ao original continua valendo na correção, se o marco não mudou.
          entrega_id: corrigindo && (marcoId || null) === corrigindo.marco_id ? corrigindo.entrega_id : null,
          corrige_id: corrigindo?.id ?? null,
        },
        chave
      );
      onSalvo(salvo);
      if (!corrigindo) {
        setTexto("");
        setMarcoId("");
        setChave(novaChaveEnvio());
      }
    } catch (err) {
      setErro(err);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className={`space-y-3 rounded-2xl border p-4 ${corrigindo ? "mt-3 border-amber-200 bg-amber-50/40" : "border-emerald-100 bg-emerald-50/30"}`}>
      {corrigindo && (
        <p className="text-xs font-semibold text-amber-900">
          A correção substitui o feedback para a equipe; o original continua guardado no histórico.
        </p>
      )}
      <fieldset>
        <legend className={rotulo}>Como a equipe está</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {STATUS.map((s) => (
            <label
              key={s}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                status === s ? `${STATUS_ACOMPANHAMENTO[s].cor} border-transparent` : "border-gray-200 bg-white text-gray-700"
              }`}
            >
              <input
                type="radio"
                name={`${id}-status`}
                value={s}
                checked={status === s}
                onChange={() => mudou(setStatus)(s)}
                className="sr-only"
              />
              {STATUS_ACOMPANHAMENTO[s].rotulo}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${id}-marco`} className={rotulo}>
          Sobre
        </label>
        <select id={`${id}-marco`} value={marcoId} onChange={(e) => mudou(setMarcoId)(e.target.value)} className={campo}>
          <option value="">A equipe em geral</option>
          {marcos.map((m) => (
            <option key={m.id} value={m.id}>
              Marco: {m.titulo}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-texto`} className={rotulo}>
          Feedback
        </label>
        <textarea
          id={`${id}-texto`}
          rows={4}
          maxLength={LIMITE_TEXTO_FEEDBACK + 200}
          value={texto}
          onChange={(e) => mudou(setTexto)(e.target.value)}
          aria-invalid={!!problema}
          aria-describedby={`${id}-ajuda`}
          className={`${campo} ${problema ? "border-red-400" : ""}`}
          placeholder="O que está bom, o que precisa de atenção e qual o próximo passo."
        />
        <p id={`${id}-ajuda`} className={`mt-1 text-right text-[11px] ${problema ? "text-red-700" : "text-gray-500"}`}>
          {problema ?? `${texto.trim().length.toLocaleString("pt-BR")} / ${LIMITE_TEXTO_FEEDBACK.toLocaleString("pt-BR")}`}
        </p>
      </div>
      {erro !== null && (
        <ApiErrorAlert
          erro={
            erro instanceof ApiError && erro.status === 409 && corrigindo
              ? new ApiError(409, "Este feedback já foi corrigido. Atualize a página para ver a correção.")
              : erro
          }
          onClose={() => setErro(null)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={enviando || !texto.trim() || !!problema || igualAoOriginal} className={btnPrimario}>
          <Send className="h-4 w-4" aria-hidden="true" />
          {enviando ? "Enviando..." : corrigindo ? "Salvar correção" : "Enviar feedback"}
        </button>
        {onCancelar && (
          <button type="button" onClick={onCancelar} disabled={enviando} className={btnSecundario}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

function LinhaDoTempo({ equipeId, versao, marcoTitulo }: { equipeId: string; versao: number; marcoTitulo: (id: string | null) => string | null }) {
  const [itens, setItens] = useState<ItemHistorico[] | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  useEffect(() => {
    let vivo = true;
    api
      .historico(equipeId)
      .then((h) => vivo && setItens(h))
      .catch((e: unknown) => vivo && setErro(e));
    return () => {
      vivo = false;
    };
  }, [equipeId, versao]);

  if (erro !== null) return <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />;
  if (itens === null) return <div className="h-24 animate-pulse rounded-xl bg-gray-100" aria-busy="true" />;
  if (!itens.length) return <p className="text-sm text-gray-500">Ainda não há entregas nem feedbacks.</p>;

  return (
    <ol className="space-y-3 border-l-2 border-gray-100 pl-4">
      {itens.map((item) => {
        const ehFeedback = item.tipo === "FEEDBACK";
        const marco = marcoTitulo(ehFeedback ? item.feedback.marco_id : item.entrega.marco_id);
        return (
          <li key={`${item.tipo}-${ehFeedback ? item.feedback.id : item.entrega.id}`} className="relative">
            <span
              aria-hidden="true"
              className={`absolute -left-[23px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${ehFeedback ? "bg-amber-400" : "bg-emerald-500"}`}
            />
            <p className="text-xs text-gray-500">
              <strong className="font-semibold text-gray-800">{ehFeedback ? "Feedback do mentor" : "Entrega da equipe"}</strong>
              {" · "}
              {formatarPrazo(item.ocorrido_em)}
              {marco && <> · {marco}</>}
              {ehFeedback && item.feedback.corrigido_por_id && <> · substituído por correção</>}
            </p>
            {ehFeedback && (
              <div className="mt-1">
                <BadgeStatus status={item.feedback.status_acompanhamento} />
              </div>
            )}
            <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-gray-700">
              {ehFeedback ? item.feedback.texto : item.entrega.descricao}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Seção de feedbacks de uma equipe. `podeEscrever` = mentor vigente. `nomeUsuario` decide
 * em quais feedbacks aparece "Corrigir" (o back só aceita corrigir os do próprio autor).
 */
export function FeedbacksMentoria({
  equipeId,
  hackathonId,
  podeEscrever,
  nomeUsuario,
  marcos: marcosProp,
}: {
  equipeId: string;
  hackathonId: string;
  podeEscrever: boolean;
  nomeUsuario?: string | null;
  marcos?: Marco[];
}) {
  const [lista, setLista] = useState<Feedback[] | null>(null);
  const [marcosCarregados, setMarcosCarregados] = useState<Marco[]>([]);
  const [erro, setErro] = useState<unknown>(null);
  const [aba, setAba] = useState<"feedbacks" | "linha">("feedbacks");
  const [corrigindoId, setCorrigindoId] = useState<string | null>(null);
  const [abertoOriginal, setAbertoOriginal] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  const carregar = useCallback(() => {
    setErro(null);
    api
      .listar(equipeId)
      .then(setLista)
      .catch((e: unknown) => {
        setErro(e);
        setLista([]);
      });
  }, [equipeId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (marcosProp) return;
    marcosApi
      .listar(hackathonId)
      .then((ms) => setMarcosCarregados(ordenarCalendario(ms)))
      .catch(() => setMarcosCarregados([]));
  }, [hackathonId, marcosProp]);

  const marcos = marcosProp ?? marcosCarregados;
  const tituloMarco = useMemo(() => {
    const m = new Map(marcos.map((x) => [x.id, x.titulo]));
    return (id: string | null) => (id ? m.get(id) ?? "Marco" : null);
  }, [marcos]);
  const exibidos = useMemo(() => organizarFeedbacks(lista ?? []), [lista]);
  const atual = lista ? situacaoAtual(lista) : null;

  const salvo = (f: Feedback, correcao: boolean) => {
    setLista((l) => incluirFeedback(l ?? [], f));
    setCorrigindoId(null);
    setVersao((v) => v + 1);
    setAviso(correcao ? "Correção salva. A equipe passa a ver a versão corrigida." : "Feedback enviado. A equipe foi avisada na central de notificações.");
  };

  return (
    <section aria-labelledby={`fb-titulo-${equipeId}`} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`fb-titulo-${equipeId}`} className="flex items-center gap-2 text-lg font-extrabold text-gray-900">
            <MessageSquareText className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Feedbacks do mentor
          </h2>
          <p className="mt-1 max-w-prose text-sm text-gray-600">
            {podeEscrever
              ? "Registre como a equipe está e o que ela deve priorizar. A equipe recebe um aviso a cada feedback."
              : "Orientações do mentor sobre o andamento da equipe."}
          </p>
        </div>
        {atual && (
          <p className="flex items-center gap-2 text-xs text-gray-600">
            Situação atual: <BadgeStatus status={atual} />
          </p>
        )}
      </div>

      <div role="tablist" aria-label="Visualização" className="mb-4 inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1 text-xs font-semibold">
        {(
          [
            ["feedbacks", "Feedbacks", MessageSquareText],
            ["linha", "Linha do tempo", History],
          ] as const
        ).map(([valor, texto, Icone]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={aba === valor}
            onClick={() => setAba(valor)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 cursor-pointer ${aba === valor ? "bg-white text-emerald-800 shadow-sm" : "text-gray-600"}`}
          >
            <Icone className="h-3.5 w-3.5" aria-hidden="true" /> {texto}
          </button>
        ))}
      </div>

      {aviso && (
        <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          {aviso}
        </p>
      )}
      {erro !== null && (
        <div className="mb-4">
          <ApiErrorAlert erro={erro} onRetry={carregar} onClose={() => setErro(null)} />
        </div>
      )}

      {aba === "linha" ? (
        <LinhaDoTempo equipeId={equipeId} versao={versao} marcoTitulo={tituloMarco} />
      ) : (
        <div className="space-y-4">
          {podeEscrever && <FormFeedback equipeId={equipeId} marcos={marcos} onSalvo={(f) => salvo(f, false)} />}

          {lista === null ? (
            <div className="h-24 animate-pulse rounded-xl bg-gray-100" aria-busy="true" aria-label="Carregando feedbacks" />
          ) : exibidos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-500">
              {podeEscrever ? "Você ainda não registrou feedbacks para esta equipe." : "O mentor ainda não registrou feedbacks."}
            </p>
          ) : (
            <ul className="space-y-3">
              {exibidos.map(({ atual: f, anteriores }) => {
                const marco = tituloMarco(f.marco_id);
                const meu = podeEscrever && !!nomeUsuario && f.autor_nome === nomeUsuario;
                return (
                  <li key={f.id} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <BadgeStatus status={f.status_acompanhamento} />
                      {marco && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">{marco}</span>}
                      {anteriores.length > 0 && (
                        <span className="text-[11px] font-semibold text-amber-800">Corrigido</span>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-800">{f.texto}</p>
                    <p className="mt-2 text-xs text-gray-500">
                      {f.autor_nome ?? "Mentor"} · {formatarPrazo(f.criado_em)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {anteriores.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={abertoOriginal === f.id}
                          onClick={() => setAbertoOriginal((v) => (v === f.id ? null : f.id))}
                          className="text-xs font-semibold text-gray-600 hover:underline cursor-pointer"
                        >
                          {abertoOriginal === f.id ? "Ocultar versão anterior" : `Ver versão anterior${anteriores.length > 1 ? `s (${anteriores.length})` : ""}`}
                        </button>
                      )}
                      {meu && corrigindoId !== f.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setCorrigindoId(f.id);
                            setAviso(null);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" /> Corrigir
                        </button>
                      )}
                    </div>
                    {abertoOriginal === f.id && (
                      <ul className="mt-2 space-y-2 border-l-2 border-gray-200 pl-3">
                        {anteriores.map((a) => (
                          <li key={a.id} className="text-xs text-gray-500">
                            <BadgeStatus status={a.status_acompanhamento} /> · {formatarPrazo(a.criado_em)}
                            <p className="mt-1 whitespace-pre-line text-gray-600 line-through decoration-gray-300">{a.texto}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {corrigindoId === f.id && (
                      <FormFeedback
                        equipeId={equipeId}
                        marcos={marcos}
                        corrigindo={f}
                        onCancelar={() => setCorrigindoId(null)}
                        onSalvo={(novo) => salvo(novo, true)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}