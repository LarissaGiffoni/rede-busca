# Regras de Cálculo do Perímetro Demonstrativo (`search-radius`)

Este documento descreve a modelagem matemática, as regras de negócio, as hipóteses, as limitações, o contrato REST e os critérios de aceite da funcionalidade **"Lógica de cálculo do perímetro (Backend + Frontend)"** no projeto **Rede Busca**.

> **Aviso institucional:** Trata-se de uma **simulação acadêmica meramente demonstrativa**. O resultado **não prevê a localização de uma pessoa**, **não delimita uma busca real** e **não substitui a atuação das autoridades competentes**.

---

## 1. Fórmula Matemática

O cálculo adota um modelo determinístico linear simples, sem uso de Machine Learning:

$$\text{raio}_{\text{km}} = v_{\text{ilustrativa}} \times \Delta t_{\text{horas}}$$

Onde:

- $\Delta t_{\text{ms}} = t_{\text{servidor}} - t_{\text{último contato (UTC)}}$
- $\Delta t_{\text{horas}} = \dfrac{\Delta t_{\text{ms}}}{3\,600\,000}$
- $v_{\text{ilustrativa}}$ é a velocidade hipotética associada ao meio de deslocamento em km/h.
- Na implementação, calcula-se diretamente `(velocidade * elapsedMs) / 3_600_000`, preservando precisão fracionária para minutos e segundos.
- **Arredondamento:** nenhum arredondamento é aplicado antes ou durante o cálculo; o valor é arredondado **apenas na camada de apresentação** (frontend, até 2 casas decimais no padrão `pt-BR`).

---

## 2. Parâmetros Ilustrativos Centralizados

Os parâmetros estão centralizados em `backend/src/modules/search-radius/search-radius.constants.ts`:

| Valor do enum (`likelyTransport`) | Rótulo | Velocidade hipotética ilustrativa |
| --- | --- | --- |
| `walking` | A pé | `4 km/h` |
| `vehicle` | Veículo | `40 km/h` |
| `public-transport` | Transporte público | `25 km/h` |
| `unknown` | Desconhecido | Não aplicável (dados insuficientes) |

- Limite temporal demonstrativo (`MAX_ELAPSED_HOURS`): **24 horas**.
- Fuso horário padrão quando omitido (`DEFAULT_TIMEZONE`): **`UTC`** (o frontend envia automaticamente o fuso do navegador).

> As velocidades acima são **exclusivamente ilustrativas** e **não** devem ser interpretadas nem apresentadas como velocidades máximas reais, médias reais ou parâmetros cientificamente validados.

---

## 3. Regras de Negócio

1. **Conversão de fuso horário e relógio de referência:**
   - A data (`lastContactDate`) e o horário (`lastContactTime`) informados são convertidos para instante UTC considerando o campo `timezone` (aceita fuso IANA como `America/Sao_Paulo`, ou deslocamento ISO-8601 como `-03:00`, `+02:00`, `Z`).
   - O tempo decorrido é calculado em relação ao horário atual do servidor (`referenceTime`).
2. **Validação de entradas e minimização de dados (LGPD):**
   - O schema Zod utiliza `z.strictObject`, aceitando apenas `lastContactDate`, `lastContactTime`, `likelyTransport` e `timezone` (opcional).
   - Campos sensíveis ou desnecessários (como nomes, endereços, coordenadas, telefone) são rejeitados com `400 Dados inválidos`.
   - Datas inválidas no calendário (ex.: `2023-02-29`), horários inválidos (ex.: `24:00`), campos ausentes ou fusos inexistentes são rejeitados com `400`.
3. **Datas e horários futuros:**
   - Se o instante calculado de último contato for posterior ao horário atual do servidor ($\Delta t_{\text{ms}} < 0$), a requisição é rejeitada com `400` indicando `lastContactDate` ou `lastContactTime`.
4. **Tempo decorrido igual a zero:**
   - Quando $\Delta t_{\text{ms}} = 0$, a estimativa é válida e retorna `available: true` e `radiusKm: 0`.
5. **Tempo decorrido fracionário:**
   - Minutos e segundos são preservados integralmente no cálculo (ex.: 1 h 30 min = `1.5` horas; 15 min = `0.25` horas).
6. **Meio de deslocamento desconhecido (`unknown`):**
   - Retorna HTTP `200` com `available: false`, `status: "insufficient-data"`, `radiusKm: null`, `hypotheticalSpeedKmh: null` e mensagem informando que não há dados suficientes para estimar.
7. **Limite acima de 24 horas:**
   - Até exatamente 24 horas ($\Delta t_{\text{ms}} \le 24 \times 3\,600\,000$), a estimativa é calculada normalmente.
   - Acima de 24 horas ($\Delta t_{\text{ms}} > 24 \times 3\,600\,000$), retorna HTTP `200` com `available: false`, `status: "window-exceeded"`, `radiusKm: null` e o tempo decorrido real preservado, **sem limitar silenciosamente o resultado a 24 horas**.
8. **Independência em relação à publicação:**
   - No frontend, a indisponibilidade ou erro do cálculo **não impede** o envio do formulário de publicação nem altera as respostas preenchidas.
   - A estimativa **não é persistida** em banco nem exposta em endpoints públicos.

---

## 4. Hipóteses e Limitações

- **Hipótese de deslocamento contínuo:** assume movimento ininterrupto e em linha reta à velocidade constante adotada desde o instante do último contato.
- **Ausência de contexto geográfico e urbano:** não considera malha viária, transporte disponível, trânsito, relevo, rios, barreiras físicas ou fronteiras.
- **Ausência de fatores comportamentais:** não considera pausas, descanso, mudança de meio de deslocamento, acolhimento ou deslocamento por terceiros.
- **Caráter não preditivo:** é um exercício acadêmico determinístico; **não prevê paradeiro**, **não delimita área de busca real** e **não substitui o trabalho das autoridades policiais e de resgate**.

---

## 5. Contrato da API

- **Endpoint:** `POST /api/search-radius/calculate`
- **Autenticação:** obrigatória via header `Authorization: Bearer <token>` (middleware `authenticate`).
- **Especificação OpenAPI:** [`backend/openapi.yaml`](../backend/openapi.yaml).

### Campos de Entrada (`application/json`)

| Campo | Tipo | Obrigatório | Regra |
| --- | --- | --- | --- |
| `lastContactDate` | `string` | Sim | Data válida no formato `AAAA-MM-DD` |
| `lastContactTime` | `string` | Sim | Horário válido `HH:mm` ou `HH:mm:ss` |
| `likelyTransport` | `enum` | Sim | `walking`, `vehicle`, `public-transport`, `unknown` |
| `timezone` | `string` | Não | IANA (`America/Sao_Paulo`) ou offset (`-03:00`, `Z`). Padrão: `UTC` |

### Códigos de Resposta

- `200 OK`: cálculo executado (retorna `{ estimate }` com `available: true` ou `false`).
- `400 Bad Request`: falha de validação Zod, campos extras não permitidos ou data/horário futuro (`{ error: "Dados inválidos", details: [{ field, message }] }`).
- `401 Unauthorized`: token JWT ausente, malformado, inválido ou expirado.
- `500 Internal Server Error`: erro inesperado sem exposição de stack trace.

---

## 6. Exemplos com Dados Fictícios

### Exemplo 1 — Estimativa disponível (transporte público com fuso `-03:00`)

**Requisição (horário fictício do servidor: `2026-12-01T18:00:00.000Z`):**

```json
{
  "lastContactDate": "2026-12-01",
  "lastContactTime": "13:30",
  "likelyTransport": "public-transport",
  "timezone": "-03:00"
}
```

**Resposta (`200 OK`):**

```json
{
  "estimate": {
    "available": true,
    "status": "available",
    "unavailableReason": null,
    "likelyTransport": "public-transport",
    "transportLabel": "Transporte público",
    "hypotheticalSpeedKmh": 25,
    "radiusKm": 37.5,
    "elapsedTime": {
      "totalMilliseconds": 5400000,
      "totalSeconds": 5400,
      "totalMinutes": 90,
      "totalHours": 1.5,
      "hours": 1,
      "minutes": 30,
      "seconds": 0
    },
    "lastContactAt": "2026-12-01T16:30:00.000Z",
    "timezone": "-03:00",
    "referenceTime": "2026-12-01T18:00:00.000Z",
    "maxElapsedHours": 24,
    "isAcademicSimulation": true,
    "warnings": [
      "Simulação acadêmica meramente demonstrativa: não prevê a localização de uma pessoa, não delimita uma área de busca real e não substitui a atuação das autoridades competentes.",
      "As velocidades adotadas (a pé: 4 km/h; veículo: 40 km/h; transporte público: 25 km/h) são parâmetros exclusivamente ilustrativos e não representam velocidades máximas reais ou cientificamente validadas.",
      "O cálculo aplica a fórmula determinística raio = velocidade × tempo decorrido em horas, desconsiderando geografia, trânsito, relevo, paradas, barreiras físicas ou mudanças no meio de deslocamento."
    ]
  }
}
```

### Exemplo 2 — Deslocamento desconhecido (`200 OK`, indisponível)

**Requisição:**

```json
{
  "lastContactDate": "2026-12-01",
  "lastContactTime": "16:00",
  "likelyTransport": "unknown",
  "timezone": "UTC"
}
```

**Resposta (`200 OK`):**

```json
{
  "estimate": {
    "available": false,
    "status": "insufficient-data",
    "unavailableReason": "Não há dados suficientes para estimar o raio demonstrativo porque o meio de deslocamento foi informado como desconhecido.",
    "likelyTransport": "unknown",
    "transportLabel": "Desconhecido",
    "hypotheticalSpeedKmh": null,
    "radiusKm": null,
    "elapsedTime": {
      "totalMilliseconds": 7200000,
      "totalSeconds": 7200,
      "totalMinutes": 120,
      "totalHours": 2,
      "hours": 2,
      "minutes": 0,
      "seconds": 0
    },
    "lastContactAt": "2026-12-01T16:00:00.000Z",
    "timezone": "UTC",
    "referenceTime": "2026-12-01T18:00:00.000Z",
    "maxElapsedHours": 24,
    "isAcademicSimulation": true,
    "warnings": [
      "Simulação acadêmica meramente demonstrativa: não prevê a localização de uma pessoa, não delimita uma área de busca real e não substitui a atuação das autoridades competentes.",
      "As velocidades adotadas (a pé: 4 km/h; veículo: 40 km/h; transporte público: 25 km/h) são parâmetros exclusivamente ilustrativos e não representam velocidades máximas reais ou cientificamente validadas.",
      "O cálculo aplica a fórmula determinística raio = velocidade × tempo decorrido em horas, desconsiderando geografia, trânsito, relevo, paradas, barreiras físicas ou mudanças no meio de deslocamento."
    ]
  }
}
```

### Exemplo 3 — Acima de 24 horas (`200 OK`, indisponível sem limitação silenciosa)

**Requisição:**

```json
{
  "lastContactDate": "2026-11-30",
  "lastContactTime": "17:00",
  "likelyTransport": "vehicle",
  "timezone": "UTC"
}
```

**Resposta (`200 OK`):** `available: false`, `status: "window-exceeded"`, `radiusKm: null`, `hypotheticalSpeedKmh: 40`, `elapsedTime.totalHours: 25`.

### Exemplo 4 — Data ou horário futuro (`400 Bad Request`)

```json
{
  "error": "Dados inválidos",
  "details": [
    {
      "field": "lastContactTime",
      "message": "O horário do último contato não pode estar no futuro"
    }
  ]
}
```

---

## 7. Critérios de Aceite

- [x] Endpoint `POST /api/search-radius/calculate` protegido por JWT (`authenticate`).
- [x] Regras determinísticas com constantes centralizadas (`4`, `40`, `25` km/h) sem Machine Learning.
- [x] Tratamento de tempo zero, minutos/horas fracionários, fusos horários e limite de 24 horas sem limitação silenciosa.
- [x] Retorno explícito de indisponibilidade para `unknown` e `> 24h`, rejeição `400` para datas futuras, inválidas, ausentes e campos extras sensíveis.
- [x] Componente reutilizável integrado na etapa de Revisão do questionário com estados de carregamento, erro, indisponibilidade, recálculo e avisos acadêmicos claros.
- [x] Publicação do questionário preservada e independente da disponibilidade da estimativa.
- [x] Testes automatizados com relógio controlado cobrindo todos os cenários e verificações de build/lint/typecheck sem erros.

---

## 8. Comandos de Execução dos Testes e Validações

### Backend (a partir de `backend/`)

```bash
# Verificação de tipos TypeScript
npx tsc --noEmit

# Testes unitários do módulo search-radius (schema e service)
npx tsx --test src/modules/search-radius/search-radius.schema.test.ts src/modules/search-radius/search-radius.service.test.ts

# Todos os testes do backend (incluindo rotas HTTP com bind local)
npx tsx --test src/modules/search-radius/*.test.ts src/modules/publications/*.test.ts
```

### Frontend (a partir de `frontend/`)

```bash
# Lint (oxlint)
npm run lint

# Build de produção (tsc -b && vite build)
npm run build
```
