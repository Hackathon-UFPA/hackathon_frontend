"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GestaoComiteTecnico } from "@/components/avaliacao-tecnica/GestaoComiteTecnico";
import { useSession } from "@/lib/useSession";

/** Organizador (e DEV): designação dos projetos finais ao Comitê Técnico (BE-S6-09). */
function Conteudo() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();

  if (!pronto || !user) return null;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="mb-3 inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>
      <GestaoComiteTecnico hackathonInicial={searchParams.get("hackathon_id")} />
    </main>
  );
}

export default function AdminAvaliacaoTecnicaPage() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}