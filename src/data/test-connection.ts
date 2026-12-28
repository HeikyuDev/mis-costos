import type { DatabaseSync } from 'node:sqlite';
import type { SqlConnection } from './database';

export interface FailingConnection extends SqlConnection {
  /** Makes the n-th write from now fail, as a full disk would. 0 turns it off. */
  failAt: number;
}

/** Real SQLite from Node behind the interface the app uses. */
export function connect(db: DatabaseSync): FailingConnection {
  const connection: FailingConnection = {
    failAt: 0,
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => {
      if (connection.failAt > 0 && --connection.failAt === 0) throw new Error('disk full');
      return db.prepare(sql).run(...params);
    },
    getAllAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[],
  };
  return connection;
}
