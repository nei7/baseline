/// Which shopping list: switching between them, beginning, naming and removing them, and choosing one to put things on.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../domain/ids.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'shopping_store.dart';

const _maxName = 60;

/// Among the lists to choose from: one that is only being named.
const _newList = 'new';

Map<String, String> _choices(ShoppingStore store) => {mainList: t('shopping.lists.main'), for (final list in store.lists) list.id: list.name};

/// The lists above what is on the open one. The main one always stays, so it is neither named nor removed.
class ShoppingLists extends ConsumerWidget {
  const ShoppingLists({super.key, required this.onOpen});

  /// The person chose a list themselves.
  final ValueChanged<String?> onOpen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(shoppingProvider);
    if (!store.loaded || !store.knowsLists) return const SizedBox.shrink();

    Future<void> name(NamedList? list) => showSheet<void>(
      context,
      title: t(list == null ? 'shopping.lists.new' : 'shopping.lists.rename'),
      description: t('shopping.lists.nameLead'),
      builder: (_) => _NameForm(
        list?.name ?? '',
        onSave: (name) {
          if (list != null) {
            unawaited(store.rename(list.id, name));
            return;
          }
          // Shown at once: sending it may take as long as the connection does.
          final id = newId();
          unawaited(store.begin(id, name));
          onOpen(id);
        },
      ),
    );

    Future<void> remove(NamedList list) async {
      final sure = await confirm(
        context,
        title: t('shopping.lists.removeTitle', {'name': list.name}),
        body: t('shopping.lists.removeLead'),
        yes: t('shopping.lists.remove'),
      );
      if (sure) await store.removeList(list.id);
    }

    if (store.lists.isEmpty) {
      return Align(
        alignment: Alignment.centerLeft,
        child: Btn(t('shopping.lists.new'), icon: LucideIcons.listPlus, look: Look.outline, tone: Tone.neutral, onPressed: () => name(null)),
      );
    }
    return Row(
      spacing: 4,
      children: [
        Expanded(
          child: Choice(
            value: store.current ?? mainList,
            options: _choices(store),
            label: t('shopping.lists.which'),
            onChanged: (id) => onOpen(id == mainList ? null : id),
          ),
        ),
        if (store.opened case final list?)
          MoreMenu(label: t('shopping.lists.more', {'name': list.name}), [
            (label: t('shopping.lists.rename'), icon: LucideIcons.pencil, onTap: () => name(list)),
            (label: t('shopping.lists.remove'), icon: LucideIcons.trash2, onTap: () => remove(list)),
          ]),
        IconBtn(LucideIcons.listPlus, outlined: true, label: t('shopping.lists.new'), onPressed: () => name(null)),
      ],
    );
  }
}

class _NameForm extends StatefulWidget {
  const _NameForm(this.name, {required this.onSave});
  final String name;
  final ValueChanged<String> onSave;

  @override
  State<_NameForm> createState() => _NameFormState();
}

class _NameFormState extends State<_NameForm> {
  late String _name = widget.name;
  String? _problem;

  void _save() {
    final name = _name.trim();
    if (name.isEmpty) {
      setState(() => _problem = t('shopping.lists.nameRequired'));
      return;
    }
    Navigator.pop(context);
    widget.onSave(name);
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Field(
      t('shopping.lists.name'),
      error: _problem,
      child: TextBox(
        value: _name,
        onChanged: (value) => _name = value,
        onSubmitted: (_) => _save(),
        action: TextInputAction.done,
        maxLength: _maxName,
        autofocus: true,
      ),
    ),
    Btn(t('common.save'), block: true, onPressed: _save),
  ]);
}

/// Which list to put things on: the main one, one with a name, or a new one that is named here and
/// begun when the things are put on it. It starts from the open one. With a server that has one list
/// alone there is nothing to choose, and nothing is shown.
class ListPicker extends ConsumerStatefulWidget {
  const ListPicker({super.key});

  @override
  ConsumerState<ListPicker> createState() => ListPickerState();
}

class ListPickerState extends ConsumerState<ListPicker> with Reloading {
  /// null until the person chooses.
  String? _picked;
  String _name = '';
  String? _problem;

  @override
  Future<void> load() => ref.read(shoppingProvider).load();

  /// What is chosen, or the main list once that is gone.
  String _chosen(ShoppingStore store) {
    final wanted = _picked ?? store.current;
    return store.knowsLists && (wanted == _newList || store.has(wanted)) ? wanted! : mainList;
  }

  /// The list to put things on, [mainList] for the main one; one that was only named is begun now.
  /// null when it still needs a name.
  Future<String?> settle() async {
    final store = ref.read(shoppingProvider);
    final chosen = _chosen(store);
    if (chosen != _newList) return chosen;
    final name = _name.trim();
    if (name.isEmpty) {
      setState(() => _problem = t('shopping.lists.nameRequired'));
      return null;
    }
    final id = newId();
    setState(() {
      _picked = id;
      _name = '';
    });
    await store.begin(id, name);
    return id;
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(shoppingProvider);
    if (!store.knowsLists) return const SizedBox.shrink();
    final chosen = _chosen(store);
    return Gaps(12, [
      Field(
        t('shopping.lists.which'),
        child: Choice(
          value: chosen,
          options: {..._choices(store), _newList: t('shopping.lists.newOne')},
          onChanged: (id) => setState(() {
            _picked = id;
            _problem = null;
          }),
        ),
      ),
      if (chosen == _newList)
        Field(
          t('shopping.lists.name'),
          error: _problem,
          child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: _maxName, action: TextInputAction.done),
        ),
    ]);
  }
}
