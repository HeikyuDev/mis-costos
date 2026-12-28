import { randomUUID } from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DATABASE_NAME, Database, NewerDatabaseError } from '@/data/database';
import { readDraftFile } from '@/data/draft-file';
import { prunePhotos, readPhoto, writePhoto } from '@/data/photos';
import { Repository } from '@/data/repository';
import { sampleLibrary } from '@/data/sample';
import type { Backup } from '@/domain/backup';
import { createCostBook, priceRecipe, type CostBook, type Pricing } from '@/domain/costing';
import type { IngredientInput, RecipeInput } from '@/domain/drafts';
import { formatMoney, formatUnitMoney, type MoneyFormat } from '@/domain/numbers';
import type { Library, Recipe, Settings } from '@/domain/types';
import { useDialogs } from '@/ui/overlay';
import { collectBackup, storeBackupPhotos, type ExportedBackup } from './backup-transfer';
import { commit } from './commit';
import { photosInUse } from './draft-recovery';

interface Loaded {
  library: Library;
  settings: Settings;
}

interface Store extends Loaded {
  book: CostBook;
  moneyFormat: MoneyFormat;
  money(value: number): string;
  unitMoney(value: number): string;
  price(recipe: Recipe): Pricing;
  updateSettings(change: Partial<Settings>): Promise<void>;
  saveIngredient(input: IngredientInput, id?: string): Promise<string>;
  deleteIngredient(id: string): Promise<void>;
  saveRecipe(input: RecipeInput, id?: string): Promise<string>;
  duplicateRecipe(recipe: Recipe): Promise<string>;
  setFavorite(id: string, favorite: boolean): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  loadSample(): Promise<void>;
  exportBackup(): Promise<ExportedBackup>;
  importBackup(backup: Backup): Promise<void>;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}

export type LoadState = { status: 'loading' } | { status: 'failed'; newerData: boolean; retry(): void } | ({ status: 'ready' } & Loaded);

let opening: Promise<Repository> | null = null;
function openRepository(): Promise<Repository> {
  opening ??= openDatabaseAsync(DATABASE_NAME)
    .then(async (connection) => {
      try {
        return new Repository(await Database.open(connection), randomUUID);
      } catch (error) {
        await connection.closeAsync().catch(() => undefined);
        throw error;
      }
    })
    .catch((error: unknown) => {
      opening = null;
      throw error;
    });
  return opening;
}

/** Opens the database and keeps an in-memory copy that every screen reads. */
export function useLibrary() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(async () => {
    const loaded = await (await openRepository()).load();
    setState({ status: 'ready', ...loaded });
    return loaded;
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state changes after the database answers
    reload()
      .then(({ library }) => {
        try {
          prunePhotos(photosInUse(library, readDraftFile()));
        } catch (error) {
          // Leftover files only waste space; the app works the same.
          console.warn('Could not prune photos', error);
        }
      })
      .catch((error: unknown) => {
        console.error(error);
        setState({
          status: 'failed',
          newerData: error instanceof NewerDatabaseError,
          retry: () => { setState({ status: 'loading' }); setAttempt((n) => n + 1); },
        });
      });
  }, [reload, attempt]);

  return { state, reload, setState };
}

export function StoreProvider({ loaded, reload, onSettings, children }: {
  loaded: Loaded;
  reload(): Promise<unknown>;
  onSettings(settings: Settings): void;
  children: ReactNode;
}) {
  const { library, settings } = loaded;
  const dialogs = useDialogs();
  const latest = useRef(settings);
  useEffect(() => { latest.current = settings; }, [settings]);

  const store = useMemo<Store>(() => {
    const book = createCostBook(library.ingredients, library.recipes);
    const moneyFormat = { symbol: settings.currencySymbol, decimals: settings.decimals };
    async function offerRefresh() {
      // Old data on screen could be edited and saved over the new one, so the
      // message only goes away once the screen is up to date.
      for (;;) {
        await dialogs.tell('Cambios guardados', 'Sus datos están a salvo, pero la pantalla no se pudo actualizar. Toque Entendido para probar de nuevo. Si este aviso sigue, cierre la app y vuelva a abrirla.');
        try {
          await reload();
          return;
        } catch (error) {
          console.error(error);
        }
      }
    }
    const change = <T,>(work: (repo: Repository) => Promise<T>): Promise<T> =>
      commit(async () => work(await openRepository()), reload, offerRefresh);
    return {
      library,
      settings,
      book,
      moneyFormat,
      money: (value) => formatMoney(value, moneyFormat),
      unitMoney: (value) => formatUnitMoney(value, moneyFormat),
      price: (recipe) => priceRecipe(book.recipe(recipe).total, recipe.profitPct, recipe.portions, settings.roundTo),
      async updateSettings(next) {
        const previous = latest.current;
        const merged = { ...previous, ...next };
        latest.current = merged;
        // Shown at once; storing it takes a moment.
        onSettings(merged);
        try {
          await (await openRepository()).saveSettings(merged);
        } catch (error) {
          latest.current = previous;
          onSettings(previous);
          throw error;
        }
      },
      saveIngredient: (input, id) => change((repo) => repo.saveIngredient(input, id)),
      deleteIngredient: (id) => change((repo) => repo.deleteIngredient(id)),
      saveRecipe: (input, id) => change((repo) => repo.saveRecipe(input, id)),
      duplicateRecipe: ({ name, category, photo, portions, profitPct, preparation, items, extras }) =>
        change((repo) =>
          repo.saveRecipe({
            name: `${name} (copia)`, category, photo, portions, profitPct, preparation, favorite: false,
            items: items.map((item) => ({ ...item, id: randomUUID() })),
            extras: extras.map((extra) => ({ ...extra, id: randomUUID() })),
          }),
        ),
      setFavorite: (id, favorite) => change((repo) => repo.setFavorite(id, favorite)),
      deleteRecipe: (id) => change((repo) => repo.deleteRecipe(id)),
      loadSample: () => change((repo) => repo.replaceAll({ ...sampleLibrary(randomUUID, Date.now()), settings: latest.current })),
      exportBackup: () => collectBackup(library, settings, readPhoto),
      async importBackup(backup) {
        const recipes = await storeBackupPhotos(backup, writePhoto);
        await change((repo) => repo.replaceAll({ ...backup, recipes }));
      },
    };
  }, [library, settings, reload, onSettings, dialogs]);

  return <StoreContext value={store}>{children}</StoreContext>;
}
