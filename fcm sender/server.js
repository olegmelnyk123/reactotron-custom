#!/usr/bin/env node
// Tiny zero-dep server: serves the form + proxies sends to FCM v1.
// Token comes from `gcloud auth application-default print-access-token` (server-side).
// Run: node fcm-sender/server.js   ->   http://localhost:4000

const http = require('http');
const fs = require('fs');
const path = require('path');
const {execFile} = require('child_process');

const PORT = 4000;
const HTML = path.join(__dirname, 'index.html');

function getAccessToken() {
  return new Promise((resolve, reject) => {
    execFile(
      'gcloud',
      ['auth', 'application-default', 'print-access-token'],
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr || err.message));
        resolve(stdout.trim());
      },
    );
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => (data += c));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  // serve form
  if (req.method === 'GET' && req.url === '/') {
    fs.readFile(HTML, (err, buf) => {
      if (err) {
        res.writeHead(500);
        return res.end('index.html missing');
      }
      res.writeHead(200, {'Content-Type': 'text/html'});
      res.end(buf);
    });
    return;
  }

  // proxy send
  if (req.method === 'POST' && req.url === '/send') {
    try {
      const raw = await readBody(req);
      const {projectId, message} = JSON.parse(raw);
      if (!projectId || !message) throw new Error('projectId and message required');

      const token = await getAccessToken();
      const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

      const fcmRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({message}),
      });
      const text = await fcmRes.text();
      res.writeHead(fcmRes.status, {'Content-Type': 'application/json'});
      res.end(text);
    } catch (e) {
      res.writeHead(500, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({error: String(e.message || e)}));
    }
    return;
  }

  res.writeHead(404);
  res.end('not found');
});

server.listen(PORT, () => {
  console.log(`FCM sender UI -> http://localhost:${PORT}`);
  console.log('Auth: gcloud application-default credentials (run gcloud auth application-default login if it fails).');
});
