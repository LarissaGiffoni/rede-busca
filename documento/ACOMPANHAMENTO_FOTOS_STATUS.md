# Acompanhamento de fotografias e status

## Fotografias privadas

O questionário aceita até três fotos e permite prévia, remoção, substituição e escolha da principal antes de publicar. O envio ocorre na criação da publicação. O detalhe autorizado mostra todas as fotos e as listagens do proprietário mostram a principal. A URL devolvida pela API é um caminho relativo protegido por JWT. Cada solicitação de imagem verifica a autoria no banco e retorna `Cache-Control: private, no-store`.

A API aceita JPEG, PNG e WebP estáticos, até 5 MiB (5.242.880 bytes) e 16 megapixels por foto. Ela confere extensão, MIME e assinatura binária, decodifica com Sharp, aplica a orientação e normaliza para WebP de até 1.600 px por lado. A recodificação descarta EXIF, XMP, ICC e conteúdo anexado ao arquivo original. O upload multipart tem limites de tamanho, quantidade de partes e quatro envios simultâneos por processo. Um erro em qualquer foto impede a criação do caso inteiro. Fotos exigem a declaração de responsabilidade e, para menores de 18 anos, o consentimento já exigido do responsável legal. A declaração não verifica automaticamente o vínculo de quem a fornece.

As imagens recodificadas ficam em uma tabela separada do PostgreSQL, com relacionamento à publicação. O salvamento usa uma única escrita aninhada do Prisma, sem arquivos temporários no Render, serviço adicional ou credenciais de armazenamento. O feed real mantém a autorização por proprietário. O modo demonstrativo continua exibindo apenas os casos fictícios existentes. O volume de imagens conta na cota e nos backups do banco. A publicação acadêmica deve usar casos e imagens sintéticos.

## Status das publicações

Todo registro novo ou preexistente inicia como **Em aberto** após a migration. O proprietário pode atualizar o status no detalhe ou em **Minhas publicações**. As duas listagens aceitam o filtro por status antes da paginação. Mudar o filtro ou salvar um status em **Minhas publicações** atualiza a lista a partir da primeira página.

| Status atual | Próximos status permitidos |
| --- | --- |
| Em aberto (`OPEN`) | Localizado ou Encerrado |
| Localizado (`LOCATED`) | Encerrado |
| Encerrado (`CLOSED`) | Nenhum |

Reenviar o status atual é idempotente. Uma transição inválida ou uma alteração concorrente recebe HTTP 409. A atualização no banco inclui o proprietário e o status anterior no predicado para impedir a sobrescrita de uma alteração concorrente.

## Arquivos alterados

- Banco e dependências do backend — `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261203120000_publication_photos_status/migration.sql`, `backend/package.json`, `backend/package-lock.json` e `backend/tsconfig.json`.
- API — `backend/src/server.ts` e, em `backend/src/modules/publications/`, `publications.controller.ts`, `publications.routes.ts`, `publications.schema.ts`, `publications.service.ts`, `publications.demo.ts` e `publications.photos.ts`.
- Interface — em `frontend/src/`, `App.css`, `pages/MissingPersonFormPage.tsx`, `pages/DashboardPage.tsx`, `pages/MyPublicationsPage.tsx`, `pages/PublicationDetailPage.tsx`, `components/questionnaire/PhotoPicker.tsx`, `components/publications/PublicationPhoto.tsx`, `components/publications/PublicationStatusBadge.tsx`, `components/publications/PublicationStatusControl.tsx`, `components/publications/PublicationStatusFilter.tsx` e `components/publications/publicationFormatters.ts`.
- Contratos e configuração — `frontend/src/services/api.ts`, `frontend/src/services/publications.service.ts`, `frontend/src/types/publication.ts`, `backend/openapi.yaml`, `backend/.env.example` e `frontend/.env.example`.
- Testes — `backend/src/modules/publications/publications.photos-status.test.ts`, `backend/src/modules/publications/publications.routes.test.ts` e `frontend/tests/publications.test.ts`.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| Backend, `npm test` | 39 passaram. A suíte HTTP usa loopback, mocks de Prisma e imagens sintéticas. |
| Backend, `npm run build`, `npm run typecheck` e Oxlint sobre `backend/src` | Aprovados. Prisma Client 6.19.3. |
| Frontend, `node --test tests/*.test.ts` | 5 passaram. |
| Frontend, `npm run lint`, `npm run build` e `npx --no-install tsc -b` | Aprovados. O lint mantém dois avisos preexistentes sobre Fast Refresh e uso de data durante renderização. |
| Chrome headless com Playwright e API simulada | Login, seleção, prévia, remoção, substituição, envio, foto no detalhe, mudança e filtro de status. Sem overflow horizontal nas telas verificadas em 320, 375, 768 e 1280 px. |
| OpenAPI e SQL | YAML e referências internas verificados. Diferença entre os dois datamodels Prisma comparada offline à migration, que acrescenta as restrições SQL de posição e tamanho. |
| PostgreSQL remoto e Render | Validação de integração pendente. A conexão externa estava indisponível e a migration não foi aplicada. |

O `npm audit` apontou quatro entradas de severidade alta na cadeia do Prisma CLI existente, incluindo `@prisma/config`, `deepmerge-ts` e `effect`. A versão 6.19.3 foi preservada conforme solicitado. Multer e Sharp não apareceram no relatório retornado.

## Deploy e validação final

1. Configure o backend no Render com Node 24, `NODE_ENV=production`, `DATABASE_URL` e `JWT_SECRET` com pelo menos 32 bytes. Injete os segredos pelo painel do ambiente. Preencha `FRONTEND_ORIGINS` com a origem HTTPS do frontend. Separe múltiplas origens por vírgulas. O backend usa a variável `PORT` fornecida pelo Render.
2. Configure a raiz do serviço como `backend/`, build com `npm ci --include=dev && npm run build` e start com `npm start`. O deploy deve instalar as dependências opcionais da plataforma para o binário do Sharp.
3. Em ambiente autorizado e com acesso ao banco, revise `npx prisma migrate status` a partir de `backend/` e aplique as migrations pendentes com `npx prisma migrate deploy` **antes** de iniciar a versão nova. A migration `20261203120000_publication_photos_status` adiciona o enum, a coluna com valor padrão, o índice e a tabela de imagens. Ela preserva as linhas existentes. O histórico de migrations anteriores no Render ainda precisa ser confirmado.
4. No build do frontend, configure `VITE_API_URL` com a URL HTTPS do backend. Use `DEMO_FEED_ENABLED=false` para exercitar o feed do proprietário. Em seguida, confira `GET /health` no ambiente implantado.
5. Com duas contas de teste e imagens sintéticas, publique um caso com fotos e confirme que o autor vê a principal no feed e as fotos no detalhe. Verifique que uma conta diferente recebe HTTP 404 para o detalhe, para a foto e ao alterar o status, e que uma requisição sem JWT recebe 401. Teste uma transição válida, uma proibida e os filtros. Reinicie o backend e confirme que a foto e o status continuam disponíveis para o proprietário.

A remoção e a substituição desta entrega ocorrem antes da publicação. A migration e o teste de persistência após reinício dependem da janela autorizada de validação do ambiente.
