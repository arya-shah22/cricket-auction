import { TokenVerifier } from 'livekit-server-sdk';
import { describe, expect, it } from 'vitest';
import {
  normalizeParticipantIdentity,
  resolveLiveKitRoomName,
  resolveLiveKitToken,
} from '../livekit-token';

const TEST_ENV = {
  livekitUrl: 'wss://demo-cricbid.livekit.cloud',
  livekitApiKey: 'devkey_test_123456',
  livekitApiSecret: 'secret_value_for_testing_only_abcdef123456',
};

describe('LiveKit Token Service (api/livekit-token)', () => {
  it('normalizes room names and participant identities safely', () => {
    expect(resolveLiveKitRoomName('bpl4-r2ki')).toBe('cricbid-bpl4-r2ki');
    expect(resolveLiveKitRoomName('  test/room?id=1  ')).toBe('cricbid-test-room-id-1');
    expect(resolveLiveKitRoomName('   ')).toBe('cricbid-auction');

    expect(normalizeParticipantIdentity('cam-main@stage!', 'publisher')).toBe('cam-mainstage');
    expect(normalizeParticipantIdentity(undefined, 'viewer')).toMatch(/^viewer-[a-z0-9-]+$/);
  });

  it('returns 400 when auctionId is missing and 503 when LiveKit env vars are unset', async () => {
    const missingId = await resolveLiveKitToken({
      payload: { auctionId: '  ', role: 'viewer' },
      env: TEST_ENV,
    });
    expect(missingId.status).toBe(400);

    const missingKeys = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'viewer' },
      env: {},
    });
    expect(missingKeys.status).toBe(503);
  });

  it('requires valid Admin PIN for publisher and director roles', async () => {
    const lookupPin = (id: string) => (id === 'bpl4-r2ki' ? '4567' : null);

    const noPin = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'publisher' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(noPin.status).toBe(401);

    const unknownAuction = await resolveLiveKitToken({
      payload: { auctionId: 'missing-id', role: 'director', adminPin: '4567' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(unknownAuction.status).toBe(404);

    const wrongPin = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'director', adminPin: '0000' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(wrongPin.status).toBe(401);
  });

  it('mints least-privilege verified LiveKit JWTs for viewer, publisher, and director', async () => {
    const verifier = new TokenVerifier(TEST_ENV.livekitApiKey, TEST_ENV.livekitApiSecret);
    const lookupPin = () => '4567';

    // 1. Public Viewer (no PIN, subscribe-only)
    const viewerRes = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'viewer' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(viewerRes.status).toBe(200);
    if (!('token' in viewerRes.body)) throw new Error('Expected token');
    expect(viewerRes.body.roomName).toBe('cricbid-bpl4-r2ki');
    expect(viewerRes.body.serverUrl).toBe(TEST_ENV.livekitUrl);

    const viewerClaims = await verifier.verify(viewerRes.body.token);
    expect(viewerClaims.video?.roomJoin).toBe(true);
    expect(viewerClaims.video?.room).toBe('cricbid-bpl4-r2ki');
    expect(viewerClaims.video?.canSubscribe).toBe(true);
    expect(viewerClaims.video?.canPublish).toBe(false);
    expect(viewerClaims.video?.canPublishData).toBe(false);

    // 2. Stage Camera Publisher (PIN verified, publish-only)
    const pubRes = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'publisher', adminPin: '4567', identity: 'stage-cam' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(pubRes.status).toBe(200);
    if (!('token' in pubRes.body)) throw new Error('Expected token');
    const pubClaims = await verifier.verify(pubRes.body.token);
    expect(pubClaims.sub).toBe('stage-cam');
    expect(pubClaims.video?.canPublish).toBe(true);
    expect(pubClaims.video?.canSubscribe).toBe(false);
    expect(pubClaims.video?.canPublishData).toBe(false);

    // 3. Laptop 2 Stream Director (PIN verified, subscribe + data control only)
    const dirRes = await resolveLiveKitToken({
      payload: { auctionId: 'bpl4-r2ki', role: 'director', adminPin: '4567' },
      env: TEST_ENV,
      lookupLocalAdminPin: lookupPin,
    });
    expect(dirRes.status).toBe(200);
    if (!('token' in dirRes.body)) throw new Error('Expected token');
    const dirClaims = await verifier.verify(dirRes.body.token);
    expect(dirClaims.video?.canSubscribe).toBe(true);
    expect(dirClaims.video?.canPublish).toBe(false);
    expect(dirClaims.video?.canPublishData).toBe(true);
  });
});
