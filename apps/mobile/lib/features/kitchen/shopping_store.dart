import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/ids.dart';
import '../../domain/kitchen.dart';

final shoppingProvider = personalStore(ShoppingStore.new);

const _itemsKey = 'shopping:items';

/// The shopping list. Shops are where a phone has no signal, so it works like the plan: the list is
/// on the phone, changes are shown at once and go through the outbox.
class ShoppingStore extends PersonalStore {
  ShoppingStore(super.ref);

  List<ShoppingItem> items = const [];
  bool loaded = false;
  String? errorKey;

  Future<void> _keep() => keep(_itemsKey, ShoppingList(items: items).toJson());

  /// What the phone has at once, then what the server says when it answers.
  Future<void> load() async {
    errorKey = null;
    if (!loaded) {
      final stored = await kept(_itemsKey, ShoppingList.fromJson);
      if (stored != null && !loaded) {
        items = stored.items;
        loaded = true;
        changed();
      }
    }
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await api.listShopping();
      // Something was changed here while the answer was on its way: it is already out of date.
      if (isGone || outdated(asked)) return;
      items = fresh.items;
      loaded = true;
      await _keep();
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// Keeps the list as it is now shown, and takes the server's list when everything is through.
  Future<bool> _send(List<Future<bool?>> sent) async {
    loaded = true;
    changed();
    await _keep();
    final answers = await Future.wait(sent);
    if (outbox.pending == 0) await load();
    return !answers.contains(null);
  }

  Future<bool> _put(Map<String, ShoppingItemInput> wanted) {
    final now = DateTime.now().toUtc().toIso8601String();
    final byId = {for (final item in items) item.id: item};
    for (final MapEntry(key: id, value: input) in wanted.entries) {
      byId[id] = ShoppingItem(
        id: id,
        name: input.name,
        foodId: input.foodId,
        category: input.category,
        grams: input.grams,
        measure: input.measure,
        done: input.done,
        createdAt: byId[id]?.createdAt ?? now,
        updatedAt: now,
      );
    }
    items = [...byId.values];
    return _send([for (final MapEntry(key: id, value: input) in wanted.entries) queue('PUT', ApiPath.putShoppingItem(id: id), 'shopping:$id', input.toJson())]);
  }

  /// Something typed in by hand.
  Future<void> add(String name) => _put({newId(): ShoppingItemInput(name: name, foodId: null, category: null, grams: null, measure: null, done: false)});

  /// Ingredients of a recipe: what is on the list already gets more of it. Resolves to whether they are safe.
  Future<bool> addFoods(Iterable<WantedFood> wanted) async {
    // Amounts add up to what is there, so what is there has to be known first.
    await load();
    return _put(addToShopping(items, wanted, newId));
  }

  Future<void> setDone(ShoppingItem item, {required bool done}) => _put({item.id: shoppingInput(item).copyWith(done: done)});

  Future<void> remove(Iterable<String> ids) {
    final gone = {...ids};
    items = [...items.where((item) => !gone.contains(item.id))];
    return _send([for (final id in gone) queue('DELETE', ApiPath.deleteShoppingItem(id: id), 'shopping:$id')]);
  }
}
