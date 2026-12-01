// Accès PostgreSQL. L'interface { query, exec, tx, close } est volontairement minimale
// pour pouvoir être fournie aussi par PGlite dans les tests (voir test/helpers.js).
import pg from 'pg';

export function createDb(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on('error', (err) => console.error('[db] erreur inattendue', err));

  const wrap = (client) => ({
    query: (text, params) => client.query(text, params),
    exec: (text) => client.query(text),
  });

  return {
    ...wrap(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrap(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
