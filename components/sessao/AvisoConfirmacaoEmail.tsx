"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { MailCheck, X } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { getToken, getUser, perfil } from "@/lib/api";
import { EVENTO_SESSAO } from "@/lib/sessao";

const CHAVE_RECEM_CADASTRADO = "hk_aviso_confirmacao";
const CHAVE_FECHADO = "hk_aviso_confirmacao_fechado";

/** O cadastro chama depois de criar a conta: o aviso explica que o link já foi enviado. */
export function marcarAvisoConfirmacaoEmail(email: string) {
  try {
    sessionStorage.setItem(CHAVE_RECEM_CADASTRADO, email.toLowerCase());
    sessionStorage.removeItem(CHAVE_FECHADO);
  } catch {
    /* armazenamento indisponível: o aviso aparece no formato geral */
  }
}

function ler(chave: string): string | null {
  try {
    return sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO_SESSAO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO_SESSAO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/** "id|email|confirmado|recém-cadastrado|fechado", estável enquanto nada muda. */
function lerEstado(): string {
  const u = getToken() ? getUser() : null;
  if (!u) return "";
  const recem = ler(CHAVE_RECEM_CADASTRADO) === u.email.toLowerCase();
  const fechado = ler(CHAVE_FECHADO) === u.id;
  return [u.id, u.email, u.email_confirmado_em ? "1" : "0", recem ? "1" : "0", fechado ? "1" : "0"].join("|");
}

/**
 * CON-01a: lembra a pessoa de confirmar o e-mail enquanto ele não estiver confirmado.
 * Logo depois do cadastro o texto diz que o link já foi enviado; nas outras vezes oferece
 * um novo link. A confirmação não bloqueia o acesso (RF01), por isso o aviso pode ser fechado.
 */
export default function AvisoConfirmacaoEmail() {
  const estado = useSyncExternalStore(assinar, lerEstado, () => "");
  // O perfil já mostra a situação do e-mail com o botão de reenvio.
  const naPaginaDoPerfil = usePathname() === "/perfil";
  const [fechadoAgora, setFechadoAgora] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resposta, setResposta] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [conferindo, setConferindo] = useState(false);

  if (!estado || naPaginaDoPerfil) return null;
  const [id, email, confirmado, recem, fechado] = estado.split("|");
  if (confirmado === "1" || fechado === "1" || fechadoAgora) return null;

  const fechar = () => {
    try {
      sessionStorage.setItem(CHAVE_FECHADO, id);
    } catch {
      /* fecha só nesta tela */
    }
    setFechadoAgora(true);
  };

  const reenviar = async () => {
    setEnviando(true);
    setErro(null);
    setResposta(null);
    try {
      const r = await perfil.reenviarConfirmacao();
      setResposta(r.detail || `Enviamos um novo link para ${email}.`);
    } catch (e) {
      setErro(e);
    } finally {
      setEnviando(false);
    }
  };

  // Confirmou em outro aparelho: busca o perfil, que atualiza a sessão e some com o aviso.
  const jaConfirmei = async () => {
    setConferindo(true);
    setErro(null);
    try {
      const u = await perfil.obter();
      if (!u.email_confirmado_em) setResposta("O e-mail ainda aparece como não confirmado. Abra o link mais recente que enviamos.");
    } catch (e) {
      setErro(e);
    } finally {
      setConferindo(false);
    }
  };

  return (
    <section
      aria-labelledby="aviso-confirmacao-titulo"
      className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="aviso-confirmacao-titulo" className="text-sm font-bold text-gray-900">
            {recem === "1" ? "Confirme seu e-mail" : "Seu e-mail ainda não foi confirmado"}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-gray-700">
            {recem === "1" ? (
              <>
                Enviamos um link de confirmação para <strong className="font-semibold text-gray-900">{email}</strong>.
                Abra o e-mail e clique no link. Se não chegar em alguns minutos, confira a caixa de spam.
              </>
            ) : (
              <>
                Confirme <strong className="font-semibold text-gray-900">{email}</strong> para garantir que os avisos do
                hackathon cheguem até você. A confirmação não bloqueia o acesso.
              </>
            )}
          </p>
          {resposta && (
            <p role="status" className="mt-2 text-xs font-semibold text-amber-900">
              {resposta}
            </p>
          )}
          {erro !== null && (
            <div className="mt-3">
              <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reenviar}
              disabled={enviando}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-60 cursor-pointer"
            >
              {enviando ? "Enviando..." : recem === "1" ? "Enviar outro link" : "Enviar link de confirmação"}
            </button>
            <button
              type="button"
              onClick={jaConfirmei}
              disabled={conferindo}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
            >
              {conferindo ? "Conferindo..." : "Já confirmei"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={fechar}
          aria-label="Fechar aviso de confirmação de e-mail"
          className="rounded-md p-1 text-gray-500 hover:bg-amber-100 hover:text-gray-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
