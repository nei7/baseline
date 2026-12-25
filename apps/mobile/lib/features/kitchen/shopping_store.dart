import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/ids.dart';
import '../../domain/kitchen.dart';

final shoppingProvider = personalStore(ShoppingStore.new);

const _allKey = 'shopping:all';
const _currentKey = 'shopping:current';

/// Where the one list was kept before there were many. Only read, on the first opening after an update.
const _itemsKey = 'shopping:items';

/// The main list where a list has to have a name: in an address, and among those to choose from.
const mainList = 'main';

/// The shopping lists. Shops are where a phone has no signal, so they work like the plan: they are
/// on the phone, changes are shown at once and go through the outbox.
///
/// One of them is open at a time, and things are put on that one: the main list (null) or one with
/// a name. Which one, the phone remembers.
class ShoppingStore extends PersonalStore {
  ShoppingStore(super.ref);

  List<NamedList> lists = const [];

  /// What is on all of them.
  List<ShoppingItem> everything = const [];
  String? current;
  bool loaded = false;
  String? errorKey;

  /// Whether the server has many lists. An older one has the main list alone, and then nothing on the
  /// screen speaks of others; nor does it before the first answer, as a list begun for nobody would be refused.
  bool knowsLists = false;

  List<ShoppingItem> _itemsOn(String? listId) => [...everything.where((item) => item.listId == listId)];

  /// What is on the open one.
  List<ShoppingItem> get items => _itemsOn(current);

  /// How much of a list still has to be bought.
  int waitingOn(String? listId) => everything.where((item) => item.listId == listId && !item.done).length;

  /// The open one, when it is one with a name.
  NamedList? get opened => lists.where((list) => list.id == current).firstOrNull;

  bool has(String? id) => lists.any((list) => list.id == id);

  Future<void> _keep() => keep(_allKey, {...Shopping(lists: lists, items: everything).toJson(), 'knowsLists': knowsLists});

  void _take(Shopping all, {required bool knows}) {
    lists = all.lists;
    everything = all.items;
    knowsLists = knows;
    loaded = true;
    // Removed on another device.
    if (!has(current)) current = null;
  }

  /// Opens a list; one that is not there is the main one.
  Future<void> open(String? id) {
    current = has(id) ? id : null;
    changed();
    return keep(_currentKey, {'id': current});
  }

  /// What the phone has, at once.
  Future<void> restore() async {
    if (loaded) return;
    final stored =
        await kept(_allKey, (json) => (all: Shopping.fromJson(json), knows: json['knowsLists'] == true)) ??
        await kept(_itemsKey, (json) => (all: Shopping(lists: const [], items: ShoppingList.fromJson(json).items), knows: false));
    final last = await kept(_currentKey, (json) => json['id'] as String?);
    if (loaded) return;
    current ??= last;
    if (stored == null) return;
    _take(stored.all, knows: stored.knows);
    changed();
  }

  Future<({Shopping all, bool knows})> _ask() async {
    try {
      return (all: await api.getShopping(), knows: true);
    } on ApiProblem catch (error) {
      if (error.status != 404) rethrow;
      return (all: Shopping(lists: const [], items: (await api.listShopping()).items), knows: false);
    }
  }

  /// What the phone has at once, then what the server says when it answers.
  Future<void> load() async {
    errorKey = null;
    await restore();
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await _ask();
      // Something was changed here while the answer was on its way: it is already out of date.
      if (isGone || outdated(asked)) return;
      _take(fresh.all, knows: fresh.knows);
      await _keep();
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// Keeps the lists as they are now shown, and takes the server's when everything is through.
  /// Resolves to whether the changes are safe.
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
    final byId = {for (final item in everything) item.id: item};
    for (final MapEntry(key: id, value: input) in wanted.entries) {
      byId[id] = ShoppingItem(
        id: id,
        listId: input.listId,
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
    everything = [...byId.values];
    // toJson leaves out a listId that is null. For the server that is "where it is", or the main list
    // for something new, and both are right here: nothing is ever moved from one list to another.
    return _send([for (final MapEntry(key: id, value: input) in wanted.entries) queue('PUT', ApiPath.putShoppingItem(id: id), 'shopping:$id', input.toJson())]);
  }

  /// Something typed in by hand.
  Future<void> add(String name) =>
      _put({newId(): ShoppingItemInput(listId: current, name: name, foodId: null, category: null, grams: null, measure: null, done: false)});

  /// Ingredients of a recipe, put on the list [to]: what is on it already gets more of it. Resolves to whether they are safe.
  Future<bool> addFoods(Iterable<WantedFood> wanted, String? to) async {
    // Amounts add up to what is there, so what is there has to be known first.
    await load();
    // The list may be gone since it was picked.
    final listId = has(to) ? to : null;
    return _put(addToShopping(_itemsOn(listId), wanted, newId).map((id, input) => MapEntry(id, input.copyWith(listId: listId))));
  }

  Future<void> setDone(ShoppingItem item, {required bool done}) => _put({item.id: shoppingInput(item).copyWith(done: done)});

  Future<void> remove(Iterable<String> ids) {
    final gone = {...ids};
    everything = [...everything.where((item) => !gone.contains(item.id))];
    return _send([for (final id in gone) queue('DELETE', ApiPath.deleteShoppingItem(id: id), 'shopping:$id')]);
  }

  // ---- the lists themselves ----

  // Beginning a list, naming it anew and removing it are changes of their own in the outbox. Were they
  // one, a new name given without a connection would take the place of the beginning, and the things
  // put on the list meanwhile would reach the server before it.
  static String _keyOf(String id, String what) => 'shopping-list:$id:$what';

  /// Begins a list under an id made by the caller, who can open it before it is sent. What is to be
  /// put on it at once has to wait for this: the server refuses things for a list it does not know.
  Future<void> begin(String id, String name) {
    final now = DateTime.now().toUtc().toIso8601String();
    lists = [...lists, NamedList(id: id, name: name, createdAt: now, updatedAt: now)];
    return _send([queue('PUT', ApiPath.putShoppingList(id: id), _keyOf(id, 'new'), NamedListInput(name: name).toJson())]);
  }

  Future<void> rename(String id, String name) {
    lists = [for (final list in lists) list.id == id ? list.copyWith(name: name) : list];
    return _send([queue('PUT', ApiPath.putShoppingList(id: id), _keyOf(id, 'name'), NamedListInput(name: name).toJson())]);
  }

  /// Removes a list with everything on it.
  Future<void> removeList(String id) async {
    lists = [...lists.where((list) => list.id != id)];
    everything = [...everything.where((item) => item.listId != id)];
    if (current == id) await open(null);
    await _send([queue('DELETE', ApiPath.deleteShoppingList(id: id), _keyOf(id, 'gone'))]);
  }
}
