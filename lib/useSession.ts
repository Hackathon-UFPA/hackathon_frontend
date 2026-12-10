"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken, getUser, type PapelUsuario, type Usuario } from "./api";

/** Página inicial de cada perfil (mesma regra do login). */
export function inicioDoPapel(papel: PapelUsuario): string {
  if (papel === "ORGANIZADOR" || papel === "COMITE_CIENTIFICO" || papel === "DEV") return "/admin";
  if (papel === "PARTICIPANTE") return "/equipe";
  if (papel === "MENTOR") return "/mentor";
  if (papel === "COMITE_TECNICO") return "/comite-tecnico";
  return "/";
}

export type Verificacao =
  | { tipo: "ok"; user: Usuario }
  | { tipo: "login" }
  | { tipo: "outro-perfil"; destino: string };

/**
 * Decide o acesso a partir do usuário salvo (null = sem sessão ou sessão expirada).
 * DEV entra em qualquer página. Sem `papeis`, basta estar logado.
 */
export function verificarAcesso(user: Usuario | null, papeis?: PapelUsuario[]): Verificacao {
  if (!user) return { tipo: "login" };
  if (!papeis?.length || user.papel === "DEV" || papeis.includes(user.papel)) return { tipo: "ok", user };
  return { tipo: "outro-perfil", destino: inicioDoPapel(user.papel) };
}

/** `/login?next=...` para voltar à mesma página depois de entrar. */
export function urlDeLogin(caminho: string, busca: string): string {
  const atual = `${caminho}${busca}`;
  return atual && atual !== "/" ? `/login?next=${encodeURIComponent(atual)}` : "/login";
}

/** Sessão válida no navegador: o token expirado é apagado por `getToken`. */
function usuarioDaSessao(): Usuario | null {
  return getToken() ? getUser() : null;
}

/**
 * Protege uma página no cliente.
 * - Sem sessão (ou sessão expirada): vai para /login e volta para a mesma página depois.
 * - Com `papeis`: perfis fora da lista (exceto DEV) vão para a página inicial do próprio perfil.
 * Enquanto redireciona, `pronto` fica false e a página não mostra nada.
 * Esconder telas é só conforto: a API recusa com 401/403 o que o perfil não pode fazer.
 */
export function useSession(papeis?: PapelUsuario[]) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<Usuario | null>(null);
  const [pronto, setPronto] = useState(false);
  // A lista vem como array literal (nova a cada render): comparar pelo conteúdo.
  const chavePapeis = (papeis ?? []).join(",");

  useEffect(() => {
    const lista = chavePapeis ? (chavePapeis.split(",") as PapelUsuario[]) : undefined;

    const conferir = () => {
      const v = verificarAcesso(usuarioDaSessao(), lista);
      if (v.tipo === "ok") {
        setUser(v.user);
        setPronto(true);
        return;
      }
      setPronto(false);
      setUser(null);
      router.replace(v.tipo === "login" ? urlDeLogin(window.location.pathname, window.location.search) : v.destino);
    };

    conferir();
    // Saiu ou entrou com outra conta em outra aba: confere de novo.
    window.addEventListener("storage", conferir);
    return () => window.removeEventListener("storage", conferir);
  }, [chavePapeis, pathname, router]);

  return { user, pronto };
}