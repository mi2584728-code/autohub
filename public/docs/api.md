# Auto Hub API

A JSON API over the same data the web interface uses, so a mobile client or an
integration can read and write the showroom without scraping pages.

* Base URL: `http://localhost:3000` (or wherever the app runs)
* Content type: `application/json`
* Authentication: a bearer token from `POST /api/token`, sent as
  `Authorization: Bearer <token>`
* Tokens live for 12 hours. They are kept in memory, like the browser sessions, so
  restarting the server invalidates them.
* The Postman collection is in `postman/AutoHub.postman_collection.json`. Import it,
  run **Auth → Get token (admin)** once, and the token is stored for every other
  request.

## Rate limits

The server enforces no rate limit today. This note is here so a client plans for
the real behaviour instead of guessing at one, and it will change the day a limit
exists.

What that means in practice:

* Nothing throttles you. A loop of requests will all be answered, which is not the
  same as being welcome.
* The app is one process over one SQLite file, and it also serves the pages people
  browse. A client that hammers `/api/reports/summary` or pages through every car
  with `offset` slows the showroom for everyone, staff and visitors alike.
* Read in pages: `GET /api/cars` takes `limit` (default 50, maximum 100) and
  `offset`. Asking for everything in one call is refused by the cap, not served.
* A token lasts 12 hours. Get one and reuse it; asking for a new token per request
  is the fastest way to make a client look like an attack.
* For a dashboard, poll no faster than once a minute. For a one-off import, run it
  off-peak and keep the page size at the cap rather than the default.

If a limit is added later it will answer `429` with a `Retry-After` header, and this
section will say so before it ships.

## Why the API skips the CSRF token

The web forms carry a per-session CSRF token because the browser sends the session
cookie automatically. An API client sends no cookies at all: its only credential is
the `Authorization` header, which another site cannot set on the user's behalf. There
is nothing to forge, so `/api/*` is exempt from the CSRF check. Every other POST in
the app still requires it.

## Get a token

```bash
curl -X POST http://localhost:3000/api/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@autohub.eg","password":"Admin@123"}'
```

```json
{ "token": "489d3ed7…", "role": "admin", "name": "Mohamed Ibrahem", "expiresIn": 43200 }
```

`role` is `admin`, `sales` or `customer`, depending on which account signed in. A
wrong email or password is `401 {"error":"invalid_credentials"}`.

A token lasts twelve hours. A client that is still working when one is about to
expire can call `POST /api/token/refresh` with the token it has and get a new one
without the password; the token it presented stops working at that moment, so a
copy of it is no more useful than the original would have been.

## Version

Every answer carries `apiVersion`, including errors:

```json
{ "apiVersion": "1.0", "cars": [ ... ] }
```

The value lives in `src/api-version.js` and nowhere else. Pin it in a client and
compare it before trusting a shape: a field that moves shows up here first.

## Endpoints

| Method | Path | Who | What |
| --- | --- | --- | --- |
| `GET` | `/api` | anyone | The endpoint list and the API version |
| `POST` | `/api/token` | anyone | Get a token |
| `POST` | `/api/token/refresh` | anyone with a token | Swap a valid token for a fresh one; the old one stops working |
| `GET` | `/api/cars` | anyone | List cars: `status`, `brand`, `model`, `q`, `branch`, `limit`, `offset` |
| `GET` | `/api/cars/:id` | anyone | One car with its photos and service history |

`GET /api/cars` is a public read surface, so `?status=Sold` still lists sold cars here: the web catalogue is what hides them from customers, not the API.
| `POST` | `/api/cars` | admin | Create a car |
| `PUT` | `/api/cars/:id` | admin | Update a car |
| `DELETE` | `/api/cars/:id` | admin | Delete a car (409 if it has a sale) |
| `GET` | `/api/branches` | anyone | Branches with their car counts |
| `GET` | `/api/sales` | staff | Sales with revenue; a sales employee sees their branch only |
| `GET` | `/api/test-drives` | staff | Test drives, same scoping |
| `POST` | `/api/test-drives` | customer | Book a test drive on an available car |
| `GET` | `/api/maintenance` | staff | Service jobs with their workshop status |
| `GET` | `/api/reports/summary` | staff | Sales, revenue, stock value, per branch |

## Examples

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@autohub.eg","password":"Admin@123"}' | jq -r .token)

# the ten cheapest available cars
curl -s "http://localhost:3000/api/cars?status=Available&limit=10"

# one car
curl -s http://localhost:3000/api/cars/1

# create a car
curl -s -X POST http://localhost:3000/api/cars \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"brand":"Test","model":"API Car","year":2025,"colour":"White","price":500000,"branchId":1}'

# the numbers behind the reports page
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/reports/summary
```

A booking, as a customer:

```bash
CUSTOMER=$(curl -s -X POST http://localhost:3000/api/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"customer@autohub.eg","password":"Customer@123"}' | jq -r .token)

curl -s -X POST http://localhost:3000/api/test-drives \
  -H "Authorization: Bearer $CUSTOMER" -H 'Content-Type: application/json' \
  -d '{"carId":6,"date":"2026-12-22 11:00"}'
```

## Response shapes

```json
GET /api/cars
{ "count": 3, "total": 11, "limit": 3, "offset": 0,
  "cars": [ { "id": 6, "brand": "Kia", "model": "Cerato", "year": 2023,
              "colour": "Blue", "price": 1050000, "status": "Available",
              "branch": "Auto Hub Alexandria", "branchId": 1,
              "photo": "/assets/photos/cars/car-06-kia-cerato.jpg" } ] }
```

```json
GET /api/reports/summary
{ "generatedAt": "2026-12-07 20:07", "sales": 11, "revenue": 26210000,
  "cars": 26, "carsAvailable": 11, "stockValue": 50050000,
  "byBranch": [ { "branch": "Auto Hub Cairo", "sales": 4, "revenue": 14950000 } ] }
```

## Errors

Every error is JSON with an `error` code and a readable `message`.

| Status | When |
| --- | --- |
| `400` | The body failed validation, for example a missing `brand` or a date that is not a date |
| `401` | No token, an expired token, or a wrong password |
| `403` | The token's role is not allowed on that endpoint |
| `404` | The car or record does not exist |
| `409` | The request conflicts with the data, for example booking a car that is Sold |
| `500` | An unexpected server error; the stack trace is printed in the terminal |

```json
{ "error": "conflict", "message": "That car is Sold and cannot be booked." }
```

## Rules the API keeps

The API is a second door into the same application, not a second application. It
calls the same status logic (`src/cars.js`), so a car created here is `Available` and
a booking re-derives its status exactly as the web form does. Writes are recorded in
the activity log like any other change, with the actor `api`.
