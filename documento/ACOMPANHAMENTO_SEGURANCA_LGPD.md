# Acompanhamento de segurança e LGPD

## Controles revisados

| Tema | Resultado |
|---|---|
| Autenticação | JWT HS256, com validação de expiração e identificação do titular. A sessão usa memória no frontend e os tokens expiram em 24 horas. A API marca respostas como privadas e sem cache. |
| Senhas | Bcrypt com custo 10. Cadastro e login rejeitam senhas acima de 72 bytes UTF-8, evitando truncamento antes da comparação. O login faz uma comparação bcrypt também para e-mail inexistente e devolve a mesma mensagem de credenciais inválidas. O cadastro ainda sinaliza conflito de e-mail com HTTP 409. |
| Autorização | O identificador do proprietário vem do JWT. Detalhe privado, foto e atualização de status filtram a autoria no banco. Para outra conta, um identificador privado tem a mesma resposta 404 de um identificador inexistente. A consulta anônima de detalhe retorna 401 para IDs fora do catálogo fictício, sem consultar o banco. |
| Minimização | Campos de saúde, contatos, endereço, boletim e dados de consentimento ficam separados dos campos de listagem. O compartilhamento nativo está disponível apenas para exemplos fictícios. O link copiado de um caso privado segue protegido pela API. |
| Entradas, SQL e XSS | Schemas Zod rejeitam campos fora do contrato nas operações revisadas. As consultas usam filtros parametrizados do Prisma. A interface renderiza valores como texto React. A Vercel adiciona CSP para scripts da própria origem e bloqueia uso da interface em frames. |
| CORS e transporte | Origens HTTPS exatas por configuração em produção. O servidor recusa iniciar com lista vazia, wildcard ou URL inválida em produção. O frontend em produção exige uma URL HTTPS para enviar requisições. CORS disciplina o acesso do navegador e a autorização é conferida no servidor. |
| Limites | Por IP, 180 requisições à API por minuto, 25 tentativas de login e 10 cadastros em 15 minutos. Por conta, até 15 criações e 30 consultas geográficas por minuto. Ao exceder, a API responde 429 e informa `Retry-After`. As contagens são locais a cada processo e reiniciam com ele. |
| Upload | Até três fotos, 5 MiB e 16 megapixels por arquivo, com conferência de extensão, MIME e assinatura antes da decodificação. Sharp aplica a orientação e recodifica para WebP sem EXIF, ICC ou XMP. Os bytes são armazenados no PostgreSQL e o acesso privado exige JWT. |
| Git | Conferência de nomes rastreados e de caminhos do histórico local alcançável. As regras ignoram variantes de `.env`, credenciais AWS e npm, chaves e dumps listados. A busca estática atual por padrões de credenciais é uma triagem, sem imprimir valores. |

## Proteção de menores e limites acadêmicos

O formulário envia a declaração de responsabilidade. Para menores de 18 anos, o backend exige a declaração explícita de autorização do responsável legal antes de gravar a publicação, inclusive com fotografias. O sistema não verifica o vínculo por documentos. A revisão técnica não substitui a definição institucional de finalidade, base legal, retenção, descarte e atendimento aos titulares. A apresentação acadêmica deve usar exclusivamente dados sintéticos.

A API de geolocalização envia município e UF ao geocodificador e usa coordenadas municipais para a consulta de estabelecimentos. O navegador também solicita tiles ao OpenStreetMap. O serviço pode sofrer indisponibilidade, limites de uso e atrasos. O modo demo não compartilha registros reais.

JWTs emitidos continuam válidos até expirar ou até uma rotação da chave. O logout apaga a sessão no navegador. O limite por IP depende da topologia de proxy confirmada no ambiente e pode agrupar pessoas que compartilham um IP.

## Dependências

O audit original contabilizava quatro entradas altas na cadeia do Prisma CLI. Duas eram avisos nas dependências transitivas e as outras duas eram a propagação a `@prisma/config` e `prisma`. Overrides restritos a `@prisma/config` atualizam `deepmerge-ts` para 8.0.2 e `effect` para 3.22.6 no lockfile. O lockfile fixa as versões efetivamente testadas. Prisma CLI e Client permanecem em 6.19.3. A geração do cliente e as verificações offline passaram e o `npm audit` final retornou zero alertas no backend e no frontend. A integração de migrations no PostgreSQL segue pendente.

- [Aviso de deepmerge-ts](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)
- [Aviso de Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
