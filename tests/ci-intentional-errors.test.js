import { describe, expect, it } from 'vitest'

// Arquivo temporário com erros propositais para validar os checks de CI (ESLint, Prettier e Vitest)
describe('erros propositais para validação do CI', () => {
  it('teste proposital sem asserção e com variável não usada', () => {
    const   erroDeFormatacaoESLint = 'sem ponto e virgula e aspas simples'
  })

  it('título duplicado proposital', () => {
    expect(1 + 1).toBe(3)
  })

  it('título duplicado proposital', () => {
    expect(true).toBe(true)
  })
})
