"use client";

import AreaAutenticada from "@/components/layout/AreaAutenticada";

export default function ComiteTecnicoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AreaAutenticada titulo="Projetos finais" papeis={["COMITE_TECNICO"]}>
      {children}
    </AreaAutenticada>
  );
}
