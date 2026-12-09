/* eslint-disable @typescript-eslint/no-require-imports -- Mock HTTP local del contrato de Resend. */
const http = require('node:http');
let mode = 'success';
let attempts = 0;
const deliveries = new Map();
http.createServer((request,response) => {
  const path = new URL(request.url,'http://localhost').pathname;
  response.setHeader('Content-Type','application/json');
  if(path.startsWith('/mode/')) {mode=path.split('/').pop();attempts=0;response.end('{}');return;}
  if(path === '/stats') {response.end(JSON.stringify({attempts,deliveries:deliveries.size}));return;}
  if(path !== '/emails' || request.method !== 'POST') {response.writeHead(501).end('{}');return;}
  attempts += 1;
  if(mode==='json') {response.writeHead(503).end('{"message":"Unavailable"}');return;}
  if(mode==='html') {response.setHeader('Content-Type','text/html');response.writeHead(500).end('<html>Error</html>');return;}
  if(mode==='denied') {response.writeHead(403).end('{"message":"Domain not verified"}');return;}
  if(mode==='timeout') {setTimeout(()=>response.end('{}'),12000);return;}
  const key=request.headers['idempotency-key'];
  if(!key) {response.writeHead(400).end('{}');return;}
  if(!deliveries.has(key)) deliveries.set(key,`synthetic-${deliveries.size+1}`);
  if(mode==='lost') {request.socket.destroy();return;}
  response.writeHead(200).end(JSON.stringify({id:deliveries.get(key)}));
}).listen(process.env.PORT || 4503);
