"use client";

// Chat privado equipe–mentor (BE-S6-05).
// - Equipe e mentor veem apenas a conversa da própria equipe.
// - O autor é definido pelo JWT; mensagens são imutáveis.
// - O envio usa Idempotency-Key para evitar duplicação após falha de rede.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { MessageCircle, Send } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { ApiError, formatarDataBrasilia } from "@/lib/api";
import {
  chatMentoria,
  erroTextoMensagem,
  LIMITE_TEXTO_MENSAGEM,
  novaChaveMensagem,
  type MensagemChat,
} from "@/lib/api-chat-mentoria";

const INTERVALO_POLLING_MS = 20_000;
const LIMITE_POR_PAGINA = 50;

export function ChatMentoria({
  equipeId,
  tituloEquipe,
}: {
  equipeId: string;
  tituloEquipe?: string | null;
}) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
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
      const pagina = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
      });

      setMensagens(pagina.mensagens);
      ultimoSeqRef.current =
        pagina.ultimo_seq ?? pagina.mensagens.at(-1)?.seq ?? null;

      const naoLidas = await chatMentoria.naoLidas(equipeId);
      setNaoLidas(naoLidas.nao_lidas);
    } catch (e) {
      setErro(e);
    } finally {
      setCarregando(false);
    }
  }, [equipeId]);

  const carregarNovas = useCallback(async () => {
    if (ultimoSeqRef.current === null) return;

    try {
      const pagina = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
        depoisde: ultimoSeqRef.current,
      });

      if (!pagina.mensagens.length) return;

      setMensagens((atual) => {
        const ids = new Set(atual.map((m) => m.id));
        const novas = pagina.mensagens.filter((m) => !ids.has(m.id));
        return [...atual, ...novas];
      });

      ultimoSeqRef.current =
        pagina.ultimo_seq ?? pagina.mensagens.at(-1)?.seq ?? ultimoSeqRef.current;

      const naoLidas = await chatMentoria.naoLidas(equipeId);
      setNaoLidas(naoLidas.nao_lidas);
    } catch {
      // Falha silenciosa no polling; a próxima consulta tenta novamente.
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
      const pagina = await chatMentoria.listar(equipeId, {
        limite: LIMITE_POR_PAGINA,
        antesde: primeira.seq,
      });

      setMensagens((atual) => [...pagina.mensagens, ...atual]);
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
      const mensagem = await chatMentoria.enviar(
        equipeId,
        texto,
        novaChaveMensagem()
      );

      setMensagens((atual) => {
        if (atual.some((m) => m.id === mensagem.id)) return atual;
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
          <p className="text-sm text-emerald-700">Carregando conversa...</p>
        ) : mensagens.length === 0 ? (
          <p className="text-sm text-gray-500">
            Nenhuma mensagem ainda. Envie a primeira para começar a conversa.
          </p>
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

            {mensagens.map((m) => (
              <div
                key={m.id}
                className="max-w-[85%] rounded-2xl border border-gray-200 bg-white p-3 shadow-sm"
              >
                <p className="text-xs font-semibold text-gray-800">
                  {m.autor_nome ?? "Participante"}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-gray-700">
                  {m.texto}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  {formatarDataBrasilia(m.criado_em)}
                </p>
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