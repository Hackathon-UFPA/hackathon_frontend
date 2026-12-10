"use client";

import AreaAutenticada from "@/components/layout/AreaAutenticada";

export default function EquipeLayout({ children }: { children: React.ReactNode }) {
  return (
    <AreaAutenticada titulo="Área do Participante" papeis={["PARTICIPANTE"]}>
      {children}
    </AreaAutenticada>
  );
}
