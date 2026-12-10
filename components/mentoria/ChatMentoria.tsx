"use client";

// Chat privado equipe–mentor (BE-S6-05).
// As mensagens são organizadas visualmente pelos marcos da edição.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { MessageCircle, Send } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { formatarDataBrasilia } from "@/lib/api";
import {
  chatMentoria,
  erroTextoMensagem,
  LIMITE_TEXTO_MENSAGEM,
  type MarcoChat,
  type MensagemChat,
} from "@/lib/api-chat-mentoria";

const INTERVALO_POLLING_MS = 20_000;
const LIMITE_POR_PAGINA = 50;

const CORES_AVATAR = [
  "bg-emerald-100 text-emerald-800",
  "bg-sky-100 text-sky-800",
  "bg-amber-100 text-amber-800",
  "bg-violet-100 text-violet-800",
  "bg-rose-100 text-rose-800",
];

function iniciais(nome: string | null) {
  if (!nome) return "?";
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function corDoNome(nome: string | null) {
  const base = nome ?? "";
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += base.charCodeAt(i);
  return CORES_AVATAR[soma % CORES_AVATAR.length];
}

function AvatarChat({ nome }: { nome: string | null }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${corDoNome(nome)}`}
    >
      {iniciais(nome)}
    </span>
  );
}

function extrairMensagens(resposta: unknown): MensagemChat[] {
  if (Array.isArray(resposta)) return resposta as MensagemChat[];

  if (resposta && typeof resposta === "object") {
    const dados = resposta as Record<string, unknown>;

    if (Array.isArray(dados.mensagens)) {
      return dados.mensagens as MensagemChat[];
    }
    if (Array.isArray(dados.results)) {
      return dados.results as MensagemChat[];
    }
    if (Array.isArray(dados.data)) {
      return dados.data as MensagemChat[];
    }
  }

  return [];
}

function agruparPorMarco(
  mensagens: MensagemChat[],
  marcos: MarcoChat[]
): { titulo: string; mensagens: MensagemChat[] }[] {
  if (!marcos.length) {
    return [{ titulo: "Conversa", mensagens }];
  }

  const ordenados = [...marcos].sort(
    (a, b) =>
      new Date(a.data_limite).getTime() -
      new Date(b.data_limite).getTime()
  );

  const grupos = ordenados.map((marco) => ({
    titulo: marco.titulo,
    limite: new Date(marco.data_limite).getTime(),
    mensagens: [] as MensagemChat[],
  }));

  const restantes: MensagemChat[] = [];

  for (const mensagem of mensagens) {
    const data = new Date(mensagem.criado_em).getTime();
    const grupo = grupos.find((g) => data <= g.limite);

    if (grupo) {
      grupo.mensagens.push(mensagem);
    } else {
      restantes.push(mensagem);
    }
  }

  const resultado = grupos
    .filter((g) => g.mensagens.length > 0)
    .map((g) => ({ titulo: g.titulo, mensagens: g.mensagens }));

  if (restantes.length) {
    resultado.push({
      titulo: "Depois do último marco",
      mensagens: restantes,
    });
  }

  return resultado;
}

function BalaoMensagem({ m }: { m: MensagemChat }) {
  const papel = (m as { autor_papel?: string }).autor_papel;
  const ehMentor = papel === "MENTOR";

  return (
    <div
      className={`flex items-end gap-2 ${
        m.minha ? "flex-row-reverse" : "flex-row"
      }`}
    >
      {!m.minha && <AvatarChat nome={m.autor_nome} />}

      <div
        className={`max-w-[80%] rounded-2xl border p-3 shadow-sm ${
          m.minha
            ? "rounded-br-md border-emerald-200 bg-emerald-50"
            : "rounded-bl-md border-gray-200 bg-white"
        }`}
      >
        <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-gray-800">
          {m.autor_nome ?? "Participante"}
          {ehMentor && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              Mentor
            </span>
          )}
        </p>

        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-700">
          {m.conteudo}
        </p>

        <p className="mt-1 text-[11px] text-gray-500">
          {formatarDataBrasilia(m.criado_em)}
        </p>
      </div>
    </div>
  );
}

export function ChatMentoria({
  equipeId,
  hackathonId,
  tituloEquipe,
}: {
  equipeId: string;
  hackathonId?: string;
  tituloEquipe?: string | null;
}) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
  const [marcos, setMarcos] = useState<MarcoChat[]>([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [carregandoAnteriores, setCarregandoAnteriores] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [naoLidas, setNaoLidas] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const ultimoSeqRef = useRef<number | null>(null);
  const fimRef = useRef<HTMLDivElement | null>(null);

  const carregarInicial = useCallback(async () => {
    setCarregando(true);
    setErro(null);

    try {
      const resposta = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
      });

      const lista = extrairMensagens(resposta);

      setMensagens(lista);
      ultimoSeqRef.current = lista.at(-1)?.seq ?? null;

      const naoLidas = await chatMentoria.naoLidas(equipeId);
      setNaoLidas(naoLidas?.nao_lidas ?? 0);

      if (hackathonId) {
        try {
          const listaMarcos = await chatMentoria.marcos(hackathonId);
          setMarcos(Array.isArray(listaMarcos) ? listaMarcos : []);
        } catch {
          setMarcos([]);
        }
      }
    } catch (e) {
      setErro(e);
    } finally {
      setCarregando(false);
    }
  }, [equipeId, hackathonId]);

  const carregarNovas = useCallback(async () => {
    if (ultimoSeqRef.current === null) return;
    if (document.visibilityState === "hidden") return;

    try {
      const resposta = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
        depoisde: ultimoSeqRef.current,
      });

      const lista = extrairMensagens(resposta);

      if (!lista.length) return;

      setMensagens((atual) => {
        const seqs = new Set(atual.map((m) => m.seq));
        const novas = lista.filter((m) => !seqs.has(m.seq));
        return [...atual, ...novas];
      });

      ultimoSeqRef.current = lista.at(-1)?.seq ?? ultimoSeqRef.current;

      const naoLidas = await chatMentoria.naoLidas(equipeId);
      setNaoLidas(naoLidas?.nao_lidas ?? 0);
    } catch {
      // Falha silenciosa no polling.
    }
  }, [equipeId]);

  useEffect(() => {
    carregarInicial();
  }, [carregarInicial]);

  useEffect(() => {
    const intervalo = window.setInterval(carregarNovas, INTERVALO_POLLING_MS);
    const aoFocar = () => carregarNovas();

    window.addEventListener("focus", aoFocar);

    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener("focus", aoFocar);
    };
  }, [carregarNovas]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens.length]);

  const carregarAnteriores = async () => {
    const primeira = mensagens[0];
    if (!primeira || carregandoAnteriores) return;

    setCarregandoAnteriores(true);

    try {
      const resposta = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
        antesde: primeira.seq,
      });

      const lista = extrairMensagens(resposta);

      setMensagens((atual) => {
        const seqs = new Set(atual.map((m) => m.seq));
        const anteriores = lista.filter((m) => !seqs.has(m.seq));
        return [...anteriores, ...atual];
      });
    } catch (e) {
      setErro(e);
    } finally {
      setCarregandoAnteriores(false);
    }
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();

    const problema = erroTextoMensagem(texto);
    if (problema || enviando) {
      if (problema) setAviso(problema);
      return;
    }

    setEnviando(true);
    setErro(null);
    setAviso(null);

    try {
      const mensagem = await chatMentoria.enviar(equipeId, texto);

      setMensagens((atual) => {
        if (atual.some((m) => m.seq === mensagem.seq)) return atual;
        return [...atual, mensagem];
      });

      ultimoSeqRef.current = mensagem.seq;
      setTexto("");

      await chatMentoria.marcarLido(equipeId, mensagem.seq);
      setNaoLidas(0);
    } catch (e) {
      setErro(e);
    } finally {
      setEnviando(false);
    }
  };

  const marcarComoLidas = async () => {
    try {
      const ultima = mensagens.at(-1);
      await chatMentoria.marcarLido(equipeId, ultima?.seq);
      setNaoLidas(0);
    } catch (e) {
      setErro(e);
    }
  };

  const problema = erroTextoMensagem(texto);
  const grupos = agruparPorMarco(mensagens, marcos);

  return (
    <section
      aria-labelledby={`chat-titulo-${equipeId}`}
      className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id={`chat-titulo-${equipeId}`}
            className="flex items-center gap-2 text-lg font-extrabold text-gray-900"
          >
            <MessageCircle className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            Chat da mentoria
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Comunicação privada entre a equipe
            {tituloEquipe ? ` ${tituloEquipe}` : ""} e o mentor.
          </p>
        </div>

        {naoLidas > 0 && (
          <button
            type="button"
            onClick={marcarComoLidas}
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            Marcar {naoLidas} como lida{naoLidas > 1 ? "s" : ""}
          </button>
        )}
      </div>

      {aviso && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          {aviso}
        </p>
      )}

      {erro !== null && (
        <div className="mb-4">
          <ApiErrorAlert
            erro={erro}
            onRetry={carregarInicial}
            onClose={() => setErro(null)}
          />
        </div>
      )}

      <div className="flex h-96 flex-col gap-3 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-4">
        {carregando ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-14 w-3/5 animate-pulse rounded-2xl bg-gray-200 ${
                  i === 1 ? "ml-auto" : ""
                }`}
              />
            ))}
          </div>
        ) : mensagens.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageCircle
              className="h-10 w-10 text-emerald-300"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-gray-700">
              Nenhuma mensagem ainda
            </p>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              Comece a conversa com o mentor. As mensagens aparecem aqui
              separadas por marco.
            </p>
          </div>
        ) : (
          <>
            {mensagens.length >= LIMITE_POR_PAGINA && (
              <button
                type="button"
                onClick={carregarAnteriores}
                disabled={carregandoAnteriores}
                className="self-center rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-emerald-300"
              >
                {carregandoAnteriores
                  ? "Carregando..."
                  : "Carregar mensagens anteriores"}
              </button>
            )}

            {grupos.map((grupo) => (
              <div key={grupo.titulo} className="space-y-3">
                <div className="flex items-center gap-2 py-1">
                  <span className="h-px flex-1 bg-gray-200" />
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                    {grupo.titulo}
                  </span>
                  <span className="h-px flex-1 bg-gray-200" />
                </div>

                {grupo.mensagens.map((m) => (
                  <BalaoMensagem key={m.seq} m={m} />
                ))}
              </div>
            ))}

            <div ref={fimRef} />
          </>
        )}
      </div>

      <form onSubmit={enviar} className="mt-4 space-y-2">
        <textarea
          rows={3}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAviso(null);
          }}
          maxLength={LIMITE_TEXTO_MENSAGEM + 100}
          placeholder="Escreva uma mensagem para a equipe ou para o mentor..."
          className="w-full rounded-xl border border-gray-300 bg-gray-50 p-3 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none"
        />

        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-gray-500">
            {texto.trim().length} / {LIMITE_TEXTO_MENSAGEM} caracteres
          </p>

          <button
            type="submit"
            disabled={enviando || !texto.trim() || !!problema}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {enviando ? "Enviando..." : "Enviar"}
          </button>
        </div>
      </form>
    </section>
  );
}