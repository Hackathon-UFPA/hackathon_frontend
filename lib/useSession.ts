"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { getToken, getUser, type PapelUsuario, type Usuario } from "./api";
import { EVENTO_SESSAO, rotaInicial, urlDeLogin } from "./sessao";

/**
 * Lê a sessão do navegador como uma "loja externa": token válido + usuário salvos no login.
 * O valor muda quando esta aba entra/sai (EVENTO_SESSAO) ou quando outra aba mexe no
 * localStorage (evento "storage"). `getToken()` já descarta token vencido.
 */
function assinar(avisar: () => void) {
  window.addEventListener(EVENTO_SESSAO, avisar);
  window.addEventListener("storage", avisar);
  window.addEventListener("focus", avisar);
  return () => {
    window.removeEventListener(EVENTO_SESSAO, avisar);
    window.removeEventListener("storage", avisar);
    window.removeEventListener("focus", avisar);
  };
}

/** Texto estável enquanto nada muda (o useSyncExternalStore compara por igualdade). */
function lerSessao(): string {
  const token = getToken();
  const user = getUser();
  return token && user ? JSON.stringify(user) : "";
}

const semAssinatura = () => () => {};

export type EstadoSessao = {
  /** Usuário autorizado a ver a página; null enquanto confere ou ao redirecionar. */
  user: Usuario | null;
  /** true só quando há sessão válida e o perfil está entre os `papeis` pedidos. */
  pronto: boolean;
};

/**
 * Guarda de rota no cliente (SES-01).
 * - Sem sessão válida: vai para `/login?next=<página atual>`; se a sessão existia e venceu,
 *   o login explica o motivo.
 * - Com `papeis`: perfil fora da lista vai para a tela inicial dele. DEV sempre passa.
 * - Sem `papeis`: basta estar logado.
 * Esconder a tela é só conforto: a API recusa com 403 o que o perfil não pode fazer.
 */
export function useSession(papeis?: PapelUsuario[]): EstadoSessao {
  const router = useRouter();
  // No servidor e na hidratação não há localStorage: só decide depois de montar no navegador.
  const montado = useSyncExternalStore(semAssinatura, () => true, () => false);
  const bruto = useSyncExternalStore(assinar, lerSessao, () => "");
  const user = useMemo<Usuario | null>(() => (bruto ? (JSON.parse(bruto) as Usuario) : null), [bruto]);
  const chavePapeis = papeis?.join(",") ?? "";
  const permitido =
    !!user && (!chavePapeis || user.papel === "DEV" || chavePapeis.split(",").includes(user.papel));

  // Lembra se esta tela já teve sessão: se ela some, foi vencimento ou saída em outra aba.
  const jaTeveSessao = useRef(false);
  useEffect(() => {
    if (user) jaTeveSessao.current = true;
  }, [user]);

  useEffect(() => {
    if (!montado) return;
    if (!user) {
      router.replace(urlDeLogin(jaTeveSessao.current ? "sessao" : "entrar"));
    } else if (!permitido) {
      router.replace(rotaInicial(user.papel));
    }
  }, [montado, user, permitido, router]);

  return montado && permitido ? { user, pronto: true } : { user: null, pronto: false };
}
