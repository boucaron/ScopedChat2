import { describe, it, expect, afterEach, vi } from 'vitest'
import { streamChat } from '../llm'

// Mock fetch to return an SSE body built from the given chunk payloads.
function mockSse(payloads: string[]) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      const enc = new TextEncoder()
      for (const p of payloads) c.enqueue(enc.encode(`data: ${p}\n\n`))
      c.enqueue(enc.encode('data: [DONE]\n\n'))
      c.close()
    }
  })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, body })))
}

afterEach(() => { vi.unstubAllGlobals() })

describe('streamChat reasoning tokens', () => {
  it('collects llama.cpp `delta.reasoning` chunks via onReasoning', async () => {
    mockSse([
      JSON.stringify({ choices: [{ delta: { reasoning: 'th' } }] }),
      JSON.stringify({ choices: [{ delta: { reasoning: 'ought' } }] }),
      JSON.stringify({ choices: [{ delta: { content: 'hi' } }] }),
    ])
    let reasoning = '', content = ''
    await streamChat('http://h:8080/v1', [], d => { content += d }, undefined, {}, undefined, r => { reasoning += r })
    expect(reasoning).toBe('thought')
    expect(content).toBe('hi')
  })

  it('collects `delta.reasoning_content` (DeepSeek/vLLM style) via onReasoning', async () => {
    mockSse([
      JSON.stringify({ choices: [{ delta: { reasoning_content: 'plan ' } }] }),
      JSON.stringify({ choices: [{ delta: { reasoning_content: 'A' } }] }),
      JSON.stringify({ choices: [{ delta: { content: 'done' } }] }),
    ])
    let reasoning = '', content = ''
    await streamChat('http://h:8080/v1', [], d => { content += d }, undefined, {}, undefined, r => { reasoning += r })
    expect(reasoning).toBe('plan A')
    expect(content).toBe('done')
  })

  it('prefers `reasoning` when a chunk carries both fields', async () => {
    mockSse([
      JSON.stringify({ choices: [{ delta: { reasoning: 'R', reasoning_content: 'RC' } }] }),
    ])
    let reasoning = ''
    await streamChat('http://h:8080/v1', [], () => {}, undefined, {}, undefined, r => { reasoning += r })
    expect(reasoning).toBe('R')
  })
})