"use client";

import AreaAutenticada from "@/components/layout/AreaAutenticada";

export default function MentorLayout({ children }: { children: React.ReactNode }) {
  return (
    <AreaAutenticada titulo="Minhas equipes" papeis={["MENTOR"]}>
      {children}
    </AreaAutenticada>
  );
}
