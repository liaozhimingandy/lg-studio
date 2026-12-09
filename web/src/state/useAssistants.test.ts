import { beforeEach, describe, expect, test } from 'vitest'
import { readStoredAssistant, storeStoredAssistant } from './useAssistants'

const A = 'http://127.0.0.1:2026'
const B = 'https://other.example.dev'

beforeEach(() => window.localStorage.clear())

describe('remembering the selected graph', () => {
  test('a choice survives a reload', () => {
    storeStoredAssistant(A, 'assistant-two')
    expect(readStoredAssistant(A)).toBe('assistant-two')
  })

  test('each server keeps its own choice', () => {
    // Assistant ids are per deployment; applying one server's id to another
    // would select a graph that does not exist there.
    storeStoredAssistant(A, 'assistant-two')
    storeStoredAssistant(B, 'assistant-nine')

    expect(readStoredAssistant(A)).toBe('assistant-two')
    expect(readStoredAssistant(B)).toBe('assistant-nine')
    expect(readStoredAssistant('https://never-used.example.dev')).toBeNull()
  })

  test('a null server url is a no-op rather than a write', () => {
    storeStoredAssistant(null, 'assistant-two')
    expect(window.localStorage.getItem('lgstudio.assistant.v1')).toBeNull()
  })

  test('corrupt storage falls back instead of throwing', () => {
    window.localStorage.setItem('lgstudio.assistant.v1', '{not json')
    expect(readStoredAssistant(A)).toBeNull()
  })
})
