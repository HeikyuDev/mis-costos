export const DATABASE_NAME = 'miscostos.db';

export type SqlValue = string | number | null;

/** The slice of a SQLite connection the repositories need. */
export interface SqlConnection {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
}

const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE ingredients (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    price REAL NOT NULL CHECK (price >= 0),
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit TEXT NOT NULL,
    waste_pct REAL NOT NULL CHECK (waste_pct >= 0 AND waste_pct < 100),
    note TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE price_points (
    id INTEGER PRIMARY KEY,
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    unit_cost REAL NOT NULL,
    dimension TEXT NOT NULL,
    recorded_at INTEGER NOT NULL
  );
  CREATE INDEX price_points_ingredient ON price_points(ingredient_id);
  CREATE TABLE recipes (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    photo TEXT,
    portions REAL NOT NULL CHECK (portions > 0),
    profit_pct REAL NOT NULL CHECK (profit_pct >= 0),
    preparation TEXT NOT NULL,
    favorite INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE recipe_items (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    ingredient_id TEXT REFERENCES ingredients(id) ON DELETE RESTRICT,
    sub_recipe_id TEXT REFERENCES recipes(id) ON DELETE RESTRICT,
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit TEXT,
    CHECK ((ingredient_id IS NULL) <> (sub_recipe_id IS NULL)),
    CHECK ((ingredient_id IS NULL) = (unit IS NULL))
  );
  CREATE INDEX recipe_items_recipe ON recipe_items(recipe_id);
  CREATE INDEX recipe_items_ingredient ON recipe_items(ingredient_id);
  CREATE INDEX recipe_items_sub_recipe ON recipe_items(sub_recipe_id);
  CREATE TABLE recipe_extras (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount >= 0)
  );
  CREATE INDEX recipe_extras_recipe ON recipe_extras(recipe_id);
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
];

/** The data was last opened by a later version of the app. */
export class NewerDatabaseError extends Error {}

/** Runs one unit of work at a time, so transactions never interleave. */
export class Database {
  private tail: Promise<unknown> = Promise.resolve();

  private constructor(private readonly connection: SqlConnection) {}

  static async open(connection: SqlConnection): Promise<Database> {
    const database = new Database(connection);
    await connection.execAsync('PRAGMA foreign_keys = ON');
    const [row] = await connection.getAllAsync<{ user_version: number }>('PRAGMA user_version', []);
    const current = row?.user_version ?? 0;
    if (current > MIGRATIONS.length) throw new NewerDatabaseError();
    for (let version = current; version < MIGRATIONS.length; version++) {
      await database.transaction(async (tx) => {
        await tx.execAsync(MIGRATIONS[version]!);
        await tx.execAsync(`PRAGMA user_version = ${version + 1}`);
      });
    }
    return database;
  }

  transaction<T>(work: (tx: SqlConnection) => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      await this.connection.execAsync('BEGIN IMMEDIATE');
      try {
        const value = await work(this.connection);
        await this.connection.execAsync('COMMIT');
        return value;
      } catch (error) {
        await this.connection.execAsync('ROLLBACK').catch(() => undefined);
        throw error;
      }
    });
    this.tail = result.catch(() => undefined);
    return result;
  }
}
