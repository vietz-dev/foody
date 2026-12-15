import type { Effect } from 'effect';
import type { ShoppingListRepositoryError } from './errors.js';

export type ShoppingList = {
  einkaufen: ShoppingListItem[];
  vorrat: ShoppingListItem[];
  nichtZugeordnet: ShoppingListItem[];
};

export type ShoppingListItem = {
  ingredientId: string | null;
  name: string;
  quantities: Array<{ amount: number; unit: string }>;
  recipeCount: number;
  unquantified: boolean;
  picnic: { id: string; name: string; unitQuantity: string; count: number } | null;
};

export type PlannedRecipeRow = {
  recipeId: string;
  portions: number;
  recipe: {
    ingredients: Array<{
      ingredientId: string | null;
      name: string;
      quantity: unknown;
      unit: string | null;
    }>;
  };
};

export type IShoppingListRepository = {
  /** Selected weekly-plan items with their recipes' ingredients. */
  listPlannedRecipes: (
    householdId: string
  ) => Effect.Effect<PlannedRecipeRow[], ShoppingListRepositoryError>;
};
