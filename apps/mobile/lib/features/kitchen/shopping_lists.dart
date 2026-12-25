/// Which shopping list: switching between them, beginning, naming and removing them, and choosing one to put things on.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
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

/// Cards two in a row, each row as tall as its taller card.
class _Cards extends StatelessWidget {
  const _Cards(this.cards, {required this.label});
  final List<Widget> cards;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    explicitChildNodes: true,
    label: label,
    child: Gaps(8, [
      for (var at = 0; at < cards.length; at += 2)
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 8,
            children: [
              Expanded(child: cards[at]),
              Expanded(child: at + 1 < cards.length ? cards[at + 1] : const SizedBox.shrink()),
            ],
          ),
        ),
    ]),
  );
}

/// One shopping list, or the place for a new one. The chosen one is outlined and tinted.
class _ListCard extends StatelessWidget {
  const _ListCard(this.name, {super.key, this.line, this.icon, this.menu, required this.chosen, required this.onTap});
  final String name;

  /// Said under the name.
  final String? line;
  final IconData? icon;
  final Widget? menu;

  /// null for what is no list but a way to begin one.
  final bool? chosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final on = chosen ?? false;
    return Material(
      color: on ? c.primary.withValues(alpha: 0.1) : Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radius),
        side: BorderSide(color: on ? c.primary : (chosen == null ? c.accented : c.border)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        excludeFromSemantics: true,
        child: Row(
          crossAxisAlignment: icon == null ? CrossAxisAlignment.start : CrossAxisAlignment.center,
          children: [
            Expanded(
              child: Semantics(
                container: true,
                button: true,
                selected: chosen,
                label: [name, ?line].join(', '),
                excludeSemantics: true,
                onTap: onTap,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      spacing: 8,
                      children: [
                        if (icon != null) Icon(icon, size: 18, color: c.text),
                        Expanded(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(name, style: context.strong),
                              if (line != null) Text(line!, style: context.smallMuted.copyWith(fontFeatures: tabular)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            ?menu,
          ],
        ),
      ),
    );
  }
}

/// The lists as cards above what is on the open one: how much each still has to buy, and beginning,
/// naming and removing them. The main one always stays, so it is neither named nor removed.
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

    return _Cards(label: t('shopping.lists.all'), [
      for (final (id, called) in [(null, t('shopping.lists.main')), for (final list in store.lists) (list.id, list.name)])
        _ListCard(
          called,
          key: ValueKey(id ?? mainList),
          line: switch (store.waitingOn(id)) {
            0 => t('shopping.lists.nothing'),
            final waiting => t('shopping.lists.waiting', {'n': waiting}),
          },
          chosen: id == store.current,
          onTap: () => onOpen(id),
          menu: switch (store.opened) {
            final list? when list.id == id => MoreMenu(label: t('shopping.lists.more', {'name': list.name}), [
              (label: t('shopping.lists.rename'), icon: LucideIcons.pencil, onTap: () => name(list)),
              (label: t('shopping.lists.remove'), icon: LucideIcons.trash2, onTap: () => remove(list)),
            ]),
            _ => null,
          },
        ),
      _ListCard(t('shopping.lists.new'), icon: LucideIcons.plus, chosen: null, onTap: () => name(null)),
    ]);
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
      Gaps(6, [
        ExcludeSemantics(
          child: Text(
            t('shopping.lists.which'),
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
          ),
        ),
        _Cards(label: t('shopping.lists.which'), [
          for (final (id, name) in [
            (mainList, t('shopping.lists.main')),
            for (final list in store.lists) (list.id, list.name),
            (_newList, t('shopping.lists.new')),
          ])
            _ListCard(
              name,
              key: ValueKey(id),
              icon: id == _newList ? LucideIcons.plus : null,
              chosen: id == chosen,
              onTap: () => setState(() {
                _picked = id;
                _problem = null;
              }),
            ),
        ]),
      ]),
      if (chosen == _newList)
        Field(
          t('shopping.lists.name'),
          error: _problem,
          child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: _maxName, action: TextInputAction.done),
        ),
    ]);
  }
}
