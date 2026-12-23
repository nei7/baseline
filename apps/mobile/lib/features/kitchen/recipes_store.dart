import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';

final recipesProvider = personalStore(RecipesStore.new);

const _ownKey = 'recipes:own';
const _readyKey = 'recipes:ready';
String _recipeKey(String id) => 'recipe:$id';

/// Recipes: the person's own and the ones that come with the app. Both lists, and every recipe that
/// was opened, stay on the phone: a kitchen is where the connection is worst. Changing a recipe
/// needs the server, which works out what the dish contains.
class RecipesStore extends PersonalStore {
  RecipesStore(super.ref);

  List<Recipe>? own;
  List<ReadyRecipe>? ready;
  String? errorKey;

  /// Which list is shown, and how it was narrowed down, for coming back from one of the recipes.
  /// Without recipes of one's own there is more to see among the ready-made ones.
  bool? _showReady;
  bool get showReady => _showReady ?? own?.isEmpty ?? false;
  set showReady(bool value) {
    _showReady = value;
    changed();
  }

  String query = '';
  MealSlot? meal;
  bool quick = false;
  bool meatless = false;

  /// Only those that score high for health.
  bool rated = false;

  void narrow(void Function() change) {
    change();
    changed();
  }

  /// Both lists: from the server when it answers, otherwise the copies on the phone.
  Future<void> load() async {
    errorKey = null;
    if (own == null && ready == null) {
      final (mine, theirs) = await (kept(_ownKey, RecipeList.fromJson), kept(_readyKey, ReadyRecipeList.fromJson)).wait;
      own ??= mine?.items;
      ready ??= theirs?.items;
      if (own != null || ready != null) changed();
    }
    try {
      final mine = await api.listRecipes();
      final theirs = await api.listReadyRecipes();
      own = mine.items;
      ready = theirs.items;
      await (keep(_ownKey, mine.toJson()), keep(_readyKey, theirs.toJson())).wait;
    } on Object catch (error) {
      if (own == null && ready == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// One recipe with its steps. Throws when neither the server nor the phone has it.
  Future<Recipe> open(String id) async {
    try {
      return await fresh(id);
    } on ApiProblem catch (problem) {
      // Gone on the server is gone; only a missing connection is made up for by the copy.
      if (problem.code == 'not_found') rethrow;
      final copy = await keptCopy(id);
      if (copy == null) rethrow;
      return copy;
    }
  }

  /// One recipe as the server has it now. For changing it: a copy on the phone may be older than the
  /// photographs, and saving it would take them away.
  Future<Recipe> fresh(String id) async {
    final recipe = await api.getRecipe(id: id);
    await keep(_recipeKey(id), recipe.toJson());
    return recipe;
  }

  /// What the phone has of a recipe, at once.
  Future<Recipe?> keptCopy(String id) async {
    Recipe? among(List<Recipe>? list) => list?.where((recipe) => recipe.id == id).firstOrNull;
    return await kept(_recipeKey(id), Recipe.fromJson) ?? among(own) ?? among((await kept(_ownKey, RecipeList.fromJson))?.items);
  }

  Future<void> save(String id, RecipeInput input) async {
    // Whoever took a photograph away means it: what is only left out stays as it was.
    final saved = Recipe.fromJson(
      await api.send('PUT', ApiPath.putRecipe(id: id), {
            'pictureId': null,
            ...input.toJson(),
            'steps': [
              for (final step in input.steps) {'pictureId': null, ...step.toJson()},
            ],
          })
          as Json,
    );
    await keep(_recipeKey(id), saved.toJson());
    own = [...?own?.where((recipe) => recipe.id != id), saved];
    _showReady = false;
    changed();
    await load();
  }

  /// The dish is a food of the person's own, and is removed as one.
  Future<void> remove(String id) async {
    await api.deleteFood(id: id);
    own = [...?own?.where((recipe) => recipe.id != id)];
    changed();
    if (isGone) return;
    await db.forget(_recipeKey(id));
    await load();
  }
}
