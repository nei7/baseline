import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/timezone.dart' as tz;

import '../../api/schema.g.dart';
import '../../app/device.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/basics.dart';
import '../../domain/load.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';

/// The profile, for the first questions and for the settings.
class ProfileForm extends StatefulWidget {
  const ProfileForm({super.key, this.initial, this.suggestedName, required this.submitLabel, required this.onSubmit, this.loading = false});
  final Profile? initial;

  /// Used when there is no profile yet.
  final String? suggestedName;
  final String submitLabel;
  final Future<void> Function(Profile profile) onSubmit;
  final bool loading;

  @override
  State<ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends State<ProfileForm> {
  late String _name = widget.initial?.displayName ?? widget.suggestedName ?? '';
  late String _timeZone = widget.initial?.timeZone ?? 'Europe/Warsaw';
  // People who are up after midnight are the reason this setting exists, so it starts at 3.
  late int _dayStart = widget.initial?.dayStartHour ?? 3;
  late Sex? _sex = widget.initial?.sex;
  late String? _birthDate = widget.initial?.birthDate;
  late double? _height = widget.initial?.heightCm;

  /// As it was typed: the field says what is wrong with it and does not make another number of it.
  late String _highest = formatDecimal(widget.initial?.maxHeartRate);
  bool _nameMissing = false;
  bool _highestWrong = false;

  @override
  void initState() {
    super.initState();
    if (widget.initial == null) {
      unawaited(
        deviceTimeZone().then((zone) {
          if (mounted) setState(() => _timeZone = zone);
        }),
      );
    }
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    // An empty field is none, and clears the one the server has.
    final highest = parseDecimal(_highest);
    final (least, most) = ownHighestRange;
    setState(() {
      _nameMissing = _name.trim().isEmpty;
      _highestWrong = highest != null && (highest != highest.roundToDouble() || highest < least || highest > most);
    });
    if (_nameMissing || _highestWrong) return;
    await widget.onSubmit(
      Profile(
        displayName: _name.trim(),
        locale: widget.initial?.locale ?? AppLocale.pl,
        timeZone: _timeZone,
        dayStartHour: _dayStart,
        sex: _sex,
        birthDate: _birthDate,
        heightCm: _height,
        maxHeartRate: highest?.toInt(),
      ),
    );
  }

  Future<void> _chooseZone() async {
    final zone = await showSheet<String>(context, title: t('profile.timeZone'), builder: (context) => const _ZoneList());
    if (zone != null) setState(() => _timeZone = zone);
  }

  @override
  Widget build(BuildContext context) => Gaps(20, [
    Field(
      t('profile.displayName'),
      help: t('profile.displayNameHint'),
      error: _nameMissing ? t('errors.validation_error') : null,
      child: TextBox(
        value: _name,
        onChanged: (value) => _name = value,
        maxLength: 60,
        capitalise: TextCapitalization.words,
        autofill: const [AutofillHints.givenName],
      ),
    ),
    Field(
      t('profile.timeZone'),
      help: t('profile.timeZoneHint'),
      child: Align(
        alignment: Alignment.centerLeft,
        child: Btn(_timeZone.replaceAll('_', ' '), look: Look.outline, tone: Tone.neutral, onPressed: _chooseZone),
      ),
    ),
    Field(
      t('profile.dayStartHour'),
      help: t('profile.dayStartHourHint'),
      child: Choice(
        value: _dayStart,
        options: {
          for (var hour = 0; hour <= 6; hour++) hour: t('profile.dayStartOption', {'hour': hour}),
        },
        onChanged: (value) => setState(() => _dayStart = value),
      ),
    ),
    const Divider(),
    Heading('${t('profile.body')} (${t('common.optional')})', hint: t('profile.bodyHint')),
    Field(
      t('profile.sex'),
      child: Choice<Sex?>(
        value: _sex,
        options: {null: t('profile.sexUnset'), Sex.female: t('profile.sexFemale'), Sex.male: t('profile.sexMale')},
        onChanged: (value) => setState(() => _sex = value),
      ),
    ),
    Field(
      t('profile.birthDate'),
      child: DateBox(
        value: _birthDate,
        start: '1995-01-01',
        last: DateTime.now().toIso8601String().substring(0, 10),
        clearable: true,
        onChanged: (value) => setState(() => _birthDate = value),
      ),
    ),
    Field(
      t('profile.heightCm'),
      child: NumberBox(
        value: _height,
        onChanged: (value) => _height = value,
        label: t('profile.heightCm'),
        min: 100,
        max: 250,
        suffix: t('profile.heightUnit'),
      ),
    ),
    Gaps(2, [
      Field(
        t('profile.maxHeartRate'),
        help: t('profile.maxHeartRateHint'),
        error: _highestWrong ? t('profile.maxHeartRateWrong', {'min': ownHighestRange.$1, 'max': ownHighestRange.$2}) : null,
        child: TextBox(value: _highest, onChanged: (value) => _highest = value, keyboard: TextInputType.number, suffix: t('profile.maxHeartRateUnit')),
      ),
      Fold(t('profile.maxHeartRateSource'), child: Consumer(builder: (context, ref, _) => Sources([ref.watch(contentProvider).source('nes2013')]))),
    ]),
    Align(
      alignment: Alignment.centerLeft,
      child: Btn(widget.submitLabel, onPressed: _submit, loading: widget.loading),
    ),
  ]);
}

class _ZoneList extends StatefulWidget {
  const _ZoneList();

  @override
  State<_ZoneList> createState() => _ZoneListState();
}

class _ZoneListState extends State<_ZoneList> {
  static final _all = tz.timeZoneDatabase.locations.keys.where((name) => name.contains('/') && !name.startsWith('Etc/')).toList()..sort();
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final words = plainText(_query.trim());
    final found = words.isEmpty ? _all.where((zone) => zone.startsWith('Europe/')) : _all.where((zone) => plainText(zone.replaceAll('_', ' ')).contains(words));
    return Gaps(8, [
      TextBox(value: _query, onChanged: (value) => setState(() => _query = value), placeholder: 'Warsaw', autofocus: true),
      for (final zone in found.take(60))
        InkWell(
          onTap: () => Navigator.pop(context, zone),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Text(zone.replaceAll('_', ' '), style: context.body),
          ),
        ),
    ]);
  }
}
