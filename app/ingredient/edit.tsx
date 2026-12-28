import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { RuleError } from '@/data/repository';
import { inUseMessage, recipesUsingIngredient } from '@/domain/costing';
import { IngredientForm } from '@/features/ingredient-form';
import { useUnsavedGuard } from '@/features/unsaved-guard';
import { useStore } from '@/state/store';
import { Button, Card, Section, Tap, Txt } from '@/ui/components';
import { useDialogs } from '@/ui/overlay';
import { MIN_TARGET } from '@/ui/theme';

export default function IngredientScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { library, deleteIngredient } = useStore();
  const dialogs = useDialogs();
  const [dirty, setDirty] = useState(false);
  const leave = useUnsavedGuard(dirty);
  // Kept from the first render: the row is gone while the screen closes after deleting.
  const [ingredient] = useState(() => library.ingredients.find((entry) => entry.id === id));
  const recipes = ingredient ? recipesUsingIngredient(library.recipes, ingredient.id) : [];

  async function remove() {
    if (!ingredient) return;
    if (recipes.length) {
      return dialogs.tell('Está en uso', inUseMessage('ingredient', recipes.map((recipe) => recipe.name)));
    }
    const confirmed = await dialogs.ask({
      title: `¿Eliminar «${ingredient.name}»?`, message: 'También se borra su historial de precios.', confirm: 'Eliminar', danger: true,
    });
    if (!confirmed) return;
    try {
      await deleteIngredient(ingredient.id);
      leave(router.back);
    } catch (error) {
      await dialogs.tell('No se eliminó', error instanceof RuleError ? error.message : 'Pruebe de nuevo.');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: ingredient ? 'Editar ingrediente' : 'Nuevo ingrediente' }} />
      <IngredientForm ingredient={ingredient} usedInRecipes={recipes.length > 0} onDirty={setDirty} onSaved={() => leave(router.back)}>
        {ingredient && (
          <>
            <Section title="Recetas que lo usan">
              {recipes.length ? (
                <Card style={{ paddingVertical: 4 }}>
                  {recipes.map((recipe) => (
                    <Tap key={recipe.id} style={{ minHeight: MIN_TARGET, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}>
                      <Txt>{recipe.name}</Txt>
                    </Tap>
                  ))}
                </Card>
              ) : (
                <Txt tone="textMuted">Ninguna por ahora.</Txt>
              )}
            </Section>
            <Button kind="danger" icon="trash-can-outline" label="Eliminar ingrediente" onPress={remove} />
          </>
        )}
      </IngredientForm>
    </View>
  );
}
