#!/usr/bin/env node
/**
 * Builds the Postman collection for the Auto Hub API (approved extra 5).
 *
 *   node scripts/postman.mjs
 *
 * Writes postman/AutoHub.postman_collection.json. Import it in Postman, run
 * "Auth / Get token (admin)" once and the token is stored in the collection
 * variable {{token}} for every other request.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const json = (body) => ({ mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } });

function request(name, method, url, { body, auth = true, description = '', tests = '' } = {}) {
  const headers = [];
  if (body) headers.push({ key: 'Content-Type', value: 'application/json' });
  if (auth) headers.push({ key: 'Authorization', value: 'Bearer {{token}}' });
  const item = {
    name,
    request: {
      method,
      header: headers,
      url: { raw: `{{baseUrl}}${url}`, host: ['{{baseUrl}}'], path: url.replace(/^\//, '').split('/') },
      description,
    },
  };
  if (body) item.request.body = json(body);
  if (tests) item.event = [{ listen: 'test', script: { type: 'text/javascript', exec: tests.split('\n') } }];
  return item;
}

const collection = {
  info: {
    name: 'Auto Hub API',
    description:
      'Every endpoint of the Auto Hub car showroom API. Start with "Auth / Get token (admin)": its test script stores the token in the collection variable {{token}}, which every other request sends as a bearer token. Set {{baseUrl}} to http://localhost:3000 (or wherever the app runs).',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000', type: 'string' },
    { key: 'token', value: '', type: 'string' },
    { key: 'customerToken', value: '', type: 'string' },
    { key: 'newCarId', value: '27', type: 'string' },
  ],
  item: [
    {
      name: 'Auth',
      item: [
        request('Get token (admin)', 'POST', '/api/token', {
          auth: false,
          body: { email: 'admin@autohub.eg', password: 'Admin@123' },
          description: 'Returns { token, role, name, expiresIn }. Tokens last 12 hours.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
const body = pm.response.json();
pm.test('has a token', () => pm.expect(body.token).to.be.a('string'));
pm.collectionVariables.set('token', body.token);`,
        }),
        request('Get token (sales employee)', 'POST', '/api/token', {
          auth: false,
          body: { email: 'karim@autohub.eg', password: 'Sales@123' },
          description: 'A sales employee token only sees their own branch.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));`,
        }),
        request('Get token (customer)', 'POST', '/api/token', {
          auth: false,
          body: { email: 'customer@autohub.eg', password: 'Customer@123' },
          description: 'A customer token can book a test drive, nothing else.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.collectionVariables.set('customerToken', pm.response.json().token);`,
        }),
        request('Refresh a token', 'POST', '/api/token/refresh', {
          description: 'Swap a valid token for a fresh one; the old token stops working at that moment. Send it after "Get token (admin)".',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
const body = pm.response.json();
pm.test('a new token comes back', () => pm.expect(body.token).to.be.a('string'));
pm.collectionVariables.set('token', body.token);`,
        }),
        request('Wrong password is refused', 'POST', '/api/token', {
          auth: false,
          body: { email: 'admin@autohub.eg', password: 'not-the-password' },
          description: 'A wrong password is a 401, never a token.',
          tests: `pm.test('401', () => pm.response.to.have.status(401));`,
        }),
      ],
    },
    {
      name: 'Cars',
      item: [
        request('List available cars', 'GET', '/api/cars?status=Available&limit=10', {
          auth: false,
          description: 'Public. status can be Available, Reserved, Sold, In Maintenance or all.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
const body = pm.response.json();
pm.test('has cars', () => pm.expect(body.cars).to.be.an('array'));`,
        }),
        request('Search and filter', 'GET', '/api/cars?q=Nissan&branch=2&limit=5', {
          auth: false,
          description: 'q searches brand, model and colour. branch filters by BranchID.',
        }),
        request('Get one car', 'GET', '/api/cars/1', {
          auth: false,
          description: 'The car with its photos and its service history.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('has a car', () => pm.expect(pm.response.json().car).to.have.property('brand'));`,
        }),
        request('Unknown car is a 404', 'GET', '/api/cars/99999', {
          auth: false,
          tests: `pm.test('404', () => pm.response.to.have.status(404));`,
        }),
        request('Create a car (admin)', 'POST', '/api/cars', {
          body: { brand: 'Test', model: 'Postman Car', year: 2025, colour: 'White', price: 500000, branchId: 1 },
          description: 'Admin only. Returns the created car with its new id.',
          tests: `pm.test('201 Created', () => pm.response.to.have.status(201));
pm.collectionVariables.set('newCarId', String(pm.response.json().car.id));`,
        }),
        request('Update that car (admin)', 'PUT', '/api/cars/{{newCarId}}', {
          body: { brand: 'Test', model: 'Postman Car', year: 2025, colour: 'Red', price: 525000, branchId: 2 },
          description: 'Admin only. The car status is recomputed after the change.',
        }),
        request('Delete that car (admin)', 'DELETE', '/api/cars/{{newCarId}}', {
          description: 'Admin only. A car with a sale is refused with 409.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));`,
        }),
      ],
    },
    {
      name: 'Branches',
      item: [
        request('List branches', 'GET', '/api/branches', {
          auth: false,
          description: 'Public: name, address, phone and how many cars each branch holds.',
        }),
      ],
    },
    {
      name: 'Sales',
      item: [
        request('List sales', 'GET', '/api/sales', {
          description: 'Staff only. A sales employee sees only their own branch.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('has revenue', () => pm.expect(pm.response.json()).to.have.property('revenue'));`,
        }),
        request('Sales need a token', 'GET', '/api/sales', {
          auth: false,
          tests: `pm.test('401 without a token', () => pm.response.to.have.status(401));`,
        }),
      ],
    },
    {
      name: 'Test drives',
      item: [
        request('List test drives', 'GET', '/api/test-drives', {
          description: 'Staff only, branch-scoped for a sales employee.',
        }),
        request('Book a test drive (customer)', 'POST', '/api/test-drives', {
          body: { carId: 6, date: '2026-12-22 11:00' },
          description:
            'Customer only. Use the {{customerToken}}: set the Authorization header to Bearer {{customerToken}}. A car that is not Available is refused with 409.',
          tests: `pm.test('201 Created', () => pm.response.to.have.status(201));`,
        }),
      ],
    },
    {
      name: 'Maintenance',
      item: [
        request('List service jobs', 'GET', '/api/maintenance', {
          description: 'Staff only: every service job with its workshop status.',
        }),
      ],
    },
    {
      name: 'Reports',
      item: [
        request('Summary', 'GET', '/api/reports/summary', {
          description: 'Sales, revenue, stock value and the same numbers per branch.',
          tests: `pm.test('200 OK', () => pm.response.to.have.status(200));
pm.test('has branches', () => pm.expect(pm.response.json().byBranch).to.be.an('array'));`,
        }),
      ],
    },
    {
      name: 'Discovery',
      item: [
        request('API index', 'GET', '/api', {
          auth: false,
          description: 'The endpoint list, so a client can discover the API.',
        }),
      ],
    },
  ],
};

fs.mkdirSync(path.join(root, 'postman'), { recursive: true });
const file = path.join(root, 'postman/AutoHub.postman_collection.json');
fs.writeFileSync(file, `${JSON.stringify(collection, null, 2)}\n`);
const count = collection.item.reduce((sum, folder) => sum + folder.item.length, 0);
console.log('wrote postman/AutoHub.postman_collection.json:', collection.item.length, 'folders,', count, 'requests');
