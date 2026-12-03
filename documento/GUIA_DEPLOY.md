# Guia de deploy

O backend usa Render, a interface usa Vercel e as fotos usam o PostgreSQL existente do Render. O `render.yaml` define apenas um serviço web. Para um backend existente, aplique as configurações no Dashboard correspondente ao serviço. A entrega usa a branch `main` e requer que a equipe disponibilize a revisão aprovada no repositório conectado antes de iniciar o deploy.

A revisão de divulgação pública adiciona a migration `20261203180000_publication_visibility` e variáveis para a fila de revisão e o provedor alternativo. Consulte as [etapas de reimplantação e verificação](ACOMPANHAMENTO_DIVULGACAO_MAPA.md#reconexão-e-reimplantação).

## 1. Backend no Render

| Parâmetro | Valor |
|---|---|
| Branch e diretório raiz | `main` e `backend` |
| Runtime | Node 24, conforme `engines.node` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command padrão | `npm start` |
| Health Check Path | `/health` |
| Auto-Deploy | Desativado até concluir a revisão e autorizar a publicação |

O build gera o Prisma Client e compila TypeScript. Mantenha a instalação de dependências opcionais para o Sharp carregar o binário Linux. O start usa `dist/server.js` e a porta fornecida pelo Render. `/health` verifica o processo HTTP e não depende do banco nem de serviços de mapas. [Render — Deploys](https://render.com/docs/deploys) · [Render — Health checks](https://render.com/docs/health-checks)

| Variável | Configuração |
|---|---|
| `NODE_ENV` | `production`. |
| `DATABASE_URL` | Use a URL interna do PostgreSQL existente quando o backend estiver na mesma região. Configure pelo painel. |
| `JWT_SECRET` | Segredo aleatório e exclusivo de pelo menos 32 bytes. Configure pelo painel. |
| `FRONTEND_ORIGINS` | Origem HTTPS exata do projeto Vercel, incluindo domínio próprio se aplicável. Separe múltiplas origens por vírgulas. Sem barra final. |
| `TRUST_PROXY_HOPS` | `1` no modelo Render para confiar no proxy imediatamente anterior. Valide no serviço que dois clientes de redes distintas têm contagens distintas e que o valor enviado pelo cliente em `X-Forwarded-For` não muda sua cota. Ajuste o número conforme a topologia confirmada. No ambiente direto local use `0`. |
| `DEMO_FEED_ENABLED` | `false` para validar os registros privados do proprietário. `true` ativa a vitrine de exemplos sintéticos. |
| Provedores de mapa | Variáveis opcionais em `backend/.env.example`. Configure identificação e contato do Nominatim para o serviço implantado. Configure `OVERPASS_FALLBACK_URL` apenas para um provedor autorizado e verificado. |

Use a conexão interna do PostgreSQL dentro do Render e a conexão externa autorizada somente quando a etapa de migração ocorrer fora dele. [Render — Conexões PostgreSQL](https://render.com/docs/postgresql-creating-connecting) · [Express — Proxies reversos](https://expressjs.com/en/guide/behind-proxies.html)

## 2. Migrations na janela autorizada

1. Confirme a disponibilidade e os limites do PostgreSQL existente, a estratégia de backup e a revisão implantável. Use um runner com conectividade autorizada e injete `DATABASE_URL` pelo mecanismo de segredos. A partir de `backend/`, instale com `npm ci --include=dev` e execute `npm run db:status`. Uma lista de migrations pendentes pode produzir saída não zero. Investigue histórico divergente ou migrations com falha antes de continuar.
2. Revise as migrations pendentes, incluindo `20261203120000_publication_photos_status`. Essa migration adiciona status e tabela de fotos e preserva os registros existentes. Para aplicar o histórico aprovado, execute **uma** das opções:
   - **Plano com pre-deploy:** configure `npm run db:deploy` como Pre-Deploy Command. Mantenha `npm start` como Start Command.
   - **Plano gratuito com runner autorizado:** execute `npm run db:deploy` no runner e dispare o deploy com `npm start`.
   - **Plano gratuito sem runner para executar o comando de aplicação:** após a revisão do histórico e do backup, use provisoriamente `npm run start:migrate` como Start Command em um deploy manual de instância única. O HTTP só inicia se `prisma migrate deploy` tiver sucesso. Confirme os logs e volte para `npm start` após validar. Essa opção evita depender do pre-deploy pago e demanda atenção ao tempo de inicialização.
3. Confirme que o deploy passou no health check. Se a migration falhar, interrompa a publicação da nova versão e reveja o histórico e o erro antes de repetir. Evite `migrate dev`, `db push` e `migrate reset` no banco existente. O rollback da aplicação não reverte migrations.

`npm run db:deploy` executa `prisma migrate deploy` com o CLI do lockfile. O Prisma aplica migrations pendentes com lock consultivo. A validação da geração do cliente é separada. Planos gratuitos podem suspender a aplicação por inatividade e impor prazo de expiração e cota ao PostgreSQL. As imagens persistem em `BYTEA` dentro da cota e do backup do banco. [Prisma 6 — Desenvolvimento e produção](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production) · [Render — Limites gratuitos](https://render.com/docs/free)

## 3. Frontend na Vercel

1. Selecione o repositório aprovado e configure a raiz `frontend`, preset Vite e Node.js 24.x. O `frontend/vercel.json` define `npm ci --include=dev`, `npm run build`, saída `dist` e a reescrita de rotas internas para `index.html`.
2. Configure `VITE_API_URL` com a origem HTTPS do backend Render. Aplique a variável no ambiente de produção e faça novo build quando ela mudar. Configure a origem Vercel correspondente no `FRONTEND_ORIGINS` do backend. Para previews, use origem explícita autorizada quando necessário.
3. No domínio implantado, abra ou recarregue `/login` e uma rota de detalhe para verificar a reescrita. `VITE_API_URL` é pública. Armazene URL do banco e chave JWT somente no backend.

[Vercel — Vite](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel — Reescrita de SPA](https://vercel.com/kb/guide/why-is-my-deployed-project-giving-404)

## 4. Aceite com dados sintéticos

1. Confira HTTP 200 em `GET /health` e preflight CORS no navegador a partir da origem Vercel.
2. Cadastre e autentique duas contas. Pela primeira, envie caso e foto sintéticos, confirme a foto no feed e no detalhe, altere o status e teste o filtro.
3. Pela segunda, confirme HTTP 404 no detalhe privado, na foto e na mudança de status. Sem token, confirme HTTP 401 nas rotas privadas. Verifique HTTP 429 na janela de teste do limitador.
4. Reinicie o backend e confira a persistência da foto e do status. Teste a busca municipal e trate eventual indisponibilidade do Overpass sem interpretar a falha como ausência de estabelecimentos.
