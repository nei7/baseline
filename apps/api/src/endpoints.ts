/**
 * The one table that says, for every route of the contract, which handler serves it.
 * Each module keeps its routes in `contract.ts` and its handlers in `handlers.ts`; this file only
 * lists them. After adding a row run `pnpm contract`.
 */
import type { RouteConfig, RouteHandler } from '@hono/zod-openapi'
import { checkInviteRoute, createInviteRoute, deleteAccountRoute, exportAccountRoute, getMeRoute, listInvitesRoute, putProfileRoute, revokeInviteRoute } from './account/contract'
import { checkInviteHandler, createInviteHandler, deleteAccountHandler, exportAccountHandler, getMeHandler, listInvitesHandler, putProfileHandler, revokeInviteHandler } from './account/handlers'
import { listAimsRoute, putAimRoute } from './aims/contract'
import { listAimsHandler, putAimHandler } from './aims/handlers'
import {
  askAssistantRoute,
  decideActionRoute,
  deleteConversationRoute,
  getAssistantRoute,
  getConversationRoute,
  getSummariesRoute,
  getWeekRoute,
  listConversationsRoute,
  listWeeksRoute,
  putAssistantSettingsRoute,
  putAssistantWeeklyRoute,
  putSummaryRoute
} from './assistant/contract'
import {
  askAssistantHandler,
  decideActionHandler,
  deleteConversationHandler,
  getAssistantHandler,
  getConversationHandler,
  getSummariesHandler,
  getWeekHandler,
  listConversationsHandler,
  listWeeksHandler,
  putAssistantSettingsHandler,
  putAssistantWeeklyHandler,
  putSummaryHandler
} from './assistant/handlers'
import {
  addConnectionRoute,
  listConnectionChangesRoute,
  listConnectionsRoute,
  removeConnectionRoute,
  renewConnectionKeyRoute,
  restoreConnectionChangeRoute,
  saveConnectionRoute
} from './connections/contract'
import {
  addConnectionHandler,
  listConnectionChangesHandler,
  listConnectionsHandler,
  removeConnectionHandler,
  renewConnectionKeyHandler,
  restoreConnectionChangeHandler,
  saveConnectionHandler
} from './connections/handlers'
import { deleteMeasurementRoute, listMeasurementsRoute, putMeasurementRoute } from './body/contract'
import { deleteMeasurementHandler, listMeasurementsHandler, putMeasurementHandler } from './body/handlers'
import { getCodingLinkRoute, putCodingLinkRoute, refreshCodingRoute, removeCodingLinkRoute } from './coding/contract'
import { getCodingLinkHandler, putCodingLinkHandler, refreshCodingHandler, removeCodingLinkHandler } from './coding/handlers'
import type { AppEnv } from './context'
import { deleteHabitLogRoute, deleteHabitRoute, getHabitHistoryRoute, listHabitsRoute, putHabitLogRoute, putHabitRoute, tryHabitRuleRoute } from './habits/contract'
import { deleteHabitHandler, deleteHabitLogHandler, getHabitHistoryHandler, listHabitsHandler, putHabitHandler, putHabitLogHandler, tryHabitRuleHandler } from './habits/handlers'
import { healthRoute } from './meta/contract'
import { healthHandler } from './meta/handlers'
import { deleteJournalEntryRoute, getJournalEntryRoute, listJournalRoute, putJournalEntryRoute } from './mind/contract'
import { deleteJournalEntryHandler, getJournalEntryHandler, listJournalHandler, putJournalEntryHandler } from './mind/handlers'
import { addTrackerRoute, chooseTrackerRoute, exportNightsRoute, getNightRoute, joinTrackerRoute, listNightsRoute, listTrackersRoute, removeTrackerRoute, renewTrackerKeyRoute, syncNightsRoute } from './nights/contract'
import { addTrackerHandler, chooseTrackerHandler, exportNightsHandler, getNightHandler, joinTrackerHandler, listNightsHandler, listTrackersHandler, removeTrackerHandler, renewTrackerKeyHandler, syncNightsHandler } from './nights/handlers'
import { listScoresRoute } from './scores/contract'
import { listScoresHandler } from './scores/handlers'
import { forgetScreenRoute, syncScreenRoute } from './screen/contract'
import { forgetScreenHandler, syncScreenHandler } from './screen/handlers'
import { getHeartRoute, getWorkoutHeartRoute, listLoadRoute, listStepsRoute, putWorkoutHeartRoute, syncHeartRoute, syncStepsRoute } from './signals/contract'
import { getHeartHandler, getWorkoutHeartHandler, listLoadHandler, listStepsHandler, putWorkoutHeartHandler, syncHeartHandler, syncStepsHandler } from './signals/handlers'
import {
  composeRecipesRoute,
  deleteDiaryEntryRoute,
  deleteFoodRoute,
  getFoodRoute,
  foodNutrientsRoute,
  getExpenditureRoute,
  getNutrientReportRoute,
  getRecipeRoute,
  recipeNutrientsRoute,
  listReadyRecipesRoute,
  listRecipesRoute,
  putRecipeRoute,
  getNutritionDayRoute,
  getNutritionTargetsRoute,
  putDiaryEntryRoute,
  putFoodRoute,
  putNutritionTargetsRoute,
  lookUpBarcodeRoute,
  productPictureRoute,
  scoreDishRoute,
  searchFoodsRoute
} from './nutrition/contract'
import {
  composeRecipesHandler,
  deleteDiaryEntryHandler,
  deleteFoodHandler,
  getFoodHandler,
  foodNutrientsHandler,
  getExpenditureHandler,
  getNutrientReportHandler,
  getRecipeHandler,
  recipeNutrientsHandler,
  listReadyRecipesHandler,
  listRecipesHandler,
  putRecipeHandler,
  getNutritionDayHandler,
  getNutritionTargetsHandler,
  putDiaryEntryHandler,
  putFoodHandler,
  putNutritionTargetsHandler,
  lookUpBarcodeHandler,
  productPictureHandler,
  scoreDishHandler,
  searchFoodsHandler
} from './nutrition/handlers'
import { getLeafletsRoute, putLeafletsRoute } from './leaflets/contract'
import { getLeafletsHandler, putLeafletsHandler } from './leaflets/handlers'
import { chooseProductRoute, deleteOfferRoute, listEndedOffersRoute, listOffersRoute, offerNutrientsRoute, offerPictureRoute, putOffersRoute, readLeafletRoute, similarProductsRoute } from './offers/contract'
import { chooseProductHandler, deleteOfferHandler, listEndedOffersHandler, listOffersHandler, offerNutrientsHandler, offerPictureHandler, putOffersHandler, readLeafletHandler, similarProductsHandler } from './offers/handlers'
import { deletePlannerItemRoute, getPlannerLayersRoute, listPlannerRoute, putPlannerItemRoute } from './planner/contract'
import { deletePlannerItemHandler, getPlannerLayersHandler, listPlannerHandler, putPlannerItemHandler } from './planner/handlers'
import { deleteGoalRoute, getProgressOverviewRoute, getProgressRoute, putGoalRoute } from './progress/contract'
import { deleteGoalHandler, getProgressHandler, getProgressOverviewHandler, putGoalHandler } from './progress/handlers'
import {
  answerReminderRoute,
  deletePushDeviceRoute,
  getRemindersRoute,
  putHabitRemindersRoute,
  putPushDeviceRoute,
  putReminderMailRoute,
  putRemindersRoute,
  testPushRoute,
  testReminderMailRoute
} from './reminders/contract'
import {
  answerReminderHandler,
  deletePushDeviceHandler,
  getRemindersHandler,
  putHabitRemindersHandler,
  putPushDeviceHandler,
  putReminderMailHandler,
  putRemindersHandler,
  testPushHandler,
  testReminderMailHandler
} from './reminders/handlers'
import { deleteMealPlanRoute, listMealPlansRoute, mealPlanIngredientsRoute, proposeMealPlanRoute, putMealPlanRoute, rateMealPlanRoute } from './meal-plans/contract'
import { deleteMealPlanHandler, listMealPlansHandler, mealPlanIngredientsHandler, proposeMealPlanHandler, putMealPlanHandler, rateMealPlanHandler } from './meal-plans/handlers'
import { deleteShoppingItemRoute, deleteShoppingListRoute, getShoppingRoute, listShoppingRoute, putShoppingItemRoute, putShoppingListRoute } from './shopping/contract'
import { deleteShoppingItemHandler, deleteShoppingListHandler, getShoppingHandler, listShoppingHandler, putShoppingItemHandler, putShoppingListHandler } from './shopping/handlers'
import { findShopProductsOfFoodsRoute, getShopProductRoute, listMyShopProductsRoute, listProductsLikeRoute, listShopChainsRoute, listShopProductsRoute, otherProductsRoute, shopProductNutrientsRoute, shopProductPictureRoute } from './products/contract'
import { findShopProductsOfFoodsHandler, getShopProductHandler, listMyShopProductsHandler, listProductsLikeHandler, listShopChainsHandler, listShopProductsHandler, otherProductsHandler, shopProductNutrientsHandler, shopProductPictureHandler } from './products/handlers'
import { deletePriceRoute, findSitePricesRoute, listPricesRoute, priceHistoryRoute, putPriceRoute } from './prices/contract'
import { deletePriceHandler, findSitePricesHandler, listPricesHandler, priceHistoryHandler, putPriceHandler } from './prices/handlers'
import { getPictureRoute, putPictureRoute } from './pictures/contract'
import { getPictureHandler, putPictureHandler } from './pictures/handlers'
import { deleteShopRoute, findPlacesRoute, findShopsRoute, listShopsRoute, putShopRoute } from './shops/contract'
import { deleteShopHandler, findPlacesHandler, findShopsHandler, listShopsHandler, putShopHandler } from './shops/handlers'
import { getTimeDayRoute, listTimeRoute } from './time/contract'
import { getTimeDayHandler, listTimeHandler } from './time/handlers'
import { getTodayRoute, listCheckinsRoute, putCheckinRoute, putDayModeRoute } from './today/contract'
import { getTodayHandler, listCheckinsHandler, putCheckinHandler, putDayModeHandler } from './today/handlers'
import {
  deleteExerciseRoute,
  deleteProgramRoute,
  deleteWorkoutRoute,
  getExerciseProgressRoute,
  getTrainingPackRoute,
  getTrainingSummaryRoute,
  getWorkoutRoute,
  listExercisesRoute,
  listProgramsRoute,
  listWorkoutsRoute,
  putExerciseRoute,
  putProgramRoute,
  putWorkoutRoute
} from './training/contract'
import {
  deleteExerciseHandler,
  deleteProgramHandler,
  deleteWorkoutHandler,
  getExerciseProgressHandler,
  getTrainingPackHandler,
  getTrainingSummaryHandler,
  getWorkoutHandler,
  listExercisesHandler,
  listProgramsHandler,
  listWorkoutsHandler,
  putExerciseHandler,
  putProgramHandler,
  putWorkoutHandler
} from './training/handlers'

export interface Endpoint {
  route: RouteConfig
  // Handlers are typed against their own route where they are defined; the table itself is heterogeneous.
  handler: RouteHandler<any, AppEnv>
}

const endpoint = (route: RouteConfig, handler: RouteHandler<any, AppEnv>): Endpoint => ({ route, handler })

export const endpointId = (entry: Endpoint): string => entry.route.operationId ?? `${entry.route.method.toUpperCase()} ${entry.route.path}`

/** Whether the route lets a request in only with a session, or with the key of a tracker (its contract says so with `security`). */
export const needsSession = (entry: Endpoint): boolean => (entry.route.security ?? []).length > 0

export const endpoints: Endpoint[] = [
  endpoint(healthRoute, healthHandler),

  endpoint(getMeRoute, getMeHandler),
  endpoint(putProfileRoute, putProfileHandler),
  endpoint(exportAccountRoute, exportAccountHandler),
  endpoint(deleteAccountRoute, deleteAccountHandler),
  // Registered before /api/v1/invites/{id}, which would otherwise read "check" as an id.
  endpoint(checkInviteRoute, checkInviteHandler),
  endpoint(listInvitesRoute, listInvitesHandler),
  endpoint(createInviteRoute, createInviteHandler),
  endpoint(revokeInviteRoute, revokeInviteHandler),

  endpoint(getProgressRoute, getProgressHandler),
  endpoint(getProgressOverviewRoute, getProgressOverviewHandler),
  endpoint(putGoalRoute, putGoalHandler),
  endpoint(deleteGoalRoute, deleteGoalHandler),

  endpoint(getRemindersRoute, getRemindersHandler),
  endpoint(putRemindersRoute, putRemindersHandler),
  endpoint(putPushDeviceRoute, putPushDeviceHandler),
  endpoint(deletePushDeviceRoute, deletePushDeviceHandler),
  endpoint(testPushRoute, testPushHandler),
  endpoint(putReminderMailRoute, putReminderMailHandler),
  endpoint(putHabitRemindersRoute, putHabitRemindersHandler),
  endpoint(answerReminderRoute, answerReminderHandler),
  endpoint(testReminderMailRoute, testReminderMailHandler),

  endpoint(getTodayRoute, getTodayHandler),
  endpoint(putDayModeRoute, putDayModeHandler),
  endpoint(putCheckinRoute, putCheckinHandler),
  endpoint(listCheckinsRoute, listCheckinsHandler),

  endpoint(listHabitsRoute, listHabitsHandler),
  endpoint(tryHabitRuleRoute, tryHabitRuleHandler),
  endpoint(putHabitRoute, putHabitHandler),
  endpoint(deleteHabitRoute, deleteHabitHandler),
  endpoint(getHabitHistoryRoute, getHabitHistoryHandler),
  endpoint(putHabitLogRoute, putHabitLogHandler),
  endpoint(deleteHabitLogRoute, deleteHabitLogHandler),

  endpoint(listExercisesRoute, listExercisesHandler),
  endpoint(putExerciseRoute, putExerciseHandler),
  endpoint(deleteExerciseRoute, deleteExerciseHandler),
  endpoint(getExerciseProgressRoute, getExerciseProgressHandler),
  endpoint(listProgramsRoute, listProgramsHandler),
  endpoint(putProgramRoute, putProgramHandler),
  endpoint(deleteProgramRoute, deleteProgramHandler),
  endpoint(listWorkoutsRoute, listWorkoutsHandler),
  endpoint(getWorkoutRoute, getWorkoutHandler),
  endpoint(putWorkoutRoute, putWorkoutHandler),
  endpoint(deleteWorkoutRoute, deleteWorkoutHandler),
  endpoint(getTrainingPackRoute, getTrainingPackHandler),
  endpoint(getTrainingSummaryRoute, getTrainingSummaryHandler),

  endpoint(listMeasurementsRoute, listMeasurementsHandler),
  endpoint(putMeasurementRoute, putMeasurementHandler),
  endpoint(deleteMeasurementRoute, deleteMeasurementHandler),

  endpoint(listNightsRoute, listNightsHandler),
  // Registered before /api/v1/nights/{date}, which would otherwise read "export" as a day.
  endpoint(exportNightsRoute, exportNightsHandler),
  endpoint(getNightRoute, getNightHandler),
  endpoint(syncNightsRoute, syncNightsHandler),
  endpoint(listTrackersRoute, listTrackersHandler),
  endpoint(addTrackerRoute, addTrackerHandler),
  endpoint(renewTrackerKeyRoute, renewTrackerKeyHandler),
  endpoint(chooseTrackerRoute, chooseTrackerHandler),
  endpoint(joinTrackerRoute, joinTrackerHandler),
  endpoint(removeTrackerRoute, removeTrackerHandler),

  endpoint(listStepsRoute, listStepsHandler),
  endpoint(syncStepsRoute, syncStepsHandler),
  endpoint(syncHeartRoute, syncHeartHandler),
  endpoint(getHeartRoute, getHeartHandler),
  endpoint(listLoadRoute, listLoadHandler),
  endpoint(listScoresRoute, listScoresHandler),
  endpoint(listAimsRoute, listAimsHandler),
  endpoint(putAimRoute, putAimHandler),
  endpoint(getWorkoutHeartRoute, getWorkoutHeartHandler),
  endpoint(putWorkoutHeartRoute, putWorkoutHeartHandler),

  endpoint(syncScreenRoute, syncScreenHandler),
  endpoint(forgetScreenRoute, forgetScreenHandler),
  endpoint(getCodingLinkRoute, getCodingLinkHandler),
  endpoint(putCodingLinkRoute, putCodingLinkHandler),
  endpoint(removeCodingLinkRoute, removeCodingLinkHandler),
  endpoint(refreshCodingRoute, refreshCodingHandler),
  endpoint(listTimeRoute, listTimeHandler),
  endpoint(getTimeDayRoute, getTimeDayHandler),

  endpoint(listJournalRoute, listJournalHandler),
  endpoint(getJournalEntryRoute, getJournalEntryHandler),
  endpoint(putJournalEntryRoute, putJournalEntryHandler),
  endpoint(deleteJournalEntryRoute, deleteJournalEntryHandler),
  endpoint(searchFoodsRoute, searchFoodsHandler),
  endpoint(lookUpBarcodeRoute, lookUpBarcodeHandler),
  endpoint(productPictureRoute, productPictureHandler),
  endpoint(getFoodRoute, getFoodHandler),
  endpoint(foodNutrientsRoute, foodNutrientsHandler),
  endpoint(putFoodRoute, putFoodHandler),
  endpoint(deleteFoodRoute, deleteFoodHandler),
  endpoint(getNutritionDayRoute, getNutritionDayHandler),
  endpoint(getNutrientReportRoute, getNutrientReportHandler),
  endpoint(listRecipesRoute, listRecipesHandler),
  // Registered before /api/v1/recipes/{id}, which would otherwise read "ready" as an id.
  endpoint(listReadyRecipesRoute, listReadyRecipesHandler),
  endpoint(composeRecipesRoute, composeRecipesHandler),
  endpoint(scoreDishRoute, scoreDishHandler),
  endpoint(getRecipeRoute, getRecipeHandler),
  endpoint(recipeNutrientsRoute, recipeNutrientsHandler),
  endpoint(putRecipeRoute, putRecipeHandler),
  endpoint(getExpenditureRoute, getExpenditureHandler),
  endpoint(putDiaryEntryRoute, putDiaryEntryHandler),
  endpoint(deleteDiaryEntryRoute, deleteDiaryEntryHandler),
  endpoint(getNutritionTargetsRoute, getNutritionTargetsHandler),
  endpoint(putNutritionTargetsRoute, putNutritionTargetsHandler),

  endpoint(listMealPlansRoute, listMealPlansHandler),
  endpoint(rateMealPlanRoute, rateMealPlanHandler),
  endpoint(proposeMealPlanRoute, proposeMealPlanHandler),
  endpoint(mealPlanIngredientsRoute, mealPlanIngredientsHandler),
  endpoint(putMealPlanRoute, putMealPlanHandler),
  endpoint(deleteMealPlanRoute, deleteMealPlanHandler),
  endpoint(getShoppingRoute, getShoppingHandler),
  endpoint(putShoppingListRoute, putShoppingListHandler),
  endpoint(deleteShoppingListRoute, deleteShoppingListHandler),
  endpoint(listShoppingRoute, listShoppingHandler),
  endpoint(putShoppingItemRoute, putShoppingItemHandler),
  endpoint(deleteShoppingItemRoute, deleteShoppingItemHandler),

  endpoint(putPictureRoute, putPictureHandler),
  endpoint(getPictureRoute, getPictureHandler),

  endpoint(findPlacesRoute, findPlacesHandler),
  endpoint(findShopsRoute, findShopsHandler),
  endpoint(listShopsRoute, listShopsHandler),
  endpoint(putShopRoute, putShopHandler),
  endpoint(deleteShopRoute, deleteShopHandler),
  endpoint(listPricesRoute, listPricesHandler),
  endpoint(findSitePricesRoute, findSitePricesHandler),
  endpoint(priceHistoryRoute, priceHistoryHandler),
  endpoint(putPriceRoute, putPriceHandler),
  endpoint(deletePriceRoute, deletePriceHandler),
  endpoint(listShopProductsRoute, listShopProductsHandler),
  endpoint(listShopChainsRoute, listShopChainsHandler),
  endpoint(listMyShopProductsRoute, listMyShopProductsHandler),
  endpoint(listProductsLikeRoute, listProductsLikeHandler),
  endpoint(findShopProductsOfFoodsRoute, findShopProductsOfFoodsHandler),
  endpoint(otherProductsRoute, otherProductsHandler),
  // After those with a word in its place.
  endpoint(getShopProductRoute, getShopProductHandler),
  endpoint(shopProductNutrientsRoute, shopProductNutrientsHandler),
  endpoint(shopProductPictureRoute, shopProductPictureHandler),

  endpoint(readLeafletRoute, readLeafletHandler),
  endpoint(listOffersRoute, listOffersHandler),
  endpoint(listEndedOffersRoute, listEndedOffersHandler),
  endpoint(offerPictureRoute, offerPictureHandler),
  endpoint(offerNutrientsRoute, offerNutrientsHandler),
  endpoint(similarProductsRoute, similarProductsHandler),
  endpoint(chooseProductRoute, chooseProductHandler),
  endpoint(putOffersRoute, putOffersHandler),
  endpoint(deleteOfferRoute, deleteOfferHandler),
  endpoint(getLeafletsRoute, getLeafletsHandler),
  endpoint(putLeafletsRoute, putLeafletsHandler),

  endpoint(listPlannerRoute, listPlannerHandler),
  endpoint(putPlannerItemRoute, putPlannerItemHandler),
  endpoint(deletePlannerItemRoute, deletePlannerItemHandler),
  endpoint(getPlannerLayersRoute, getPlannerLayersHandler),

  endpoint(getAssistantRoute, getAssistantHandler),
  endpoint(putAssistantSettingsRoute, putAssistantSettingsHandler),
  endpoint(putAssistantWeeklyRoute, putAssistantWeeklyHandler),
  endpoint(listConversationsRoute, listConversationsHandler),
  endpoint(getConversationRoute, getConversationHandler),
  endpoint(deleteConversationRoute, deleteConversationHandler),
  endpoint(askAssistantRoute, askAssistantHandler),
  endpoint(decideActionRoute, decideActionHandler),
  endpoint(getSummariesRoute, getSummariesHandler),
  endpoint(putSummaryRoute, putSummaryHandler),
  endpoint(listWeeksRoute, listWeeksHandler),
  endpoint(getWeekRoute, getWeekHandler),

  endpoint(listConnectionsRoute, listConnectionsHandler),
  endpoint(addConnectionRoute, addConnectionHandler),
  endpoint(saveConnectionRoute, saveConnectionHandler),
  endpoint(renewConnectionKeyRoute, renewConnectionKeyHandler),
  endpoint(removeConnectionRoute, removeConnectionHandler),
  endpoint(listConnectionChangesRoute, listConnectionChangesHandler),
  endpoint(restoreConnectionChangeRoute, restoreConnectionChangeHandler)
]
