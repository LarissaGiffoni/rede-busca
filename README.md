# Rede Busca

> Tecnologia a serviço da busca por pessoas desaparecidas.

## Sobre o projeto

O **Rede Busca** é uma plataforma web desenvolvida para auxiliar na busca por pessoas desaparecidas, centralizando informações, facilitando a divulgação de casos e disponibilizando recursos tecnológicos de apoio à busca.

O sistema permite que familiares e responsáveis registrem desaparecimentos por meio de um questionário guiado, fornecendo informações estruturadas que auxiliam na identificação da pessoa e na estimativa de um possível raio de deslocamento.

O projeto é desenvolvido como parte da graduação em Engenharia de Software do CEUB.

## Objetivos

- Centralizar informações sobre pessoas desaparecidas.
- Facilitar o registro e a divulgação de desaparecimentos.
- Auxiliar na organização das informações relevantes para a busca.
- Calcular um raio hipotético de deslocamento.
- Disponibilizar recursos de geolocalização e mapas interativos.
- Recomendar locais úteis, como hospitais e delegacias.
- Proteger informações pessoais e dados sensíveis.
- Construir uma base de dados estruturada para futuras evoluções do sistema.

## Tecnologias utilizadas

### Frontend

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)

- React Router
- Lucide React
- Context API
- Fetch API

### Backend

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

- TypeScript
- JWT
- Bcrypt
- Zod
- API REST
- OpenAPI

### Desenvolvimento e gerenciamento

![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)
![Trello](https://img.shields.io/badge/Trello-0052CC?style=for-the-badge&logo=trello&logoColor=white)

- Google Antigravity
- GitHub Copilot
- Agent Skills
- Scrum
- Kanban

## Funcionalidades

### Implementadas

- [x] Cadastro de usuários.
- [x] Login com autenticação JWT.
- [x] Proteção de rotas privadas.
- [x] Armazenamento seguro de senhas com bcrypt.
- [x] Questionário guiado de desaparecimento.
- [x] Validação de informações no frontend e backend.
- [x] Separação de informações públicas e privadas.
- [x] Consentimento do responsável legal para menores.
- [x] Registro de publicações no PostgreSQL.
- [x] Pré-visualização de fotografias.
- [x] Cálculo do tempo decorrido desde o último contato.
- [x] Cálculo do raio hipotético de deslocamento.
- [x] Interface responsiva.
- [x] Testes unitários e de integração.
- [x] Documentação inicial da API com OpenAPI.

### Planejadas

- [ ] Upload e armazenamento de fotografias.
- [ ] Integração com OpenStreetMap.
- [ ] Geocodificação de endereços.
- [ ] Representação cartográfica do raio hipotético.
- [ ] Recomendação de hospitais e delegacias próximos.
- [ ] Feed público de desaparecimentos.
- [ ] Pesquisa e filtragem de publicações.
- [ ] Página individual de desaparecimento.
- [ ] Compartilhamento de publicações.
- [ ] Atualização do status de desaparecimento.
- [ ] Registro de desfecho.
- [ ] Comentários e curtidas.
- [ ] Notificações de acompanhamento.
- [ ] Deploy da aplicação.

## Questionário guiado

O registro de desaparecimento é dividido em seis etapas:

| Etapa | Descrição |
|---|---|
| 1. Identificação | Nome, idade, altura e características físicas. |
| 2. Circunstâncias | Data, horário, localidade e meio de deslocamento. |
| 3. Informações privadas | Informações complementares e condições de saúde. |
| 4. Responsável | Informações do informante, responsabilidade e consentimento. |
| 5. Fotografias | Seleção e pré-visualização de imagens. |
| 6. Revisão | Conferência das informações, cálculo demonstrativo e publicação. |

## Cálculo do perímetro

O sistema utiliza uma abordagem determinística para calcular um raio hipotético de deslocamento, considerando o tempo decorrido desde o último contato e o meio de transporte informado.

A fórmula utilizada é:

**Raio = Velocidade × Tempo decorrido**

### Parâmetros ilustrativos

| Meio de deslocamento | Velocidade adotada |
|---|---:|
| A pé | 4 km/h |
| Veículo | 40 km/h |
| Transporte público | 25 km/h |
| Desconhecido | Estimativa indisponível |

O cálculo considera intervalos de até 24 horas, incluindo períodos fracionários e diferentes fusos horários.

Quando não existem informações suficientes, a estimativa permanece indisponível, sem impedir o registro da publicação.

> **Importante:** os parâmetros utilizados são exclusivamente ilustrativos e acadêmicos. O cálculo não representa uma previsão real da localização da pessoa, não delimita uma busca oficial e não substitui a atuação das autoridades competentes.

## Arquitetura do sistema

O Rede Busca utiliza uma arquitetura de **monolito modular**, com separação entre frontend, backend e banco de dados.

Essa abordagem foi escolhida para reduzir a complexidade do desenvolvimento, facilitar a manutenção e permitir a evolução gradual do sistema.

```mermaid
flowchart TD
    A[Usuário] --> B[Frontend - React]
    B -->|API REST / JWT| C[Backend - Express]

    C --> D[Módulo de Autenticação]
    C --> E[Módulo de Publicações]
    C --> F[Módulo de Cálculo do Perímetro]

    D --> G[Prisma ORM]
    E --> G
    G --> H[(PostgreSQL)]
```

### Estrutura do projeto

```text
rede-busca/
├── .agents/
│   └── skills/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── config/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── publications/
│   │   │   └── search-radius/
│   │   └── server.ts
│   ├── openapi.yaml
│   └── package.json
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   └── App.tsx
│   └── package.json
├── documento/
├── .gitignore
└── README.md
```

## API REST

### Autenticação

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/api/auth/register` | Cadastro de usuário |
| POST | `/api/auth/login` | Autenticação e geração do JWT |
| GET | `/api/auth/me` | Consulta do usuário autenticado |

### Publicações

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/api/publications` | Registro de desaparecimento |

### Cálculo do perímetro

| Método | Endpoint | Descrição |
|---|---|---|
| POST | `/api/search-radius/calculate` | Cálculo do raio hipotético |

### Monitoramento

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/health` | Verificação da disponibilidade do backend |

A documentação inicial da API está disponível em `backend/openapi.yaml`.

## Instalação e execução

### Pré-requisitos

- Node.js
- npm
- Git
- PostgreSQL

### Clonar o repositório

```bash
git clone https://github.com/LarissaGiffoni/rede-busca.git
cd rede-busca
```

### Configurar o backend

```bash
cd backend
npm ci
```

Crie um arquivo `.env` dentro da pasta `backend`:

```env
DATABASE_URL="postgresql://USUARIO:SENHA@localhost:5432/rede_busca_dev?schema=public"
JWT_SECRET="SUA_CHAVE_SECRETA"
```

Utilize as credenciais do seu ambiente de desenvolvimento e uma chave JWT gerada aleatoriamente.

### Configurar o banco de dados

```bash
npx prisma migrate deploy
npx prisma generate
```

### Executar o backend

```bash
npm run dev
```

O backend estará disponível em:

http://localhost:3000

### Configurar e executar o frontend

Em outro terminal, a partir da raiz do projeto:

```bash
cd frontend
npm ci
npm run dev
```

O frontend estará disponível, por padrão, em:

http://localhost:5173

## Segurança e privacidade

O sistema foi desenvolvido considerando princípios de segurança da informação e proteção de dados pessoais.

Entre as práticas implementadas estão:

- Autenticação utilizando JWT.
- Proteção de senhas com hash bcrypt.
- Validação de entradas utilizando Zod.
- Controle de acesso a rotas privadas.
- Separação entre informações públicas e privadas.
- Identificação do autor através da autenticação.
- Consentimento para registros envolvendo menores de idade.
- Gerenciamento de credenciais por variáveis de ambiente.
- Exclusão de arquivos sensíveis do versionamento.

O projeto considera as diretrizes da Lei Geral de Proteção de Dados (LGPD) e as recomendações de segurança do OWASP, com revisões adicionais previstas antes da disponibilização pública.

## Testes e qualidade de software

O projeto utiliza testes automatizados para validar regras de negócio, integração entre componentes e comportamento da API.

São contemplados:

- Testes unitários.
- Testes de integração HTTP.
- Validação de schemas.
- Testes de autenticação.
- Testes de persistência.
- Testes de regras de negócio.
- Verificação de tipagem TypeScript.
- Testes manuais de responsividade.

### Verificação do backend

```bash
cd backend
npx tsc --noEmit
```

### Verificação do frontend

```bash
cd frontend
npm run lint
npm run build
```

## Desenvolvimento orientado a IA

O projeto utiliza ferramentas de inteligência artificial como apoio ao desenvolvimento de software, seguindo uma abordagem de desenvolvimento orientado a IA.

O Google Antigravity e o GitHub Copilot são utilizados para auxiliar na implementação, documentação, revisão e testes do código.

Foram configuradas oito Agent Skills compartilhadas:

| Skill | Responsabilidade |
|---|---|
| frontend-design | Identidade visual e UI/UX |
| frontend-development | React, acessibilidade e responsividade |
| backend-development | Arquitetura e desenvolvimento de APIs |
| security | Segurança e proteção de dados |
| database | Modelagem, Prisma e migrations |
| testing | Testes e qualidade de software |
| git-workflow | Versionamento e colaboração |
| api-documentation | Documentação REST e OpenAPI |

As Skills estão disponíveis no diretório `.agents/skills/`.

O uso de IA não substitui a revisão humana, a validação das regras de negócio e a responsabilidade técnica dos desenvolvedores.

## Metodologia de desenvolvimento

O gerenciamento do projeto utiliza práticas de Scrum e Kanban, com organização das atividades no Trello.

O fluxo de trabalho é dividido em:

1. Product Backlog.
2. Sprint Atual (A Fazer).
3. Em Andamento.
4. Em Teste / Revisão.
5. Concluído (Done).

Cada funcionalidade possui um checklist de desenvolvimento, critérios de aceite e responsável pela implementação.

O versionamento utiliza Git e GitHub, com branches individuais, commits descritivos e integração através de Pull Requests.

## Evoluções futuras

- Integração com bases de dados oficiais.
- Aplicativo para dispositivos móveis.
- Notificações inteligentes.
- Análise de dados históricos.
- Recomendações aprimoradas de locais de busca.
- Moderação de conteúdo.
- Estudos de viabilidade para aplicação de Machine Learning.
- Integração com instituições de apoio e autoridades.

## Equipe de desenvolvimento

| Integrante | Função |
|---|---|
| Larissa Moreira de Alencar Giffoni Lacerda | Desenvolvedora Full Stack |
| Pedro Henrique Lacerda Rodrigues de Alencar | Desenvolvedor Full Stack |

### Instituição

**CEUB — Centro Universitário de Brasília**

Curso: Engenharia de Software

Ano: 2026

## Aviso

O Rede Busca é um projeto acadêmico em desenvolvimento. A plataforma tem como objetivo oferecer recursos complementares de apoio à busca por pessoas desaparecidas.

Em caso de desaparecimento, procure imediatamente as autoridades competentes.

---

**Rede Busca — Informação, tecnologia e responsabilidade social.**
