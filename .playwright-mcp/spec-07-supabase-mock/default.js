/* eslint-disable @typescript-eslint/no-require-imports -- Postman ejecuta los mocks como CommonJS. */
const http = require("node:http");

let mode = "success";
let daycareName = "Guardería Soles";
const requests = [];

http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");

  if (url.pathname === "/__test") {
    mode = url.searchParams.get("mode") || "success";
    daycareName = url.searchParams.get("name") || "Guardería Soles";
    response.writeHead(200, { "Content-Type": "application/json" });
    return response.end(JSON.stringify({ mode, requests }));
  }

  if (request.method !== "GET" || url.pathname !== "/rest/v1/daycares") {
    response.writeHead(501);
    return response.end();
  }

  requests.push({
    select: url.searchParams.get("select"),
    id: url.searchParams.get("id"),
    limit: url.searchParams.get("limit"),
    hasApiKey: Boolean(request.headers.apikey),
    mode,
  });

  if (request.headers.apikey !== "spec07-not-a-real-secret") {
    response.writeHead(401, { "Content-Type": "application/json" });
    return response.end(JSON.stringify({ message: "Invalid API key" }));
  }

  const currentMode = mode;
  const currentName = daycareName;
  const sendResponse = () => {
    if (currentMode === "html-error") {
      response.writeHead(503, { "Content-Type": "text/html" });
      return response.end("<h1>Unavailable</h1>");
    }
    response.writeHead(currentMode === "error" ? 503 : 200, { "Content-Type": "application/json" });
    const bodies = {
      success: [{ name: currentName }],
      slow: [{ name: currentName }],
      timeout: [{ name: currentName }],
      missing: [],
      invalid: [{ name: 42 }],
      blank: [{ name: "   " }],
      error: { message: "Unavailable" },
    };
    response.end(currentMode === "malformed" ? "not-json" : JSON.stringify(bodies[currentMode]));
  };

  if (currentMode === "slow" || currentMode === "timeout") {
    setTimeout(sendResponse, currentMode === "timeout" ? 7000 : 2000);
  } else {
    sendResponse();
  }
}).listen(process.env.PORT || 4500);
