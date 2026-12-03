import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, LockKeyhole } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../services/api'
import { publishQuestionnaire } from '../services/publications.service'
import FormField from '../components/questionnaire/FormField'
import PhotoPicker from '../components/questionnaire/PhotoPicker'
import PrivacyAnswerField from '../components/questionnaire/PrivacyAnswerField'
import QuestionnaireHeader from '../components/questionnaire/QuestionnaireHeader'
import SearchRadiusEstimate from '../components/questionnaire/SearchRadiusEstimate'
import GeolocationDemoPreview from '../components/geolocation/GeolocationDemoPreview'
import {
  initialQuestionnaire,
  questionnaireSteps,
  type InMemoryPhoto,
  type MissingPersonQuestionnaire,
  type SensitiveAnswer,
  type TransportMode,
  type YesNoPrefer,
} from '../types/questionnaire'

type FieldErrors = Record<string, string>

const stepFields: ReadonlyArray<ReadonlyArray<string>> = [
  ['personName', 'age', 'height', 'physicalCharacteristics', 'distinguishingMarks'],
  ['lastContactDate', 'lastContactTime', 'state', 'city', 'neighborhood', 'lastKnownAddress',
    'clothing', 'circumstances', 'likelyTransport'],
  ['healthConditions', 'continuousMedication', 'mobilityDifficulty', 'memoryOrDisorientation',
    'disappearanceHistory', 'otherRelevantInformation'],
  ['informantName', 'relationship', 'contactPhone', 'hasPoliceReport', 'policeReportNumber',
    'responsibilityConfirmed', 'legalGuardianConsent'],
] satisfies (keyof MissingPersonQuestionnaire)[][]

const stateOptions = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO',
]

function localDateValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function displayDate(value: string) {
  if (!value) return 'Não informado'
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR').format(new Date(year, month - 1, day))
}

function displayAnswer(answer: SensitiveAnswer) {
  if (answer.preferNotToSay) return 'Preferiu não informar'
  return answer.value.trim() || 'Não informado'
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="review-line">
      <dt>{label}</dt>
      <dd>{value || 'Não informado'}</dd>
    </div>
  )
}

function ReviewSection({
  title,
  description,
  onEdit,
  children,
}: {
  title: string
  description?: string
  onEdit: () => void
  children: ReactNode
}) {
  return (
    <section className="review-section">
      <div className="review-section-heading">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <button className="review-edit-button" type="button" onClick={onEdit}>
          Editar
        </button>
      </div>
      {children}
    </section>
  )
}

function MissingPersonFormPage() {
  const navigate = useNavigate()
  const { token, user, signIn } = useAuth()
  const requestLock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [renewSession, setRenewSession] = useState(false)
  const [notice, setNotice] = useState('')
  const [step, setStep] = useState(0)
  const [answers, setAnswers] =
    useState<MissingPersonQuestionnaire>(initialQuestionnaire)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [photos, setPhotos] = useState<InMemoryPhoto[]>([])
  const [mainPhotoId, setMainPhotoId] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState('')
  const photosRef = useRef<InMemoryPhoto[]>([])
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    photosRef.current = photos
  }, [photos])

  useEffect(() => {
    stepHeadingRef.current?.focus()
  }, [step])

  useEffect(
    () => () => {
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl))
    },
    [],
  )

  const updateAnswer = <K extends keyof MissingPersonQuestionnaire>(
    key: K,
    value: MissingPersonQuestionnaire[K],
  ) => {
    setAnswers((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: '' }))
  }

  const updateSensitiveAnswer = (
    key:
      | 'healthConditions'
      | 'continuousMedication'
      | 'mobilityDifficulty'
      | 'memoryOrDisorientation'
      | 'disappearanceHistory'
      | 'otherRelevantInformation',
    value: SensitiveAnswer,
  ) => updateAnswer(key, value)

  const validateStep = () => {
    const currentFields = stepFields[step] ?? []
    const nextErrors: FieldErrors = Object.fromEntries(
      Object.entries(errors).filter(([field, value]) => value && !currentFields.includes(field)),
    )
    if (step === 0) {
      if (!answers.personName.trim()) nextErrors.personName = 'Informe o nome completo.'
      const age = Number(answers.age)
      if (!answers.age.trim()) {
        nextErrors.age = 'Informe a idade.'
      } else if (!Number.isInteger(age) || age < 0 || age > 120) {
        nextErrors.age = 'Informe uma idade válida entre 0 e 120 anos.'
      }
    }

    if (step === 1) {
      if (!answers.lastContactDate) {
        nextErrors.lastContactDate = 'Informe a data do último contato.'
      } else if (answers.lastContactDate > localDateValue(new Date())) {
        nextErrors.lastContactDate = 'A data do desaparecimento não pode ser futura.'
      }
      if (!answers.lastContactTime) nextErrors.lastContactTime = 'Informe o horário aproximado.'
      if (!answers.state) nextErrors.state = 'Selecione o estado.'
      if (!answers.city.trim()) nextErrors.city = 'Informe a cidade.'
      if (!answers.neighborhood.trim()) nextErrors.neighborhood = 'Informe o bairro.'

      if (
        answers.lastContactDate === localDateValue(new Date()) &&
        answers.lastContactTime
      ) {
        const [hour, minute] = answers.lastContactTime.split(':').map(Number)
        const selected = new Date()
        selected.setHours(hour, minute, 0, 0)
        if (selected > new Date()) {
          nextErrors.lastContactTime = 'O horário não pode estar no futuro.'
        }
      }
    }

    if (step === 3) {
      if (!answers.responsibilityConfirmed) {
        nextErrors.responsibilityConfirmed =
          'É necessário confirmar a responsabilidade pelas informações.'
      }
      if (
        Number(answers.age) < 18 &&
        !answers.legalGuardianConsent
      ) {
        nextErrors.legalGuardianConsent =
          'Para menores de 18 anos, confirme a autorização do responsável legal.'
      }
    }

    setErrors(nextErrors)
    return !currentFields.some(field => nextErrors[field])
  }

  const handleContinue = () => {
    if (!validateStep()) return
    setStep((current) => Math.min(current + 1, questionnaireSteps.length - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleBack = () => {
    setStep((current) => Math.max(current - 1, 0))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goToStep = (target: number) => {
    if (target >= step || requestLock.current) return
    setStep(target)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleAddPhotos = (fileList: FileList | null, replaceId?: string) => {
    if (!fileList) return
    const selected = Array.from(fileList)
    const availableSlots = replaceId ? 1 : 3 - photos.length
    const accepted: File[] = []
    let message = ''

    for (const file of selected) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        message = 'Formato não aceito. Escolha arquivos JPEG, PNG ou WebP.'
        continue
      }
      if (!file.size) {
        message = 'O arquivo selecionado está vazio.'
        continue
      }
      if (file.size > 5 * 1024 * 1024) {
        message = 'Cada imagem deve ter no máximo 5 MB.'
        continue
      }
      if (accepted.length >= availableSlots) {
        message = 'É possível selecionar até três imagens.'
        continue
      }
      accepted.push(file)
    }

    const newPhotos = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
    }))

    if (replaceId && newPhotos[0]) {
      const replacement = newPhotos[0]
      const original = photos.find((photo) => photo.id === replaceId)
      if (original) URL.revokeObjectURL(original.previewUrl)
      setPhotos((current) => current.map((photo) => photo.id === replaceId ? replacement : photo))
      setMainPhotoId((current) => current === replaceId ? replacement.id : current)
    } else if (newPhotos.length > 0) {
      setPhotos((current) => [...current, ...newPhotos])
      setMainPhotoId((current) => current ?? newPhotos[0].id)
    }
    setPhotoError(message)
  }

  const handleRemovePhoto = (id: string) => {
    const photo = photos.find((item) => item.id === id)
    if (photo) URL.revokeObjectURL(photo.previewUrl)
    const remaining = photos.filter((item) => item.id !== id)
    setPhotos(remaining)
    setPhotoError('')
    if (mainPhotoId === id) setMainPhotoId(remaining[0]?.id ?? null)
  }

  const currentDate = localDateValue(new Date())
  const age = Number(answers.age)
  const isMinor = answers.age !== '' && age < 18
  const mainPhoto = photos.find((photo) => photo.id === mainPhotoId)

  const privateLocation = [answers.neighborhood, answers.city, answers.state]
    .filter(Boolean)
    .join(' · ')

  const handleExit = () => {
    navigate('/dashboard')
  }

  const handlePublish = async () => {
    if (requestLock.current || renewSession) return
    if (!token) {
      setRenewSession(true)
      return
    }
    requestLock.current = true
    setBusy(true)
    setNotice('')
    try {
      const orderedPhotos = mainPhoto ? [mainPhoto, ...photos.filter((photo) => photo.id !== mainPhoto.id)] : photos
      const { id } = await publishQuestionnaire(answers, token, orderedPhotos.map((photo) => photo.file))
      navigate(`/publicacoes/${id}`, {
        replace: true,
        state: { created: true, from: 'feed' },
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        const fieldErrors: FieldErrors = {}
        let firstStep = step
        for (const detail of error.details) {
          const field = detail.field.replace(/^privateDetails\./, '').replace(/PreferNotToSay$/, '')
          const target = stepFields.findIndex(fields => fields.includes(field))
          if (target >= 0) {
            fieldErrors[field] = detail.message
            firstStep = Math.min(firstStep, target)
          }
        }
        const uploadError = error.details.find((detail) => detail.field === 'photos')
        if (uploadError) {
          setPhotoError(uploadError.message)
          firstStep = Math.min(firstStep, 4)
        }
        setErrors(fieldErrors)
        setStep(firstStep)
        setNotice(firstStep < step ? 'Revise os campos indicados antes de publicar.' : error.message)
      } else if (error instanceof ApiError && error.status === 413) {
        setPhotoError(error.message)
        setStep(4)
      } else if (error instanceof ApiError && error.status === 503) {
        setNotice(error.message)
      } else if (error instanceof ApiError && error.status === 401) {
        setRenewSession(true)
        setNotice('Sua sessão expirou. Entre novamente para continuar com estas respostas.')
      } else {
        setNotice('Não foi possível confirmar a publicação. Confira sua conexão e verifique se o registro foi criado antes de tentar novamente.')
      }
    } finally {
      requestLock.current = false
      setBusy(false)
    }
  }

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <>
            <FormField
              label="Nome completo da pessoa desaparecida"
              htmlFor="person-name"
              required
              error={errors.personName}
            >
              <input
                id="person-name"
                className="question-control"
                autoComplete="off"
                required
                value={answers.personName}
                onChange={(event) => updateAnswer('personName', event.target.value)}
                aria-invalid={Boolean(errors.personName)}
                aria-describedby={errors.personName ? 'person-name-error' : undefined}
              />
            </FormField>
            <div className="question-grid question-grid-two">
              <FormField
                label="Idade"
                htmlFor="person-age"
                required
                error={errors.age}
              >
                <input
                  id="person-age"
                  className="question-control"
                  type="number"
                  min="0"
                  max="120"
                  inputMode="numeric"
                  required
                  value={answers.age}
                  onChange={(event) => updateAnswer('age', event.target.value)}
                  aria-invalid={Boolean(errors.age)}
                  aria-describedby={errors.age ? 'person-age-error' : undefined}
                />
              </FormField>
              <FormField label="Altura aproximada" htmlFor="person-height" error={errors.height} hint="Ex.: 1,70 m">
                <input
                  id="person-height"
                  className="question-control"
                  maxLength={20}
                  aria-invalid={Boolean(errors.height)}
                  aria-describedby={errors.height ? 'person-height-error' : undefined}
                  value={answers.height}
                  onChange={(event) => updateAnswer('height', event.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Características físicas" htmlFor="physical-characteristics" error={errors.physicalCharacteristics}>
              <textarea
                id="physical-characteristics"
                className="question-control question-textarea"
                rows={3}
                aria-invalid={Boolean(errors.physicalCharacteristics)}
                aria-describedby={errors.physicalCharacteristics ? 'physical-characteristics-error' : undefined}
                value={answers.physicalCharacteristics}
                onChange={(event) =>
                  updateAnswer('physicalCharacteristics', event.target.value)
                }
                placeholder="Descreva, por exemplo, cabelo, olhos ou compleição."
              />
            </FormField>
            <FormField
              label="Sinais particulares"
              htmlFor="distinguishing-marks" error={errors.distinguishingMarks}
              hint="Tatuagens, cicatrizes, marcas de nascença ou outros detalhes."
            >
              <textarea
                id="distinguishing-marks"
                className="question-control question-textarea"
                rows={3}
                aria-invalid={Boolean(errors.distinguishingMarks)}
                aria-describedby={errors.distinguishingMarks ? 'distinguishing-marks-error' : undefined}
                value={answers.distinguishingMarks}
                onChange={(event) =>
                  updateAnswer('distinguishingMarks', event.target.value)
                }
              />
            </FormField>
          </>
        )
      case 1:
        return (
          <>
            <div className="question-grid question-grid-two">
              <FormField
                label="Data do último contato"
                htmlFor="last-contact-date"
                required
                error={errors.lastContactDate}
              >
                <input
                  id="last-contact-date"
                  className="question-control"
                  type="date"
                  max={currentDate}
                  required
                  value={answers.lastContactDate}
                  onChange={(event) => updateAnswer('lastContactDate', event.target.value)}
                  aria-invalid={Boolean(errors.lastContactDate)}
                  aria-describedby={errors.lastContactDate ? 'last-contact-date-error' : undefined}
                />
              </FormField>
              <FormField
                label="Horário aproximado"
                htmlFor="last-contact-time"
                required
                error={errors.lastContactTime}
              >
                <input
                  id="last-contact-time"
                  className="question-control"
                  type="time"
                  required
                  value={answers.lastContactTime}
                  onChange={(event) => updateAnswer('lastContactTime', event.target.value)}
                  aria-invalid={Boolean(errors.lastContactTime)}
                  aria-describedby={errors.lastContactTime ? 'last-contact-time-error' : undefined}
                />
              </FormField>
            </div>
            <div className="question-grid question-grid-three">
              <FormField label="Estado" htmlFor="location-state" required error={errors.state}>
                <select
                  id="location-state"
                  className="question-control"
                  required
                  value={answers.state}
                  onChange={(event) => updateAnswer('state', event.target.value)}
                  aria-invalid={Boolean(errors.state)}
                  aria-describedby={errors.state ? 'location-state-error' : undefined}
                >
                  <option value="">Selecione</option>
                  {stateOptions.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Cidade" htmlFor="location-city" required error={errors.city}>
                <input
                  id="location-city"
                  className="question-control"
                  required
                  value={answers.city}
                  onChange={(event) => updateAnswer('city', event.target.value)}
                  aria-invalid={Boolean(errors.city)}
                  aria-describedby={errors.city ? 'location-city-error' : undefined}
                />
              </FormField>
              <FormField
                label="Bairro"
                htmlFor="location-neighborhood"
                required
                error={errors.neighborhood}
              >
                <input
                  id="location-neighborhood"
                  className="question-control"
                  required
                  value={answers.neighborhood}
                  onChange={(event) => updateAnswer('neighborhood', event.target.value)}
                  aria-invalid={Boolean(errors.neighborhood)}
                  aria-describedby={errors.neighborhood ? 'location-neighborhood-error' : undefined}
                />
              </FormField>
            </div>
            <div className="question-private-box">
              <LockKeyhole size={16} aria-hidden="true" />
              <div>
                <strong>Endereço conhecido — informação privada</strong>
                <p>Este dado não será exibido na prévia pública.</p>
              </div>
            </div>
            <FormField label="Último endereço conhecido" htmlFor="last-address" error={errors.lastKnownAddress}>
              <input
                id="last-address"
                className="question-control"
                autoComplete="off"
                aria-invalid={Boolean(errors.lastKnownAddress)}
                aria-describedby={errors.lastKnownAddress ? 'last-address-error' : undefined}
                value={answers.lastKnownAddress}
                onChange={(event) => updateAnswer('lastKnownAddress', event.target.value)}
              />
            </FormField>
            <FormField label="Roupa utilizada" htmlFor="clothing" error={errors.clothing}>
              <textarea
                id="clothing"
                className="question-control question-textarea"
                rows={2}
                aria-invalid={Boolean(errors.clothing)}
                aria-describedby={errors.clothing ? 'clothing-error' : undefined}
                value={answers.clothing}
                onChange={(event) => updateAnswer('clothing', event.target.value)}
              />
            </FormField>
            <FormField label="Descrição das circunstâncias" htmlFor="circumstances" error={errors.circumstances}>
              <textarea
                id="circumstances"
                className="question-control question-textarea"
                rows={4}
                aria-invalid={Boolean(errors.circumstances)}
                aria-describedby={errors.circumstances ? 'circumstances-error' : undefined}
                value={answers.circumstances}
                onChange={(event) => updateAnswer('circumstances', event.target.value)}
              />
            </FormField>
            <FormField label="Meio de deslocamento provável" htmlFor="likely-transport" error={errors.likelyTransport}>
              <select
                id="likely-transport"
                className="question-control"
                aria-invalid={Boolean(errors.likelyTransport)}
                aria-describedby={errors.likelyTransport ? 'likely-transport-error' : undefined}
                value={answers.likelyTransport}
                onChange={(event) =>
                  updateAnswer('likelyTransport', event.target.value as TransportMode | '')
                }
              >
                <option value="">Selecione, se souber</option>
                <option value="walking">A pé</option>
                <option value="vehicle">Veículo</option>
                <option value="public-transport">Transporte público</option>
                <option value="unknown">Desconhecido</option>
              </select>
            </FormField>
          </>
        )
      case 2:
        return (
          <>
            <div className="question-private-notice" role="note">
              <LockKeyhole size={17} aria-hidden="true" />
              <p>
                <strong>Informações privadas.</strong> O conteúdo desta etapa não será publicado
                nem exibido na prévia pública.
              </p>
            </div>
            <PrivacyAnswerField
              id="health-conditions"
              label="Condições de saúde"
              answer={answers.healthConditions}
              error={errors.healthConditions}
              onChange={(value) => updateSensitiveAnswer('healthConditions', value)}
            />
            <PrivacyAnswerField
              id="continuous-medication"
              label="Uso de medicamentos contínuos"
              answer={answers.continuousMedication}
              error={errors.continuousMedication}
              onChange={(value) => updateSensitiveAnswer('continuousMedication', value)}
            />
            <PrivacyAnswerField
              id="mobility-difficulty"
              label="Dificuldade de locomoção"
              answer={answers.mobilityDifficulty}
              error={errors.mobilityDifficulty}
              onChange={(value) => updateSensitiveAnswer('mobilityDifficulty', value)}
            />
            <PrivacyAnswerField
              id="memory-orientation"
              label="Problemas de memória ou desorientação"
              answer={answers.memoryOrDisorientation}
              error={errors.memoryOrDisorientation}
              onChange={(value) => updateSensitiveAnswer('memoryOrDisorientation', value)}
            />
            <PrivacyAnswerField
              id="disappearance-history"
              label="Histórico de desaparecimento"
              answer={answers.disappearanceHistory}
              error={errors.disappearanceHistory}
              onChange={(value) => updateSensitiveAnswer('disappearanceHistory', value)}
            />
            <PrivacyAnswerField
              id="other-relevant"
              label="Outras informações relevantes"
              answer={answers.otherRelevantInformation}
              error={errors.otherRelevantInformation}
              onChange={(value) => updateSensitiveAnswer('otherRelevantInformation', value)}
            />
          </>
        )
      case 3:
        return (
          <>
            <div className="question-emergency" role="note">
              <AlertTriangle size={19} aria-hidden="true" />
              <p>
                <strong>Procure as autoridades imediatamente.</strong> Não é necessário esperar
                24 horas para registrar um desaparecimento.
              </p>
            </div>
            <FormField label="Nome do informante" htmlFor="informant-name" error={errors.informantName}>
              <input
                id="informant-name"
                className="question-control"
                autoComplete="name"
                aria-invalid={Boolean(errors.informantName)}
                aria-describedby={errors.informantName ? 'informant-name-error' : undefined}
                value={answers.informantName}
                onChange={(event) => updateAnswer('informantName', event.target.value)}
              />
            </FormField>
            <div className="question-grid question-grid-two">
              <FormField label="Grau de parentesco ou vínculo" htmlFor="relationship" error={errors.relationship}>
                <input
                  id="relationship"
                  className="question-control"
                  aria-invalid={Boolean(errors.relationship)}
                  aria-describedby={errors.relationship ? 'relationship-error' : undefined}
                  value={answers.relationship}
                  onChange={(event) => updateAnswer('relationship', event.target.value)}
                />
              </FormField>
              <FormField
                label="Telefone de contato"
                htmlFor="contact-phone" error={errors.contactPhone}
                hint="Privado — não será exibido publicamente."
              >
                <input
                  id="contact-phone"
                  className="question-control"
                  type="tel"
                  autoComplete="tel"
                  aria-invalid={Boolean(errors.contactPhone)}
                  aria-describedby={errors.contactPhone ? 'contact-phone-error' : undefined}
                  value={answers.contactPhone}
                  onChange={(event) => updateAnswer('contactPhone', event.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Possui boletim de ocorrência?" htmlFor="police-report" error={errors.hasPoliceReport}>
              <select
                id="police-report"
                className="question-control"
                aria-invalid={Boolean(errors.hasPoliceReport)}
                aria-describedby={errors.hasPoliceReport ? 'police-report-error' : undefined}
                value={answers.hasPoliceReport}
                onChange={(event) =>
                  updateAnswer('hasPoliceReport', event.target.value as YesNoPrefer | '')
                }
              >
                <option value="">Selecione, se desejar</option>
                <option value="yes">Sim</option>
                <option value="no">Não</option>
                <option value="prefer-not-to-say">Prefiro não informar</option>
              </select>
            </FormField>
            {answers.hasPoliceReport === 'yes' && (
              <FormField
                label="Número do boletim"
                htmlFor="police-report-number" error={errors.policeReportNumber}
                hint="Opcional e privado."
              >
                <input
                  id="police-report-number"
                  className="question-control"
                  aria-invalid={Boolean(errors.policeReportNumber)}
                  aria-describedby={errors.policeReportNumber ? 'police-report-number-error' : undefined}
                  value={answers.policeReportNumber}
                  onChange={(event) =>
                    updateAnswer('policeReportNumber', event.target.value)
                  }
                />
              </FormField>
            )}
            <label className="question-check-line declaration-line">
              <input
                type="checkbox"
                checked={answers.responsibilityConfirmed}
                onChange={(event) =>
                  updateAnswer('responsibilityConfirmed', event.target.checked)
                }
                aria-invalid={Boolean(errors.responsibilityConfirmed)}
              />
              <span>
                Declaro que as informações fornecidas são verdadeiras e assumo responsabilidade
                por elas. <span className="question-required">*</span>
              </span>
            </label>
            {errors.responsibilityConfirmed && (
              <p className="question-error" role="alert">{errors.responsibilityConfirmed}</p>
            )}
            {isMinor && (
              <>
                <label className="question-check-line declaration-line">
                  <input
                    type="checkbox"
                    checked={answers.legalGuardianConsent}
                    onChange={(event) =>
                      updateAnswer('legalGuardianConsent', event.target.checked)
                    }
                    aria-invalid={Boolean(errors.legalGuardianConsent)}
                  />
                  <span>
                    Sou responsável legal pela pessoa menor de 18 anos e autorizo este registro.
                    <span className="question-required"> *</span>
                  </span>
                </label>
                {errors.legalGuardianConsent && (
                  <p className="question-error" role="alert">{errors.legalGuardianConsent}</p>
                )}
              </>
            )}
          </>
        )
      case 4:
        return (
          <>
            <p className="question-intro">
              Ao publicar, as fotografias serão armazenadas e ficarão visíveis apenas para sua conta.
              Selecione somente imagens que você tem autorização para usar.
            </p>
            <PhotoPicker
              photos={photos}
              mainPhotoId={mainPhotoId}
              error={photoError}
              onSelectFiles={handleAddPhotos}
              onRemove={handleRemovePhoto}
              onSelectMain={setMainPhotoId}
            />
          </>
        )
      default:
        return (
          <div className="question-review">
            <div className="question-private-notice" role="note">
              <LockKeyhole size={17} aria-hidden="true" />
              <p>
                Revise as informações. Os dados privados estão separados e não fazem parte da
                prévia pública.
              </p>
            </div>
            <ReviewSection
              title="Identificação"
              description="Informações públicas sobre a pessoa."
              onEdit={() => goToStep(0)}
            >
              <dl className="review-list">
                <SummaryLine label="Nome" value={answers.personName} />
                <SummaryLine label="Idade" value={`${answers.age} anos`} />
                <SummaryLine label="Altura" value={answers.height} />
                <SummaryLine label="Características físicas" value={answers.physicalCharacteristics} />
                <SummaryLine label="Sinais particulares" value={answers.distinguishingMarks} />
              </dl>
            </ReviewSection>
            <ReviewSection
              title="Circunstâncias"
              description="Informações públicas sobre o último contato."
              onEdit={() => goToStep(1)}
            >
              <dl className="review-list">
                <SummaryLine
                  label="Último contato"
                  value={`${displayDate(answers.lastContactDate)}${answers.lastContactTime ? ` · ${answers.lastContactTime}` : ''}`}
                />
                <SummaryLine label="Localidade" value={privateLocation} />
                <SummaryLine label="Roupa utilizada" value={answers.clothing} />
                <SummaryLine label="Circunstâncias" value={answers.circumstances} />
                <SummaryLine
                  label="Deslocamento provável"
                  value={{
                    walking: 'A pé',
                    vehicle: 'Veículo',
                    'public-transport': 'Transporte público',
                    unknown: 'Desconhecido',
                  }[answers.likelyTransport as TransportMode] ?? 'Não informado'}
                />
              </dl>
              {mainPhoto && (
                <figure className="review-main-photo">
                  <img src={mainPhoto.previewUrl} alt="Fotografia principal selecionada" />
                  <figcaption>Fotografia principal · {mainPhoto.file.name}</figcaption>
                </figure>
              )}
            </ReviewSection>
            <SearchRadiusEstimate
              lastContactDate={answers.lastContactDate}
              lastContactTime={answers.lastContactTime}
              likelyTransport={answers.likelyTransport}
              token={token}
              onEditCircumstances={() => goToStep(1)}
            />
            <ReviewSection
              title="Informações complementares privadas"
              description="Estas respostas serão salvas como informações privadas."
              onEdit={() => goToStep(2)}
            >
              <dl className="review-list">
                <SummaryLine label="Condições de saúde" value={displayAnswer(answers.healthConditions)} />
                <SummaryLine label="Medicamentos contínuos" value={displayAnswer(answers.continuousMedication)} />
                <SummaryLine label="Dificuldade de locomoção" value={displayAnswer(answers.mobilityDifficulty)} />
                <SummaryLine label="Memória ou desorientação" value={displayAnswer(answers.memoryOrDisorientation)} />
                <SummaryLine label="Histórico de desaparecimento" value={displayAnswer(answers.disappearanceHistory)} />
                <SummaryLine label="Outras informações" value={displayAnswer(answers.otherRelevantInformation)} />
              </dl>
              <div className="review-local-note">
                <LockKeyhole size={15} aria-hidden="true" />
                Essas respostas ficam fora da publicação pública.
              </div>
            </ReviewSection>
            <ReviewSection
              title="Endereço conhecido — privado"
              description="Este endereço não será exibido publicamente."
              onEdit={() => goToStep(1)}
            >
              <dl className="review-list">
                <SummaryLine label="Último endereço conhecido" value={answers.lastKnownAddress} />
              </dl>
            </ReviewSection>
            <ReviewSection
              title="Informações do responsável"
              description="Dados de contato privados, não incluídos na prévia pública."
              onEdit={() => goToStep(3)}
            >
              <dl className="review-list">
                <SummaryLine label="Nome do informante" value={answers.informantName} />
                <SummaryLine label="Vínculo" value={answers.relationship} />
                <SummaryLine label="Telefone" value={answers.contactPhone} />
                <SummaryLine
                  label="Boletim de ocorrência"
                  value={{
                    yes: 'Sim',
                    no: 'Não',
                    'prefer-not-to-say': 'Preferiu não informar',
                  }[answers.hasPoliceReport as YesNoPrefer] ?? 'Não informado'}
                />
                {answers.hasPoliceReport === 'yes' && (
                  <SummaryLine label="Número do boletim" value={answers.policeReportNumber} />
                )}
                <SummaryLine
                  label="Declaração de responsabilidade"
                  value={answers.responsibilityConfirmed ? 'Confirmada' : 'Não confirmada'}
                />
                {isMinor && (
                  <SummaryLine
                    label="Consentimento do responsável legal"
                    value={answers.legalGuardianConsent ? 'Confirmado' : 'Não confirmado'}
                  />
                )}
              </dl>
            </ReviewSection>
            <ReviewSection
              title="Fotografias"
              description={`${photos.length} imagem(ns) selecionada(s) para envio privado.`}
              onEdit={() => goToStep(4)}
            >
              {photos.length > 0 ? (
                <ul className="review-photo-list">
                  {photos.map((photo) => (
                    <li key={photo.id}>
                      <img src={photo.previewUrl} alt={`Prévia de ${photo.file.name}`} />
                      <span>
                        {photo.file.name}
                        {photo.id === mainPhotoId ? ' · Principal' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="question-hint">Nenhuma fotografia selecionada.</p>
              )}
            </ReviewSection>
            <GeolocationDemoPreview />
            <section className="review-preview" aria-labelledby="publication-preview-heading">
              <p className="question-step-kicker">Prévia da publicação</p>
              <h3 id="publication-preview-heading">
                {answers.personName || 'Nome da pessoa'}
                {answers.age ? `, ${answers.age} anos` : ''}
              </h3>
              <p>
                {[answers.city, answers.state].filter(Boolean).join(' · ') || 'Localidade não informada'}
                {answers.lastContactDate
                  ? ` · último contato em ${displayDate(answers.lastContactDate)}`
                  : ''}
              </p>
              <p className="publication-unavailable">
                As fotos selecionadas não serão salvas com a publicação.
              </p>
              {renewSession && user ? (
                <form onSubmit={async event => {
                  event.preventDefault()
                  if (requestLock.current) return
                  const form = event.currentTarget
                  const password = String(new FormData(form).get('password') ?? '')
                  form.reset()
                  requestLock.current = true
                  setBusy(true)
                  try {
                    await signIn({ email: user.email, password })
                    setRenewSession(false)
                    setNotice('Sessão renovada. Confirme o envio quando estiver pronto.')
                  } catch (error) {
                    setNotice(error instanceof ApiError ? error.message : 'Não foi possível renovar a sessão.')
                  } finally {
                    requestLock.current = false
                    setBusy(false)
                  }
                }}>
                  <label htmlFor="session-password">Senha de {user.email}</label>
                  <input className="question-control" id="session-password" name="password"
                    type="password" autoComplete="current-password" required disabled={busy} />
                  <button className="question-continue" disabled={busy}>Renovar sessão</button>
                </form>
              ) : (
                <button className="question-continue" type="button" onClick={handlePublish}
                  disabled={busy} aria-busy={busy}>
                  {busy ? 'Publicando…' : 'Publicar'}
                </button>
              )}
            </section>
          </div>
        )
    }
  }

  return (
    <main className="questionnaire-shell">
      <QuestionnaireHeader />
      <div className="questionnaire-container">
        <div className="questionnaire-title-row">
          <div>
            <p className="dashboard-eyebrow">Registro responsável</p>
            <h1 className="questionnaire-title">Registrar desaparecimento</h1>
            <p className="questionnaire-lede">
              Compartilhe as informações com cuidado. Campos privados estão identificados e não
              serão publicados.
            </p>
          </div>
          <button className="questionnaire-exit" type="button" onClick={handleExit} disabled={busy}>
            Voltar para publicações
          </button>
        </div>

        <nav className="question-progress" aria-label="Progresso do questionário">
          <ol>
            {questionnaireSteps.map((label, index) => (
              <li
                key={label}
                className={index === step ? 'is-current' : index < step ? 'is-complete' : ''}
                aria-current={index === step ? 'step' : undefined}
              >
                <span className="progress-number">
                  {index < step ? <Check size={14} aria-hidden="true" /> : `0${index + 1}`}
                </span>
                <span className="progress-label">{label}</span>
              </li>
            ))}
          </ol>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Progresso do questionário"
            aria-valuemin={1}
            aria-valuemax={questionnaireSteps.length}
            aria-valuenow={step + 1}
          >
            <span style={{ width: `${((step + 1) / questionnaireSteps.length) * 100}%` }} />
          </div>
        </nav>

        <section className="questionnaire-panel" aria-labelledby="step-heading">
          <header className="questionnaire-step-heading">
            <div>
              <p className="question-step-kicker">Etapa 0{step + 1} de 06</p>
              <h2 id="step-heading" ref={stepHeadingRef} tabIndex={-1}>
                {questionnaireSteps[step]}
              </h2>
            </div>
            {step < 5 && (
              <p className="question-step-required">
                <span className="question-required">*</span> Campos obrigatórios
              </p>
            )}
          </header>

          {notice && <p role="status">{notice}</p>}
          <div className="questionnaire-fields" key={step}>
            {renderStep()}
          </div>

          <div className="questionnaire-actions">
            <button
              className="question-back"
              type="button"
              onClick={handleBack}
              disabled={step === 0 || busy}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Voltar
            </button>
            {step < 5 && (
              <button className="question-continue" type="button" onClick={handleContinue}>
                Continuar
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        <p className="questionnaire-footer-note">
          <LockKeyhole size={14} aria-hidden="true" />
          O rascunho fica nesta página até você publicar ou sair.
        </p>
        <footer className="dashboard-footer">
          <span>Rede Busca</span>
          <span>Informação e apoio</span>
        </footer>
      </div>
      <span className="visually-hidden" aria-live="polite">
        Etapa {step + 1} de {questionnaireSteps.length}: {questionnaireSteps[step]}
      </span>
    </main>
  )
}

export default MissingPersonFormPage
