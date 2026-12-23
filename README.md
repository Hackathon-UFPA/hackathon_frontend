# 🌿 Hackathon IA Amazônia 2027 — Front-end
==================

Interface da plataforma multi-organização de hackathons do **Hackathon IA Amazônia 2027**, construída com **Next.js 16**. Organizações conduzem as próprias edições e participantes se inscrevem, formam equipes, enviam propostas e acompanham avaliação, mentoria, resultado e premiação. O front consome a API REST do backend FastAPI (`hackathon_backend`) e está publicado em https://hackathon-ufpa.duckdns.org.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **React 19** e **Tailwind CSS v4**
- **Cloudinary** para o upload do comprovante de vínculo
- **ESLint** e `tsc` nas verificações

## Documentação

A documentação da plataforma fica no repositório do backend, em `docs/`:

- [Contratos da API](https://github.com/Hackathon-UFPA/hackathon_backend/blob/main/docs/api-contratos.md)
- [Autenticação e permissões](https://github.com/Hackathon-UFPA/hackathon_backend/blob/main/docs/autenticacao.md)
- [Fases do edital](https://github.com/Hackathon-UFPA/hackathon_backend/blob/main/docs/fases-do-edital.md)
- [Matriz de requisitos](https://github.com/Hackathon-UFPA/hackathon_backend/blob/main/docs/matriz-de-requisitos.md)

## Situação atual

Todas as áreas estão integradas à API:

| Área | Situação |
|------|----------|
| Vitrine pública das edições | Concluído |
| Cadastro, login e conta do participante | Concluído |
| Equipes, inscrição e comprovantes | Concluído |
| Propostas e avaliação científica | Concluído |
| Mentoria, marcos, entregas e chat | Concluído |
| Avaliação técnica, resultado final e premiação | Concluído |
| Gestão da edição: fases, lembretes, comunicados e indicadores | Concluído |
| Administração: organização, usuários, exportações e auditoria | Concluído |

## Requisitos

- Node.js compatível com Next.js 16
- Backend da plataforma acessível a partir do servidor do front

## Instalação

```bash
git clone https://github.com/Hackathon-UFPA/hackathon_frontend.git
cd hackathon_frontend
npm install
npm run build
npm run start
```

Antes do build, defina as variáveis de ambiente no servidor, conforme a seção **Uso**. Arquivos de ambiente nunca são commitados.

## Uso

A plataforma está publicada em https://hackathon-ufpa.duckdns.org. As chamadas à API passam pelo proxy `/api-backend`, definido em `next.config.ts`, que repassa para o endereço configurado em `BACKEND_URL`.

Variáveis de ambiente do servidor:

```env
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=
BACKEND_URL=
```

- `BACKEND_URL` é o endereço do backend acessível a partir do servidor do front.
- O comprovante de vínculo é enviado ao Cloudinary (PDF, PNG ou JPG) e o backend recebe apenas o link do arquivo.
- As variáveis `NEXT_PUBLIC_*` precisam estar definidas **antes** do `npm run build`, pois são embutidas no JavaScript gerado. `BACKEND_URL` é lida na execução: alterá-la exige apenas reiniciar o processo.

### Comandos principais

| Comando | O que faz |
|---------|-----------|
| `npm run build` | Gera o build de produção |
| `npm run start` | Serve o build de produção |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Checagem de tipos |

## Estrutura do projeto

```
.
├── app/          # Rotas e telas (público, participante, admin, mentor, avaliador)
├── components/   # Componentes compartilhados
├── lib/          # Cliente da API, sessão, navegação e validações
├── next.config.ts
└── package.json
```

O menu de cada perfil é definido em `lib/navegacao.ts`. A sessão e as chamadas à API ficam em `lib/api.ts`, com um módulo `lib/api-<area>.ts` por área da plataforma.

## CI/CD

O deploy é feito a partir do build de produção:

```bash
npm install
npm run build
npm run start
```

Defina as variáveis de ambiente no servidor antes do build, conforme a seção **Uso**.

## Fluxo de contribuição

1. Crie uma branch a partir da `main` atualizada.
2. Faça commits pequenos, com prefixo e mensagem em português: `feat:`, `fix:`, `docs:`, `refactor:`.
3. Rode `npx tsc --noEmit`, `npm run lint` e `npm run build` antes de abrir o PR.
4. Abra o Pull Request para a `main` com título `tipo(escopo): descrição` e a descrição em **O que muda** e **Como testar**.

## Equipe

Squad de Front-end do Hackathon UFPA: Samuel Augusto, Wendreo Tauan e Ismael Quintanilho.