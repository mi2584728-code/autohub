'use strict';
const { config } = require('./config');
/**
 * A very small web framework.
 *
 * The assignment asks for a three-tier architecture. This file is the
 * "application layer" plumbing: it turns an HTTP request into a handler call
 * (routing), reads the form body, keeps the session, checks the CSRF token and
 * writes the response. Keeping it in one small file means the business rules
 * in src/routes/*.js stay readable.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { loadUser } = require('./auth');
const ui = require('./ui');
const SECURITY_HEADERS = require('./security-headers');
const i18n = require('./i18n');
const readOnlyView = require('./read-only-view');
const permissions = require('./permissions');
const carPhotos = require('./car-photos');

const MIME_TYPES = {
  /* A page served as a generic download is a page that opens a save dialog
     instead of the page: the tools page was being handed out as
     application/octet-stream until it was asked for by name. */
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  // The web app manifest has its own type. Served as a generic download, some
  // phones ignore it and the site never offers to install.
  '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
};

const SESSION_COOKIE = 'ah_sid';

// A visitor who has not chosen a language yet lands on the Arabic site: the
// showroom is in Egypt, so that is the language most of its customers read.
// The switch in the header still changes it, and the choice is kept in the
// session for as long as the browser stays open.
const DEFAULT_LANG = 'ar';

// Files served straight from public/: the design system, the car photos, the
// generated documents, and the three things a phone fetches to install the app.
const STATIC_PATHS = /^\/(assets|docs|icons)\//;
const STATIC_FILES = new Set([
  /* The showroom tools page is a plain file with its own script; it is public
     like the catalogue, so it is named here rather than given a route. */
  '/tools.html',
  '/manifest.webmanifest',
  '/sw.js',
  '/favicon.ico',
  '/og-image.png',
]);

/* ---------------------------------------------------------------------------
 * Small HTTP helpers
 * ------------------------------------------------------------------------- */

function parseCookies(header) {
  const cookies = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch (err) {
      cookies[name] = value;
    }
  }
  return cookies;
}

function parseQuery(search) {
  const query = {};
  for (const [key, value] of new URLSearchParams(search)) {
    if (key in query) {
      query[key] = [].concat(query[key], value);
    } else {
      query[key] = value;
    }
  }
  return query;
}

/** Read the request body with a hard size limit (basic input validation). */
function readRequestBody(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body is too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Form bodies. Ordinary forms are urlencoded; the photo form is
 * multipart/form-data because it carries a file; JSON is accepted for
 * convenience. Always returns { fields, files }.
 */
function parseBody(raw, contentType) {
  const fields = {};
  const files = [];
  const type = String(contentType || '');
  if (!raw || !raw.length) return { fields, files };
  if (type.includes('multipart/form-data')) {
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
    if (!boundary) return { fields, files };
    return parseMultipart(raw, (boundary[1] || boundary[2]).trim());
  }
  const text = raw.toString('utf8');
  if (type.includes('application/json')) {
    try {
      Object.assign(fields, JSON.parse(text));
    } catch (err) {
      /* not JSON after all; fall through with no fields */
    }
    return { fields, files };
  }
  for (const [key, value] of new URLSearchParams(text)) {
    if (key in fields) fields[key] = [].concat(fields[key], value);
    else fields[key] = value;
  }
  return { fields, files };
}

/**
 * Minimal multipart/form-data reader, enough for one file upload field.
 * A body is a sequence of parts, each with headers, a blank line and its bytes,
 * separated by a boundary line.
 */
function parseMultipart(buffer, boundary) {
  const fields = {};
  const files = [];
  const delimiter = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(delimiter);
  while (start !== -1) {
    const next = buffer.indexOf(delimiter, start + delimiter.length);
    if (next === -1) break;
    // +2 skips the CRLF after the boundary line; -2 drops the CRLF before the next one.
    const part = buffer.subarray(start + delimiter.length + 2, next - 2);
    start = next;
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const headers = part.subarray(0, headerEnd).toString('utf8');
    const data = part.subarray(headerEnd + 4);
    const name = /name="([^"]*)"/i.exec(headers);
    const filename = /filename="([^"]*)"/i.exec(headers);
    const mime = /content-type:\s*([^\r\n]+)/i.exec(headers);
    if (!name) continue;
    if (filename) {
      if (filename[1]) {
        files.push({
          field: name[1],
          filename: filename[1],
          contentType: mime ? mime[1].trim().toLowerCase() : '',
          data,
        });
      }
    } else {
      const value = data.toString('utf8');
      if (name[1] in fields) fields[name[1]] = [].concat(fields[name[1]], value);
      else fields[name[1]] = value;
    }
  }
  return { fields, files };
}

/* ---------------------------------------------------------------------------
 * Sessions (server side, in memory)
 * ------------------------------------------------------------------------- */

class SessionStore {
  constructor(ttlMinutes = 12 * 60) {
    this.sessions = new Map();
    this.ttl = ttlMinutes * 60 * 1000;
    const timer = setInterval(() => this.sweep(), 10 * 60 * 1000);
    if (typeof timer.unref === 'function') timer.unref();
  }

  create(data, meta = {}) {
    const id = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    this.sessions.set(id, {
      data,
      expires: now + this.ttl,
      // Where this session was opened, so the account can show its own
      // devices. `ref` is a short public handle: the cookie value itself never
      // appears in a page, because whoever reads it owns the session.
      meta: {
        ref: crypto.randomBytes(6).toString('hex'),
        ip: meta.ip || '',
        ua: meta.ua || '',
        startedAt: now,
        lastSeen: now,
      },
    });
    return id;
  }

  /** Every live session of one account, most recently active first. */
  list(userId) {
    const wanted = Number(userId);
    const rows = [];
    for (const [id, entry] of this.sessions) {
      if (!entry.data || Number(entry.data.userId) !== wanted) continue;
      rows.push({
        sid: id,
        ref: entry.meta.ref,
        ip: entry.meta.ip,
        ua: entry.meta.ua,
        startedAt: entry.meta.startedAt,
        lastSeen: entry.meta.lastSeen,
      });
    }
    return rows.sort((a, b) => b.lastSeen - a.lastSeen);
  }

  /** End one session of this account, found by its public handle. */
  revoke(userId, ref) {
    const wanted = Number(userId);
    for (const [id, entry] of this.sessions) {
      if (!entry.data || Number(entry.data.userId) !== wanted) continue;
      if (entry.meta.ref !== ref) continue;
      this.sessions.delete(id);
      return true;
    }
    return false;
  }

  /** End every session of this account except the one asking. */
  revokeOthers(userId, keepId) {
    const wanted = Number(userId);
    let ended = 0;
    for (const [id, entry] of this.sessions) {
      if (id === keepId) continue;
      if (!entry.data || Number(entry.data.userId) !== wanted) continue;
      this.sessions.delete(id);
      ended += 1;
    }
    return ended;
  }

  read(id) {
    const entry = this.sessions.get(id);
    if (!entry) return null;
    if (entry.expires < Date.now()) {
      this.sessions.delete(id);
      return null;
    }
    return entry.data;
  }

  touch(id) {
    const entry = this.sessions.get(id);
    if (entry) {
      entry.expires = Date.now() + this.ttl;
      entry.meta.lastSeen = Date.now();
    }
  }

  destroy(id) {
    this.sessions.delete(id);
  }

  sweep() {
    const now = Date.now();
    for (const [id, entry] of this.sessions) {
      if (entry.expires < now) this.sessions.delete(id);
    }
  }
}

/* ---------------------------------------------------------------------------
 * Response builders - handlers return one of these objects
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * Delivery: compression and caching
 *
 * The catalogue pages are big documents and most of the traffic is a phone on
 * a mobile network, so text goes out gzipped when the browser says it can take
 * it. A repeat visit then revalidates with an ETag instead of downloading the
 * same stylesheet, script or photograph a second time.
 * ------------------------------------------------------------------------- */

const COMPRESSIBLE = /^(?:text\/|application\/(?:json|xml|javascript)|image\/svg)/i;

function acceptsGzip(req) {
  const header = String((req && req.headers && req.headers['accept-encoding']) || '');
  return /\bgzip\b/i.test(header);
}

// Returns the body to write: gzipped when that is smaller and the client asked
// for it, otherwise the original bytes. Sets the headers that describe it.
function maybeGzip(req, headers, body) {
  if (!Buffer.isBuffer(body)) return body;
  const type = String(headers['Content-Type'] || '');
  if (!COMPRESSIBLE.test(type)) return body;
  /* A drawn car is a few hundred bytes of SVG and gzip still takes about a third
     off it, so the floor for a drawing is lower than the one for a document.
     Anything that would come out bigger is left alone below. */
  const floor = /^image\/svg/i.test(type) ? 256 : 1024;
  if (body.length < floor) return body;
  headers.Vary = 'Accept-Encoding';
  if (!acceptsGzip(req)) return body;
  const packed = zlib.gzipSync(body, { level: 6 });
  if (packed.length >= body.length) return body;
  headers['Content-Encoding'] = 'gzip';
  return packed;
}

const respond = {
  html: (body, status = 200) => ({ kind: 'html', body, status }),
  json: (body, status = 200) => ({ kind: 'json', body, status }),
  text: (body, status = 200) => ({ kind: 'text', body, status }),
  redirect: (to, status = 303) => ({ kind: 'redirect', to, status }),
};

/* ---------------------------------------------------------------------------
 * Router
 * ------------------------------------------------------------------------- */

function compilePattern(pattern) {
  const parts = pattern.split('/').filter(Boolean);
  const keys = [];
  const source = parts
    .map((part) => {
      if (part.startsWith(':')) {
        keys.push(part.slice(1));
        return '([^/]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^/${source}/?$`), keys };
}

/**
 * How long after boot the site still counts as waking up. A free host sleeps
 * the app when nobody visits, and the first request after that waits for the
 * machine to come back; this window is what the note on the page is tied to.
 */
const COLD_START_WINDOW_MS = 90 * 1000;

class App {
  constructor({ db, sessions, publicDir }) {
    this.db = db;
    this.sessions = sessions;
    this.publicDir = publicDir;
    this.routes = [];
    this.startedAt = Date.now();
  }

  get(pattern, handler) {
    this.add('GET', pattern, handler);
  }

  post(pattern, handler) {
    this.add('POST', pattern, handler);
  }

  put(pattern, handler) {
    this.add('PUT', pattern, handler);
  }

  patch(pattern, handler) {
    this.add('PATCH', pattern, handler);
  }

  delete(pattern, handler) {
    this.add('DELETE', pattern, handler);
  }

  add(method, pattern, handler) {
    const { regex, keys } = compilePattern(pattern);
    this.routes.push({ method, pattern, handler, regex, keys });
  }

  /** The newest ActivityLog id, or 0 on a fresh database. */
  lastActivityId() {
    try {
      const row = this.db.prepare('SELECT COALESCE(MAX(LogID), 0) AS id FROM ActivityLog').get();
      return Number(row.id || 0);
    } catch (err) {
      return 0;
    }
  }

  /**
   * 171: a write that left no line of its own gets one here.
   *
   * Only a request that went through - a redirect back to a page, or a 2xx
   * answer - counts as an edit: a form refused for a missing field changed
   * nothing. The preference switches are not edits to the books either.
   */
  /* 416: the cold-start strip says the server just woke up. This is what keeps
     that sentence honest - the first request after the process started times
     itself and leaves the figure in Setting, where /admin/demo shows it. A
     request that arrives in a millisecond is a server that was already awake,
     and nothing is written. */
  recordColdStart(ctx) {
    if (this.coldStartRecorded) return;
    this.coldStartRecorded = true;
    const tookMs = Date.now() - this.startedAt;
    if (tookMs < 1000 || !ctx || !ctx.db) return;
    try {
      ctx.db
        .prepare(
          `INSERT INTO Setting (Key, Value, UpdatedAt) VALUES ('demo.coldStartMs', ?, ?)
           ON CONFLICT (Key) DO UPDATE SET Value = excluded.Value, UpdatedAt = excluded.UpdatedAt`,
        )
        .run(String(tookMs), new Date().toISOString());
    } catch (err) {
      /* A database without the Setting table must never break a page. */
    }
  }

  recordSilentEdit(ctx, match, result, floor) {
    const quiet = new Set(['/logout', '/language', '/theme', '/branch', '/staff/branch']);
    if (quiet.has(match.pattern)) return;
    const status = Number(result.status || (result.kind === 'redirect' ? 303 : 200));
    if (status >= 400) return;
    // A form the app refused flashes an error and redirects back; that is a
    // message to the person, not a change to the books.
    const flash = ctx.session && ctx.session.flash;
    if (flash && flash.type === 'error') return;
    if (this.lastActivityId() > floor) return;
    try {
      require('./activity').logUserActivity(
        this.db,
        ctx.user,
        `Edited ${match.pattern}`,
        ctx.path || match.pattern,
      );
    } catch (err) {
      // A log that cannot be written must not break the edit it describes.
    }
  }

  match(method, pathname) {
    for (const route of this.routes) {
      if (route.method !== method) continue;
      const found = route.regex.exec(pathname);
      if (!found) continue;
      const params = {};
      route.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(found[index + 1]);
      });
      return { handler: route.handler, params, pattern: route.pattern };
    }
    return null;
  }

  buildContext({ req, res, session, sid, pathname, query }) {
    const ctx = {
      req,
      res,
      db: this.db,
      sessions: this.sessions,
      session,
      sid,
      path: pathname,
      query,
      params: {},
      body: {},
      user: null,
      csrf: session.csrf,
      // Idea 61: only a request that lands while the app is still waking says so.
      coldStart: Date.now() - this.startedAt < COLD_START_WINDOW_MS,
      ...respond,
      flash(type, message, action) {
        session.flash = { type, message, action };
      },
      takeFlash() {
        const flash = session.flash;
        session.flash = null;
        return flash;
      },
      notFound() {
        return respond.html(ui.notFoundPage(this), 404);
      },
      forbidden() {
        return respond.html(ui.forbiddenPage(this), 403);
      },
    };
    if (session.userId) {
      ctx.user = loadUser(this.db, session);
      if (!ctx.user) {
        // The account was deleted while the session was alive.
        session.userId = null;
        session.role = null;
      }
    }
    return ctx;
  }

  async handle(req, res) {
    const started = Date.now();
    /* 326: every request carries an id, echoed in the response header and in the
       log line, so a person reporting a problem can point at one request instead
       of a time of day. */
    const requestId = crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    const parsed = new URL(req.url, 'http://localhost');
    let pathname = parsed.pathname;
    try {
      pathname = decodeURIComponent(pathname);
    } catch (err) {
      /* keep the raw path if it is not valid percent-encoding */
    }

    // Declared out here so the catch below can still render an error page when
    // a handler throws: it used to be a const inside the try, so one failing
    // page took the whole server down instead of answering with a 500.
    let ctx = null;

    try {
      // /assets is the design system and the car photos; /docs holds the
      // generated submission documents (ER diagrams, schema notes, Postman
      // collection, API reference), served straight from public/docs.
      if (STATIC_PATHS.test(pathname) || STATIC_FILES.has(pathname)) {
        return this.serveStatic(pathname, res, req);
      }

      const cookies = parseCookies(req.headers.cookie);
      let sid = cookies[SESSION_COOKIE];
      let session = sid ? this.sessions.read(sid) : null;
      const isNewSession = !session;
      if (!session) {
        session = {
          csrf: crypto.randomBytes(18).toString('hex'),
          flash: null,
          userId: null,
          role: null,
          lang: DEFAULT_LANG,
          theme: 'light',
        };
        sid = this.sessions.create(session, {
          ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '',
          ua: String(req.headers['user-agent'] || ''),
        });
      } else {
        this.sessions.touch(sid);
      }

      ctx = this.buildContext({
        req,
        res,
        session,
        sid,
        pathname,
        query: parseQuery(parsed.search),
      });

      // An error page is a page: it goes through the same Arabic pass as the
      // rest, or a visitor in Arabic would fall back to English the moment
      // something went wrong.
      const sendPage = (status, body) =>
        this.send(res, {
          kind: 'html',
          status,
          body: session.lang === 'ar' ? i18n.translatePage(body) : body,
        }, { sid, isNewSession, req });

      const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method);
      if (hasBody) {
        const contentType = String(req.headers['content-type'] || '');
        // A photo upload is the only large body the app accepts.
        const limit = contentType.includes('multipart/form-data') ? 8 * 1024 * 1024 : 256 * 1024;
        const raw = await readRequestBody(req, limit);
        const parsed = parseBody(raw, contentType);
        ctx.body = parsed.fields;
        ctx.files = parsed.files;
        // CSRF: every form carries the per-session token; a mismatch is refused.
        // The JSON API is exempt: it authenticates with a bearer token and
        // carries no ambient credentials, so there is nothing to forge.
        if (!pathname.startsWith('/api/') && (!ctx.body._csrf || ctx.body._csrf !== session.csrf)) {
          return sendPage(400, ui.errorPage(ctx, 400, 'This form has expired', 'Reload the page and try again.'));
        }
      }

      const match = this.match(req.method, pathname);
      if (!match) {
        return sendPage(404, ui.notFoundPage(ctx));
      }

      ctx.params = match.params;
      carPhotos.resetUsed();
      this.recordColdStart(ctx);
      /* 186: the demo login may open every page and change nothing. The check
         sits here, before the route runs, so no handler can be forgotten: a
         form the page should not have shown is still refused by the server. */
      if (ctx.user && req.method !== 'GET' && req.method !== 'HEAD') {
        /* The demo login changes nothing at all. A manager changes the cars and
           their photos inside their own branch, and nothing else - the list of
           addresses is in src/permissions.js, beside the matrix that says so. */
        const refused = ctx.user.readOnly
          || (ctx.user.role === 'manager' && !permissions.managerMayWrite(req.method, pathname));
        if (refused) {
          const back = String(req.headers.referer || '');
          const sameSite = back && back.includes(req.headers.host || '') ? back : '/staff';
          ctx.flash(
            'error',
            ctx.user.readOnly
              ? 'This is the read-only demo account: nothing here can be changed.'
              : 'A manager edits cars, records sales and approves discounts. Everything else here is read-only.',
          );
          return this.send(res, { kind: 'redirect', to: sameSite, status: 303 }, { sid, isNewSession: false, req });
        }
      }
      /* 171: every edit leaves a line, with the person's name on it.

         A handler that says what changed (a sale recorded, a car edited) writes
         its own line, and that is the better line. This is the floor under it:
         a request that changes something and writes nothing still gets a row, so
         an edit can never be silent because someone forgot the call. The count
         before and after is what tells the two apart, which is why it works for
         handlers that were written years apart. */
      const auditFloor =
        req.method !== 'GET' && ctx.user ? this.lastActivityId() : null;
      const result = await match.handler(ctx);
      if (auditFloor !== null) {
        this.recordSilentEdit(ctx, match, result, auditFloor);
      }
      if (!result) {
        throw new Error(`Handler for ${req.method} ${pathname} returned no response`);
      }
      /* 198: a read-only login is not shown a button the server would refuse.
         The strip runs before the Arabic pass, so the words that come out are
         the ones still on the page. */
      if (result.kind === 'html' && ctx.user && (ctx.user.readOnly || ctx.user.role === 'manager')) {
        result.body = readOnlyView.stripWriteForms(
          result.body,
          ctx.user.role === 'manager' ? (action) => permissions.managerMayWrite('POST', action) : null,
        );
      }
      // Arabic mode: the finished page is translated in one pass (src/i18n.js).
      if (result.kind === 'html' && session.lang === 'ar') {
        result.body = i18n.translatePage(result.body);
      }
      return this.send(res, result, { sid, isNewSession, req });
    } catch (err) {
      console.error(`[${req.method} ${pathname}]`, err);
      // 126: an upload over the body limit is the visitor's file, not a broken
      // page, so it gets a page that says so instead of the 500 one.
      if (err && err.message === 'Request body is too large') {
        const tooBig = ui.errorPage(ctx, 413, 'That upload is too large', 'Photos can be up to 6 MB. Try a smaller picture.');
        return this.send(res, { kind: 'html', status: 413, body: ctx && ctx.session && ctx.session.lang === 'ar' ? i18n.translatePage(tooBig) : tooBig }, { sid: null, isNewSession: false, req });
      }
      const page = ui.serverErrorPage(ctx);
      const body = ctx && ctx.session && ctx.session.lang === 'ar' ? i18n.translatePage(page) : page;
      return this.send(res, { kind: 'html', status: 500, body }, { sid: null, isNewSession: false, req });
    } finally {
      const ms = Date.now() - started;
      if (config.logRequests) {
        /* 327: one line per request, as JSON, so a log can be read by a machine
           as well as a person: when, which request, what was asked, what came
           back and how long it took. */
        console.log(
          JSON.stringify({
            t: new Date().toISOString(),
            id: req.requestId,
            method: req.method,
            path: pathname,
            status: res.statusCode,
            ms,
          }),
        );
      }
    }
  }

  send(res, result, { sid, isNewSession, req } = {}) {
    const headers = { ...(result.headers || {}) };
    if (sid) {
      headers['Set-Cookie'] = `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${12 * 60 * 60}`;
    }
    if (result.kind === 'redirect') {
      headers.Location = result.to;
      res.writeHead(result.status || 303, headers);
      res.end();
      return;
    }
    if (result.kind === 'binary') {
      headers['Content-Type'] = result.contentType || 'application/octet-stream';
      res.writeHead(result.status || 200, headers);
      res.end(result.body);
      return;
    }
    if (result.kind === 'json') {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json; charset=utf-8';
      const body = maybeGzip(req, headers, Buffer.from(JSON.stringify(result.body), 'utf8'));
      headers['Content-Length'] = body.length;
      res.writeHead(result.status || 200, headers);
      res.end(body);
      return;
    }
    headers['Content-Type'] = headers['Content-Type'] || 'text/html; charset=utf-8';
    /* 491: the list the security page prints and the test reads back. */
    for (const [name, value] of SECURITY_HEADERS.SENT) headers[name] = value;
    const body = maybeGzip(req, headers, Buffer.from(String(result.body == null ? '' : result.body), 'utf8'));
    headers['Content-Length'] = body.length;
    res.writeHead(result.status || 200, headers);
    res.end(body);
  }

  serveStatic(pathname, res, req) {
    const relative = pathname.startsWith('/docs/')
      ? pathname.slice(1)
      : pathname.startsWith('/assets/')
        ? pathname.replace(/^\/assets\//, '')
        : pathname.replace(/^\//, '');
    const filePath = path.join(this.publicDir, relative);
    const root = path.resolve(this.publicDir);
    if (!path.resolve(filePath).startsWith(root)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.stat(filePath, (statErr, stat) => {
      if (statErr || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      // A photograph or a video is named after its upload, so it never changes
      // under the same address and can be kept for a month. Everything else is
      // revalidated with the ETag before the hour is out.
      const cacheControl = /\/(?:photos|uploads|video|icons)\//.test(pathname)
        ? 'public, max-age=2592000, immutable'
        : 'public, max-age=3600';
      const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
      const ifNoneMatch = String((req && req.headers && req.headers['if-none-match']) || '');
      if (ifNoneMatch && ifNoneMatch.split(',').some((tag) => tag.trim() === etag)) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
        res.end();
        return;
      }
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not found');
          return;
        }
        const headers = { 'Content-Type': type, 'Cache-Control': cacheControl, 'Accept-Ranges': 'bytes', ETag: etag };
        // Video needs byte ranges: Safari will not play an mp4 without them.
        const range = req && req.headers && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (range && type === 'video/mp4') {
          let start = range[1] === '' ? Math.max(0, data.length - Number(range[2])) : Number(range[1]);
          let end = range[1] === '' || range[2] === '' ? data.length - 1 : Math.min(Number(range[2]), data.length - 1);
          if (start > end || start >= data.length) {
            res.writeHead(416, { 'Content-Range': `bytes */${data.length}` });
            res.end();
            return;
          }
          headers['Content-Range'] = `bytes ${start}-${end}/${data.length}`;
          headers['Content-Length'] = end - start + 1;
          res.writeHead(206, headers);
          res.end(data.subarray(start, end + 1));
          return;
        }
        const body = maybeGzip(req, headers, data);
        headers['Content-Length'] = body.length;
        res.writeHead(200, headers);
        res.end(body);
      });
    });
  }

  listen(port, host, callback) {
    const server = http.createServer((req, res) => this.handle(req, res));
    server.listen(port, host, callback);
    return server;
  }
}

module.exports = { App, SessionStore, respond };
