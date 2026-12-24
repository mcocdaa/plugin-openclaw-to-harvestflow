import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { HarvestFlowClient } = require('../dist/client.js');
const { resolvePluginConfig } = require('../dist/index.js');
const { harvestflowList } = require('../dist/tools/list.js');
const { harvestflowReview } = require('../dist/tools/review.js');
const { SESSION_STATUSES, SCORE_MIN, SCORE_MAX } = require('../dist/types/index.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

async function withMockServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('HarvestFlowClient.getSession unwraps response.data.session envelope', async () => {
  const expectedSession = {
    session_id: 'sess-42',
    file_path: 'sessions/sess-42.jsonl',
    status: 'curated',
    quality_auto_score: 4,
  };
  let seenAuth = null;

  await withMockServer(
    (req, res) => {
      seenAuth = req.headers.authorization;
      assert.equal(req.url, '/api/v1/sessions/sess-42');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, session: expectedSession }));
    },
    async (baseUrl) => {
      const client = new HarvestFlowClient({ baseUrl, apiKey: 'secret-token' });
      const session = await client.getSession('sess-42');
      assert.deepEqual(session, expectedSession);
      assert.equal(seenAuth, 'Bearer secret-token');
    }
  );
});

test('HarvestFlowClient.getSession throws when session envelope is missing', async () => {
  await withMockServer(
    (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    },
    async (baseUrl) => {
      const client = new HarvestFlowClient({ baseUrl });
      await assert.rejects(
        () => client.getSession('missing-envelope'),
        /missing session object/
      );
    }
  );
});

test('harvestflowList supports curated status, unwraps getSession, and rejects invalid status', async () => {
  let seenQuery = null;

  await withMockServer(
    (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/api/v1/sessions') {
        seenQuery = Object.fromEntries(url.searchParams.entries());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ sessions: [], total: 0, page: 1, page_size: 20 }));
        return;
      }
      if (url.pathname === '/api/v1/sessions/curated-1') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            success: true,
            session: { session_id: 'curated-1', file_path: 'a.json', status: 'curated' },
          })
        );
        return;
      }
      res.writeHead(404);
      res.end();
    },
    async (baseUrl) => {
      const client = new HarvestFlowClient({ baseUrl });

      const curatedRes = await harvestflowList(client, { status: 'curated', page: 2, page_size: 10 });
      assert.equal(curatedRes.success, true);
      assert.deepEqual(seenQuery, { status: 'curated', page: '2', page_size: '10' });

      const detailRes = await harvestflowList(client, { session_id: 'curated-1' });
      assert.equal(detailRes.success, true);
      assert.equal(detailRes.data.session_id, 'curated-1');
      assert.equal(detailRes.data.status, 'curated');

      const invalidRes = await harvestflowList(client, { status: 'archived' });
      assert.equal(invalidRes.success, false);
      assert.match(invalidRes.error, /curated/);
    }
  );
});

test('harvestflowReview enforces 1-5 integer score bounds', async () => {
  const receivedCalls = [];

  await withMockServer(
    (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      receivedCalls.push({ path: url.pathname, score: url.searchParams.get('score') });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, session: { session_id: 's1', status: 'approved' } }));
    },
    async (baseUrl) => {
      const client = new HarvestFlowClient({ baseUrl });

      for (const badScore of [0, 6, 90, -1, 3.5, '90', '0', 'abc']) {
        const res = await harvestflowReview(client, {
          action: 'approve',
          session_id: 's1',
          score: badScore,
        });
        assert.equal(res.success, false, `Expected score ${badScore} to be rejected`);
        assert.match(res.error, /1 and 5/);
      }
      assert.equal(receivedCalls.length, 0);

      for (const goodScore of [1, 4, 5, '4']) {
        const res = await harvestflowReview(client, {
          action: 'approve',
          session_id: 's1',
          score: goodScore,
        });
        assert.equal(res.success, true, `Expected score ${goodScore} to be accepted`);
      }
      assert.deepEqual(
        receivedCalls.map((c) => c.score),
        ['1', '4', '5', '4']
      );
    }
  );
});

test('status constants, score range, and SKILL.md stay aligned with HarvestFlow backend', () => {
  assert.deepEqual(SESSION_STATUSES, ['raw', 'curated', 'approved', 'rejected']);
  assert.equal(SCORE_MIN, 1);
  assert.equal(SCORE_MAX, 5);

  const skillPath = path.join(repoRoot, 'skills', 'harvestflow', 'SKILL.md');
  const skill = fs.readFileSync(skillPath, 'utf8');

  for (const status of SESSION_STATUSES) {
    assert.ok(skill.includes(`\`${status}\``), `SKILL.md must document status "${status}"`);
  }
  assert.match(skill, /1-5/);
  assert.doesNotMatch(skill, /0-100/);
  assert.doesNotMatch(skill, /"score"\s*:\s*(?:[6-9]|[1-9]\d+)/);
  assert.doesNotMatch(skill, /C:\/sessions/);
});

test('resolvePluginConfig accepts both HARVESTFLOW_API_* and baseUrl/apiKey with precedence', () => {
  assert.deepEqual(resolvePluginConfig({}, {}), {
    baseUrl: 'http://localhost:3001',
    apiKey: '',
  });
  assert.deepEqual(
    resolvePluginConfig({ baseUrl: 'http://example.test:3001///', apiKey: 'alias-key' }, {}),
    { baseUrl: 'http://example.test:3001', apiKey: 'alias-key' }
  );
  assert.deepEqual(
    resolvePluginConfig(
      {
        HARVESTFLOW_API_URL: 'http://primary.test:3001/',
        HARVESTFLOW_API_KEY: 'primary-key',
        baseUrl: 'http://alias.test:3001',
        apiKey: 'alias-key',
      },
      {}
    ),
    { baseUrl: 'http://primary.test:3001', apiKey: 'primary-key' }
  );
  assert.deepEqual(
    resolvePluginConfig(
      { HARVESTFLOW_API_URL: 'http://primary.test:3001', HARVESTFLOW_API_KEY: 'primary-key' },
      { HARVESTFLOW_API_URL: 'http://env.test:3001/', HARVESTFLOW_API_KEY: 'env-key' }
    ),
    { baseUrl: 'http://env.test:3001', apiKey: 'env-key' }
  );
});
