# Relatório de testes finais

Verificação local com Node 24.21.0. As suítes usaram dados e imagens sintéticos. Os servidores de teste escutaram somente em loopback. Não houve provisionamento de PostgreSQL, execução de migration ou acesso ao banco remoto.

## Resultados

| Verificação | Resultado |
|---|---|
| Backend, `npm test` | **40 passaram.** Inclui HTTP real em loopback com Prisma e serviços externos simulados. |
| Frontend, `npm test` | **5 passaram.** Inclui formatação, caminhos privados das fotos e geolocalização demonstrativa. |
| Backend e frontend, `npm run typecheck` e `npm run build` | Aprovados. O backend gerou Prisma Client 6.19.3. |
| Backend, `npm run lint` | Aprovado sem avisos. |
| Frontend, `npm run lint` | Aprovado. Dois avisos preexistentes de Fast Refresh em `AuthContext.tsx` e uso de data durante renderização em `MissingPersonFormPage.tsx`. |
| Backend e frontend, `npm audit` | Zero alertas em ambos. |
| Chrome headless com Playwright e API interceptada | Login, questionário, prévia, remoção, substituição e envio de foto, detalhe, atualização e filtros de status. Compartilhamento nativo ausente no detalhe privado. Sem overflow horizontal nas telas verificadas em 320, 375, 768 e 1280 px. |
| Inicialização compilada e `GET /health` | Aprovados em loopback com configuração de produção sintética. |
| Configuração e revisão estática | Prisma schema validado offline. YAML OpenAPI e Blueprint sem chaves duplicadas, referências OpenAPI resolvidas e configuração JSON da Vercel verificada. `git diff --check` aprovado. |

## Cobertura de segurança

- Cadastro normaliza o e-mail e grava hash bcrypt, login rejeita senhas que seriam truncadas e `/me` exige JWT válido. Foram rejeitados tokens expirados, sem expiração e com algoritmo divergente.
- O preflight aceita a origem HTTPS autorizada. Uma origem diferente não recebe autorização CORS. O limite de login gera HTTP 429 com `Retry-After`; em bind direto, forjar `X-Forwarded-For` não altera a cota.
- Proprietário e segunda conta simulados no backend. O detalhe, a foto e a alteração de status de outro usuário são indistinguíveis de um recurso inexistente pelo código HTTP 404. Sem JWT, a API bloqueia recursos privados com HTTP 401. O modo demo continua separado de dados persistidos.
- A suíte testa autorização declarada para menores, limites de upload, conteúdo incompatível ou corrompido, recodificação sem metadados e tratamento de conflitos na mudança de status.

## Integrações ainda pendentes

- **Render e PostgreSQL:** verificar conectividade, histórico real, aplicação das migrations, escrita e leitura reais de publicação e fotografia, persistência após reinício e funcionamento do limitador atrás do proxy Render.
- **Vercel:** confirmar o build com a variável de produção, abrir rotas diretas no domínio final e testar CORS a partir desse domínio. O teste no Chrome usou Vite local com respostas interceptadas.
- **Nominatim, Overpass e tiles:** os testes finais simularam os serviços. O Overpass público pode impor limites, sofrer timeout ou ficar indisponível. A consulta de estabelecimentos e a renderização com provedores reais seguem pendentes. A falha de consulta é apresentada separadamente de um resultado vazio.
