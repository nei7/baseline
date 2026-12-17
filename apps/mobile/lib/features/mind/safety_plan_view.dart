import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/links.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// The safety plan as it is read in a hard moment: the sections in order, the phone numbers as
/// buttons that dial. Sections the person left empty are not shown.
class SafetyPlanView extends StatelessWidget {
  const SafetyPlanView(this.plan, {super.key});
  final SafetyPlan plan;

  static final _notDialled = RegExp(r'[^\d+]');

  @override
  Widget build(BuildContext context) {
    final sections = <(String, List<Widget>)>[
      ('warningSigns', _lines(context, plan.warningSigns)),
      ('coping', _lines(context, plan.coping)),
      ('distractions', _lines(context, plan.distractions)),
      ('supporters', _contacts(context, plan.supporters)),
      ('professionals', _contacts(context, plan.professionals)),
      ('safePlace', _lines(context, plan.safePlace)),
      ('reasons', _lines(context, plan.reasons)),
    ].where((section) => section.$2.isNotEmpty);
    return Gaps(20, [
      for (final (index, (key, items)) in sections.indexed)
        Gaps(6, [Semantics(header: true, child: Text('${index + 1}. ${t('safetyPlan.sections.$key.title')}', style: context.strong)), ...items]),
    ]);
  }

  List<Widget> _lines(BuildContext context, List<String> lines) => [
    for (final line in lines)
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(
            child: SizedBox(width: 18, child: Text('•', style: context.body)),
          ),
          Expanded(child: Text(line, style: context.body)),
        ],
      ),
  ];

  List<Widget> _contacts(BuildContext context, List<SafetyPlanContact> contacts) => [
    for (final contact in contacts)
      Row(
        spacing: 8,
        children: [
          Expanded(child: Text(contact.name, style: context.body)),
          if (contact.phone case final phone?)
            Btn(
              phone,
              icon: LucideIcons.phone,
              look: Look.soft,
              semanticLabel: t('safetyPlan.call', {'name': contact.name, 'phone': phone}),
              onPressed: () => call(phone.replaceAll(_notDialled, '')),
            ),
        ],
      ),
  ];
}
