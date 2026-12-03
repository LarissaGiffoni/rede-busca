import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatDateBR,
  formatLongDateBR,
  getInitials,
} from '../src/components/publications/publicationFormatters.ts'
import { isPublicationPhotoPath } from '../src/types/publication.ts'

test('formata datas YYYY-MM-DD para o padrão pt-BR sem deslocamento de fuso', () => {
  assert.equal(formatDateBR('2026-11-28'), '28/11/2026')
  assert.equal(formatDateBR('2026-01-05T12:00:00.000Z'), '05/01/2026')
  assert.equal(formatDateBR(''), 'Não informado')
  assert.equal(formatLongDateBR('2026-11-28'), '28 de novembro de 2026')
})

test('restringe a leitura com JWT aos caminhos de fotografias da API', () => {
  const path = '/api/publications/10000000-0000-4000-8000-000000000001/photos'
  assert.equal(isPublicationPhotoPath(`${path}/0`), true)
  assert.equal(isPublicationPhotoPath(`${path}/3`), false)
  assert.equal(isPublicationPhotoPath(`${path}/0?auth=token`), false)
  assert.equal(isPublicationPhotoPath(`${path}/../status`), false)
  assert.equal(isPublicationPhotoPath(`https://exemplo.com${path}/0`), false)
  assert.equal(isPublicationPhotoPath('data:text/html,<script>alert(1)</script>'), false)
  assert.equal(isPublicationPhotoPath(null), false)
})

test('gera iniciais corretas para o placeholder editorial', () => {
  assert.equal(getInitials('Helena Costa'), 'HC')
  assert.equal(getInitials('Mateus Ferreira Lima'), 'ML')
  assert.equal(getInitials('Ana'), 'AN')
  assert.equal(getInitials('   '), 'RB')
})
