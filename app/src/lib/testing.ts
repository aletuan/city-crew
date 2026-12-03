// A Supabase client that answers from a queue and writes down what it was
// asked.
//
// Test-only, and excluded from the coverage gate for that reason — it is
// scaffolding, not shipped code.
//
// Everything in `data.ts`, `suggest.ts` and `findplace.ts` is a shape
// pressed against a network client: which table, which filters, what goes
// in the body, and what each kind of failure means. None of that needs a
// database to check, and none of it can be checked without standing in
// for one — a real client would need a server, and a `vi.fn()` per method
// would assert that the calls happened without ever asserting they were
// *chained into the right query*.
//
// So this is a chainable builder that records. `queue` is what the next
// awaited call resolves to; `log` is what was asked, in order.

export type Reply = {
  data?: unknown;
  error?: { message: string; code?: string } | null;
  /** What a `select(cols, { count: 'exact' })` answers beside its rows —
   *  or instead of them, with `head: true` (`video-preview`'s day count). */
  count?: number | null;
  /**
   * Reject instead of resolving.
   *
   * supabase-js reports a refused query in `error` and a *broken* one — no
   * network, DNS gone, the request never leaving the phone — by throwing.
   * Code that only ever meets the first kind has a `catch` nobody has read.
   */
  throws?: unknown;
};

export type Asked = {
  table?: string;
  /**
   * The function's name, for the two calls that are not table queries: an
   * Edge Function (`op: 'invoke'`) and a Postgres function (`op: 'rpc'`).
   *
   * Kept as separate verbs rather than one, because they fail differently
   * and a test that could not tell them apart would pass for either: an
   * Edge Function is an HTTP round trip that can be missing or unauthorised,
   * an rpc is SQL running under the caller's RLS.
   */
  fn?: string;
  op: 'select' | 'insert' | 'update' | 'delete' | 'invoke' | 'rpc' | 'auth' | 'storage';
  /** The row for a write, the body for an invoke, the column list for a read. */
  payload?: unknown;
  /** `eq`, `in`, `gte` and `ilike` in the order they were chained. Anything
   *  that is not equality records the operator alongside the column, because
   *  "created_at at least X" and "created_at is X" are different questions
   *  and a test that could not tell them apart would pass for either. The
   *  markers are Postgres's own: `>=`, and `~~*` for a case-insensitive
   *  match. */
  filters: [string, unknown][];
  or?: string;
  /**
   * The *first* `order` call's arguments — the primary sort.
   *
   * First rather than last, which is what a builder that simply reassigned
   * would leave behind: `fetchCollections` chains two, and the whole point
   * of the code it is asserting is which one leads. A test reading the last
   * one would have passed with the orderings the wrong way round, which is
   * the bug the comment above that query exists to prevent.
   */
  order?: unknown[];
  /** Every `order` call, in the order they were chained, for the queries
   *  where the tie-break is part of the answer. */
  orders?: unknown[][];
  /** `range(from, to)`: the rows a paged read asked for, both ends in. */
  range?: [number, number];
  single?: boolean;
  /** `maybeSingle`, which differs from `single` in what it does about no
   *  rows — an error there, a null here. Recorded separately so a test can
   *  assert the query asked the forgiving question. */
  maybe?: boolean;
  /** `upsert` rather than `insert`. The row is the same; what differs is
   *  whether a second write from the same person is a conflict or a change
   *  of mind, which for a one-row-per-person table is the whole design. */
  upsert?: boolean;
  /** The upsert's conflict target, when it names one. It must be a
   *  unique constraint on exactly those columns or Postgres refuses the
   *  write, so a target that drifted from the table's key is a guide
   *  whose every save fails (`photo_scores`, keyed per scorer). */
  onConflict?: string;
  /** `ignoreDuplicates` on an upsert: ON CONFLICT DO NOTHING rather than
   *  DO UPDATE. The difference is a policy the table may not have — a
   *  table with no update policy refuses the second kind outright — so a
   *  test of a write into one wants to see which was asked. */
  ignoreDuplicates?: boolean;
  /** Where an Edge Function was asked to run, when the call named a
   *  region — the place it runs decides how far each of its own calls
   *  to the project travels (`data/checkinPhotos`). */
  region?: string;
  /** The row cap, when one was asked for. A suggestion list that quietly
   *  stopped capping itself is a dropdown that grows without limit. */
  limit?: number;
  /** A cap on an embedded table, by its name — `limit(n, { referencedTable })`.
   *  Held apart from `limit`, which caps the rows themselves: the catalog
   *  asks for every place and one photograph of each, and a fake that
   *  wrote both into one field would read as a catalog of one place. */
  embedLimits?: Record<string, number>;
};

export function fakeSupabase() {
  const queue: Reply[] = [];
  const log: Asked[] = [];

  // An empty queue answers "nothing, and no error". A test that forgot to
  // queue a reply then fails on its assertion rather than on a crash
  // inside the code under test, which is the more useful place to fail.
  const next = (): Reply => (queue.length ? queue.shift()! : { data: null, error: null });

  const settle = (): Promise<Reply> => {
    const r = next();
    return 'throws' in r ? Promise.reject(r.throws) : Promise.resolve(r);
  };

  const build = (table: string) => {
    const asked: Asked = { table, op: 'select', filters: [] };
    log.push(asked);
    const b: Record<string, unknown> = {
      // Only a read records its column list. A write that chains `.select()`
      // to get its own row back — `insert(...).select('id').single()`, which
      // is how every insert here that needs an id is written — would
      // otherwise overwrite the row with the string `'id'`, leaving the one
      // thing a test wants to assert about a write unassertable. `op` is
      // still `'select'` until a verb changes it, so a plain read is
      // unaffected.
      select: (cols?: unknown) => { if (asked.op === 'select') asked.payload = cols; return b; },
      insert: (row: unknown) => { asked.op = 'insert'; asked.payload = row; return b; },
      update: (row: unknown) => { asked.op = 'update'; asked.payload = row; return b; },
      // Recorded as an insert carrying a flag rather than as its own verb:
      // what a test wants to assert about an upsert is the row, and every
      // existing assertion for a write already reads `op: 'insert'`.
      upsert: (row: unknown, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) => {
        asked.op = 'insert'; asked.payload = row; asked.upsert = true;
        if (opts?.onConflict) asked.onConflict = opts.onConflict;
        if (opts?.ignoreDuplicates) asked.ignoreDuplicates = true;
        return b;
      },
      delete: () => { asked.op = 'delete'; return b; },
      eq: (k: string, v: unknown) => { asked.filters.push([k, v]); return b; },
      in: (k: string, v: unknown) => { asked.filters.push([k, v]); return b; },
      gte: (k: string, v: unknown) => { asked.filters.push([`${k}>=`, v]); return b; },
      // Case-insensitive match. Recorded distinctly from `eq` because the
      // difference is the point wherever it is used: handles are stored
      // lowercase and typed however the reader felt.
      ilike: (k: string, v: unknown) => { asked.filters.push([`${k}~~*`, v]); return b; },
      // Array overlap (`&&`): recorded with the operator, as `ilike` is,
      // because a test asserting it wants to see the kinds, not an `eq`.
      overlaps: (k: string, v: unknown) => { asked.filters.push([`${k}&&`, v]); return b; },
      limit: (n: number, opts?: { referencedTable?: string }) => {
        if (opts?.referencedTable) (asked.embedLimits ??= {})[opts.referencedTable] = n;
        else asked.limit = n;
        return b;
      },
      range: (from: number, to: number) => { asked.range = [from, to]; return b; },
      or: (s: string) => { asked.or = s; return b; },
      order: (...a: unknown[]) => {
        (asked.orders ??= []).push(a);
        asked.order ??= a;
        return b;
      },
      single: () => { asked.single = true; return b; },
      maybeSingle: () => { asked.maybe = true; return b; },
      // The builder is the promise. supabase-js works the same way, which
      // is why `await supabase.from(...).select(...)` reads as it does.
      then: (ok: (r: Reply) => unknown, no?: (e: unknown) => unknown) => settle().then(ok, no),
    };
    return b;
  };

  // Whoever is listening for sign-in and sign-out. Held as a list so a
  // test can fire an event at the code under test rather than reaching
  // into a provider to fake one — `lib/city` releases a manual pick on
  // SIGNED_OUT, and firing the real event is the only honest way to say so.
  const listeners: ((event: string, session: unknown) => void)[] = [];

  const auth = (fn: string, payload?: unknown): Promise<Reply> => {
    log.push({ op: 'auth', fn, payload, filters: [] });
    return settle();
  };

  return {
    queue,
    log,
    reset() { queue.length = 0; log.length = 0; listeners.length = 0; },
    /** Queue the replies the next awaited calls will get, in order. */
    replies(...r: Reply[]) { queue.push(...r); },
    /** Tell every listener what just happened to the session. */
    fireAuth(event: string, session: unknown = null) {
      for (const fn of [...listeners]) fn(event, session);
    },
    client: {
      from: build,
      auth: {
        /**
         * Who a token belongs to, as GoTrue would say. The one auth call
         * the Edge Function gate makes; it answers `{ data, error }` off
         * the same queue, and what a test pins is the token it was handed
         * — which is the bearer with its prefix stripped, or nothing.
         */
        getUser(token: string) {
          log.push({ op: 'auth', fn: 'getUser', payload: token, filters: [] });
          return settle();
        },
        // The calls `lib/auth` makes. Each answers `{ data, error }` off the
        // same queue, and each is written down with what it was handed — a
        // test of the account flows is mostly a test of which of these ran,
        // in what order, and which did not run at all.
        getSession: () => auth('getSession'),
        signInWithPassword: (creds: unknown) => auth('signInWithPassword', creds),
        signUp: (req: unknown) => auth('signUp', req),
        verifyOtp: (req: unknown) => auth('verifyOtp', req),
        resetPasswordForEmail: (email: string) => auth('resetPasswordForEmail', email),
        updateUser: (patch: unknown) => auth('updateUser', patch),
        // With the scope it was asked for: the app signs out of this
        // device alone (`lib/auth`), and a test pins that.
        signOut: (opts?: unknown) => auth('signOut', opts),
        refreshSession: () => auth('refreshSession'),
        // Timers, not requests: written down, answered with nothing, and
        // kept off the queue so they cannot eat a reply meant for a query.
        // The service-role half, which only an Edge Function holds: acts on
        // an account by id rather than on the caller's own session.
        admin: {
          deleteUser: (id: string) => auth('admin.deleteUser', id),
          getUserById: (id: string) => auth('admin.getUserById', id),
          updateUserById: (id: string, attrs: unknown) => auth('admin.updateUserById', { id, attrs }),
        },
        startAutoRefresh() { log.push({ op: 'auth', fn: 'startAutoRefresh', filters: [] }); },
        stopAutoRefresh() { log.push({ op: 'auth', fn: 'stopAutoRefresh', filters: [] }); },
        onAuthStateChange(fn: (event: string, session: unknown) => void) {
          listeners.push(fn);
          return {
            data: {
              subscription: {
                unsubscribe() {
                  const at = listeners.indexOf(fn);
                  if (at >= 0) listeners.splice(at, 1);
                },
              },
            },
          };
        },
      },
      /**
       * A Postgres function, which is not a query and not an Edge Function.
       *
       * It answers the same `{ data, error }` shape, so it shares the queue;
       * what a test wants to pin is the name and the arguments, since both
       * are strings the compiler never checks against the migration that
       * declares them.
       */
      rpc: (fn: string, args?: unknown) => {
        log.push({ fn, op: 'rpc', payload: args, filters: [] });
        return settle();
      },
      functions: {
        invoke: (fn: string, opts?: { body?: unknown; region?: string }) => {
          log.push({ fn, op: 'invoke', payload: opts?.body, filters: [], ...(opts?.region ? { region: opts.region } : {}) });
          return settle();
        },
      },
      /**
       * A bucket. `table` carries the bucket's name so a test can tell
       * `avatars` from `place-photos`; `upload` and `remove` answer off the
       * queue like everything else. `getPublicUrl` is a string built on the
       * phone, not a request, so it answers at once and takes no reply.
       */
      storage: {
        from: (bucket: string) => ({
          upload(path: string, _body: unknown, opts?: unknown) {
            log.push({ table: bucket, fn: 'upload', op: 'storage', payload: { path, opts }, filters: [] });
            return settle();
          },
          remove(paths: string[]) {
            log.push({ table: bucket, fn: 'remove', op: 'storage', payload: paths, filters: [] });
            return settle();
          },
          // Signed links for a private bucket: a request, unlike a public
          // URL, so it answers off the queue; what a test pins is the
          // paths and how long the links live.
          createSignedUrls(paths: string[], expiresIn: number) {
            log.push({ table: bucket, fn: 'createSignedUrls', op: 'storage', payload: { paths, expiresIn }, filters: [] });
            return settle();
          },
          getPublicUrl(path: string) {
            return { data: { publicUrl: `https://storage.test/${bucket}/${path}` } };
          },
        }),
      },
    },
    /** How many auth listeners are subscribed right now. */
    listening: () => listeners.length,
  };
}
