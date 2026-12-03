# Divulgação pública e mapa

## Publicações

Registros existentes e novos começam com `PRIVATE`. A pessoa proprietária pode solicitar a divulgação pelo detalhe, com declaração específica de autorização e escolha separada de incluir as fotografias. A solicitação exige que a declaração de responsabilidade esteja presente no registro. Registros de menores de 18 anos permanecem privados. O SQL também exige que uma publicação pública seja de pessoa adulta e tenha decisão registrada por um revisor diferente do proprietário.

Os revisores precisam ter uma conta existente e o UUID incluído em `PUBLICATION_REVIEWER_IDS`. O backend confere ambos antes de liberar a fila, fotos em revisão e decisões. A fila fica em **Minhas publicações → Revisar solicitações**, com paginação e apenas o conteúdo proposto para divulgação. O revisor deve confirmar a autorização antes de aprovar e não pode aprovar o próprio caso. A aprovação verifica o identificador da solicitação atual, de modo que cancelar e reenviar torna uma decisão anterior inválida. Somente o proprietário pode solicitar ou revogar divulgação e mudar o status.

O feed principal e as URLs de casos aprovados funcionam sem autenticação. A projeção de acesso público limita-se a nome, idade, município, UF, data do último contato, status e fotos optativas. A submissão e a foto em revisão exigem autorização. Saúde, contatos, endereço, bairro, horários e descrições livres permanecem fora da resposta pública. O revisor deve confirmar pelos canais institucionais que os campos e imagens propostos não contêm informações indevidas e que há autorização adequada. O aplicativo registra a declaração, a solicitação e a decisão, mas não coleta documentos de consentimento nem confirma vínculo ou identidade por conta própria. A revogação bloqueia novas leituras públicas da publicação e das fotos. Cópias já salvas por terceiros ficam fora do controle do aplicativo.

O catálogo de demonstração é independente do feed real. Configure `DEMO_FEED_ENABLED=true` e abra `/dashboard?demo=true`. Os exemplos têm rótulo explícito de ficção e estão disponíveis por link direto enquanto a demonstração estiver ativa.

## Mapa

No ambiente hospedado, o frontend respondeu HTTP 200, o backend respondeu pelo `/health` e o preflight da geocodificação respondeu HTTP 204 com a origem HTTPS da Vercel autorizada. A consulta de teste ao Nominatim para Campinas retornou representações administrativa e urbana. O backend agora consolida opções com a mesma referência OSM ou posição praticamente idêntica e distingue pontos diferentes com suas coordenadas de referência. Nenhuma coordenada é gerada para suprir ausência de resposta.

O bloqueio de login impedia usar o mapa em páginas públicas. As operações de mapa e a simulação agora admitem acesso anônimo com limitação de tráfego. O mapa mantém o ponto municipal quando a consulta de estabelecimentos falha. Se a confirmação expirar após reinício ou suspensão do Render, o usuário pode pesquisar e confirmar a localidade novamente. O círculo no catálogo fictício usa um cenário relativo de 30 minutos a pé, pois as datas fixas dos exemplos já excediam a janela de 24 horas. O teste no navegador também reproduziu uma falha do Leaflet ao calcular os limites de um círculo ainda fora do mapa. O enquadramento agora usa os limites geográficos do centro e do diâmetro. Casos reais continuam sem círculo individualizado.

Uma consulta sintética direta ao Overpass principal retornou HTTP 406 com POST e uma tentativa GET excedeu o prazo. A alternativa Private.coffee retornou HTTP 200 para a consulta GET de controle. Isso não confirma a condição do provedor a partir da rede do Render. A implementação consulta via GET, recusa redirecionamentos de provedores e inclui hospitais, delegacias, clínicas e centros de saúde conforme tags OSM, e usa uma tentativa alternativa quando configurada. Falhas continuam distintas de uma lista realmente vazia. A disponibilidade e atualização dos dados dependem dos operadores.

## Validação

Passaram 42 testes de backend e cinco de frontend, além dos builds, lint e TypeScript. O lint do frontend mantém dois avisos preexistentes. O Chrome com API simulada verificou o fluxo do proprietário, link público sem sessão, fotografia autorizada e o círculo de demonstração, com verificações de responsividade em quatro larguras. O contrato OpenAPI e a diferença do datamodel Prisma foram verificados offline.

## Como configurar os revisores no Render

1. Confirme quais pessoas devem revisar casos. Cada uma deve entrar na conta já existente no próprio Rede Busca. Antes de entrar, abra as ferramentas do navegador, acesse **Rede** ou **Network**, selecione o filtro **Fetch/XHR** e filtre por `/api/auth/me`.
2. Depois de entrar, abra a resposta HTTP 200 de `GET /api/auth/me` em **Resposta** ou **Response**. Copie somente `user.id`. Esse é o UUID da conta. Não copie a resposta de login, o cabeçalho `Authorization` ou o token. Confirme com cada pessoa que o UUID veio da conta designada.
3. No painel do Render, abra o **serviço web do backend**, selecione **Environment → Environment Variables → Edit → Add variable** e informe a chave `PUBLICATION_REVIEWER_IDS`. No valor, cole os UUIDs separados por vírgula, sem aspas ou colchetes. Um único UUID também é válido. Deixe o valor vazio para manter a revisão desabilitada.
4. Se estiver apenas preparando a configuração, escolha **Save only**. A lista só entra em vigor no próximo deploy autorizado. Após esse deploy, confirme que a conta designada vê **Revisar solicitações** em **Minhas publicações** e que uma conta comum recebe 404 ao tentar abrir a fila pela API. Para retirar acesso, remova o UUID e aplique a configuração no próximo deploy autorizado. [Render — variáveis de ambiente](https://render.com/docs/configure-environment-variables)

## Reconexão e reimplantação

1. Em janela autorizada, revise o histórico do PostgreSQL existente e aplique a migration aditiva `20261203180000_publication_visibility` com `npm run db:deploy` em `backend/`. Use o procedimento do [guia de deploy](GUIA_DEPLOY.md) conforme o plano. A migration preenche `PRIVATE` nas linhas existentes.
2. Configure `PUBLICATION_REVIEWER_IDS` no Render com UUIDs de contas verificadas, separados por vírgulas. Uma lista vazia deixa a revisão desabilitada. Configure, se autorizado, `OVERPASS_FALLBACK_URL=https://overpass.private.coffee/api/interpreter` e `GEOLOCATION_PROVIDER_TIMEOUT_MS=12000`, conforme o Blueprint. Confirme o contato institucional do Nominatim. Mantenha `FRONTEND_ORIGINS=https://rede-busca.vercel.app`.
3. Reimplante o backend e depois o frontend, mantendo `VITE_API_URL=https://rede-busca.onrender.com`. Confira o health check e as URLs diretas na Vercel.
4. Use contas e mídias sintéticas para validar solicitação, aprovação independente, visualização sem login, mudança de status e revogação. Confirme o mapa em uma localidade de teste, as categorias de estabelecimentos e o círculo exclusivamente na demonstração.

As validações automatizadas de autorização e prestadores usam mocks. Não houve aplicação de migration, commit, push nem deploy nesta revisão.
