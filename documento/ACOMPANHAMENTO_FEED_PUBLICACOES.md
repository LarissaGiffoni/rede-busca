# Acompanhamento: feed de publicações

## Objetivo e resultado

Continuação da implementação existente do feed, sem substituir o questionário, a autenticação, o cálculo do perímetro ou o modelo de dados. A listagem, pesquisa, detalhe e consulta das publicações do usuário estão integrados à API e às páginas do frontend.

## Funcionalidades concluídas

- `GET /api/publications`: paginação, ordenação e filtros por nome, cidade e estado.
- `GET /api/publications/:id`: consulta por UUID com verificação de acesso.
- `GET /api/publications/mine`: listagem paginada limitada ao proprietário identificado pelo JWT.
- Página inicial com feed, estados de carregamento/erro/vazio, filtros e carregamento de mais resultados.
- Páginas de detalhes e de publicações do usuário autenticado.
- Compartilhamento e cópia de link. A interface informa que um link privado não concede acesso: a API continua exigindo autenticação e propriedade.
- Redirecionamento aos detalhes após receber confirmação e ID da publicação criada.
- Feed público de demonstração exclusivamente com registros fictícios e somente quando `DEMO_FEED_ENABLED=true`.
- OpenAPI sincronizada com os parâmetros, payload validado pelo Zod e respostas dos endpoints de publicações.

## Privacidade e limites

- Publicações persistidas permanecem `OWNER_ONLY`: chamadas sem token não recebem registros privados; chamadas autenticadas só recebem os registros do próprio usuário; a consulta individual retorna `401` sem autenticação e `403` para outro proprietário.
- Como o schema atual não possui estado de aprovação/visibilidade pública, não liberei registros reais para compartilhamento; a única visualização pública é o conjunto demonstrativo fictício.
- Consultas Prisma usam seleção explícita de campos e não selecionam detalhes privados, autor, endereço exato, contatos ou dados do cálculo de perímetro.
- O modo de demonstração lê uma lista estática de dados fictícios e não consulta nem mistura registros persistidos.
- Fotos não são enviadas nem exibidas nesta etapa; a interface informa essa limitação. Mapas, curtidas, comentários, notificações e alteração de status permanecem fora do escopo.
- Nenhum schema Prisma ou migration foi alterado; nenhuma migration, reset ou operação em banco remoto foi executada. Os testes de rota substituem os delegates Prisma por mocks e usam somente dados fictícios.

## Arquivos da implementação

### Backend

- `backend/src/modules/auth/auth.middleware.ts` — autenticação opcional para endpoints com acesso público e restrito.
- `backend/src/modules/publications/publications.routes.ts`
- `backend/src/modules/publications/publications.controller.ts`
- `backend/src/modules/publications/publications.schema.ts`
- `backend/src/modules/publications/publications.service.ts`
- `backend/src/modules/publications/publications.demo.ts` — conjunto demonstrativo fictício.
- `backend/src/modules/publications/publications.routes.test.ts`
- `backend/src/modules/publications/publications.schema.test.ts`
- `backend/openapi.yaml`

### Frontend

- `frontend/src/App.tsx`
- `frontend/src/App.css`
- `frontend/src/index.css`
- `frontend/src/pages/DashboardPage.tsx`
- `frontend/src/pages/MyPublicationsPage.tsx`
- `frontend/src/pages/PublicationDetailPage.tsx`
- `frontend/src/pages/MissingPersonFormPage.tsx`
- `frontend/src/pages/LoginPage.tsx`
- `frontend/src/services/publications.service.ts`
- `frontend/src/types/publication.ts`
- `frontend/src/components/layout/`
- `frontend/src/components/publications/`
- `frontend/src/components/questionnaire/QuestionnaireHeader.tsx`
- `frontend/tests/publications.test.ts`

Os arquivos de exemplo de ambiente e as cópias de skills de ferramentas encontradas como não rastreadas na inspeção inicial foram preservados; não foram alterados para esta implementação. Nenhum arquivo `.env` foi lido.

## Verificações automatizadas

Executadas localmente com os comandos abaixo, sem acessar ou modificar banco remoto:

| Verificação | Resultado |
| --- | --- |
| Testes backend (`node --import tsx --test --test-isolation=none ...`) | 21 passaram, 0 falharam |
| TypeScript backend (`.\node_modules\.bin\tsc.cmd --noEmit`) | Passou |
| Testes frontend (`node --experimental-strip-types --test tests/publications.test.ts`) | 3 passaram, 0 falharam |
| Build frontend (`npm run build`) | Passou |
| Lint frontend (`npm run lint`) | Passou; reportou 2 avisos preexistentes: exportação do contexto junto ao provider e uso de `Date` durante renderização |
| OpenAPI (`PyYAML` parse e resolução de `$ref`) | YAML válido; 65 referências locais resolvidas |

Os testes backend cobrem autorização, paginação, filtros, consulta por ID, isolamento do modo demonstrativo, campos sensíveis, criação e validação. Os testes frontend cobrem formatação de datas, validação de URLs e iniciais.

## Roteiro de validação manual

Não foi feita validação visual no navegador nesta execução. Para a validação manual posterior, use somente contas e dados fictícios em ambiente local isolado. Não aponte o backend para banco remoto nem execute migrations como parte desta validação.

1. Inicie backend e frontend locais e autentique com uma conta fictícia de teste.
2. Com `DEMO_FEED_ENABLED=true`, confira o aviso de demonstração, os cartões e a paginação. Pesquise um nome fictício, cidade e UF; teste também ordenação e filtros combinados.
3. Abra uma publicação demonstrativa, atualize a página e copie/compartilhe o link. Confirme que o detalhe público abre sem token e não contém contatos, endereço privado ou informações clínicas.
4. Com o modo demo desativado e banco de teste local isolado, crie um registro fictício pelo questionário. Confirme o redirecionamento aos detalhes após resposta bem-sucedida e a presença do registro em “Minhas publicações”.
5. Teste o link de um registro privado: sem sessão, deve solicitar autenticação; com a conta proprietária, deve abrir; com outra conta, deve apresentar acesso negado. Confirme também que a listagem de cada conta contém apenas os próprios registros.
6. Repita as telas em larguras de 320, 375, 768 e 1280 px ou superiores; verifique teclado/foco visível, ausência de rolagem horizontal e legibilidade.
7. Faça uma regressão local de login, cadastro, questionário e cálculo do perímetro para confirmar que os fluxos existentes continuam acessíveis.
