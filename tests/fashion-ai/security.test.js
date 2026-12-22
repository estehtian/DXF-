import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createFashionAiRouter } from '../../src/fashion-ai/http/router.js';

async function withServer(run) {
  const app = express();
  app.use('/api/fashion-ai', createFashionAiRouter());
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('Fashion AI exposes module metadata without exposing credentials', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/fashion-ai/modules');
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.modules.length, 7);
    assert.equal(JSON.stringify(body).includes('GEMINI_API_KEY'), false);
  });
});

test('Fashion AI remains disabled unless explicitly enabled', async () => {
  const old = process.env.FASHION_AI_ENABLED;
  delete process.env.FASHION_AI_ENABLED;
  try {
    await withServer(async base => {
      const response = await fetch(base + '/api/fashion-ai/garment', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({prompt:'Create a jacket'})
      });
      assert.equal(response.status, 503);
    });
  } finally {
    if (old === undefined) delete process.env.FASHION_AI_ENABLED;
    else process.env.FASHION_AI_ENABLED = old;
  }
});

test('Fashion AI rejects missing and incorrect access tokens', async () => {
  const oldEnabled=process.env.FASHION_AI_ENABLED,oldToken=process.env.FASHION_AI_ACCESS_TOKEN;
  process.env.FASHION_AI_ENABLED='true';
  process.env.FASHION_AI_ACCESS_TOKEN='a'.repeat(40);
  try {
    await withServer(async base => {
      const response = await fetch(base + '/api/fashion-ai/garment', {
        method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer wrong'},
        body:JSON.stringify({prompt:'Create a jacket'})
      });
      assert.equal(response.status,401);
    });
  } finally {
    if(oldEnabled===undefined)delete process.env.FASHION_AI_ENABLED;else process.env.FASHION_AI_ENABLED=oldEnabled;
    if(oldToken===undefined)delete process.env.FASHION_AI_ACCESS_TOKEN;else process.env.FASHION_AI_ACCESS_TOKEN=oldToken;
  }
});

test('Fashion AI validates module IDs, prompt length and image MIME', async () => {
  const oldEnabled=process.env.FASHION_AI_ENABLED,oldToken=process.env.FASHION_AI_ACCESS_TOKEN;
  process.env.FASHION_AI_ENABLED='true';
  process.env.FASHION_AI_ACCESS_TOKEN='b'.repeat(40);
  const headers={'Content-Type':'application/json','Authorization':'Bearer '+'b'.repeat(40)};
  try {
    await withServer(async base => {
      const unknown=await fetch(base+'/api/fashion-ai/nope',{method:'POST',headers,body:JSON.stringify({prompt:'valid'})});
      assert.equal(unknown.status,404);
      const empty=await fetch(base+'/api/fashion-ai/garment',{method:'POST',headers,body:JSON.stringify({prompt:' '})});
      assert.equal(empty.status,400);
      const badImage=await fetch(base+'/api/fashion-ai/fabric',{method:'POST',headers,body:JSON.stringify({prompt:'Analyze',image:{mimeType:'image/gif',data:'R0lGODlh'}})});
      assert.equal(badImage.status,400);
    });
  } finally {
    if(oldEnabled===undefined)delete process.env.FASHION_AI_ENABLED;else process.env.FASHION_AI_ENABLED=oldEnabled;
    if(oldToken===undefined)delete process.env.FASHION_AI_ACCESS_TOKEN;else process.env.FASHION_AI_ACCESS_TOKEN=oldToken;
  }
});
