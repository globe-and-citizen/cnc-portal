import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateSiweSignature, devHealthCheck } from '../devController';
import devRoutes from '../../routes/devRoutes';
import { SiweMessage } from 'siwe';

const { captureBackendException, signMessage } = vi.hoisted(() => ({
  captureBackendException: vi.fn(),
  signMessage: vi.fn(),
}));
const address = '0x1111111111111111111111111111111111111111';
vi.mock('viem/accounts', () => ({
  privateKeyToAccount: () => ({ address, signMessage }),
}));
vi.mock('../../utils', async () => ({
  ...(await vi.importActual<typeof import('../../utils/utils')>('../../utils/utils')),
  captureBackendException,
}));
const messageParams = { nonce: 'abcd1234', address, domain: 'example.invalid', chainId: 1 };
const privateKey = '0xmock';
const app = express();
app.use(express.json());
app.post('/sign', generateSiweSignature);
app.get('/health', devHealthCheck);
app.use('/dev', devRoutes);

describe('development signature helper', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    signMessage.mockReset().mockResolvedValue('test-signature');
    captureBackendException.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('keeps the router and both controllers disabled outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await request(app).get('/dev/health')).status).toBe(403);
    expect((await request(app).get('/health')).status).toBe(403);
    expect((await request(app).post('/sign').send({})).status).toBe(403);
    expect(signMessage).not.toHaveBeenCalled();
  });

  it.each([
    [{}, 'Missing messageParams'],
    [{ messageParams }, 'Missing privateKey'],
    ...(['nonce', 'address', 'domain', 'chainId'] as const).map((field) => [
      { privateKey, messageParams: { ...messageParams, [field]: undefined } },
      'Missing required fields',
    ]),
    [{ privateKey: 'invalid', messageParams }, 'Private key must start'],
    [
      { privateKey, messageParams: { ...messageParams, address: 'abc' } },
      'Invalid Ethereum address',
    ],
    [
      { privateKey, messageParams: { ...messageParams, address: '0xab' } },
      'Invalid Ethereum address',
    ],
    [
      {
        privateKey,
        messageParams: { ...messageParams, address: '0x2222222222222222222222222222222222222222' },
      },
      'does not match',
    ],
  ])('returns a client error for invalid signing inputs', async (body, message) => {
    const response = await request(app).post('/sign').send(body);
    expect(response.status).toBe(400);
    expect(response.body.message).toContain(message);
    expect(signMessage).not.toHaveBeenCalled();
  });

  it.each([
    { custom: {}, uri: 'http://example.invalid', statement: 'MetaMask Terms of Service' },
    {
      custom: { uri: 'https://example.invalid/login', statement: 'Sign in' },
      uri: 'https://example.invalid/login',
      statement: 'Sign in',
    },
  ])(
    'signs the SIWE envelope and returns its nonce and issue time',
    async ({ custom, uri, statement }) => {
      const response = await request(app)
        .post('/sign')
        .send({ privateKey, messageParams: { ...messageParams, ...custom } });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        nonce: messageParams.nonce,
        address,
        signature: 'test-signature',
      });
      expect(signMessage).toHaveBeenCalledExactlyOnceWith({ message: response.body.message });
      const parsed = new SiweMessage(response.body.message);
      expect(parsed).toMatchObject({
        uri,
        nonce: messageParams.nonce,
        address,
        issuedAt: response.body.issuedAt,
      });
      expect(parsed.statement).toContain(statement);
    }
  );

  it.each([
    [new Error('signer unavailable'), 'signer unavailable'],
    [null, 'Unknown error occurred'],
  ])('reports signing failures', async (failure, message) => {
    signMessage.mockRejectedValueOnce(failure);
    const response = await request(app).post('/sign').send({ privateKey, messageParams });
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ success: false, error: message });
    expect(captureBackendException).toHaveBeenCalledWith(
      failure,
      expect.objectContaining({ operation: 'generateSiweSignature', status: 500 })
    );
  });
});
