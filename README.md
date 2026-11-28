# api

A URL shortener. Stores links in Postgres (connection string in `DATABASE_URL`). Optional `BASE_URL` sets the prefix used in `shortUrl`; otherwise the request host is used. Data routes and `/health` return 503 until the database is ready.

## Endpoints

### GET /
Returns JSON describing the service and its endpoints.

```
curl http://localhost:3000/
```

### GET /health
Returns `200 {"ok":true}` when ready, otherwise `503`.

```
curl http://localhost:3000/health
```

### POST /links
Body: `{"url": "https://example.com/page"}` (absolute http/https URL with host).
Response 201: `{"code": "abc123X", "shortUrl": "http://localhost:3000/abc123X"}`. 400 on invalid input.

```
curl -X POST http://localhost:3000/links -H 'Content-Type: application/json' -d '{"url":"https://example.com"}'
```

### GET /:code
No body. Responds `302` with a `Location` header and no body, or `404` JSON if the code is unknown.

```
curl -i http://localhost:3000/abc123X
```
