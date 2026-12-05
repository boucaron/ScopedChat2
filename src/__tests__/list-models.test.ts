import { describe, it, expect, afterEach, vi } from 'vitest'
import { listModels } from '../llm'

function mockFetch(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  const fn = vi.fn(async (_url: unknown, _init?: RequestInit) => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  }))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => { vi.unstubAllGlobals() })

describe('listModels', () => {
  it('returns sorted model ids from the OpenAI list shape', async () => {
    const fetchMock = mockFetch({
      object: 'list',
      data: [{ id: 'b-model' }, { id: 'a-model' }, { id: 'c-model' }]
    })
    const models = await listModels('http://host:8080/v1')
    expect(models).toEqual(['a-model', 'b-model', 'c-model'])
    expect(String(fetchMock.mock.calls[0][0])).toContain('/models')
  })

  it('sends the Authorization header only when an API key is given', async () => {
    const fetchMock = mockFetch({ data: [] })
    await listModels('http://host:8080/v1', 'secret')
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers)
      .toEqual({ Authorization: 'Bearer secret' })
    await listModels('http://host:8080/v1')
    expect(fetchMock.mock.calls[1][1]?.headers).toBeUndefined()
  })

  it('drops non-string / empty ids and tolerates a missing data array', async () => {
    mockFetch({ data: [{ id: 'ok' }, { id: 42 }, {}, { id: '' }] })
    expect(await listModels('http://host:8080/v1')).toEqual(['ok'])
    mockFetch({})
    expect(await listModels('http://host:8080/v1')).toEqual([])
  })

  it('throws with status + server error detail on non-2xx', async () => {
    mockFetch({ error: { message: 'nope' } }, { ok: false, status: 404 })
    await expect(listModels('http://host:8080/v1')).rejects.toThrow('HTTP 404: nope')
  })
})