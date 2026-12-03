# Acompanhamento — Integração OpenStreetMap

## Arquitetura

- O módulo independente `backend/src/modules/geolocation/` expõe endpoints Express protegidos pelo middleware JWT já existente.
- Zod aceita apenas cidade e UF brasileiras no geocoding. A confirmação utiliza um identificador temporário emitido pelo próprio servidor; coordenadas arbitrárias não são aceitas nos requests.
- Nominatim fornece candidatos municipais. O backend valida país, cidade, estado e limites geográficos, descarta o endereço completo retornado e mantém os candidatos em cache em memória.
- Overpass consulta hospitais, clínicas/unidades de saúde e delegacias até 10 km do ponto municipal confirmado. Resultados são classificados, limitados a 40, deduplicados, ordenados por distância Haversine e devolvidos com endereço apenas quando publicado no OpenStreetMap.
- As consultas Overpass são serializadas conservadoramente e os resultados ficam em cache por cinco minutos, compartilhados entre confirmações do mesmo ponto municipal.
- O frontend usa Leaflet e React Leaflet, com atribuição cartográfica visível, marcadores por categoria, filtros e lista sincronizada com o mapa. A página individual reutiliza `PublicationLocationOverview`.
- O círculo de raio só aparece quando o cálculo existente informa uma estimativa disponível. Quilômetros são convertidos em metros sem arredondamento; resultados indisponíveis preservam mapa e estabelecimentos, mas não desenham círculo.
- A revisão do questionário oferece uma prévia opcional com Campinas/SP e dados sintéticos gerados no navegador. Nenhuma resposta do questionário é incluída em requisições da demonstração.

## APIs utilizadas

- **Nominatim Search API** para localidades municipais, sem autocomplete.
- **Overpass API** para `amenity=hospital`, `amenity=police`, `amenity=clinic` e `healthcare=hospital`.
- **OpenStreetMap Standard Tiles** no navegador, com atribuição obrigatória e URL ajustável por `VITE_OSM_TILE_URL`.

## Endpoints

### `POST /api/geolocation/geocode`

Requer `Authorization: Bearer <JWT>`.

- Pesquisa: `{ "city": "Campinas", "state": "SP" }`.
- Confirmação: mesmos campos mais o `candidateId` retornado na pesquisa.
- A resposta de pesquisa contém somente rótulos municipais sanitizados e candidatos validados; a confirmação devolve um `locationId` efêmero e o ponto municipal aproximado.
- Candidatos ficam em cache por uma hora e confirmações expiram após 15 minutos.

### `POST /api/geolocation/nearby-places`

Requer JWT e `locationId` válido: `{ "locationId": "...", "radiusKm": 10 }`.

- `radiusKm` é opcional (padrão 10), aceita de 0,1 até 10 km.
- Retorna até 40 locais públicos ordenados por distância aproximada em linha reta.
- Endereços só são expostos quando já constam como dados públicos no OpenStreetMap.

## Privacidade e regras de negócio

- Não enviar nomes de pessoas, dados de desaparecimento, endereços residenciais, contatos ou coordenadas fornecidas pelo cliente a provedores externos.
- Geocoding externo recebe exclusivamente a cidade e a UF. Overpass recebe apenas coordenadas municipais aproximadas confirmadas pelo Nominatim.
- O ponto no mapa é uma referência municipal, não uma localização individual. Estabelecimentos listados não indicam que uma pessoa esteja ou possa estar neles.
- Círculo e distância são permanentemente identificados como **simulação acadêmica ilustrativa**, sem validade científica ou operacional. Nunca representam localização provável nem área real de busca.
- Registros não demonstrativos não recebem círculo individualizado. A página não deve ampliar a localização além da informação geográfica genérica autorizada.
- Respostas de erro não incluem payloads do provedor, endereços privados ou stack traces.

## Política e limitações dos provedores

- [Política de uso do Nominatim público](https://operations.osmfoundation.org/policies/nominatim/): máximo de uma requisição por segundo, identificação da aplicação, cache, sem autocomplete e sem consultas em massa. O módulo serializa as chamadas com intervalo mínimo de um segundo por processo e limita a fila pendente.
- [Política dos tiles OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/): manter a atribuição visível, respeitar cabeçalhos de cache, não pré-carregar tiles e não remover o `Referer`. A aplicação usa o endpoint padrão e não implementa prefetch.
- As filas e caches são mantidos em memória por processo. Em implantação com múltiplas instâncias, o limite Nominatim não é distribuído; restringir a uma instância ou introduzir coordenação distribuída/provedor próprio antes de escalar.
- Nominatim/Overpass e o serviço público de tiles podem impor limites, ficar indisponíveis ou alterar disponibilidade. Configure URLs por ambiente e considere provedores próprios para produção com maior volume.
- Candidatos e IDs de confirmação são efêmeros e não persistem no banco. Reinício da aplicação invalida confirmações abertas.
- Não há autocomplete, mapas de calor, geolocalização do dispositivo, fotos ou recursos de busca operacional.

## Configuração

Variáveis documentadas em `backend/.env.example`:

- `NOMINATIM_BASE_URL`
- `NOMINATIM_USER_AGENT`
- `NOMINATIM_CONTACT` (contato institucional opcional)
- `OVERPASS_API_URL`
- `OVERPASS_FALLBACK_URL` (opcional; uma tentativa alternativa em falhas transitórias;
  exemplo: `https://overpass.private.coffee/api/interpreter`). Sem essa variável não há
  consulta a outro operador. Não altera automaticamente ambientes existentes.
- `GEOLOCATION_PROVIDER_TIMEOUT_MS` (1.000 a 30.000 ms; padrão 25.000 ms por tentativa,
  incluindo leitura do corpo; com alternativa, até dois prazos mais espera na fila).

No frontend, `VITE_OSM_TILE_URL` é opcional e mantém atribuição visível. Nenhuma chave ou credencial é necessária para os serviços públicos padrão.

## Testes e validação

Os testes do módulo usam somente dados fictícios e mocks dos provedores. Cobrem validação de localidades e limites, privacidade dos parâmetros enviados, conversão/validação de coordenadas, respostas vazias ou inválidas, classificação de serviços, Haversine, timeout/indisponibilidade, limite de consultas Nominatim, raio em metros, ausência de círculo sem estimativa e proteção JWT.

Resultados anteriores à investigação de 02/12/2026 (histórico):

- Backend: 33 testes passaram, sem falhas, incluindo as suítes existentes.
- Frontend: 5 testes passaram, sem falhas.
- TypeScript backend (`npx tsc --noEmit`): passou.
- Frontend (`npm run build`): passou; mapa Leaflet foi separado em chunk sob demanda.
- Frontend (`npm run lint`): passou com dois avisos preexistentes em `AuthContext.tsx` e `MissingPersonFormPage.tsx`; nenhum aviso permaneceu no módulo de geolocalização.
- OpenAPI YAML: sintaxe validada; `git diff --check` passou.

## Validação manual no navegador

1. Inicie backend e frontend com suas configurações locais e entre em uma conta de teste.
2. Na página de detalhes de uma publicação autorizada, localize “Mapa e serviços públicos próximos”.
3. Escolha e confirme a cidade/UF. Confirme o ponto municipal, os tiles com atribuição OpenStreetMap e os marcadores.
4. Alterne hospitais, unidades de saúde e delegacias; confira que lista e marcadores correspondem aos filtros e que “Centralizar mapa” foca o local.
5. Se o registro for demonstrativo e houver estimativa disponível, confirme o aviso acadêmico permanente e o raio tracejado; para estimativa indisponível, confirme que o mapa permanece sem círculo.
6. Abra a prévia opcional na revisão do questionário. Confirme que usa apenas Campinas/SP e cenário sintético e que não altera o fluxo nem os dados submetidos na publicação.
7. Teste com viewport 320, 375, 768 e 1280 px e confirme ausência de overflow horizontal.
8. Indisponibilidade pode ser verificada temporariamente com URLs de provedor inválidas no ambiente local: a interface deve mostrar erro e permitir tentar novamente, sem bloquear publicação ou outros detalhes.

## Correção e investigação — 02/12/2026

### Causa e evidências

- A consulta anterior foi enviada de forma controlada ao endpoint padrão
  `https://overpass-api.de/api/interpreter`, usando somente a referência municipal
  genérica de Brasília/DF e raio de 10 km. O POST respondeu **HTTP 502**, em cerca de
  746 ms, com mensagem de capacidade esgotada e fila cheia. O backend convertia esse
  status em 503, gerando a mensagem de indisponibilidade vista na interface.
  Uma verificação GET também recebeu 502; trocar o método não resolveu a indisponibilidade.
- Havia ainda um defeito independente na saída: `out center tags 40` não inclui as
  coordenadas dos nós; estes eram descartados pelo processamento. A documentação
  [Overpass QL](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL)
  descreve que `tags` omite coordenadas e `center` acrescenta centros a vias/relações.
- O prazo HTTP padrão anterior (8 s) era menor que o timeout da consulta (10 s),
  favorecendo abortos prematuros. Falhas durante `response.json()` eram classificadas
  como JSON inválido mesmo quando causadas por timeout. Erros de execução em `remark`
  com HTTP 200 podiam ser armazenados em cache como lista vazia.

### Implementação preservada e alterações

- Mantidos módulo Express, JWT, schemas estritos, confirmação municipal efêmera,
  filas, cache/coalescência, categorias, filtros, lista e marcadores Leaflet do trabalho
  existente. Nenhuma implementação local foi descartada.
- Consulta usa `out body center`, preservando coordenadas dos nós e centros de
  vias/relações. O limite de 40 é aplicado no backend após validação, deduplicação
  por identificador OSM, filtro de raio e ordenação por distância; removido o corte
  antecipado da resposta Overpass, que não era ordenada por proximidade.
- Prazo padrão de 25 s, timeout Overpass derivado do prazo HTTP com margem de 2 s
  quando possível, tratamento de timeout no recebimento do corpo, HTTP 408/504 e
  `remark` de execução. Falhas não são armazenadas no cache de estabelecimentos.
- Alternativa opcional configurável, no máximo uma tentativa após falha transitória,
  sem repetição em loop no mesmo servidor. Exemplo documentado em `.env.example`.
  Configurações reais e credenciais não foram lidas nem alteradas.
- Frontend preserva estabelecimentos já carregados durante nova tentativa e exibe
  lista/mapa junto ao aviso caso essa tentativa falhe. Resultados vazios válidos
  continuam distintos de falhas do provedor.
- OpenAPI atualizado sem mudar o contrato de request/response.

### Consulta controlada pelo endpoint HTTP

Validação executada com aplicação Express local contendo apenas as rotas de
geolocalização e JWT sintético gerado em memória, sem carregar `.env` nem acessar banco:

1. `POST /api/geolocation/geocode`, Brasília/DF: **200**, um candidato.
2. Confirmação do candidato: **200**, ponto municipal **-15.7939869, -47.8828**.
3. `POST /api/geolocation/nearby-places`, locationId confirmado e raio 10 km:
   **504** em aproximadamente **50.049 ms**, após tentativa no endpoint padrão e
   alternativa Private.coffee, com mensagem sanitizada de timeout.

As verificações diretas também encontraram HTTP 502 na alternativa Private.coffee e
timeout no endereço legado Kumi. Esses resultados são observações desta execução,
não garantias sobre disponibilidade futura. Nenhum estabelecimento foi inventado ou
substituído por dados de demonstração para mascarar a falha.

### Verificações atuais

- Backend: **36 testes passaram**, cobrindo endpoint autenticado com retorno válido,
  502/503/504 sanitizados, privacidade, coordenadas de nós/centros, fallback limitado,
  timeout durante leitura, `remark` e recuperação após falha sem cache incorreto.
- Backend: `npx tsc --noEmit` e `npx tsc --rootDir src --outDir dist`: passaram.
  O backend não possui script npm de build; o comando explícito evita a exigência
  de `rootDir` do TypeScript 7 ao definir diretório de saída.
- Frontend: **5 testes passaram**; `npm run build` passou.
- Frontend: `npm run lint` sem erros, com os dois avisos anteriores em
  `AuthContext.tsx` e `MissingPersonFormPage.tsx`.
- YAML OpenAPI validado com `yaml.safe_load`; `git diff --check` sem erros.
- Testes/build que usam esbuild precisaram de execução fora do sandbox por bloqueio
  de subprocessos (`spawn EPERM`); as verificações finais concluíram com sucesso.

### Pendências e limites

- Confirmar no navegador marcadores/lista com resultados reais quando uma instância
  Overpass estiver disponível; a execução externa desta tarefa não retornou resultados.
  O fluxo de sucesso foi validado automaticamente com dados fictícios, não com dados reais.
- A validação visual nos quatro tamanhos de viewport não foi repetida nesta correção.
- Para usar alternativa no ambiente em execução, configurar `OVERPASS_FALLBACK_URL`
  conforme exemplo e reiniciar o backend. Valores explícitos de timeout no ambiente
  prevalecem sobre o novo padrão. O operador alternativo publica seu endpoint e
  condições em [Private.coffee](https://overpass.private.coffee/).
- Dados municipais e estabelecimentos permanecem somente em memória. Nenhuma
  alteração de banco, migration, commit ou push foi executada. A correção está na
  branch local `fix/overpass-integration`, com todas as alterações anteriores preservadas.
