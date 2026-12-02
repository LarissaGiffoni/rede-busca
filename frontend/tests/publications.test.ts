import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatDateBR,
  formatLongDateBR,
  getInitials,
  isSafeHttpUrl,
} from '../src/components/publications/publicationFormatters.ts'

test('formata datas YYYY-MM-DD para o padrão pt-BR sem deslocamento de fuso', () => {
  assert.equal(formatDateBR('2026-11-28'), '28/11/2026')
  assert.equal(formatDateBR('2026-01-05T12:00:00.000Z'), '05/01/2026')
  assert.equal(formatDateBR(''), 'Não informado')
  assert.equal(formatLongDateBR('2026-11-28'), '28 de novembro de 2026')
})

test('valida URLs de imagem permitindo apenas http e https contra XSS', () => {
  assert.equal(isSafeHttpUrl('https://exemplo.com/foto.jpg'), true)
  assert.equal(isSafeHttpUrl('http://localhost:3000/foto.png'), true)
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false)
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false)
  assert.equal(isSafeHttpUrl(null), false)
  assert.equal(isSafeHttpUrl(''), false)
})

test('gera iniciais corretas para o placeholder editorial', () => {
  assert.equal(getInitials('Helena Costa'), 'HC')
  assert.equal(getInitials('Mateus Ferreira Lima'), 'ML')
  assert.equal(getInitials('Ana'), 'AN')
  assert.equal(getInitials('   '), 'RB')
})
