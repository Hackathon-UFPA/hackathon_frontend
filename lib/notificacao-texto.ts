// lib/notificacao-texto.ts — Texto das notificações para exibir ao usuário.
//
// O backend escreve nas mensagens uma frase final com a rota da API, por exemplo
// "Consulte o parecer em GET /equipes/{id}/resultado." ou
// "Consulte o calendário em GET /admin/hackathons/{id}/mentoria/marcos.".
// Essa frase serve para quem integra a API, não para o usuário: a central já mostra
// o botão que abre a tela certa. Aqui removemos só as frases que citam uma rota.

const ROTA_DA_API = /\b(GET|POST|PUT|PATCH|DELETE)\s+\/\S*/;

/** Mensagem da notificação sem as frases que citam uma rota da API. */
export function textoDaNotificacao(mensagem: string | null | undefined): string {
  if (!mensagem) return "";
  // Quebra em frases preservando o texto original (pontuação e espaços incluídos).
  const frases = mensagem.match(/[^.!?]*(?:[.!?]+|$)/g) ?? [mensagem];
  const limpo = frases
    .filter((frase) => !ROTA_DA_API.test(frase))
    .join("")
    .trim();
  return limpo || mensagem.trim();
}
