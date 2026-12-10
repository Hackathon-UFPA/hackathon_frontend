"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import AppShell from "@/components/layout/AppShell";
import { auth, type PapelUsuario } from "@/lib/api";
import { NAVEGACAO } from "@/lib/navegacao";
import { useSession } from "@/lib/useSession";

/**
 * Guarda de rota única das áreas logadas (SES-02). O `useSession` decide: sem sessão vai
 * para o login (e volta para cá depois), perfil fora de `papeis` vai para a tela dele.
 * Enquanto confere, não desenha nada, para não piscar conteúdo de outro perfil.
 */
export default function AreaAutenticada({
  papeis,
  titulo,
  children,
}: {
  /** Perfis que podem ver a área. DEV sempre passa. Sem lista: qualquer conta logada. */
  papeis?: PapelUsuario[];
  titulo: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { user, pronto } = useSession(papeis);

  if (!pronto || !user) return null;

  const sair = async () => {
    await auth.logout();
    router.replace("/");
  };

  return (
    <AppShell
      titulo={titulo}
      navegacao={NAVEGACAO}
      papel={user.papel}
      nomeOrganizacao="IA Hackathon Amazônia"
      tipoOrganizacao={null}
      nomeUsuario={user.nome ?? ""}
      emailUsuario={user.email}
      pendentes={null}
      onSair={sair}
    >
      {children}
    </AppShell>
  );
}
