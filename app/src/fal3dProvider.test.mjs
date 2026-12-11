import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { runHunyuan3D } from '../../.claude/scripts/asset-pipeline/hunyuan-3d.mjs'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('records a failed Hunyuan request when FAL completes with a provider error', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'image-blaster-fal-'))
  const metadataPath = path.join(outputDir, '.0-tree__model-request.json')
  const statusUrl = 'https://queue.fal.run/example/requests/request-123/status'
  const status = {
    status: 'COMPLETED',
    error: 'Gateway timeout',
    error_type: 'gateway_timeout',
  }
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ request_id: 'request-123', status_url: statusUrl }))
    .mockResolvedValueOnce(Response.json(status))
  vi.stubEnv('FAL_KEY', 'test-key')
  vi.stubGlobal('fetch', fetchMock)

  try {
    await expect(runHunyuan3D({
      image: 'https://example.com/tree.png',
      outputDir,
      metadataPath,
    })).rejects.toThrow('FAL request failed: Gateway timeout.')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(await readdir(outputDir)).toEqual([path.basename(metadataPath)])
    expect(JSON.parse(await readFile(metadataPath, 'utf8'))).toMatchObject({
      request_id: 'request-123',
      status: 'failed',
      queue_status: status,
    })
  } finally {
    await rm(outputDir, { recursive: true, force: true })
  }
})
