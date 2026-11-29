/**
 * Re-exports the deterministic winter-smog scenario and context-aware
 * decision engine from `@vayusense/shared` so backend and static-demo
 * environments share one source of truth.
 */
export {
  DEMO_LOCATION,
  DEMO_REPORTS,
  DEMO_WARDS,
  buildContextualChatReply as buildDemoChatReply,
  buildContextualRoutine as buildDemoRoutine,
  demoForecast,
  demoReadings,
  demoSnapshot,
} from '@vayusense/shared';
