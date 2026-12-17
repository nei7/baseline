/// The map of the year. The same as packages/shared/src/domain/milestones.ts.
library;

const _daySteps = [1, 16, 41, 71];

/// 0 for a day without points, 1 to 4 for the steps of the map, so a quiet day still shows.
int dayStep(int xp) => _daySteps.where((least) => xp >= least).length;
